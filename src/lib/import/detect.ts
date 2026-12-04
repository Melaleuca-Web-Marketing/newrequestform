import JSZip from "jszip";
import ExcelJS from "exceljs";
import { readDocxStructure, type DocxStructure } from "./docx";
import { AI_SCHEMA_ID, extractJson, looksLikeJson } from "./aiImport";
import { marketFromHeading } from "./skuModel";
import { loadWorkbook } from "./loadWorkbook";

export { readDocxStructure };
export type { DocxStructure };

/**
 * Structure-based format detection. Requests arrive as Excel workbooks and Word documents in several
 * templates; each known template has a fingerprint (labels and layout it always has). A file is scored against
 * every fingerprint and the best match above a threshold wins. Nothing here depends on the file name, the
 * market, or the language, so the same template is recognised for US, Canada, Mexico or the EU.
 */

export type FormatId = "EU_SKU_XLSX" | "INCREMENTAL_US_CA_XLSX" | "INCREMENTAL_MX_XLSX" | "INCREMENTAL_EU_DOCX" | "EU_VIP_XLSX" | "COUPON_US_CA_XLSX" | "COUPON_MX_XLSX" | "SKU_WORD_PARAGRAPHS" | "SKU_WORD_TABLE" | "SKU_JSON" | "TRANSLATION_WORD" | "UNKNOWN";
export const FORMAT_LABEL: Record<FormatId, string> = {
  EU_SKU_XLSX: "EU SKU Request Form (Excel)",
  INCREMENTAL_US_CA_XLSX: "US/CA Incrementals programming request (Excel)",
  INCREMENTAL_MX_XLSX: "MX Incrementals programming request (Excel)",
  INCREMENTAL_EU_DOCX: "EU Incrementals promotion request (Word)",
  EU_VIP_XLSX: "EU VIP SKU Request Form (Excel)",
  COUPON_US_CA_XLSX: "US/CA Coupon programming request (Excel)",
  COUPON_MX_XLSX: "MX Coupon request form (Excel)",
  SKU_WORD_PARAGRAPHS: "SKU Request Form (Word, paragraph style)",
  SKU_WORD_TABLE: "SKU Request Form (Word table)",
  SKU_JSON: "AI-extracted SKU request (JSON)",
  TRANSLATION_WORD: "translation hand-off",
  UNKNOWN: "unknown format",
};
/** Formats recognised by scoring labels and layout; JSON import files are recognised by their own marker instead. */
type StructuralFormat = Exclude<FormatId, "UNKNOWN" | "SKU_JSON">;
export type ContainerKind = "xlsx" | "docx" | "json" | "legacy-office" | "unknown";

export interface Detection {
  container: ContainerKind;
  format: FormatId;
  /** 0..1: share of the winning fingerprint's weighted signals that were found. */
  confidence: number;
  /** True when the best match is not clearly ahead of the runner-up, so a person should confirm it. */
  ambiguous: boolean;
  /** Signals that matched, for showing why a format was chosen. */
  evidence: string[];
  /** Markets named by the document's structure (table column headings). Other templates leave this empty; their parser reads markets from the content. */
  markets: string[];
  alternatives: { format: FormatId; confidence: number }[];
  /** Why nothing matched, when format is UNKNOWN. */
  reason?: string;
}

export const MIN_CONFIDENCE = 0.6;
const MIN_MARGIN = 0.2;

export interface XlsxStructure {
  sheetNames: string[];
  /** Column A text of the first sheet. */
  labels: string[];
  /** Header-like cells (columns C onwards) on the first sheet's first rows. */
  headerCells: string[];
  /** Column B text of the first sheet: the language each row is for in the Incrementals workbooks. Optional so older callers still work. */
  columnB?: string[];
  /** Column C text: the language each row is for in the Coupon workbooks. */
  columnC?: string[];
}

type Signal = { label: string; weight: number; test: () => boolean };

const norm = (value: string) => value.toLowerCase().replace(/\s+/g, " ").trim();
const startsWithAny = (values: string[], pattern: RegExp) => values.some((v) => pattern.test(v));

/** The heading row of a market-column table (first column blank, then one heading per market). */
function tableMarkets(table: string[][] | undefined): string[] {
  return (table?.[0] ?? []).slice(1).flatMap((cell) => marketFromHeading(cell) ?? []);
}

function firstColumn(table: string[][] | undefined) {
  return (table ?? []).map((row) => norm(row[0] ?? ""));
}

