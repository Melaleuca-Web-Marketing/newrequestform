import { paragraphsOf, tablesOf, type DocxCell } from "./docx";
import { parseFormDate } from "./fieldParsers";
import { MARKET_CULTURES, type IncrementalCulture, type IncrementalMarket, type IncrementalPromotion, type IncrementalRequest } from "./incrementalRequest";
import type { ParseIssue } from "./skuModel";

/**
 * Europe Incrementals: the "Programming Request - Product Promotion" Word form. One form is one promotion (a name, start and end
 * date, a type) listing several products. Each product is a table with a block for every language (UK, IE, NL, AT/DE, LT; Poland
 * is a second table), and each block has a product name, a PC price and a PC savings amount. The product's SKU is the "Hidden SKU"
 * row, which is only given once. These are the same hidden promo SKUs as the other Incrementals: the title is what customers see,
 * and it usually states the savings ("Buy 1 X and save £3.75!") or is a buy-one-get-one.
 */

const MARKET_OF: Record<string, IncrementalMarket> = { enGB: "UK", enIE: "EU", nlNL: "EU", deDE: "EU", ltLT: "EU", plPL: "PL" };
const LANGUAGE_LABEL: Record<string, string> = { enGB: "UK English", enIE: "IE English", nlNL: "NL Dutch", deDE: "AT/DE German", ltLT: "LT Lithuanian", plPL: "PL Polish" };
const MARKET_LABEL: Record<string, string> = { UK: "UK", EU: "EU (IE, NL, DE, LT)", PL: "Poland" };
const CURRENCY: Record<string, { symbol: string; name: string }> = { UK: { symbol: "£", name: "pounds" }, EU: { symbol: "€", name: "euros" }, PL: { symbol: "zł", name: "złoty" } };

/** The language a block heading names. The forms have typos ("Liithuanian"), so the leading code decides, with the language name as a fallback. */
function languageOf(label: string): IncrementalCulture | null {
  const text = label.trim().toLowerCase();
  if (/^uk\b|united kingdom/.test(text)) return "enGB";
  if (/^ie\b|irish|ireland/.test(text)) return "enIE";
  if (/^nl\b|dutch/.test(text)) return "nlNL";
  if (/^(at\s*\/\s*)?de\b|^at\b|german/.test(text)) return "deDE";
  if (/^lt\b|lith|liith/.test(text)) return "ltLT";
  if (/^pl\b|polish/.test(text)) return "plPL";
  return null;
}

/** A number from a price cell such as "9.44", "11,69" or "3.14 (25%)". */
function numberOf(text: string): number | null {
  const m = text.replace(/\s/g, "").match(/-?\d+(?:[.,]\d+)?/);
  if (!m) return null;
  const n = Number(m[0].replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}
const percentOf = (text: string): number | null => {
  const m = text.match(/\(\s*(\d+(?:[.,]\d+)?)\s*%\s*\)/);
  return m ? Number(m[1].replace(",", ".")) : null;
};

/** Currency amounts written in a title, in any of the forms the forms use: "£3.75", "€ 3,90", "3,90 €", "17,50 zł". */
export function titleAmounts(title: string): number[] {
  const out: number[] = [];
  const number = String.raw`(\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)`;
  const patterns = [new RegExp(String.raw`[£€]\s*${number}`, "g"), new RegExp(String.raw`${number}\s*(?:[£€]|zł|zl\b|PLN)`, "gi")];
  for (const pattern of patterns) {
    for (const match of title.matchAll(pattern)) {
      let raw = match[1];
      // "1.234,50" -> 1234.50; "3,90" -> 3.90
      if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(raw)) raw = raw.replace(/\./g, "").replace(",", ".");
      else if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(raw)) raw = raw.replace(/,/g, "");
      else raw = raw.replace(",", ".");
      const n = Number(raw);
      if (Number.isFinite(n)) out.push(Math.round(n * 100) / 100);
    }
  }
  return out;
}

const isoOf = (text: string) => {
  // "November 1, 2026 at 12:01 AM": the time of day is not needed.
  const day = text.replace(/\s+at\s+\d.*$/i, "").trim();
  return parseFormDate(day).date;
};

