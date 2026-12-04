import type { Workbook, Worksheet, Cell, CellValue } from "exceljs";
import { MARKET_INFO, type CategoryGroup, type Facet, type IssueSeverity, type MarketCode, type ParseIssue } from "./skuModel";

export type { CategoryGroup, Facet, IssueSeverity, ParseIssue };

/**
 * Parser for the "EU SKU Request Form" workbook (one SKU per file).
 *
 * The sheet is a vertical form: labels in column A, values from column C, and one
 * column per language where the content is translated. Row numbers shift between
 * files (optional Category / Mini Title / extra Facet / Comment rows), so everything
 * is located by label rather than by position.
 */

export type EuLocale = "en" | "nlNL" | "deDE" | "plPL" | "ltLT";
export const EU_LOCALES: EuLocale[] = ["en", "nlNL", "deDE", "plPL", "ltLT"];

/** The stamp rows also hold image/asset update markers, which are not stamps. */
const ASSET_UPDATE = /^(image hero|more info pdf|label|new updated)$/i;

export type PerLocale<T> = Partial<Record<EuLocale, T>>;

/** The EU form quotes savings per market: UK in GBP, IE/NL/DE/LT in EUR, PL in PLN. */
export type EuMarket = Extract<MarketCode, "UK" | "EU" | "PL">;
export const EU_MARKETS: EuMarket[] = ["UK", "EU", "PL"];
export type EuMarketSavings = Partial<Record<EuMarket, { preferred?: number; direct?: number }>>;

export interface SavingAmount {
  tier: "PREFERRED" | "DIRECT";
  currency: string;
  amount: number;
}
export interface EuOffSale {
  kind: string;
  titles: Record<string, string>;
}

export interface EuSkuRequest {
  sku: string;
  title: string;
  /** Header text exactly as written, e.g. "Launch: November 23, 2026". */
  launchText: string;
  /** ISO date (yyyy-mm-dd) or null when it could not be read. */
  launchDate: string | null;
  imageNote: string;
  categories: CategoryGroup[];
  /** Category text we could not split into groups (kept so nothing is silently dropped). */
  categoriesRaw: string;
  facets: Facet[];
  recommended: string[];
  comments: string[];
  savings: SavingAmount[];
  /** Savings grouped by market (preferred-customer amount is what the storefront shows). */
  savingsByMarket: EuMarketSavings;
  /** Markets this request covers, derived from which currencies it quotes. */
  markets: EuMarket[];
  /**
   * Fill colour of cells that were highlighted, keyed by field (e.g. "savings", "productName.nlNL").
   * Requesters seem to use colour to mark updated content, but the meaning of each colour is not
   * confirmed, so this is recorded without interpretation.
   */
  highlights: Record<string, string>;
  hidden: boolean;
  locales: EuLocale[];
  /** Raw column header for the English column, e.g. "GBEN - IE". */
  englishHeader: string;
  unitOfMeasure: PerLocale<{ title: string; value: string }>;
  productName: PerLocale<string>;
  miniTitle: PerLocale<string>;
  optionName: PerLocale<string>;
  /** Plain-text detail description with the leading product name removed. */
  detailDescription: PerLocale<string>;
  /** Long description as simple HTML (p / strong / ul / li only). */
  longDescriptionHtml: PerLocale<string>;
  offSale: EuOffSale | null;
  /** Stamps to show on the product (e.g. Black Week, New, Limited Shelf Life). */
  stamps: string[];
  /** Image/asset update markers from the stamp rows (e.g. "Image hero"); these are not stamps. */
  assetUpdates: string[];
  referenceStamps: string[];
  issues: ParseIssue[];
}

const LOCALE_BY_HEADER: [RegExp, EuLocale][] = [
  [/^(gb|en|uk)/i, "en"],
  [/^nl/i, "nlNL"],
  [/^de/i, "deDE"],
  [/^pl/i, "plPL"],
  [/^lt/i, "ltLT"],
];

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

type Rich = { text: string; bold: boolean; runs: { text: string; bold: boolean }[] };