function fingerprints(docx: DocxStructure | null, xlsx: XlsxStructure | null): Record<StructuralFormat, Signal[]> {
  const paragraphs = docx?.paragraphs ?? [];
  // Some templates put headings in table cells, so text signals look at both.
  const anyText = [...paragraphs, ...(docx?.tables.flat(2) ?? [])];
  const table = docx?.tables[0];
  const column = firstColumn(table);
  const labels = (xlsx?.labels ?? []).map(norm);
  const has = (values: string[], re: RegExp) => values.some((v) => re.test(v));
  const vipTitle = Boolean(labels[0] && /^eu sku request form.*\bvip\b/.test(labels[0]));
  const vipStamp = Boolean(xlsx?.headerCells.some((c) => /^vip$/i.test(c.trim())));
  const vipCategory = Boolean(xlsx?.headerCells.some((c) => /vip special/i.test(c)));
  // A regular EU SKU can have "VIP" in its name, so a VIP special needs the title, or the stamp together with the category.
  const isVip = vipTitle || (vipStamp && vipCategory);
  const euSignals: Signal[] = [
      { label: 'sheet "SKU Request Form"', weight: 1, test: () => Boolean(xlsx?.sheetNames.some((n) => /^sku request form$/i.test(n))) },
      { label: 'label "SKU number"', weight: 2, test: () => has(labels, /^sku number\b/) },
      { label: 'label "Product Name"', weight: 1, test: () => has(labels, /^product name\b/) },
      { label: 'label "Recommended Products"', weight: 1, test: () => has(labels, /^recommended products/) },
      { label: 'label "Unit of Measure"', weight: 1, test: () => has(labels, /^unit of measure/) },
      { label: 'label "Item Off-Sale Title"', weight: 2, test: () => has(labels, /^item off-sale title/) },
      { label: "language heading row (GB/NL/DE...)", weight: 2, test: () => Boolean(xlsx?.headerCells.some((c) => /^(gb|nl|de|pl|lt)/i.test(c.trim()))) },
      { label: 'sheet "Reference"', weight: 1, test: () => Boolean(xlsx?.sheetNames.includes("Reference")) },
  ];
  return {
    // The one-SKU-per-workbook form used by the EU team. A VIP special is the same workbook, so a regular form also has to not be one.
    EU_SKU_XLSX: [
      { label: "not a VIP special", weight: 4, test: () => !isVip },
      ...euSignals,
    ],
    // An EU "VIP Special" pack: the EU form with the VIP stamp and the VIP Specials category, and no descriptions.
    EU_VIP_XLSX: [
      ...euSignals,
      { label: 'title says "VIP"', weight: 3, test: () => vipTitle },
      { label: 'stamp "VIP"', weight: 2, test: () => vipStamp },
      { label: 'category "VIP Specials"', weight: 2, test: () => vipCategory },
    ],
    // The US/Canada "Coupon Programming Request": blocks of a SKU, a 6-character coupon code, dates and a redemption limit down
    // column A, with a row per language and Product Title / Price / Points / Savings columns.
    COUPON_US_CA_XLSX: [
      { label: 'label "6 Character Coupon Code"', weight: 4, test: () => has(labels, /^6 character coupon code/) },
      { label: 'label "Max Quantity Redemption"', weight: 2, test: () => has(labels, /^max(imum)? quantity redemption/) },
      { label: 'label "Coupon Programming Request"', weight: 2, test: () => has(labels, /coupon programming request/) },
      { label: 'label "Start Date" and "End Date"', weight: 1, test: () => has(labels, /^start date/) && has(labels, /^end date/) },
      { label: 'header "Product Title"', weight: 1, test: () => Boolean(xlsx?.headerCells.some((c) => /^product title$/i.test(c.trim()))) },
      { label: 'header "Savings"', weight: 1, test: () => Boolean(xlsx?.headerCells.some((c) => /^savings$/i.test(c.trim()))) },
      { label: 'header "Compass Admin Programming"', weight: 1, test: () => Boolean(xlsx?.headerCells.some((c) => /^compass admin programming$/i.test(c.trim()))) },
      { label: "a Coupons sheet", weight: 1, test: () => Boolean(xlsx?.sheetNames.some((n) => /coupon/i.test(n))) },
      { label: "US/Canada language rows in column C", weight: 4, test: () => Boolean(xlsx?.columnC?.some((c) => /^(us|canada|canadian) (english|spanish|french)$/i.test(c.trim()))) },
    ],
    // The Mexico coupon form: the same blocks, labelled "Coupon SKU:", with an "MX English" (source) and an "MX Spanish" row.
    COUPON_MX_XLSX: [
      { label: 'label "6 Character Coupon Code"', weight: 4, test: () => has(labels, /^6 character coupon code/) },
      { label: 'label "Max Quantity Redemption"', weight: 2, test: () => has(labels, /^max(imum)? quantity redemption/) },
      { label: 'label "Coupon Programming Request"', weight: 2, test: () => has(labels, /coupon programming request/) },
      { label: 'label "Start Date" and "End Date"', weight: 1, test: () => has(labels, /^start date/) && has(labels, /^end date/) },
      { label: 'header "Product Title"', weight: 1, test: () => Boolean(xlsx?.headerCells.some((c) => /^product title$/i.test(c.trim()))) },
      { label: 'header "Savings"', weight: 1, test: () => Boolean(xlsx?.headerCells.some((c) => /^savings$/i.test(c.trim()))) },
      { label: 'header "Compass Admin Programming"', weight: 1, test: () => Boolean(xlsx?.headerCells.some((c) => /^compass admin programming$/i.test(c.trim()))) },
      { label: 'label "Coupon SKU"', weight: 1, test: () => has(labels, /^coupon sku/) },
      { label: '"MX Spanish" rows in column C', weight: 4, test: () => Boolean(xlsx?.columnC?.some((c) => /^mx spanish$/i.test(c.trim()))) },
    ],
    // The US/Canada Incrementals programming request: repeated "SKU:" header rows over Product Title / PC Savings / Compass Admin
    // Programming columns, then four rows per SKU (enUS, esUS, enCA, frCA).
    INCREMENTAL_US_CA_XLSX: [
      { label: 'header "Product Title"', weight: 2, test: () => Boolean(xlsx?.headerCells.some((c) => /^product title$/i.test(c.trim()))) },
      { label: 'header "PC Savings"', weight: 2, test: () => Boolean(xlsx?.headerCells.some((c) => /^pc savings$/i.test(c.trim()))) },
      { label: 'header "Compass Admin Programming"', weight: 2, test: () => Boolean(xlsx?.headerCells.some((c) => /^compass admin programming$/i.test(c.trim()))) },
      { label: 'header "Configurable/FSKU(S)"', weight: 1, test: () => Boolean(xlsx?.headerCells.some((c) => /^configurable\/fsku/i.test(c.trim()))) },
      { label: 'header "Disqualifying SKU(s)"', weight: 1, test: () => Boolean(xlsx?.headerCells.some((c) => /^disqualifying sku/i.test(c.trim()))) },
      { label: 'column A "SKU:" rows', weight: 1, test: () => has(labels, /sku\s*:\s*$/) },
      { label: "culture codes (enUS, esUS, enCA, frCA) in column B", weight: 4, test: () => Boolean(xlsx?.columnB?.some((c) => /^(enus|esus|enca|frca)$/i.test(c.trim()))) },
    ],
    // The Mexico Incrementals request has the same columns but two rows per SKU: "US English" (the source text) and "MX Spanish".
    INCREMENTAL_MX_XLSX: [
      { label: 'header "Product Title"', weight: 2, test: () => Boolean(xlsx?.headerCells.some((c) => /^product title$/i.test(c.trim()))) },
      { label: 'header "PC Savings"', weight: 2, test: () => Boolean(xlsx?.headerCells.some((c) => /^pc savings$/i.test(c.trim()))) },
      { label: 'header "Compass Admin Programming"', weight: 2, test: () => Boolean(xlsx?.headerCells.some((c) => /^compass admin programming$/i.test(c.trim()))) },
      { label: 'header "Configurable/FSKU(S)"', weight: 1, test: () => Boolean(xlsx?.headerCells.some((c) => /^configurable\/fsku/i.test(c.trim()))) },
      { label: 'header "Disqualifying SKU(s)"', weight: 1, test: () => Boolean(xlsx?.headerCells.some((c) => /^disqualifying sku/i.test(c.trim()))) },
      { label: 'column A "SKU:" rows', weight: 1, test: () => has(labels, /sku\s*:\s*$/) },
      { label: '"MX Spanish" rows in column B', weight: 4, test: () => Boolean(xlsx?.columnB?.some((c) => /^mx spanish$/i.test(c.trim()))) },
      { label: "a Mexico sheet name", weight: 1, test: () => Boolean(xlsx?.sheetNames.some((n) => /\bmx\b|mexico/i.test(n))) },
    ],
    // The Europe "Programming Request - Product Promotion" form: promotion details in paragraphs, then one table per product
    // with a "Product SKU Information" block per language and the SKU in a "Hidden SKU" row.
    INCREMENTAL_EU_DOCX: [
      { label: 'heading "Programming Request - Product Promotion"', weight: 3, test: () => paragraphs.some((p) => /^programming request\b.*product promotion/i.test(p)) },
      { label: 'label "Promotion Name:"', weight: 1, test: () => startsWithAny(paragraphs, /^promotion name\s*:/i) },
      { label: 'label "Promotion Type:"', weight: 1, test: () => startsWithAny(paragraphs, /^promotion type\s*:/i) },
      { label: 'label "Location of Promotion:"', weight: 1, test: () => startsWithAny(paragraphs, /^location of promotion\s*:/i) },
      { label: 'table row "Hidden SKU"', weight: 3, test: () => Boolean(docx?.tables.some((t) => t.some((r) => /^hidden sku/i.test(r[0] ?? "")))) },
      { label: 'table rows "Product SKU Information"', weight: 2, test: () => Boolean(docx?.tables.some((t) => t.some((r) => /^product sku information/i.test(r[0] ?? "")))) },
      { label: 'table row "PC Savings"', weight: 1, test: () => Boolean(docx?.tables.some((t) => t.some((r) => /^pc savings/i.test(r[0] ?? "")))) },
    ],
    // The original US/Canada Word form: labelled paragraphs ("Product Name:", "SKU Number:", ...).
    SKU_WORD_PARAGRAPHS: [
      { label: 'heading "SKU Request Form"', weight: 3, test: () => paragraphs.some((p) => /^sku request form$/i.test(p)) },
      { label: 'label "Product Name:"', weight: 2, test: () => startsWithAny(paragraphs, /^product name\s*:/i) },
      { label: 'label "SKU Number:"', weight: 2, test: () => startsWithAny(paragraphs, /^sku number\s*:/i) },
      { label: 'label "On sale date:"', weight: 1, test: () => startsWithAny(paragraphs, /^on sale date\s*:/i) },
      { label: 'label "Short Description:"', weight: 1, test: () => startsWithAny(paragraphs, /^short description\s*:/i) },
      { label: 'label "Long Description:"', weight: 1, test: () => startsWithAny(paragraphs, /^long description\s*:/i) },
      { label: 'label "Savings Call Out"', weight: 1, test: () => startsWithAny(paragraphs, /^savings call out/i) },
      { label: "no market-column table", weight: 1, test: () => tableMarkets(table).length === 0 },
    ],
    // The newer Word form: one table, labels down the first column, one column per market.
    SKU_WORD_TABLE: [
      { label: "table with market columns", weight: 3, test: () => tableMarkets(table).length > 0 },
      { label: 'row "SKU Number"', weight: 2, test: () => has(column, /^sku number/) },
      { label: 'row "Product Name"', weight: 2, test: () => has(column, /^product name/) },
      { label: 'row "On Sale Date"', weight: 1, test: () => has(column, /^on sale date/) },
      { label: 'row "Recommended Products"', weight: 1, test: () => has(column, /^recommended products/) },
      { label: 'row "Unit of Measure"', weight: 1, test: () => has(column, /^unit of measure/) },
      { label: 'rows "Short"/"Long Description"', weight: 1, test: () => has(column, /^short description/) && has(column, /^long description/) },
    ],
    // A translation hand-off (English text and translated text), not a request.
    TRANSLATION_WORD: [
      { label: 'heading "Translations"', weight: 2, test: () => anyText.some((p) => /^translations$/i.test(p)) },
      { label: '"English Text"', weight: 2, test: () => anyText.some((p) => /^english text$/i.test(p)) },
      { label: '"Translated Text"', weight: 2, test: () => anyText.some((p) => /^translated text$/i.test(p)) },
      { label: '"Project Name"', weight: 1, test: () => startsWithAny(anyText, /^project name\s*:/i) },
    ],
  };
}

