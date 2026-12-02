import { htmlFromRuns, linesOf, paragraphsOf, sliceRuns, type DocxLine, type DocxRun } from "./docx";
import { answerOf, parseFormDate, parseSavingsText, splitList, splitUnit } from "./fieldParsers";
import { MARKET_INFO, MARKET_ORDER, type Culture, type MarketCode, type MarketSavings, type OffSale, type ParseIssue, type SkuRequest, type SkuVariant } from "./skuModel";

/**
 * Parser for the paragraph-style Word "SKU Request Form" (the original US/Canada template, also used for some Mexico
 * requests). The form is a run of labelled sections ("Product Name:", "Short Description:", ...) whose instructions,
 * labels and answers often share a paragraph, so it is read line by line:
 *
 *   - a line starting with a section label opens that section;
 *   - the instructions at the start of a section ("(Select either ...)", "Max character limit: 180") are dropped, but
 *     only there, so parentheses inside real copy are untouched;
 *   - answers inside a section may be labelled by market ("US English:", "CDN:", "MX:", "US Spanish:");
 *   - the form says to fill in Canada only when it differs from the US, so blank or "Same as US" answers inherit.
 *
 * A form can list several SKUs; each becomes its own request with the same content.
 */

export const WORD_PARAGRAPHS_FORMAT_ID = "SKU_WORD_PARAGRAPHS";

type SectionKey =
  | "sku" | "name" | "offSaleHeader" | "standardOffSale" | "customOffSale" | "onSale" | "offSaleDate" | "recommended" | "accessories"
  | "unitTitle" | "unitValue" | "savings" | "short" | "long" | "images" | "labels";

const SECTIONS: [SectionKey, RegExp][] = [
  ["sku", /^SKU Number\s*:/i],
  ["name", /^Product Name\s*:/i],
  ["offSaleHeader", /^Off Sale Messaging\s*:/i],
  ["standardOffSale", /^Standard off sale messaging\s*:/i],
  ["customOffSale", /^Custom off sale messaging[^:]*:?/i],
  ["onSale", /^On sale date\s*:/i],
  ["offSaleDate", /^Off sale date\s*:/i],
  ["recommended", /^Recommended Products/i],
  ["accessories", /^Accessories\s*:/i],
  ["unitTitle", /^Unit of Measure\s*[–-]\s*Title/i],
  ["unitValue", /^Unit of Measure\s*[–-]\s*Value/i],
  ["savings", /^Savings Call Out/i],
  ["short", /^Short Description/i],
  ["long", /^Long Description/i],
  ["images", /^Product Images\s*:/i],
  ["labels", /^Labels\s*:/i],
];

type Slot = "enUS" | "esUS" | "enCA" | "frCA" | "esMX";
const SLOTS: Slot[] = ["enUS", "esUS", "enCA", "frCA", "esMX"];
const MARKET_OF: Record<Slot, MarketCode> = { enUS: "US", esUS: "US", enCA: "CA", frCA: "CA", esMX: "MX" };
const SLOT_LABEL: Record<Slot, string> = { enUS: "English (US)", esUS: "Spanish (US)", enCA: "English (Canada)", frCA: "French (Canada)", esMX: "Spanish (Mexico)" };
const LANGUAGE: Record<string, string> = { en: "English", es: "Spanish", fr: "French" };

/** A market label at the start of an answer: "US English:", "US Spanish:", "US:", "CDN English:", "CDN:", "MX:". */
const MARKET_LABEL = /^(?:(US|U\.S\.)(?:\s+(English|Spanish|SP|ES|EN))?|(CDN|CA|Canada|Canadian)(?:\s+(English|French|FR|EN))?|(MX|Mexico)(?:\s+Spanish)?)\s*:+\s*/i;
const PROMPT = /(?:click|tap)(?:\s+or\s+tap)?(?:\s+here)?\s+to\s+enter\s+(?:a\s+date|text)\.?|choose\s+an\s+item\.?/gi;
/** Instruction sentences that appear after a section's parenthetical instructions. */
const INSTRUCTION = [
  /^Max(?:imum)?\s+character\s+limit\s*:?\s*\d*\.?/i,
  /^Fill out information for Canada only if it is different than the US information\.?/i,
  /^List all individual SKU numbers to be featured in the image\.?/i,
  /^List the individual label to be featured\.?/i,
];

const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();
const stripPrompts = (text: string) => text.replace(PROMPT, "").replace(/ /g, " ");