function cellRich(cell: Cell): Rich {
  const value = cell.value as CellValue;
  const wholeBold = Boolean(cell.font?.bold);
  if (value == null) return { text: "", bold: false, runs: [] };
  if (typeof value === "object" && !(value instanceof Date) && "richText" in value && Array.isArray(value.richText)) {
    const runs = value.richText.map((r) => ({ text: r.text, bold: Boolean(r.font?.bold) || wholeBold }));
    return { text: runs.map((r) => r.text).join(""), bold: runs.length > 0 && runs.every((r) => r.bold || !r.text.trim()), runs };
  }
  let text = "";
  if (value instanceof Date) text = value.toISOString().slice(0, 10);
  else if (typeof value === "object") {
    if ("text" in value && typeof value.text === "string") text = value.text;
    else if ("result" in value && value.result != null) text = String(value.result);
  } else text = String(value);
  return { text, bold: wholeBold, runs: [{ text, bold: wholeBold }] };
}

function fillOf(cell: Cell): string | null {
  const fill = cell.fill as { type?: string; fgColor?: { argb?: string; theme?: number } } | undefined;
  if (!fill || fill.type !== "pattern" || !fill.fgColor) return null;
  const color = fill.fgColor.argb ?? (fill.fgColor.theme !== undefined ? `theme${fill.fgColor.theme}` : null);
  // theme0 is the workbook's white, not a highlight.
  return color && !["FFFFFFFF", "00000000", "theme0"].includes(color) ? color : null;
}

const cellText = (cell: Cell) => cellRich(cell).text.replace(/ /g, " ").trim();
const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();
const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function findRows(ws: Worksheet, label: RegExp): number[] {
  const rows: number[] = [];
  ws.eachRow((row, n) => {
    if (label.test(oneLine(cellText(row.getCell(1))))) rows.push(n);
  });
  return rows;
}

/** Locale columns, keyed by column number (header row is the first row with "GB..." beyond column B). */
function findLocaleColumns(ws: Worksheet): { row: number; columns: { col: number; locale: EuLocale; header: string }[] } | null {
  let found: ReturnType<typeof findLocaleColumns> = null;
  ws.eachRow((row, n) => {
    if (found) return;
    const columns: { col: number; locale: EuLocale; header: string }[] = [];
    row.eachCell({ includeEmpty: false }, (cell, col) => {
      if (col < 3) return;
      const header = oneLine(cellText(cell));
      const match = LOCALE_BY_HEADER.find(([re]) => re.test(header));
      if (match && header.length <= 20) columns.push({ col, locale: match[1], header });
    });
    if (columns.length && columns[0].locale === "en" && n < 40) found = { row: n, columns };
  });
  return found;
}

export function parseLaunch(text: string): { date: string | null; issue?: string } {
  const match = text.match(/([A-Za-z]{3,})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/);
  if (!match) return { date: null, issue: `Could not read a launch date from "${text}".` };
  const month = MONTHS.indexOf(match[1].slice(0, 3).toLowerCase());
  if (month < 0) return { date: null, issue: `Unrecognised month "${match[1]}" in launch date.` };
  const date = new Date(Date.UTC(Number(match[3]), month, Number(match[2])));
  const iso = date.toISOString().slice(0, 10);
  const spelled = match[1].toLowerCase();
  const full = new Date(Date.UTC(2000, month, 1)).toLocaleString("en-US", { month: "long", timeZone: "UTC" }).toLowerCase();
  return { date: iso, issue: spelled === full || spelled === full.slice(0, 3) ? undefined : `Launch month "${match[1]}" looks misspelled; read as ${full}.` };
}

export function parseSavings(text: string): SavingAmount[] {
  const out: SavingAmount[] = [];
  const parts = oneLine(text).split(/(?=Preferred Customer|Direct Customer)/i);
  for (const part of parts) {
    const tier = /^preferred/i.test(part) ? "PREFERRED" : /^direct/i.test(part) ? "DIRECT" : null;
    if (!tier) continue;
    for (const [, currency, amount] of part.matchAll(/\b([A-Z]{3})\s*([\d]+(?:[.,]\d+)?)/g)) {
      out.push({ tier, currency, amount: Number(amount.replace(",", ".")) });
    }
  }
  return out;
}

/** "Beauty:\n- All Products\n- Premium" style blocks, one group per heading. */
export function parseCategories(text: string): CategoryGroup[] {
  const groups: CategoryGroup[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("-")) {
      if (groups.length) groups[groups.length - 1].path.push(line.replace(/^-+\s*/, "").trim());
    } else groups.push({ group: line.replace(/:$/, "").trim(), path: [] });
  }
  return groups;
}