function score(docx: DocxStructure | null, xlsx: XlsxStructure | null) {
  const all = fingerprints(docx, xlsx);
  return (Object.keys(all) as StructuralFormat[]).map((format) => {
    const signals = all[format];
    const matched = signals.filter((s) => s.test());
    const total = signals.reduce((sum, s) => sum + s.weight, 0);
    return { format, confidence: matched.reduce((sum, s) => sum + s.weight, 0) / total, evidence: matched.map((s) => s.label) };
  }).sort((a, b) => b.confidence - a.confidence);
}

function decide(container: ContainerKind, scored: ReturnType<typeof score>, markets: string[]): Detection {
  const [best, next] = scored;
  const alternatives = scored.slice(1).filter((s) => s.confidence > 0).map(({ format, confidence }) => ({ format, confidence }));
  if (!best || best.confidence < MIN_CONFIDENCE) {
    return { container, format: "UNKNOWN", confidence: best?.confidence ?? 0, ambiguous: false, evidence: [], markets: [], alternatives: scored.filter((s) => s.confidence > 0).map(({ format, confidence }) => ({ format, confidence })), reason: "This does not match a known request template." };
  }
  return { container, format: best.format, confidence: best.confidence, ambiguous: Boolean(next && best.confidence - next.confidence < MIN_MARGIN), evidence: best.evidence, markets, alternatives };
}