function readPromotion(paragraphs: string[]): IncrementalPromotion {
  const after = (label: RegExp) => {
    const line = paragraphs.find((p) => label.test(p));
    return line ? line.replace(label, "").trim() : "";
  };
  const special = paragraphs.findIndex((p) => /^special requests\s*:?/i.test(p));
  return {
    name: after(/^promotion name\s*:\s*/i),
    contact: after(/^contact person\s*:\s*/i),
    startDate: isoOf(after(/^start date\s*:\s*/i)),
    endDate: isoOf(after(/^end date\s*:\s*/i)),
    location: after(/^location of promotion\s*:\s*/i),
    customerType: after(/^customer type\s*:\s*/i),
    type: after(/^promotion type\s*:\s*/i),
    specialRequests: special < 0 ? [] : paragraphs.slice(special + 1).filter(Boolean),
  };
}

interface Block {
  culture: IncrementalCulture;
  label: string;
  unit: string;
  title: string;
  mobile: string;
  price: number | null;
  savings: number | null;
  percent: number | null;
  struck: boolean;
}
interface Product { group: string; hiddenSku: string; configurable: string; image: string; points: number | null; blocks: Block[]; struck: boolean; unknown: string[] }

const struck = (cell?: DocxCell) => Boolean(cell?.paragraphs.some((p) => p.runs.some((r) => r.strike && r.text.trim())));
const labelOf = (cell?: DocxCell) => (cell?.text ?? "").replace(/\s+/g, " ").replace(/:\s*$/, "").trim().toLowerCase();

export interface ParsedEuIncrementals {
  promotion: IncrementalPromotion;
  requests: { request: IncrementalRequest; issues: ParseIssue[] }[];
}

export function parseEuIncrementalDocument(documentXml: string): ParsedEuIncrementals {
  const outside = documentXml.replace(/<w:tbl>[\s\S]*?<\/w:tbl>/g, "");
  const promotion = readPromotion(paragraphsOf(outside).map((p) => p.text.replace(/\s+/g, " ").trim()).filter(Boolean));

  const products: Product[] = [];
  let product: Product | null = null;
  let block: Block | null = null;
  for (const table of tablesOf(documentXml)) {
    if (!table.some((row) => /^product sku information/.test(labelOf(row[0])))) continue;
    // A table that opens with a title row starts a new product; one that opens straight into "Product SKU Information" (Poland) continues the last.
    const first = table[0]?.[0];
    if (!/^product sku information/.test(labelOf(first))) {
      product = { group: (first?.text ?? "").replace(/\s+/g, " ").trim(), hiddenSku: "", configurable: "", image: "", points: null, blocks: [], struck: struck(first) || /\bcancel+ed\b/i.test(first?.text ?? ""), unknown: [] };
      products.push(product);
      block = null;
    }
    if (!product) continue;
    for (const row of table) {
      const label = labelOf(row[0]);
      const value = (row[1]?.text ?? "").replace(/\s+/g, " ").trim();
      if (!label && !value) continue;
      if (/^product sku information/.test(label)) {
        const culture = languageOf(value);
        if (!culture) {
          product.unknown.push(value);
          block = null;
          continue;
        }
        block = { culture, label: value, unit: "", title: "", mobile: "", price: null, savings: null, percent: null, struck: false };
        product.blocks.push(block);
      } else if (/^hidden sku/.test(label)) product.hiddenSku = value;
      else if (/^configurable sku/.test(label)) product.configurable = value;
      else if (/^image/.test(label)) product.image = value;
      else if (/^points/.test(label)) product.points = numberOf(value);
      else if (block) {
        if (/^unit of measure/.test(label)) block.unit = value;
        else if (/^product name/.test(label)) {
          block.title = value;
          if (struck(row[1])) block.struck = true;
        } else if (/^mobile description/.test(label)) block.mobile = value;
        else if (/^pc pric/.test(label)) block.price = numberOf(value);
        // The forms spell this label "PC Savings" and "PC Saving"; a typo must not make the amount vanish.
        else if (/^pc sav/.test(label)) {
          // "3.14 (25%)": the amount is before the bracket; "n/a (25%)" has no amount, and the 25 must not stand in for one.
          block.savings = numberOf(value.replace(/\(.*?\)/g, ""));
          block.percent = percentOf(value);
        }
      }
    }
  }
  if (!products.length) throw new Error("No products were found. Each product should be a table with \"Product SKU Information\" blocks for UK, IE, NL, AT/DE, LT and PL.");

  return { promotion, requests: products.map((p) => buildRequest(p, promotion)) };
}