function slotOf(match: RegExpMatchArray): Slot {
  if (match[1]) return /^(spanish|sp|es)$/i.test(match[2] ?? "") ? "esUS" : "enUS";
  if (match[3]) return /^(french|fr)$/i.test(match[4] ?? "") ? "frCA" : "enCA";
  return "esMX";
}

/**
 * A market label at the start of a line. Some forms leave the colon off a label that sits alone on its line
 * ("US English"), so that is accepted too, but only when nothing else is on the line.
 */
function labelOf(trimmed: string, loose = false, languageLabels = false): { slot: Slot; length: number } | null {
  const m = trimmed.match(MARKET_LABEL);
  if (m) return { slot: slotOf(m), length: m[0].length };
  // A product name can be followed by bare language lines ("SP: Pantalón deportivo", "FR: Pantalon confort").
  const lang = languageLabels ? trimmed.match(/^(SP|ES|FR|EN)\s*:\s*/i) : null;
  if (lang) return { slot: /^fr$/i.test(lang[1]) ? "frCA" : /^en$/i.test(lang[1]) ? "enUS" : "esUS", length: lang[0].length };
  // Short-answer sections (savings, units) sometimes write "US English $3 Savings" with no colon at all.
  const noColon = loose ? trimmed.match(/^(?:(US|U\.S\.)\s+(English|Spanish)|(CDN|Canada|Canadian)\s+(English|French))\b\s*:?\s*/i) : null;
  if (noColon) return { slot: slotOf(noColon), length: noColon[0].length };
  const bare = trimmed.match(/^(?:(US|U\.S\.)\s+(English|Spanish)|(CDN|Canada|Canadian)\s+(English|French)|(MX|Mexico)\s+Spanish)\s*$/i);
  return bare ? { slot: slotOf(bare), length: trimmed.length } : null;
}

/** The index of the parenthesis closing the one at position 0, or -1 when it never closes on this line. */
function closingParen(text: string): number {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")" && --depth === 0) return i;
  }
  return -1;
}

/** Drop a leading run of instructions from a line's text; returns the offset where real content starts. */
function skipInstructions(text: string): number {
  let offset = 0;
  for (;;) {
    const rest = text.slice(offset);
    const trimmed = rest.trimStart();
    const lead = rest.length - trimmed.length;
    if (trimmed.startsWith("(")) {
      const close = closingParen(trimmed);
      if (close < 0) return text.length;
      offset += lead + close + 1;
      continue;
    }
    const sentence = INSTRUCTION.map((re) => trimmed.match(re)).find(Boolean);
    if (sentence) {
      offset += lead + sentence[0].length;
      continue;
    }
    return offset;
  }
}

interface Section {
  key: SectionKey;
  lines: DocxLine[];
}

function segment(lines: DocxLine[]): Section[] {
  const sections: Section[] = [];
  for (const line of lines) {
    const trimmed = line.text.trimStart();
    const lead = line.text.length - trimmed.length;
    const hit = SECTIONS.map(([key, re]) => ({ key, match: trimmed.match(re) })).find((h) => h.match);
    if (hit?.match) {
      const rest = sliceRuns(line.runs, lead + hit.match[0].length);
      sections.push({ key: hit.key, lines: [{ ...line, runs: rest, text: rest.map((r) => r.text).join("") }] });
    } else sections.at(-1)?.lines.push(line);
  }
  return sections;
}

/** A section's lines with its leading instructions removed. Label-only and blank lines are kept for the market split. */
function answerLines(section: Section): DocxLine[] {
  const out: DocxLine[] = [];
  let header = true;
  for (const line of section.lines) {
    let current = line;
    if (header) {
      const start = skipInstructions(line.text);
      if (start > 0) {
        const afterInstructions = sliceRuns(line.runs, start);
        const text = afterInstructions.map((r) => r.text).join("");
        // What follows the instructions may start with the colon that ended them ("(Enter a minimum of 12 ...): 60000, ...").
        const answer = text.replace(/^[\s:]+/, "");
        const runs = sliceRuns(afterInstructions, text.length - answer.length);
        current = { ...line, runs, text: answer };
        // A line that was only instructions is dropped; the section's answer has not started yet.
        if (!answer.trim()) continue;
      }
    }
    if (!stripPrompts(current.text).replace(/^[\s:]+/, "").trim()) {
      // Blank or prompt-only line; a bare market label ("US English:") still marks where that market's answer starts.
      if (labelOf(current.text.trim())) out.push(current);
      continue;
    }
    header = false;
    out.push(current);
  }
  return out;
}

