import DOMPurify from "isomorphic-dompurify";
import { z } from "zod";
import { AI_FORMAT_ID, AI_SCHEMA_ID, buildAiPrompt } from "./aiPrompt";
import { answerOf, canonicalStamp, parseFormDate, parseSavingsText, splitList } from "./fieldParsers";
import {
  ALL_CULTURES,
  MARKET_INFO,
  MARKET_ORDER,
  marketFromHeading,
  marketOfCulture,
  type Culture,
  type MarketCode,
  type MarketSavings,
  type ParseIssue,
  type SkuRequest,
  type SkuVariant,
} from "./skuModel";

/**
 * AI-assisted import: for requests too malformed for the template parsers, a person gives an AI assistant the document
 * and the prompt from `buildAiPrompt()`, and uploads the JSON it produces. This module owns that contract.
 *
 * The AI's output is untrusted input. It is read leniently (assistants wrap JSON in code fences, quote numbers, write
 * dates their own way), validated strictly (a structural mistake produces an error naming the exact field), HTML is
 * reduced to a few safe tags, and every request is marked as AI-extracted so a reviewer checks it against the original.
 */

export { AI_FORMAT_ID, AI_SCHEMA_ID, buildAiPrompt };

const text = z.union([z.string(), z.number(), z.null()]).optional();
const list = z.union([z.array(z.union([z.string(), z.number()])), z.string()]).nullish();

const unitSchema = z.object({ title: text, value: text }).passthrough();
const copySchema = z
  .object({
    cultures: z.array(z.string()).min(1, 'list at least one culture, e.g. ["enUS"]'),
    label: text,
    productName: text,
    shortDescription: text,
    longDescriptionHtml: text,
    unit: unitSchema.nullish(),
    miniTitle: text,
    optionName: text,
  })
  .passthrough();
const savingsSchema = z
  .object({
    market: z.string(),
    amount: z.union([z.number(), z.string(), z.null()]).optional(),
    reference: z.union([z.number(), z.string(), z.null()]).optional(),
    currency: text,
    text: text,
  })
  .passthrough();
const requestSchema = z
  .object({
    sku: text,
    title: text,
    onSaleDate: text,
    offSaleDate: text,
    savings: z.array(savingsSchema).nullish(),
    copy: z.array(copySchema).min(1, "give at least one copy block (the product name and descriptions)"),
    recommended: list,
    accessories: list,
    stamps: list,
    offSale: z.object({ kind: text, messages: z.record(z.string(), z.string()).nullish() }).passthrough().nullish(),
    categories: z.array(z.object({ group: z.string(), path: z.array(z.string()).nullish() })).nullish(),
    facets: z.array(z.object({ name: z.string(), values: z.array(z.string()).nullish() })).nullish(),
    images: z.object({ note: text, labelNote: text }).passthrough().nullish(),
    keywords: list,
    comments: list,
    unsure: z.array(z.object({ field: z.string(), reason: text })).nullish(),
  })
  .passthrough();
const fileSchema = z
  .object({
    schema: z.string().optional(),
    sourceDocument: text,
    requests: z.array(requestSchema).min(1, "include at least one request"),
  })
  .passthrough();

/** The keys of each object in the contract; the prompt is tested against these so it cannot drift from the schema. */
export const AI_CONTRACT_KEYS = {
  file: Object.keys(fileSchema.shape),
  request: Object.keys(requestSchema.shape),
  copy: Object.keys(copySchema.shape),
  savings: Object.keys(savingsSchema.shape),
};

// ---------------------------------------------------------------------------------------------------------------------
// Reading the AI's output
// ---------------------------------------------------------------------------------------------------------------------

/** The JSON object or array inside text that may be wrapped in a code fence or surrounded by chatter. */
export function extractJson(raw: string): unknown {
  let body = raw.replace(/^﻿/, "").trim();
  const fenced = body.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) body = fenced[1].trim();
  const start = body.search(/[{[]/);
  if (start < 0) throw new Error("No JSON was found in this file.");
  const open = body[start];
  const end = body.lastIndexOf(open === "{" ? "}" : "]");
  if (end <= start) throw new Error("The JSON in this file is cut off (it has no closing bracket). Ask the assistant to output the complete JSON.");
  const candidate = body.slice(start, end + 1);
  const attempts = [candidate, candidate.replace(/,\s*([}\]])/g, "$1")];
  let lastError = "";
  for (const attempt of attempts) {
    try {
      return JSON.parse(attempt);
    } catch (error) {
      lastError = (error as Error).message;
    }
  }
  throw new Error(`The JSON could not be read (${lastError}). Ask the assistant to fix the JSON and output it again.`);
}