export function detectFromStructure(input: { docx?: DocxStructure; xlsx?: XlsxStructure }): Detection {
  const docx = input.docx ?? null;
  const xlsx = input.xlsx ?? null;
  const container: ContainerKind = docx ? "docx" : xlsx ? "xlsx" : "unknown";
  const scored = score(docx, xlsx);
  const detection = decide(container, scored, []);
  if (detection.format === "SKU_WORD_TABLE") detection.markets = tableMarkets(docx?.tables[0]);
  return detection;
}

/**
 * JSON text goes to the AI import profile. Its marker ("schema": "sku-request/1") gives full confidence; JSON without it,
 * or JSON that does not parse, is still routed there so the person gets a precise error instead of "unknown format".
 */
function detectJson(text: string): Detection {
  const evidence = ["JSON text"];
  let confidence = 0.6;
  try {
    const data = extractJson(text) as { schema?: unknown; requests?: unknown } | unknown[];
    const object = Array.isArray(data) ? { requests: data, schema: undefined } : data;
    if (object.schema === AI_SCHEMA_ID) {
      evidence.push(`"schema": "${AI_SCHEMA_ID}"`);
      confidence = 1;
    }
    if (Array.isArray(object.requests)) evidence.push('"requests" list');
  } catch {
    evidence.push("could not be read as JSON");
  }
  return { container: "json", format: "SKU_JSON", confidence, ambiguous: false, evidence, markets: [], alternatives: [] };
}