const issue = (severity: ParseIssue["severity"], field: string, message: string): ParseIssue => ({ severity, field, message });
const near = (a: number, b: number, tolerance: number) => Math.abs(a - b) <= tolerance;
const money = (n: number) => n.toFixed(2);

function buildRequest(product: Product, promotion: IncrementalPromotion): { request: IncrementalRequest; issues: ParseIssue[] } {
  const byCulture = new Map(product.blocks.map((b) => [b.culture, b]));
  const markets = (["UK", "EU", "PL"] as const).filter((m) => MARKET_CULTURES[m].some((c) => byCulture.has(c)));
  const titles: Partial<Record<IncrementalCulture, string>> = {};
  const units: Partial<Record<IncrementalCulture, string>> = {};
  for (const b of product.blocks) {
    titles[b.culture] = b.title;
    units[b.culture] = b.unit;
  }
  // One figure per market: the four EU languages share a price and savings, checked below.
  const marketBlock = (m: IncrementalMarket) => MARKET_CULTURES[m].map((c) => byCulture.get(c)).find((b) => b && (b.price !== null || b.savings !== null)) ?? MARKET_CULTURES[m].map((c) => byCulture.get(c)).find(Boolean);
  const savings: Partial<Record<IncrementalMarket, number | null>> = {};
  const prices: Partial<Record<IncrementalMarket, number | null>> = {};
  const titleSavings: Partial<Record<IncrementalMarket, number | null>> = {};
  for (const m of markets) {
    const b = marketBlock(m);
    savings[m] = b?.savings ?? null;
    prices[m] = b?.price ?? null;
    const amounts = titleAmounts(b?.title ?? "");
    titleSavings[m] = (b?.savings != null ? amounts.find((a) => near(a, b.savings!, 0.02)) : undefined) ?? amounts[0] ?? null;
  }
  // "2 x 1235", "70084" or "1x 3124 + 1x 499": the SKUs are the numbers that are not a quantity in front of an "x".
  const image = product.image.trim();
  const multipliers = [...image.matchAll(/\b(\d+)\s*x\s*(?=[A-Za-z]?\d)/gi)].map((m) => Number(m[1]));
  const imageSkus = [...image.replace(/\b\d+\s*x\s*(?=[A-Za-z]?\d)/gi, "").matchAll(/[A-Za-z]?\d+/g)].map((m) => m[0]);
  const request: IncrementalRequest = {
    schemaVersion: 1,
    sku: (product.hiddenSku.match(/\d+/) ?? [""])[0],
    markets,
    titles,
    programming: {},
    savings,
    titleSavings,
    promotion,
    prices,
    points: product.points,
    units,
    productGroup: product.group,
    configurable: product.configurable,
    bom: "",
    quantity: multipliers.length ? multipliers.reduce((a, b) => a + b, 0) : null,
    accessories: [],
    imageSkus,
    disqualifyingSkus: [],
    cancelled: product.struck || product.blocks.some((b) => b.struck),
    hidden: true,
  };

  const issues: ParseIssue[] = [];
  if (!request.sku) issues.push(issue("error", "sku", product.hiddenSku ? `Hidden SKU "${product.hiddenSku}" is not a number.` : "No Hidden SKU number."));
  if (request.cancelled) {
    issues.push(issue("info", "cancelled", "Cancelled: struck through or marked cancelled in the request form. Nothing to build."));
    return { request, issues };
  }
  for (const label of product.unknown) issues.push(issue("warning", "language", `A block headed "${label}" is not a language this importer knows (UK, IE, NL, AT/DE, LT, PL), so it was skipped.`));
  if (!markets.length) issues.push(issue("error", "markets", "No language blocks were found for this product."));
  else {
    const missing = (["UK", "EU", "PL"] as const).filter((m) => !markets.includes(m));
    if (missing.length) issues.push(issue("info", "markets", `Not offered in ${missing.map((m) => MARKET_LABEL[m]).join(", ")}: the form has no block for ${missing.length === 1 ? "it" : "them"}.`));
  }
  // Every language of a market that is offered needs its own block and a title.
  for (const m of markets) {
    for (const c of MARKET_CULTURES[m]) {
      const b = byCulture.get(c);
      if (!b) issues.push(issue("error", `title.${c}`, `No ${LANGUAGE_LABEL[c]} block for this product.`));
      else if (!b.title) issues.push(issue("error", `title.${c}`, `No ${LANGUAGE_LABEL[c]} product name.`));
    }
  }
  for (const b of product.blocks) {
    const market = MARKET_OF[b.culture];
    const { symbol, name } = CURRENCY[market];
    // The savings should be what the percentage says, and the title should state the amount the savings column gives.
    if (b.price !== null && b.savings !== null && b.percent !== null) {
      const actual = (b.savings / (b.price + b.savings)) * 100;
      if (Math.abs(actual - b.percent) > 1) issues.push(issue("warning", `savings.${market}`, `${LANGUAGE_LABEL[b.culture]}: PC Savings says ${b.percent}% but ${money(b.savings)} on a price of ${money(b.price)} is ${actual.toFixed(1)}%.`));
    }
    if (b.price === null) issues.push(issue("warning", `savings.${market}`, `${LANGUAGE_LABEL[b.culture]}: no readable PC Price.`));
    if (b.savings === null) issues.push(issue("warning", `savings.${market}`, `${LANGUAGE_LABEL[b.culture]}: no readable PC Savings.`));
    if (!b.title) continue;
    const amounts = titleAmounts(b.title);
    if (!amounts.length) issues.push(issue("warning", `title.${b.culture}`, `${LANGUAGE_LABEL[b.culture]}: the title states no amount in ${name}.`));
    else if (b.savings !== null && !amounts.some((a) => near(a, b.savings!, 0.02))) issues.push(issue("warning", `title.${b.culture}`, `${LANGUAGE_LABEL[b.culture]}: the title says ${amounts.map((a) => `${symbol}${money(a)}`).join(" / ")} but PC Savings is ${money(b.savings)}.`));
    const wrong = (["£", "€", "zł"] as const).filter((s) => s !== symbol && b.title.includes(s));
    if (wrong.length) issues.push(issue("warning", `title.${b.culture}`, `${LANGUAGE_LABEL[b.culture]}: the title uses ${wrong.join(" and ")} but this market is in ${name}.`));
  }
  // The four EU languages share one price and one savings amount.
  const eu = MARKET_CULTURES.EU.map((c) => byCulture.get(c)).filter((b): b is Block => Boolean(b));
  const figures = (key: "price" | "savings") => eu.filter((b) => b[key] !== null).map((b) => b[key] as number);
  for (const [key, label] of [["price", "PC Price"], ["savings", "PC Savings"]] as const) {
    const values = figures(key);
    if (values.length > 1 && values.some((v) => !near(v, values[0], 0.01))) {
      issues.push(issue("warning", "savings.EU", `The EU languages do not agree on ${label}: ${eu.filter((b) => b[key] !== null).map((b) => `${b.culture} ${money(b[key] as number)}`).join(", ")}.`));
    }
  }
  const uk = byCulture.get("enGB");
  if (uk && uk.mobile && uk.title && uk.mobile !== uk.title) issues.push(issue("warning", "title.enGB", "The UK mobile description differs from the UK product name."));
  const { startDate, endDate } = promotion;
  if (!startDate) issues.push(issue("warning", "promotion.dates", "The form has no readable start date, so the sprint cannot be worked out."));
  else if (endDate && endDate < startDate) issues.push(issue("error", "promotion.dates", `The promotion ends (${endDate}) before it starts (${startDate}).`));
  return { request, issues };
}