/** True for text that looks like an AI import file (or an attempt at one), used by format detection. */
export function looksLikeJson(textContent: string): boolean {
  const t = textContent.replace(/^﻿/, "");
  // Saved chat replies usually have a sentence before the JSON, so a fenced block or the schema marker anywhere counts.
  return /^\s*[{[]/.test(t) || /```(?:json)?\s*[{[]/i.test(t) || t.includes(AI_SCHEMA_ID);
}

const CULTURE_BY_LOWER = new Map(ALL_CULTURES.map((c) => [c.toLowerCase(), c]));
const asString = (value: unknown) => (value === null || value === undefined ? "" : String(value).trim());
const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();
const asList = (value: unknown): string[] =>
  Array.isArray(value) ? value.map((v) => asString(v)).filter(Boolean) : splitList(asString(value));

const LANGUAGE: Record<string, string> = { en: "English", es: "Spanish", fr: "French", nl: "Dutch", de: "German", pl: "Polish", lt: "Lithuanian" };
const SAFE_TAGS = ["p", "br", "strong", "b", "em", "i", "u", "ul", "ol", "li", "hr"];

/** Long descriptions as simple HTML: plain text becomes paragraphs; anything outside a few safe tags is removed. */
export function cleanHtml(value: string): string {
  const v = value.trim();
  if (!v) return "";
  const withTags = /<\/?[a-z][^>]*>/i.test(v)
    ? v
    : v
        .split(/\n{2,}/)
        .map((p) => `<p>${p.trim().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>")}</p>`)
        .join("");
  return DOMPurify.sanitize(withTags, { ALLOWED_TAGS: SAFE_TAGS, ALLOWED_ATTR: [] }).trim();
}

function formatZodError(error: z.ZodError): string {
  const lines = error.issues.slice(0, 8).map((issue) => {
    const where = issue.path.length ? issue.path.map((p) => (typeof p === "number" ? `[${p}]` : `.${p}`)).join("").replace(/^\./, "") : "the file";
    return `${where}: ${issue.message}`;
  });
  return `This JSON does not match the import format:\n${lines.join("\n")}${error.issues.length > 8 ? `\n…and ${error.issues.length - 8} more` : ""}`;
}

function labelFor(cultures: Culture[]): string {
  const markets = MARKET_ORDER.filter((m) => cultures.some((c) => MARKET_INFO[m].cultures.includes(c))).map((m) => MARKET_INFO[m].label);
  return `${LANGUAGE[cultures[0].slice(0, 2)] ?? cultures[0]} (${markets.join(" · ")})`;
}

/** Read the AI's JSON into requests. Throws an Error naming exactly what is wrong when the file cannot be used at all. */
export function parseAiSkuJson(raw: string): { request: SkuRequest; issues: ParseIssue[] }[] {
  const data = extractJson(raw);
  const wrapped = Array.isArray(data) ? { requests: data } : data;
  const parsed = fileSchema.safeParse(wrapped);
  if (!parsed.success) throw new Error(formatZodError(parsed.error));
  const file = parsed.data;
  const sourceDocument = asString(file.sourceDocument);

  return file.requests.map((raw, index) => {
    const issues: ParseIssue[] = [];
    const add = (severity: ParseIssue["severity"], field: string, message: string) => issues.push({ severity, field, message });
    const known = new Set(Object.keys(requestSchema.shape));
    for (const key of Object.keys(raw)) if (!known.has(key)) add("info", "ai", `Ignored an unrecognised field "${key}".`);

    const skuText = asString(raw.sku);
    const sku = /^\d+$/.test(skuText) ? skuText : "";
    if (skuText && !sku) add("info", "sku", `SKU number is "${skuText}", not a number, so it has not been assigned yet.`);

    const on = parseFormDate(asString(raw.onSaleDate));
    const off = parseFormDate(asString(raw.offSaleDate));
    if (on.unreadable) add("warning", "onSaleDate", `The on-sale date "${asString(raw.onSaleDate)}" could not be read as a date.`);
    if (off.unreadable) add("warning", "offSaleDate", `The off-sale date "${asString(raw.offSaleDate)}" could not be read as a date.`);
    if (!on.date && !on.unreadable) add("warning", "onSaleDate", "The on-sale date is missing.");

    // Copy blocks.
    const variants: SkuVariant[] = [];
    for (const block of raw.copy) {
      const cultures: Culture[] = [];
      for (const c of block.cultures) {
        const culture = CULTURE_BY_LOWER.get(c.replace(/[\s_-]/g, "").toLowerCase());
        if (culture) {
          if (!cultures.includes(culture)) cultures.push(culture);
        } else add("error", "copy", `"${c}" is not a known culture. Use one of ${ALL_CULTURES.join(", ")}.`);
      }
      if (!cultures.length) continue;
      const unit = block.unit ? { title: answerOf(asString(block.unit.title)), value: answerOf(asString(block.unit.value)) } : null;
      variants.push({
        id: cultures[0],
        label: asString(block.label) || labelFor(cultures),
        cultures,
        productName: oneLine(answerOf(asString(block.productName))),
        shortDescription: oneLine(answerOf(asString(block.shortDescription))),
        longDescriptionHtml: cleanHtml(answerOf(asString(block.longDescriptionHtml))),
        unit,
        miniTitle: asString(block.miniTitle) || undefined,
        optionName: asString(block.optionName) || undefined,
      });
    }
    if (!variants.length) throw new Error(`requests[${index}].copy: none of the copy blocks has a usable culture. Use cultures such as enUS, enCA, esMX.`);
    // The same culture twice would collide in the review screen; keep the first.
    const seen = new Set<string>();
    for (const v of variants.splice(0)) {
      if (seen.has(v.id)) add("warning", "copy", `More than one copy block uses ${v.id}; only the first is kept.`);
      else {
        seen.add(v.id);
        variants.push(v);
      }
    }

    // Savings.
    const savings: MarketSavings[] = [];
    for (const s of raw.savings ?? []) {
      const market = (MARKET_ORDER as string[]).includes(s.market.toUpperCase()) ? (s.market.toUpperCase() as MarketCode) : marketFromHeading(s.market);
      if (!market) {
        add("error", "savings", `"${s.market}" is not a known market. Use one of ${MARKET_ORDER.join(", ")}.`);
        continue;
      }
      const fromAmount = typeof s.amount === "number" ? { amount: s.amount, text: undefined as string | undefined, empty: false } : parseSavingsText(asString(s.amount));
      const fromText = fromAmount.amount === null && !fromAmount.empty ? fromAmount : fromAmount.empty && s.text ? parseSavingsText(asString(s.text)) : fromAmount;
      const reference = typeof s.reference === "number" ? s.reference : parseSavingsText(asString(s.reference)).amount;
      const wording = asString(s.text) || fromText.text;
      if (fromText.amount === null && !wording) continue;
      savings.push({
        market,
        currency: asString(s.currency).toUpperCase() || MARKET_INFO[market].currency,
        amount: fromText.amount,
        reference: reference ?? undefined,
        text: wording && wording !== String(fromText.amount) ? wording : undefined,
      });
    }

    const markets = MARKET_ORDER.filter((m) => savings.some((s) => s.market === m) || variants.some((v) => v.cultures.some((c) => marketOfCulture(c) === m)));

    const recommendedTokens = asList(raw.recommended);
    const recommended = recommendedTokens.filter((t) => /^\d+$/.test(t));
    const badTokens = recommendedTokens.filter((t) => !/^\d+$/.test(t));
    if (badTokens.length) add("warning", "recommended", `Recommended products has non-numeric entries: ${badTokens.slice(0, 5).join(", ")}.`);

    const standard = asString(raw.offSale?.kind);
    const offSale = standard ? { kind: standard, messages: (raw.offSale?.messages ?? {}) as Record<string, string> } : null;

    // What the assistant itself was unsure about goes to the top of the reviewer's list.
    for (const u of raw.unsure ?? []) add("warning", `ai.${u.field}`, `The AI was unsure about ${u.field}: ${asString(u.reason).replace(/[.\s]+$/, "") || "no reason given"}.`);
    add("info", "ai", `Extracted by an AI assistant${sourceDocument ? ` from "${sourceDocument}"` : ""}. Check it against the original document.`);

    const request: SkuRequest = {
      schemaVersion: 1,
      format: AI_FORMAT_ID,
      sku,
      title: oneLine(answerOf(asString(raw.title))) || variants[0].productName,
      launchDate: on.date,
      offSaleDate: off.date,
      markets,
      savings,
      variants,
      categories: (raw.categories ?? []).map((c) => ({ group: c.group, path: c.path ?? [] })),
      categoriesRaw: "",
      facets: (raw.facets ?? []).map((f) => ({ name: f.name, values: f.values ?? [] })),
      recommended,
      accessories: asList(raw.accessories),
      stamps: asList(raw.stamps).map(canonicalStamp).filter(Boolean),
      assetUpdates: [],
      images: { note: asString(raw.images?.note), labelNote: asString(raw.images?.labelNote) || undefined },
      keywords: asList(raw.keywords),
      offSale,
      comments: asList(raw.comments),
      highlights: {},
      aiExtracted: { sourceDocument },
    };
    return { request, issues };
  });
}
