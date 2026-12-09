import type { Cell, Row, Workbook, Worksheet } from "exceljs";
import { canadaBelowUs, findPlaceholders, type ParseIssue } from "./skuModel";

/**
 * Incrementals: the promo SKUs the website offers in the cart before checkout. They are hidden SKUs (the product detail page
 * is switched off), so all that matters to the customer is the product title, which often states the savings. The
 * programming request workbook lists each SKU as a block of rows, one per language. A short description in the workbook is
 * never shown, so it is not carried over. A block struck through in the workbook means the incremental was cancelled for the
 * month; it is kept and flagged so the cancellation stays visible.
 *
 * Two layouts share the same columns. US/Canada has four rows per SKU (enUS, esUS, enCA, frCA). Mexico has two: "US English",
 * which is the source text the Spanish was written from, and "MX Spanish", which is the title customers see. Mexico is its own
 * entity type because the same SKU number is routinely requested in both files for the same sprint.
 */

export const INCREMENTAL_ENTITY = "INCREMENTAL";
export const INCREMENTAL_MX_ENTITY = "INCREMENTAL_MX";
export const INCREMENTAL_EU_ENTITY = "INCREMENTAL_EU";
export const INCREMENTAL_ENTITIES = [INCREMENTAL_ENTITY, INCREMENTAL_MX_ENTITY, INCREMENTAL_EU_ENTITY];
export const isIncrementalEntity = (entityType: string) => INCREMENTAL_ENTITIES.includes(entityType);
/**
 * A US/CA Coupon is a hidden SKU like an Incremental, but it also has a Pack Savings amount, a coupon code (kept in the CMS's legacy
 * "Tips & Tricks" field), dates and a redemption limit. It reuses the Incremental model and is tracked as its own kind of request.
 */
export const COUPON_ENTITY = "COUPON_US_CA";
/** Mexico's coupons are their own type: the same SKU number is routinely requested as a US/CA coupon in the same sprint. */
export const COUPON_MX_ENTITY = "COUPON_MX";
export const COUPON_ENTITIES = [COUPON_ENTITY, COUPON_MX_ENTITY];
export const isCouponEntity = (entityType: string) => COUPON_ENTITIES.includes(entityType);
export const COUPON_FORMAT_ID = "COUPON_US_CA_XLSX";
export const COUPON_MX_FORMAT_ID = "COUPON_MX_XLSX";

/** What the Coupon programming request says about the coupon itself. */
export interface CouponDetails {
  /** The 6-character code customers enter. */
  code: string;
  startDate: string | null;
  endDate: string | null;
  /** How many times one customer can redeem it. */
  maxRedemptions: number | null;
}
export const INCREMENTAL_FORMAT_ID = "INCREMENTAL_US_CA_XLSX";
export const INCREMENTAL_MX_FORMAT_ID = "INCREMENTAL_MX_XLSX";
export const INCREMENTAL_EU_FORMAT_ID = "INCREMENTAL_EU_DOCX";
/** The cultures the US/Canada and Mexico workbooks fill in. */
const NA_MX_CULTURES = ["enUS", "esUS", "enCA", "frCA", "esMX"] as const;
export const INCREMENTAL_CULTURES = [...NA_MX_CULTURES, "enGB", "enIE", "nlNL", "deDE", "ltLT", "plPL"] as const;
export type IncrementalCulture = (typeof INCREMENTAL_CULTURES)[number];
export type IncrementalMarket = "US" | "CA" | "MX" | "UK" | "EU" | "PL";
export type IncrementalRegion = "NA" | "MX";

/** What the Europe promotion form says about the promotion as a whole; every product on the form shares it. */
export interface IncrementalPromotion {
  name: string;
  startDate: string | null;
  endDate: string | null;
  type: string;
  location: string;
  customerType: string;
  contact: string;
  /** The free text under "Special Requests", e.g. "use the mini title rather than the product title". */
  specialRequests: string[];
}