interface Block {
  lines: DocxLine[];
  /** Answer text with prompts removed, lines joined by newlines. */
  text: string;
  /** "Same as US" and the like: use the market this one is based on. */
  inherit: boolean;
}

const makeBlock = (lines: DocxLine[]): Block => {
  const text = answerOf(lines.map((l) => stripPrompts(l.text).trim()).filter(Boolean).join("\n"));
  const inherit = /^same as\b/i.test(text);
  return { lines: lines.filter((l) => stripPrompts(l.text).trim()), text: inherit ? "" : text, inherit };
};

/** Split a section's answer lines into per-market blocks; lines before any label are the unlabelled answer. */
function byMarket(lines: DocxLine[], loose = false, languageLabels = false): { plain: Block; slots: Partial<Record<Slot, Block>> } {
  const plain: DocxLine[] = [];
  const grouped: Partial<Record<Slot, DocxLine[]>> = {};
  let current: DocxLine[] = plain;
  for (const line of lines) {
    const trimmed = line.text.trimStart();
    const lead = line.text.length - trimmed.length;
    const label = labelOf(trimmed, loose, languageLabels);
    if (label) {
      const rest = sliceRuns(line.runs, lead + label.length);
      current = grouped[label.slot] = grouped[label.slot] ?? [];
      const text = rest.map((r) => r.text).join("");
      // "US:  :  Click here..." leaves stray colons before the answer.
      const cleaned = text.replace(/^[\s:]+/, "");
      if (cleaned) current.push({ ...line, runs: sliceRuns(rest, text.length - cleaned.length), text: cleaned });
    } else current.push(line);
  }
  return { plain: makeBlock(plain), slots: Object.fromEntries(Object.entries(grouped).map(([slot, ls]) => [slot, makeBlock(ls)])) };
}

/** Lines to simple HTML: paragraphs, bold/italic, line breaks, bullet lists; "__" lines become rules. */
function linesToHtml(lines: DocxLine[]): string {
  const groups: { runs: DocxRun[]; list: boolean }[] = [];
  let lastParagraph = -1;
  for (const line of lines) {
    const runs = line.runs.map((r) => ({ ...r, text: stripPrompts(r.text) }));
    if (line.paragraph === lastParagraph) groups.at(-1)!.runs.push({ text: "\n", bold: false, italic: false }, ...runs);
    else groups.push({ runs: [...runs], list: line.listItem });
    lastParagraph = line.paragraph;
  }
  const out: string[] = [];
  let items: string[] = [];
  const flush = () => {
    if (items.length) out.push(`<ul>${items.map((i) => `<li>${i}</li>`).join("")}</ul>`);
    items = [];
  };
  for (const g of groups) {
    const text = g.runs.map((r) => r.text).join("").trim();
    if (!text) continue;
    if (/^_{2,}$/.test(text)) {
      flush();
      out.push("<hr>");
      continue;
    }
    const attachedRule = /_{2,}$/.test(text);
    const html = htmlFromRuns(g.runs).replace(/_{2,}\s*$/, "").replace(/^\s*[•●▪]\s+/, "").trim();
    if (g.list) items.push(html);
    else {
      flush();
      out.push(`<p>${html}</p>`);
    }
    if (attachedRule) {
      flush();
      out.push("<hr>");
    }
  }
  flush();
  return out.join("");
}

/** Image and label sections: the lines that carry a value, skipping labels left empty. */
function notesOf(lines: DocxLine[]): string {
  return lines
    .map((l) => oneLine(stripPrompts(l.text)))
    .filter((t) => t && !/^(?:(?:US|CDN|MX|CA|Canada|Mexico)(?:\s+(?:Spanish|English))?(?:\s+(?:SKU|Image path(?:\s+if applicable)?|Packaging file path|Spanish|English))?)\s*[:.\s]*$/i.test(t))
    .join("\n");
}

interface Slotted {
  name: string;
  short: string;
  longHtml: string;
  unitTitle: string;
  unitValue: string;
  savings: string;
}
const EMPTY: Slotted = { name: "", short: "", longHtml: "", unitTitle: "", unitValue: "", savings: "" };

function parseSkus(text: string): { sku: string; option?: string }[] {
  const out: { sku: string; option?: string }[] = [];
  for (const token of text.split(/[,;\n]+/).map((t) => t.trim()).filter(Boolean)) {
    const m = token.match(/^(?:(.*?)\s+)?(\d{2,})$/);
    if (m && !out.some((o) => o.sku === m[2])) out.push({ sku: m[2], option: m[1]?.trim() || undefined });
  }
  return out;
}