export function parseFacet(text: string): Facet | null {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return null;
  if (lines.length > 1 || lines[0].includes(":")) {
    const name = lines[0].replace(/:$/, "").trim();
    const values = lines.slice(1).map((l) => l.replace(/^-+\s*/, "").trim()).filter(Boolean);
    if (lines.length === 1) {
      const [n, ...rest] = lines[0].split(":");
      return { name: n.trim(), values: rest.join(":").split("-").map((v) => v.trim()).filter(Boolean) };
    }
    return { name, values };
  }
  // "Product Type - Accessories" (no colon / no line breaks)
  const [name, ...values] = lines[0].split(/\s+-\s+/);
  return { name: name.trim(), values: values.map((v) => v.trim()).filter(Boolean) };
}

export function parseOffSale(text: string): EuOffSale | null {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return null;
  const titles: Record<string, string> = {};
  let kind = "";
  for (const line of lines) {
    const m = line.match(/^([A-Z]{2}(?:\/[A-Z]{2})?):\s*(.+)$/);
    if (m) titles[m[1]] = m[2];
    else if (!kind) kind = line;
  }
  return { kind, titles };
}

function longDescriptionHtml(cells: Cell[]): string {
  const html: string[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) html.push(`<ul>${list.map((i) => `<li>${i}</li>`).join("")}</ul>`);
    list = [];
  };
  const renderRuns = (rich: Rich) =>
    rich.runs.map((r) => (r.bold && r.text.trim() ? `<strong>${escapeHtml(r.text)}</strong>` : escapeHtml(r.text))).join("");
  for (const cell of cells) {
    const rich = cellRich(cell);
    if (!rich.text.trim()) continue;
    const lines = rich.text.split(/\r?\n/).map((l) => l.trim());
    const bulleted = lines.filter(Boolean).every((l) => /^[•●▪\-*]\s*/.test(l));
    if (lines.filter(Boolean).length > 1 && bulleted) {
      flush();
      lines.filter(Boolean).forEach((l) => list.push(escapeHtml(l.replace(/^[•●▪\-*]\s*/, ""))));
      flush();
      continue;
    }
    if (/^[•●▪]\s*/.test(lines[0] ?? "") && lines.filter(Boolean).length === 1) {
      list.push(escapeHtml(lines[0].replace(/^[•●▪]\s*/, "")));
      continue;
    }
    flush();
    // A bold-only cell is a heading; otherwise keep the run formatting.
    const body = rich.bold ? `<strong>${escapeHtml(rich.text.trim()).replace(/\n/g, "<br>")}</strong>` : renderRuns(rich).trim().replace(/\r?\n/g, "<br>");
    html.push(`<p>${body}</p>`);
  }
  flush();
  return html.join("");
}

export interface EuParseOptions {
  /** A VIP form has no short or long description sections, so their absence is not a problem. */
  descriptionsOptional?: boolean;
}