export interface IncrementalRequest {
  schemaVersion: 1;
  sku: string;
  markets: IncrementalMarket[];
  /** The customer-facing title per culture; empty when the workbook has none. Requests saved before Mexico existed have no esMX entry. */
  titles: Partial<Record<IncrementalCulture, string>>;
  /** Mexico only: the English source title the Spanish one was written from. Not shown to customers. */
  sourceTitle?: string;
  /** The programming text the workbook gives for each culture (usually the title again). */
  programming: Partial<Record<IncrementalCulture, string>>;
  /** The PC savings column, per market (US from the enUS row, CA from the enCA row, MX from the MX Spanish row). */
  savings: Partial<Record<IncrementalMarket, number | null>>;
  /** The savings amount stated in each market's title, when it states one. */
  titleSavings: Partial<Record<IncrementalMarket, number | null>>;
  /** Europe only: the promotion this request belongs to, the member price per market, and the points the promotion earns. */
  promotion?: IncrementalPromotion;
  /** Coupons only: the code, dates and redemption limit. For a coupon, `savings` is the Pack Savings amount added to the CMS. */
  coupon?: CouponDetails;
  /** Europe only: the product's heading on the form, e.g. "EcoSense BOGO Catch All: MelaMagic". */
  productGroup?: string;
  prices?: Partial<Record<IncrementalMarket, number | null>>;
  points?: number | null;
  /** Europe only: the unit of measure each language block gives ("2 products", "2 producten"). */
  units?: Partial<Record<IncrementalCulture, string>>;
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
  /** Set when a reviewer corrected the import: who and when, and what the uploaded file said for everything that was changed. */
  correction?: IncrementalCorrection;
}

export interface IncrementalCorrection {
  updatedBy: string;
  updatedAt: string;
  /** The markets the uploaded file offered, when the offered markets were changed. */
  markets?: IncrementalMarket[];
  /** The uploaded title of each language whose title was changed. */
  titles?: Partial<Record<IncrementalCulture, string>>;
}

/** Why a title looks like a note to the requester rather than text for customers, or null when it reads like a title. */
export function suspiciousTitle(title: string | undefined): string | null {
  const text = (title ?? "").trim();
  if (!text) return null;
  if (onlyMarketNote(text)) return "reads like a note about where the SKU is sold";
  if (/[A-Za-z]/.test(text) && text === text.toUpperCase() && text.split(/\s+/).length <= 3) return "is all capitals and very short, like a note";
  if (text.length < 10) return "is very short";
  return null;
}

export const MARKET_CULTURES: Record<IncrementalMarket, IncrementalCulture[]> = {
  US: ["enUS", "esUS"], CA: ["enCA", "frCA"], MX: ["esMX"], UK: ["enGB"], EU: ["enIE", "nlNL", "deDE", "ltLT"], PL: ["plPL"],
};
export const INCREMENTAL_MARKET_ORDER: IncrementalMarket[] = ["US", "CA", "MX", "UK", "EU", "PL"];
const MARKET_ORDER = INCREMENTAL_MARKET_ORDER;

/**
 * A programming sheet marks a SKU sold in one country by writing "CANADA ONLY" (or "US ONLY") in the other country's title cells instead of
 * leaving the rows out. The market a note points at is the only one offered; null when the text is a real title.
 */
const ONLY_NOTE = /^\s*(?:(canada|canadian|cdn|ca)|(us|usa|u\.s\.|united states))\s+only\s*[.!]?\s*$/i;
export const onlyMarketNote = (text: string): "US" | "CA" | null => {
  const match = ONLY_NOTE.exec(text);
  return match ? (match[1] ? "CA" : "US") : null;
};

/** The cultures an Incremental is offered in: every language of every market it has rows for. */
export const offeredCultures = (request: Pick<IncrementalRequest, "markets">): IncrementalCulture[] =>
  MARKET_ORDER.filter((m) => request.markets.includes(m)).flatMap((m) => MARKET_CULTURES[m]);

/** A row of a block is a customer-facing culture, or Mexico's English source text. */
type RowKey = IncrementalCulture | "source";

/** What each layout calls its rows (column B). */
function rowKey(label: string, region: IncrementalRegion): RowKey | null {
  const text = label.trim().toLowerCase();
  if (region === "MX") {
    if (/^(us english|english|enus)$/.test(text)) return "source";
    if (/^(mx spanish|spanish|esmx)$/.test(text)) return "esMX";
    return null;
  }
  return (["enUS", "esUS", "enCA", "frCA"] as const).find((c) => c.toLowerCase() === text) ?? null;
}