export function parseWordParagraphRequests(documentXml: string): { request: SkuRequest; issues: ParseIssue[] }[] {
  const lines = linesOf(paragraphsOf(documentXml));
  const sections = segment(lines);
  if (!sections.length) throw new Error("This does not look like a SKU Request Form (no labelled sections were found).");
  const issues: ParseIssue[] = [];
  const add = (severity: ParseIssue["severity"], field: string, message: string) => issues.push({ severity, field, message });

  const all = (key: SectionKey) => sections.filter((s) => s.key === key);
  const answers = (key: SectionKey) => all(key).map(answerLines);
  const plainText = (key: SectionKey) => makeBlock(answers(key).flat()).text;
  for (const [key, name] of [["sku", "SKU Number"], ["name", "Product Name"], ["short", "Short Description"], ["long", "Long Description"]] as const) {
    if (!all(key).length) add("warning", "template", `The "${name}" section was not found; this form may use a newer version of the template.`);
  }

  // Per-market answers. The first "Product Name" section holds the single-line name; a later one is split by market.
  const slotted: Record<Slot, Slotted> = { enUS: { ...EMPTY }, esUS: { ...EMPTY }, enCA: { ...EMPTY }, frCA: { ...EMPTY }, esMX: { ...EMPTY } };
  const present = new Set<Slot>();
  const inherits = new Set<string>();
  let topName = "";
  for (const lines of answers("name")) {
    const { plain, slots } = byMarket(lines, false, true);
    if (!topName && plain.text) topName = plain.text.replace(/\(\*{3}[^)]*\*{3}\)/g, "").replace(/\s+/g, " ").trim();
    for (const slot of SLOTS) {
      const block = slots[slot];
      if (block?.text) {
        slotted[slot].name = oneLine(block.text);
        present.add(slot);
      }
    }
  }
  const fill = (key: SectionKey, apply: (slot: Slot, block: Block) => void) => {
    // Savings and units are short answers; there a market label without its colon is still a label.
    const loose = key === "savings" || key === "unitTitle" || key === "unitValue";
    for (const lines of answers(key)) {
      const { plain, slots } = byMarket(lines, loose);
      // An answer with no market label belongs to the US.
      const found: Partial<Record<Slot, Block>> = { ...slots };
      if (plain.text && !Object.keys(slots).length) found.enUS = plain;
      for (const slot of SLOTS) {
        const block = found[slot];
        if (!block) continue;
        if (block.text) {
          apply(slot, block);
          present.add(slot);
        } else if (block.inherit) inherits.add(`${key}:${slot}`);
      }
    }
  };
  fill("short", (slot, b) => (slotted[slot].short = oneLine(b.text)));
  fill("long", (slot, b) => (slotted[slot].longHtml = linesToHtml(b.lines)));
  fill("unitTitle", (slot, b) => (slotted[slot].unitTitle = oneLine(b.text)));
  fill("unitValue", (slot, b) => (slotted[slot].unitValue = oneLine(b.text)));
  fill("savings", (slot, b) => (slotted[slot].savings = oneLine(b.text)));
  if (!present.size) present.add("enUS");
  // The single-line name at the top of the form is the US English name; Canada then inherits it.
  if (!slotted.enUS.name && topName) slotted.enUS.name = topName;

  /** A market with nothing of its own uses the market it is based on: Canada the US, Mexico US Spanish. */
  const base = (slot: Slot): Slot | null => (slot === "enCA" ? "enUS" : slot === "esMX" ? "esUS" : null);
  const resolve = <K extends keyof Slotted>(slot: Slot, field: K): Slotted[K] => {
    if (slotted[slot][field]) return slotted[slot][field];
    const parent = base(slot);
    return parent ? resolve(parent, field) : slotted[slot][field];
  };

  // Dates, recommendations and the rest apply to the whole request.
  const on = parseFormDate(plainText("onSale"));
  const off = parseFormDate(plainText("offSaleDate"));
  if (on.unreadable) add("warning", "onSaleDate", "The on-sale date could not be read as a date.");
  if (off.unreadable) add("warning", "offSaleDate", "The off-sale date could not be read as a date.");
  if (!on.date && !on.unreadable) add("warning", "onSaleDate", "The on-sale date is missing.");
  const recommendedTokens = splitList(plainText("recommended"));
  const recommended = recommendedTokens.filter((t) => /^\d+$/.test(t));
  const badTokens = recommendedTokens.filter((t) => !/^\d+$/.test(t));
  if (badTokens.length) add("warning", "recommended", `Recommended Products has non-numeric entries: ${badTokens.slice(0, 5).join(", ")}.`);
  const accessories = splitList(plainText("accessories"));

  // Off-sale messaging: the standard option, or custom wording that needs sign-off.
  const standardRaw = plainText("standardOffSale").replace(/\([^)]*\)/g, "").trim();
  const standard = /^select\b/i.test(standardRaw) ? "" : /sold out/i.test(standardRaw) ? "Sold Out" : /temporarily unavailable/i.test(standardRaw) ? "Temporarily Unavailable" : standardRaw;
  const custom = plainText("customOffSale");
  let offSale: OffSale | null = standard || custom ? { kind: standard || "Custom", messages: custom ? { custom } : {} } : null;
  if (custom) add("info", "offSale", "Custom off-sale messaging needs approval from the VP of Marketing Operations and the VP of Digital Marketing.");
  if (offSale && offSale.kind === "Custom" && !custom) offSale = null;

  const images = notesOf(answers("images").flat());
  const labelNote = notesOf(answers("labels").flat());

  // Markets and copy variants.
  const slotsPresent = SLOTS.filter((s) => present.has(s));
  const markets = MARKET_ORDER.filter((m) => slotsPresent.some((s) => MARKET_OF[s] === m));
  const variants: SkuVariant[] = [];
  for (const slot of slotsPresent) {
    const name = resolve(slot, "name") || topName;
    if (!resolve(slot, "name") && topName && slot !== "enUS") add("warning", `productName.${slot}`, `Only the product name at the top of the form was given for ${SLOT_LABEL[slot]}; it may need translating.`);
    const unit = splitUnit(resolve(slot, "unitTitle"), resolve(slot, "unitValue"));
    const variant: SkuVariant = {
      id: slot,
      label: SLOT_LABEL[slot],
      cultures: [slot as Culture],
      productName: name,
      shortDescription: resolve(slot, "short"),
      longDescriptionHtml: resolve(slot, "longHtml"),
      unit,
    };
    const twin = variants.find((v) => v.cultures[0].slice(0, 2) === slot.slice(0, 2) && v.productName === variant.productName && v.shortDescription === variant.shortDescription && v.longDescriptionHtml === variant.longDescriptionHtml && JSON.stringify(v.unit) === JSON.stringify(variant.unit));
    if (twin) {
      twin.cultures.push(slot as Culture);
      const names = MARKET_ORDER.filter((m) => twin.cultures.some((c) => MARKET_INFO[m].cultures.includes(c))).map((m) => MARKET_INFO[m].label);
      twin.label = `${LANGUAGE[slot.slice(0, 2)]} (${names.join(" · ")})`;
    } else variants.push(variant);
  }

  // Savings are per market, in that market's currency.
  const savings: MarketSavings[] = [];
  for (const market of markets) {
    const slot = slotsPresent.find((s) => MARKET_OF[s] === market && resolve(s, "savings")) ?? slotsPresent.find((s) => MARKET_OF[s] === market)!;
    const parsed = parseSavingsText(resolve(slot, "savings"));
    if (!parsed.empty) savings.push({ market, currency: MARKET_INFO[market].currency, amount: parsed.amount, text: parsed.text });
  }

  const skuText = plainText("sku");
  const skus = parseSkus(skuText);
  const title = topName || variants[0]?.productName || "";
  if (!skus.length && answerOf(skuText)) add("info", "sku", `SKU number is "${answerOf(skuText)}", not a number, so it has not been assigned yet.`);
  const shared: Omit<SkuRequest, "sku" | "variants"> = {
    schemaVersion: 1,
    format: WORD_PARAGRAPHS_FORMAT_ID,
    title,
    launchDate: on.date,
    offSaleDate: off.date,
    markets,
    savings,
    categories: [],
    categoriesRaw: "",
    facets: [],
    recommended,
    accessories,
    stamps: [],
    assetUpdates: [],
    images: { note: images, labelNote: labelNote || undefined },
    offSale,
    comments: [],
    highlights: {},
  };

  const requests = (skus.length ? skus : [{ sku: "" }]).map((s) => {
    const own: ParseIssue[] = [...issues];
    if (skus.length > 1) own.push({ severity: "warning", field: "sku", message: `This form lists ${skus.length} SKUs (${skus.map((x) => x.sku).join(", ")}) with the same content. Confirm which size or variant belongs to each.` });
    const option = "option" in s ? s.option : undefined;
    return { request: { ...shared, sku: s.sku, variants: variants.map((v) => ({ ...v, optionName: option ?? v.optionName })) } as SkuRequest, issues: own };
  });
  return requests;
}
