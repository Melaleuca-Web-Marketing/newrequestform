import type { Cell, Row, Workbook, Worksheet } from "exceljs";
import type { ParseIssue } from "./skuModel";

/**
 * US/Canada Incrementals: the promo SKUs the website offers in the cart before checkout. They are hidden SKUs (the product
 * detail page is switched off), so all that matters to the customer is the product title, which often states the savings.
 * The Incrementals programming request workbook lists each SKU as a block of four rows, one per culture (enUS, esUS, enCA,
 * frCA). A short description in the workbook is never shown, so it is not carried over. A block struck through in the
 * workbook means the incremental was cancelled for the month; it is kept and flagged so the cancellation stays visible.
 */

export const INCREMENTAL_ENTITY = "INCREMENTAL";
export const INCREMENTAL_FORMAT_ID = "INCREMENTAL_US_CA_XLSX";
export const INCREMENTAL_CULTURES = ["enUS", "esUS", "enCA", "frCA"] as const;
export type IncrementalCulture = (typeof INCREMENTAL_CULTURES)[number];
export type IncrementalMarket = "US" | "CA";

export interface IncrementalRequest {
  schemaVersion: 1;
  sku: string;
  markets: IncrementalMarket[];
  /** The customer-facing title per culture; empty when the workbook has none. */
  titles: Record<IncrementalCulture, string>;
  /** The programming text the workbook gives for each culture (usually the title again). */
  programming: Record<IncrementalCulture, string>;
  /** The PC savings column, per market (US from the enUS row, CA from the enCA row). */
  savings: Record<IncrementalMarket, number | null>;
  /** The savings amount stated in each market's English title, when it states one. */
  titleSavings: Record<IncrementalMarket, number | null>;
  configurable: string;
  bom: string;
  quantity: number | null;
  accessories: string[];
  imageSkus: string[];
  disqualifyingSkus: string[];
  /** Struck through in the workbook: not to be built this month. */
  cancelled: boolean;
  /** Incrementals are hidden SKUs: the product detail page is switched off in the CMS. */
  hidden: true;
}

const MARKET_CULTURES: Record<IncrementalMarket, IncrementalCulture[]> = { US: ["enUS", "esUS"], CA: ["enCA", "frCA"] };
const MARKET_CULTURES_ORDER: IncrementalMarket[] = ["US", "CA"];

/** The cultures an Incremental is offered in: both languages of every market it has rows for. */
export const offeredCultures = (request: Pick<IncrementalRequest, "markets">): IncrementalCulture[] =>
  MARKET_CULTURES_ORDER.filter((m) => request.markets.includes(m)).flatMap((m) => MARKET_CULTURES[m]);

const culture = (value: string): IncrementalCulture | null => {
  const found = INCREMENTAL_CULTURES.find((c) => c.toLowerCase() === value.trim().toLowerCase());
  return found ?? null;
};

function cellText(cell: Cell): string {
  const v = cell.value as unknown;
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    const o = v as { richText?: { text: string }[]; text?: string; result?: unknown };
    if (o.richText) return o.richText.map((r) => r.text).join("").trim();
    if (typeof o.text === "string") return o.text.trim();
    if (o.result != null) return String(o.result).trim();
    return "";
  }
  return String(v).trim();
}