/** Identify a file's container from its bytes, then score it against every known template. */
export async function detectFormat(data: Buffer | ArrayBuffer): Promise<Detection> {
  const bytes = Buffer.from(data as ArrayBuffer);
  if (bytes.length >= 4 && bytes.readUInt32BE(0) === 0xd0cf11e0) {
    return { container: "legacy-office", format: "UNKNOWN", confidence: 0, ambiguous: false, evidence: [], markets: [], alternatives: [], reason: "Old .doc/.xls files are not supported. Save as .docx or .xlsx." };
  }
  // Word and Excel files are zip archives ("PK"); anything else that looks like JSON is an AI import file.
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4b)) {
    const asText = bytes.toString("utf8");
    if (looksLikeJson(asText)) return detectJson(asText);
  }
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(bytes);
  } catch {
    return { container: "unknown", format: "UNKNOWN", confidence: 0, ambiguous: false, evidence: [], markets: [], alternatives: [], reason: "This is not a readable Word or Excel file." };
  }
  const document = zip.file("word/document.xml");
  if (document) return detectFromStructure({ docx: readDocxStructure(await document.async("string")) });
  if (zip.file("xl/workbook.xml")) {
    const workbook = await loadWorkbook(bytes);
    const sheet = workbook.worksheets[0];
    const text = (cell: ExcelJS.Cell) => {
      const v = cell.value as unknown;
      if (v == null) return "";
      if (typeof v === "object") {
        const o = v as { richText?: { text: string }[]; text?: string; result?: unknown };
        if (o.richText) return o.richText.map((r) => r.text).join("");
        if (typeof o.text === "string") return o.text;
        if (o.result != null) return String(o.result);
        return "";
      }
      return String(v);
    };
    const labels: string[] = [];
    const headerCells: string[] = [];
    const columnB: string[] = [];
    const columnC: string[] = [];
    sheet?.eachRow((row, n) => {
      if (n > 120) return;
      labels.push(text(row.getCell(1)).trim());
      columnB.push(text(row.getCell(2)).trim());
      columnC.push(text(row.getCell(3)).trim());
      if (n <= 40) row.eachCell({ includeEmpty: false }, (cell, col) => { if (col >= 3) headerCells.push(text(cell).trim()); });
    });
    return detectFromStructure({ xlsx: { sheetNames: workbook.worksheets.map((s) => s.name), labels, headerCells, columnB, columnC } });
  }
  return { container: "unknown", format: "UNKNOWN", confidence: 0, ambiguous: false, evidence: [], markets: [], alternatives: [], reason: "This is a zip archive, not a Word or Excel file." };
}