export function parseEuSkuWorkbook(wb: Workbook, options: EuParseOptions = {}): EuSkuRequest {
  const issues: ParseIssue[] = [];
  const issue = (severity: IssueSeverity, field: string, message: string) => issues.push({ severity, field, message });

  const ws = wb.getWorksheet("SKU Request Form") ?? wb.worksheets[0];
  if (!ws) throw new Error("Workbook has no worksheets.");

  const cols = findLocaleColumns(ws);
  if (!cols) throw new Error('This does not look like an EU SKU Request Form (no language header row such as "GBEN | NL | DE").');
  const columns = cols.columns;
  const locales = columns.map((c) => c.locale);
  const englishHeader = columns[0].header;

  const rowOf = (label: RegExp) => findRows(ws, label)[0];
  const valueOf = (label: RegExp, col = 3) => {
    const row = rowOf(label);
    return row ? cellText(ws.getCell(row, col)) : "";
  };
  const perLocale = (label: RegExp, normalise = oneLine): PerLocale<string> => {
    const row = rowOf(label);
    const out: PerLocale<string> = {};
    if (!row) return out;
    for (const { col, locale } of columns) {
      const text = normalise(cellText(ws.getCell(row, col)));
      if (text) out[locale] = text;
    }
    return out;
  };

  const title = oneLine(cellText(ws.getCell(1, 1))).replace(/^EU SKU Request Form\s*/i, "");
  const launchRow = findRows(ws, /^Launch/i)[0];
  const launchText = launchRow ? oneLine(cellText(ws.getCell(launchRow, 1))) : "";
  const launch = launchText ? parseLaunch(launchText) : { date: null, issue: "No launch date found." };
  if (launch.issue) issue(launch.date ? "warning" : "error", "launch", launch.issue);

  const sku = oneLine(valueOf(/^SKU number/i));

  const categoriesRaw = valueOf(/^Category/i);
  const categories = categoriesRaw ? parseCategories(categoriesRaw) : [];

  const facets: Facet[] = [];
  for (const row of findRows(ws, /^Facets\/Refiners/i)) {
    const text = cellText(ws.getCell(row, 3));
    if (!text) continue;
    const facet = parseFacet(text);
    if (facet) facets.push(facet);
  }

  const recommendedText = valueOf(/^Recommended Products/i);
  const recommendedTokens = recommendedText.split(/[,\s;]+/).filter(Boolean);
  const recommended = recommendedTokens.filter((t) => /^\d+$/.test(t));
  const badTokens = recommendedTokens.filter((t) => !/^\d+$/.test(t));
  if (badTokens.length) issue("warning", "recommended", `Recommended Products has non-numeric entries: ${badTokens.slice(0, 5).join(", ")}.`);

  const comments = findRows(ws, /^Comments/i).map((r) => cellText(ws.getCell(r, 3))).filter(Boolean);

  const savings = parseSavings(valueOf(/^Saving/i));
  const savingsByMarket: EuMarketSavings = {};
  for (const market of EU_MARKETS) {
    const currency = MARKET_INFO[market].currency;
    const preferred = savings.find((x) => x.tier === "PREFERRED" && x.currency === currency)?.amount;
    const direct = savings.find((x) => x.tier === "DIRECT" && x.currency === currency)?.amount;
    if (preferred !== undefined || direct !== undefined) savingsByMarket[market] = { preferred, direct };
  }
  const markets = EU_MARKETS.filter((m) => savingsByMarket[m]);

  const hiddenRow = rowOf(/^Hidden/i);
  const hidden = hiddenRow ? [2, 3, 4].some((c) => Boolean(cellText(ws.getCell(hiddenRow, c)))) : false;

  const uomTitles = perLocale(/^Unit of Measure\s*-\s*Title/i);
  const uomValues = perLocale(/^Unit of Measure\s*-\s*Value/i);
  const unitOfMeasure: PerLocale<{ title: string; value: string }> = {};
  for (const l of locales) {
    unitOfMeasure[l] = { title: uomTitles[l] ?? "", value: uomValues[l] ?? "" };
  }

  const productName = perLocale(/^Product Name/i);
  const miniTitle = perLocale(/^Mini Title/i);
  const optionName = perLocale(/^Option Name/i);

  // Detail description: the row after its label. A bold leading run is the product name, not copy.
  const detailLabel = rowOf(/^Detail description/i);
  const detailDescription: PerLocale<string> = {};
  if (detailLabel) {
    for (const { col, locale } of columns) {
      const rich = cellRich(ws.getCell(detailLabel + 1, col));
      if (!rich.text.trim()) continue;
      const lead = rich.runs[0]?.bold ? rich.runs[0].text : "";
      const text = oneLine(rich.text.slice(lead.length));
      detailDescription[locale] = text;
    }
  } else if (!options.descriptionsOptional) issue("warning", "detailDescription", "No detail description section found.");

  // Long description: every row between its label and the off-sale title row, per language column.
  const longLabel = rowOf(/^Long description/i);
  const offSaleRow = rowOf(/^Item Off-Sale/i);
  const longDescriptionHtmlByLocale: PerLocale<string> = {};
  if (longLabel && offSaleRow) {
    for (const { col, locale } of columns) {
      const cells: Cell[] = [];
      for (let r = longLabel + 1; r < offSaleRow; r++) cells.push(ws.getCell(r, col));
      const html = longDescriptionHtml(cells);
      if (html) longDescriptionHtmlByLocale[locale] = html;
    }
  } else if (!options.descriptionsOptional) issue("error", "longDescription", "Long description section not found.");

  const offSale = offSaleRow ? parseOffSale(cellText(ws.getCell(offSaleRow, 3))) : null;

  const stampRowValues = findRows(ws, /^Stamps/i).map((r) => oneLine(cellText(ws.getCell(r, 3)))).filter(Boolean);
  const reference = wb.getWorksheet("Reference");
  const referenceStamps: string[] = [];
  const referenceAssetUpdates: string[] = [];
  if (reference) {
    // Column A lists stamps (row 2 is the header). Column B lists image/asset update markers among long comments.
    reference.eachRow((row, n) => {
      if (n < 3) return;
      const stamp = oneLine(cellText(row.getCell(1)));
      const asset = oneLine(cellText(row.getCell(2)));
      if (stamp && stamp.length <= 30) referenceStamps.push(stamp);
      if (asset && asset.length <= 30) referenceAssetUpdates.push(asset);
    });
  }
  const assetNames = new Set(referenceAssetUpdates.map((s) => s.toLowerCase()));
  const isAssetUpdate = (value: string) => ASSET_UPDATE.test(value) || assetNames.has(value.toLowerCase());
  const stamps = stampRowValues.filter((value) => !isAssetUpdate(value));
  const assetUpdates = stampRowValues.filter(isAssetUpdate);

  const imageNote = valueOf(/^Please use/i);
  const highlights: Record<string, string> = {};
  const mark = (field: string, cell: Cell) => {
    const color = fillOf(cell);
    if (color && cellText(cell)) highlights[field] = color;
  };
  const markRow = (field: string, label: RegExp, offset = 0) => {
    const row = rowOf(label);
    if (!row) return;
    mark(field, ws.getCell(row + offset, 3));
  };
  markRow("sku", /^SKU number/i);
  markRow("category", /^Category/i);
  markRow("recommended", /^Recommended Products/i);
  markRow("savings", /^Saving/i);
  markRow("offSale", /^Item Off-Sale/i);
  for (const row of findRows(ws, /^Facets\/Refiners/i)) mark("facets", ws.getCell(row, 3));
  for (const row of findRows(ws, /^Stamps/i)) mark("stamps", ws.getCell(row, 3));
  for (const { col, locale } of columns) {
    for (const [field, label, offset] of [
      ["productName", /^Product Name/i, 0],
      ["unitOfMeasure", /^Unit of Measure\s*-\s*Value/i, 0],
      ["detailDescription", /^Detail description/i, 1],
    ] as const) {
      const row = rowOf(label);
      if (row) mark(`${field}.${locale}`, ws.getCell(row + offset, col));
    }
    if (longLabel && offSaleRow) for (let r = longLabel + 1; r < offSaleRow; r++) mark(`longDescription.${locale}`, ws.getCell(r, col));
  }

  return {
    sku,
    title,
    launchText,
    launchDate: launch.date,
    imageNote,
    categories,
    categoriesRaw,
    facets,
    recommended,
    comments,
    savings,
    savingsByMarket,
    markets,
    highlights,
    hidden,
    locales,
    englishHeader,
    unitOfMeasure,
    productName,
    miniTitle,
    optionName,
    detailDescription,
    longDescriptionHtml: longDescriptionHtmlByLocale,
    offSale,
    stamps,
    assetUpdates,
    referenceStamps,
    issues,
  };
}