function isStruck(cell: Cell): boolean {
  if (cell.font?.strike) return true;
  const v = cell.value as { richText?: { text: string; font?: { strike?: boolean } }[] } | null;
  return Boolean(v && typeof v === "object" && v.richText?.some((r) => r.text.trim() && r.font?.strike));
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** A number from a savings cell: 25, "25.5", or Canadian French "25,00 $". */
function amount(text: string): number | null {
  const match = text.replace(/\s/g, "").replace(/\$/g, "").match(/^-?\d+(?:[.,]\d+)?$/);
  if (!match) return null;
  const n = Number(match[0].replace(",", "."));
  return Number.isFinite(n) ? round2(n) : null;
}

/** The savings a title states: "Save $20.00 on ...". A range ("Save $9.50 - $15.00") or a buy-one-get-one has no single amount. */
export function titleSavingsAmount(title: string): number | null {
  const match = title.match(/\bsave\s+\$\s*(\d+(?:\.\d+)?)(?![\d.])(?!\s*(?:-|–|to)\s*\$)/i);
  return match ? round2(Number(match[1])) : null;
}

const splitSkus = (text: string) => text.split(/[,;\s]+/).filter((s) => /^[A-Za-z]?\d+$/.test(s));
const noneLike = (text: string) => /^(none|no|n\/a|na|-)?$/i.test(text.trim());

/** Header rows repeat before every block ("SKU:" in column A over "Product Title" in column C). */
const isHeaderRow = (row: Row) => /sku\s*:?\s*$/i.test(cellText(row.getCell(1))) && /product title/i.test(cellText(row.getCell(3)));

export interface ParsedIncrementals {
  requests: { request: IncrementalRequest; issues: ParseIssue[] }[];
}

export function parseIncrementalWorkbook(workbook: Workbook): ParsedIncrementals {
  const sheet: Worksheet | undefined = workbook.worksheets[0];
  if (!sheet) throw new Error("This workbook has no sheets.");
  type Block = { sku: string; rows: { culture: IncrementalCulture; row: Row }[]; struck: boolean };
  const blocks: Block[] = [];
  let current: Block | null = null;
  sheet.eachRow({ includeEmpty: false }, (row) => {
    if (isHeaderRow(row)) {
      current = null;
      return;
    }
    const c = culture(cellText(row.getCell(2)));
    if (!c) return;
    const sku = cellText(row.getCell(1));
    // A SKU in column A opens a block; the culture rows under it belong to that SKU.
    if (sku && !/sku/i.test(sku)) {
      current = { sku, rows: [], struck: false };
      blocks.push(current);
    }
    if (!current) return;
    current.rows.push({ culture: c, row });
    if ([1, 2, 3].some((col) => isStruck(row.getCell(col)))) current.struck = true;
  });

  const requests = blocks.map((block) => {
    const byCulture = new Map(block.rows.map((r) => [r.culture, r.row]));
    const text = (c: IncrementalCulture, col: number) => (byCulture.has(c) ? cellText(byCulture.get(c)!.getCell(col)) : "");
    const titles = Object.fromEntries(INCREMENTAL_CULTURES.map((c) => [c, text(c, 3)])) as Record<IncrementalCulture, string>;
    const programming = Object.fromEntries(INCREMENTAL_CULTURES.map((c) => [c, text(c, 12)])) as Record<IncrementalCulture, string>;
    const first = (col: number) => INCREMENTAL_CULTURES.map((c) => text(c, col)).find(Boolean) ?? "";
    const qty = Number(first(8));
    const request: IncrementalRequest = {
      schemaVersion: 1,
      sku: block.sku.replace(/\.0+$/, ""),
      // A market with no rows at all is not offered there (a US-only incremental); a half-filled market is flagged by validation.
      markets: MARKET_CULTURES_ORDER.filter((m) => MARKET_CULTURES[m].some((c) => byCulture.has(c))),
      titles,
      programming,
      savings: { US: amount(text("enUS", 5)), CA: amount(text("enCA", 5)) },
      titleSavings: { US: titleSavingsAmount(titles.enUS), CA: titleSavingsAmount(titles.enCA) },
      configurable: first(6),
      bom: first(7),
      quantity: Number.isFinite(qty) && first(8) !== "" ? qty : null,
      accessories: noneLike(first(9)) ? [] : splitSkus(first(9)),
      imageSkus: splitSkus(first(10)),
      disqualifyingSkus: splitSkus(first(13) || text("enCA", 13)),
      cancelled: block.struck,
      hidden: true,
    };
    return { request, issues: validateIncremental(request, block.rows.map((r) => r.culture)) };
  });
  if (!requests.length) throw new Error("No Incrementals were found. Each SKU should be a block of enUS, esUS, enCA and frCA rows.");
  return { requests };
}

const issue = (severity: ParseIssue["severity"], field: string, message: string): ParseIssue => ({ severity, field, message });

/** The rules every Incremental is held to. A cancelled one only needs to be identifiable. */
export function validateIncremental(request: IncrementalRequest, presentCultures: IncrementalCulture[] = [...INCREMENTAL_CULTURES]): ParseIssue[] {
  const issues: ParseIssue[] = [];
  if (!/^\d+$/.test(request.sku)) issues.push(issue("error", "sku", request.sku ? `SKU "${request.sku}" is not a number.` : "No SKU number."));
  if (request.cancelled) {
    issues.push(issue("info", "cancelled", "Cancelled for this month: struck through in the request workbook. Nothing to build."));
    return issues;
  }
  if (request.markets.length === 1) issues.push(issue("info", "markets", `${request.markets[0]} only: the workbook has no ${request.markets[0] === "US" ? "Canadian" : "US"} rows for this SKU.`));
  if (!request.markets.length) issues.push(issue("error", "markets", "No US or Canadian rows for this SKU."));
  for (const c of request.markets.flatMap((m) => MARKET_CULTURES[m])) {
    if (!presentCultures.includes(c)) issues.push(issue("error", `title.${c}`, `No ${c} row for this SKU.`));
    else if (!request.titles[c]) issues.push(issue("error", `title.${c}`, `No ${c} product title.`));
  }
  // The title is what the customer reads: the amount it states should match the savings column for that market.
  for (const market of request.markets) {
    const stated = request.titleSavings[market];
    const column = request.savings[market];
    if (stated !== null && column !== null && Math.abs(stated - column) > 0.01) {
      issues.push(issue("warning", `savings.${market}`, `The ${market} title says $${stated.toFixed(2)} but the PC Savings column says $${column.toFixed(2)}.`));
    }
  }
  const stateSavings = (c: IncrementalCulture) => /\d/.test(request.titles[c]);
  if (request.titles.esUS && request.titles.enUS && stateSavings("enUS") !== stateSavings("esUS")) {
    issues.push(issue("warning", "title.esUS", "The English and Spanish titles do not both mention an amount; check the Spanish title matches."));
  }
  if (request.titles.frCA && request.titles.enCA && stateSavings("enCA") !== stateSavings("frCA")) {
    issues.push(issue("warning", "title.frCA", "The English and French Canadian titles do not both mention an amount; check the French title matches."));
  }
  if (request.titles.enUS && request.titles.enCA === request.titles.enUS && request.titleSavings.US !== null && request.savings.US !== request.savings.CA) {
    issues.push(issue("info", "title.enCA", "The Canadian title is the same as the US title but the savings differ between markets."));
  }
  return issues;
}

export function describeIncrementalChanges(previous: IncrementalRequest, next: IncrementalRequest): string[] {
  const changes: string[] = [];
  if (previous.cancelled !== next.cancelled) changes.push(next.cancelled ? "cancelled" : "reinstated");
  for (const c of INCREMENTAL_CULTURES) if (previous.titles[c] !== next.titles[c]) changes.push(`title.${c}`);
  for (const m of ["US", "CA"] as const) if (previous.savings[m] !== next.savings[m]) changes.push(`savings.${m}`);
  for (const key of ["configurable", "bom", "quantity"] as const) if (previous[key] !== next[key]) changes.push(key);
  for (const key of ["accessories", "imageSkus", "disqualifyingSkus"] as const) if (previous[key].join(",") !== next[key].join(",")) changes.push(key);
  return changes;
}