export function cellText(cell: Cell): string {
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

export function isStruck(cell: Cell): boolean {
  if (cell.font?.strike) return true;
  const v = cell.value as { richText?: { text: string; font?: { strike?: boolean } }[] } | null;
  return Boolean(v && typeof v === "object" && v.richText?.some((r) => r.text.trim() && r.font?.strike));
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** A number from a savings cell: 25, "25.5", or Canadian French "25,00 $". */
export function amount(text: string): number | null {
  const match = text.replace(/\s/g, "").replace(/\$/g, "").match(/^-?\d+(?:[.,]\d+)?$/);
  if (!match) return null;
  const n = Number(match[0].replace(",", "."));
  return Number.isFinite(n) ? round2(n) : null;
}

/**
 * The savings a title states: "Save $20.00 on ..." or, in Spanish, "Ahorre $300 ...". Thousands separators are read ("$1,200").
 * A range ("Save $9.50 - $15.00") or a buy-one-get-one has no single amount.
 */
export function titleSavingsAmount(title: string): number | null {
  const match = title.match(/\b(?:save|ahorre)\s+\$\s*(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(?![\d.,])(?!\s*(?:-|–|to|a|y)\s*\$)/i);
  return match ? round2(Number(`${match[1].replace(/,/g, "")}${match[2] ?? ""}`)) : null;
}

/**
 * SKU numbers out of a cell such as "5546, 6904, 1213" or "4304 x 2" (a quantity after "x" is not a SKU). Words and notes
 * ("2pk", "Or", "bubble") are skipped.
 */
const splitSkus = (text: string) => text.replace(/\s+x\s*\d+\b/gi, "").split(/[,;\s]+/).filter((s) => /^[A-Za-z]?\d+$/.test(s));
const noneLike = (text: string) => /^(none|no|n\/a|na|-)?$/i.test(text.trim());

/** Header rows repeat before every block ("SKU:" in column A over "Product Title" in column C). */
const isHeaderRow = (row: Row) => /sku\s*:?\s*$/i.test(cellText(row.getCell(1))) && /product title/i.test(cellText(row.getCell(3)));

export interface ParsedIncrementals {
  requests: { request: IncrementalRequest; issues: ParseIssue[] }[];
}

export function parseIncrementalWorkbook(workbook: Workbook, region: IncrementalRegion = "NA"): ParsedIncrementals {
  const sheet: Worksheet | undefined = workbook.worksheets[0];
  if (!sheet) throw new Error("This workbook has no sheets.");
  type Block = { sku: string; rows: { key: RowKey; row: Row }[]; struck: boolean };
  const blocks: Block[] = [];
  let current: Block | null = null;
  sheet.eachRow({ includeEmpty: false }, (row) => {
    if (isHeaderRow(row)) {
      current = null;
      return;
    }
    const key = rowKey(cellText(row.getCell(2)), region);
    if (!key) return;
    const sku = cellText(row.getCell(1));
    // A SKU in column A opens a block; the rows under it belong to that SKU.
    if (sku && !/sku/i.test(sku)) {
      current = { sku, rows: [], struck: false };
      blocks.push(current);
    }
    if (!current) return;
    current.rows.push({ key, row });
    if ([1, 2, 3].some((col) => isStruck(row.getCell(col)))) current.struck = true;
  });

  // The sheets end with a spare template block whose SKU lookup finds nothing (SKU 0, every cell an error); it is not a request.
  const requests = blocks.filter((block) => !/^0+(\.0+)?$/.test(block.sku)).map((block) => {
    const byKey = new Map(block.rows.map((r) => [r.key, r.row]));
    const text = (k: RowKey, col: number) => (byKey.has(k) ? cellText(byKey.get(k)!.getCell(col)) : "");
    const order: RowKey[] = region === "MX" ? ["esMX", "source"] : ["enUS", "esUS", "enCA", "frCA"];
    const first = (col: number) => order.map((k) => text(k, col)).find(Boolean) ?? "";
    const titles = Object.fromEntries(NA_MX_CULTURES.map((c) => [c, text(c, 3)])) as Record<IncrementalCulture, string>;
    const programming = Object.fromEntries(NA_MX_CULTURES.map((c) => [c, text(c, 12)])) as Record<IncrementalCulture, string>;
    const qty = Number(first(8));
    const markets: IncrementalMarket[] = region === "MX"
      // Any row at all means the SKU is requested for Mexico; a missing Spanish title is flagged by validation.
      ? (block.rows.length ? ["MX"] : [])
      // A market with no rows at all is not offered there (a US-only incremental); a half-filled market is flagged by validation.
      : MARKET_ORDER.filter((m) => m !== "MX" && MARKET_CULTURES[m].some((c) => byKey.has(c)));
    // Rows whose titles all say "<other country> ONLY" are placeholders: the SKU is not offered in that market.
    const noted: IncrementalMarket[] = [];
    if (region !== "MX") {
      for (const market of ["US", "CA"] as const) {
        const notes = MARKET_CULTURES[market].map((c) => titles[c]).filter(Boolean).map(onlyMarketNote);
        if (notes.length && notes.every((note) => note && note !== market)) noted.push(market);
      }
      if (noted.length === 1) {
        for (const market of noted) {
          markets.splice(markets.indexOf(market), 1);
          for (const c of MARKET_CULTURES[market]) { titles[c] = ""; programming[c] = ""; }
        }
      }
    }
    const request: IncrementalRequest = {
      schemaVersion: 1,
      sku: block.sku.replace(/\.0+$/, ""),
      markets,
      titles,
      ...(region === "MX" ? { sourceTitle: text("source", 3) } : {}),
      programming,
      savings: { US: amount(text("enUS", 5)), CA: amount(text("enCA", 5)), MX: region === "MX" ? amount(first(5)) : null },
      titleSavings: {
        US: titleSavingsAmount(titles.enUS),
        CA: titleSavingsAmount(titles.enCA),
        MX: region === "MX" ? titleSavingsAmount(titles.esMX) ?? titleSavingsAmount(text("source", 3)) : null,
      },
      configurable: first(6),
      bom: first(7),
      quantity: Number.isFinite(qty) && first(8) !== "" ? qty : null,
      accessories: noneLike(first(9)) ? [] : splitSkus(first(9)),
      imageSkus: splitSkus(first(10)),
      disqualifyingSkus: splitSkus(first(13) || text("enCA", 13)),
      cancelled: block.struck,
      hidden: true,
    };
    const issues = validateIncremental(request, block.rows.flatMap((r) => (r.key === "source" ? [] : [r.key]))).filter((found) => noted.length !== 1 || found.field !== "markets");
    if (noted.length === 1) {
      const other = noted[0] === "US" ? "Canada" : "the US";
      issues.unshift(issue("info", "markets", `The ${noted[0]} rows say "${other.toUpperCase()} ONLY", so this SKU is imported for ${other} only.`));
    }
    return { request, issues };
  });
  if (!requests.length) {
    throw new Error(region === "MX"
      ? "No Incrementals were found. Each SKU should be a block with a US English row and an MX Spanish row."
      : "No Incrementals were found. Each SKU should be a block of enUS, esUS, enCA and frCA rows.");
  }
  return { requests };
}

const issue = (severity: ParseIssue["severity"], field: string, message: string): ParseIssue => ({ severity, field, message });
const MARKET_NAME: Record<IncrementalMarket, string> = { US: "US", CA: "Canadian", MX: "Mexican", UK: "UK", EU: "EU", PL: "Polish" };

/** The rules every Incremental is held to. A cancelled one only needs to be identifiable. */
export function validateIncremental(request: IncrementalRequest, presentCultures: IncrementalCulture[] = [...INCREMENTAL_CULTURES]): ParseIssue[] {
  const issues: ParseIssue[] = [];
  if (!/^\d+$/.test(request.sku)) issues.push(issue("error", "sku", request.sku ? `SKU "${request.sku}" is not a number.` : "No SKU number."));
  if (request.cancelled) {
    issues.push(issue("info", "cancelled", "Cancelled for this month: struck through in the request workbook. Nothing to build."));
    return issues;
  }
  if (request.markets.length === 1 && request.markets[0] !== "MX") {
    const missing = request.markets[0] === "US" ? "CA" : "US";
    issues.push(issue("info", "markets", request.correction?.markets ? `${request.markets[0]} only, as corrected in the review. The uploaded file offered ${request.correction.markets.join(" and ")}.` : `${request.markets[0]} only: the workbook has no ${MARKET_NAME[missing]} rows for this SKU.`));
  }
  if (!request.markets.length) issues.push(issue("error", "markets", "No rows for this SKU."));
  for (const c of request.markets.flatMap((m) => MARKET_CULTURES[m])) {
    if (!presentCultures.includes(c)) issues.push(issue("error", `title.${c}`, `No ${c === "esMX" ? "MX Spanish" : c} row for this SKU.`));
    else if (!request.titles[c]) issues.push(issue("error", `title.${c}`, `No ${c === "esMX" ? "MX Spanish" : c} product title.`));
  }
  for (const c of request.markets.flatMap((m) => MARKET_CULTURES[m])) {
    const suspicious = suspiciousTitle(request.titles[c]);
    if (suspicious) issues.push(issue("warning", `title.${c}`, `The ${c === "esMX" ? "MX Spanish" : c} title "${request.titles[c]!.trim()}" ${suspicious}. Check it, and correct it here if it is not the title customers should see.`));
    const found = findPlaceholders(request.titles[c]);
    if (found.length) issues.push(issue("warning", `title.${c}`, `The ${c === "esMX" ? "MX Spanish" : c} title still has placeholder text: ${found.map((p) => `"${p}"`).join(", ")}.`));
  }
  // Canadian dollars are worth less, so Canada's savings below the US figure (in the column, or as the title states it) is a likely typo.
  for (const [what, us, ca] of [["savings", request.savings.US, request.savings.CA], ["title savings", request.titleSavings.US, request.titleSavings.CA]] as const) {
    if (canadaBelowUs(us, ca)) issues.push(issue("warning", "savings.CA", `Canada ${what} ($${ca!.toFixed(2)}) is lower than US ${what} ($${us!.toFixed(2)}); Canadian dollar amounts are normally higher, so check for a typo or a stale number.`));
  }
  // The title is what the customer reads: the amount it states should match the savings column for that market.
  for (const market of request.markets) {
    const stated = request.titleSavings[market] ?? null;
    const column = request.savings[market] ?? null;
    if (stated !== null && column !== null && Math.abs(stated - column) > 0.01) {
      issues.push(issue("warning", `savings.${market}`, `The ${market} title says $${stated.toFixed(2)} but the PC Savings column says $${column.toFixed(2)}.`));
    }
  }
  const stateSavings = (title: string | undefined) => /\d/.test(title ?? "");
  if (request.titles.esUS && request.titles.enUS && stateSavings(request.titles.enUS) !== stateSavings(request.titles.esUS)) {
    issues.push(issue("warning", "title.esUS", "The English and Spanish titles do not both mention an amount; check the Spanish title matches."));
  }
  if (request.titles.frCA && request.titles.enCA && stateSavings(request.titles.enCA) !== stateSavings(request.titles.frCA)) {
    issues.push(issue("warning", "title.frCA", "The English and French Canadian titles do not both mention an amount; check the French title matches."));
  }
  if (request.titles.esMX && request.sourceTitle && stateSavings(request.sourceTitle) !== stateSavings(request.titles.esMX)) {
    issues.push(issue("warning", "title.esMX", "The English source title and the Spanish title do not both mention an amount; check the Spanish title matches."));
  }
  if (request.titles.enUS && request.titles.enCA === request.titles.enUS && request.titleSavings.US !== null && request.savings.US !== request.savings.CA) {
    issues.push(issue("info", "title.enCA", "The Canadian title is the same as the US title but the savings differ between markets."));
  }
  return issues;
}

/** What changed between two versions. Requests saved before Mexico existed lack its fields, so a missing value counts as empty. */
export function describeIncrementalChanges(previous: IncrementalRequest, next: IncrementalRequest): string[] {
  const changes: string[] = [];
  if (previous.cancelled !== next.cancelled) changes.push(next.cancelled ? "cancelled" : "reinstated");
  for (const c of INCREMENTAL_CULTURES) if ((previous.titles[c] ?? "") !== (next.titles[c] ?? "")) changes.push(`title.${c}`);
  if ((previous.sourceTitle ?? "") !== (next.sourceTitle ?? "")) changes.push("sourceTitle");
  for (const m of MARKET_ORDER) if ((previous.savings[m] ?? null) !== (next.savings[m] ?? null)) changes.push(`savings.${m}`);
  for (const m of MARKET_ORDER) if ((previous.prices?.[m] ?? null) !== (next.prices?.[m] ?? null)) changes.push(`price.${m}`);
  if ((previous.points ?? null) !== (next.points ?? null)) changes.push("points");
  if ((previous.coupon?.code ?? "") !== (next.coupon?.code ?? "")) changes.push("coupon.code");
  if ((previous.coupon?.startDate ?? null) !== (next.coupon?.startDate ?? null) || (previous.coupon?.endDate ?? null) !== (next.coupon?.endDate ?? null)) changes.push("coupon.dates");
  if ((previous.coupon?.maxRedemptions ?? null) !== (next.coupon?.maxRedemptions ?? null)) changes.push("coupon.maxRedemptions");
  if ((previous.promotion?.startDate ?? null) !== (next.promotion?.startDate ?? null) || (previous.promotion?.endDate ?? null) !== (next.promotion?.endDate ?? null)) changes.push("promotion.dates");
  if ((previous.promotion?.specialRequests ?? []).join("\n") !== (next.promotion?.specialRequests ?? []).join("\n")) changes.push("promotion.specialRequests");
  for (const key of ["configurable", "bom", "quantity"] as const) if (previous[key] !== next[key]) changes.push(key);
  for (const key of ["accessories", "imageSkus", "disqualifyingSkus"] as const) if (previous[key].join(",") !== next[key].join(",")) changes.push(key);
  return changes;
}