/** Checks that need the file name or the other files in the same batch. */
export function crossCheck(parsed: EuSkuRequest, fileName: string, folder?: string): ParseIssue[] {
  const issues: ParseIssue[] = [];
  const fileSku = fileName.match(/^(\d+)[_\s]/)?.[1];
  if (fileSku && parsed.sku && fileSku !== parsed.sku) {
    issues.push({ severity: "error", field: "sku", message: `File name says SKU ${fileSku} but the form says ${parsed.sku}.` });
  }
  const nameLocales = fileName.match(/_EN(?:_[A-Z]{2})*(?=[\s._(]|$)/)?.[0] ?? "";
  for (const [code, locale] of [["NL", "nlNL"], ["DE", "deDE"], ["PL", "plPL"], ["LT", "ltLT"]] as const) {
    if (nameLocales.includes(`_${code}`) && !parsed.locales.includes(locale)) {
      issues.push({ severity: "warning", field: "locales", message: `File name lists ${code} but the form has no ${code} column.` });
    }
  }
  // Compare the folder the request was filed under with the markets its savings actually cover.
  const folderMarkets: EuMarket[] | null = !folder ? null : /^uk$/i.test(folder) ? ["UK"] : /^eu$/i.test(folder) ? ["EU", "PL"] : /^all/i.test(folder) ? ["UK", "EU", "PL"] : null;
  if (folderMarkets) {
    const missing = folderMarkets.filter((m) => !parsed.markets.includes(m));
    const extra = parsed.markets.filter((m) => !folderMarkets.includes(m));
    if (missing.length) issues.push({ severity: "warning", field: "markets", message: `Filed under "${folder}" but has no savings for ${missing.join(", ")}.` });
    if (extra.length) issues.push({ severity: "warning", field: "markets", message: `Filed under "${folder}" but also quotes savings for ${extra.join(", ")}.` });
  }
  return issues;
}
