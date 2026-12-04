import type { Row, Workbook } from "exceljs";
import { parseFormDate } from "./fieldParsers";
import { amount, cellText, isStruck, type IncrementalCulture, type IncrementalMarket, type IncrementalRequest } from "./incrementalRequest";
import type { ParseIssue } from "./skuModel";

/**
 * Coupons: the "Coupon Programming Request" workbook. Each coupon is a block of rows: the SKU, a 6-character coupon code, start and
 * end dates and a redemption limit down column A/B, then one row per language with the title, price, points and savings. A coupon is
 * a hidden SKU like an Incremental, but its Pack Savings is a CMS field, and its code goes in the CMS's legacy "Tips & Tricks" field.
 * A block struck through is a cancelled coupon.
 *
 * US/Canada has four language rows (US English, US Spanish, Canada English, Canada French), a blank template block at the top of the
 * sheet, and "SKU:" labels. Mexico has two ("MX English", the source text, and "MX Spanish", which customers see), no template
 * block, and "Coupon SKU:" labels. Teams fill the US/Canada form two ways: values in column B, or typed into the label cell
 * ("SKU: 78975", "Start Date: 11/01/2026").
 */

export type CouponRegion = "NA" | "MX";
type Key = IncrementalCulture | "source";

const REGION_KEYS: Record<CouponRegion, readonly Key[]> = { NA: ["enUS", "esUS", "enCA", "frCA"], MX: ["esMX", "source"] };
const MARKET_OF: Partial<Record<Key, IncrementalMarket>> = { enUS: "US", esUS: "US", enCA: "CA", frCA: "CA", esMX: "MX", source: "MX" };
const LABEL: Partial<Record<Key, string>> = { enUS: "US English", esUS: "US Spanish", enCA: "Canada English", frCA: "Canada French", esMX: "MX Spanish", source: "MX English (source)" };
const REGION_MARKETS: Record<CouponRegion, readonly ("US" | "CA" | "MX")[]> = { NA: ["US", "CA"], MX: ["MX"] };

function keyOf(label: string, region: CouponRegion): Key | null {
  const text = label.trim().toLowerCase();
  if (region === "MX") {
    if (/^(mx english|mexico english|us english|english|enus)$/.test(text)) return "source";
    if (/^(mx spanish|mexico spanish|spanish|esmx)$/.test(text)) return "esMX";
    return null;
  }
  if (/^(us english|enus)$/.test(text)) return "enUS";
  if (/^(us spanish|esus)$/.test(text)) return "esUS";
  if (/^(canada english|canadian english|enca)$/.test(text)) return "enCA";
  if (/^(canada french|canadian french|frca)$/.test(text)) return "frCA";
  return null;
}

/** A value from a label row: column B, or what follows the label when it was typed into the label cell. */
function valueOf(row: Row, label: RegExp): string {
  const b = cellText(row.getCell(2));
  if (b) return b;
  return cellText(row.getCell(1)).replace(label, "").replace(/^[\s:]+/, "").trim();
}

/** Dollar amounts a title writes: "$3.25", "4,25 $". A bare "00 $" is returned as 0, which is how a leftover fragment shows up. */
export function couponTitleAmounts(title: string): number[] {
  const out: number[] = [];
  for (const pattern of [/\$\s*(\d+(?:[.,]\d+)?)/g, /(\d+(?:[.,]\d+)?)\s*\$/g]) {
    for (const m of title.matchAll(pattern)) {
      const n = Number(m[1].replace(",", "."));
      if (Number.isFinite(n) && !out.includes(Math.round(n * 100) / 100)) out.push(Math.round(n * 100) / 100);
    }
  }
  return out;
}

const splitSkus = (text: string) => text.replace(/\s+x\s*\d+\b/gi, "").split(/[,;\s]+/).filter((s) => /^[A-Za-z]?\d+$/.test(s) && !/^0+$/.test(s));
const noneLike = (text: string) => /^(none|no|n\/a|na|-|0)?$/i.test(text.trim());
const issue = (severity: ParseIssue["severity"], field: string, message: string): ParseIssue => ({ severity, field, message });
const near = (a: number, b: number) => Math.abs(a - b) <= 0.011;
const money = (n: number) => `$${n.toFixed(2)}`;
/** A coupon date a person could have meant: a number typed into a date cell reads as 1900-something. */
const plausibleDate = (iso: string) => {
  const year = Number(iso.slice(0, 4));
  return year >= 2020 && year <= 2100;
};

interface Line { key: Key; title: string; price: number | null; points: number | null; savings: number | null; configurable: string; bom: string; quantity: string; accessories: string; images: string }

export interface ParsedCoupons {
  requests: { request: IncrementalRequest; issues: ParseIssue[] }[];
}

export function parseCouponWorkbook(workbook: Workbook, region: CouponRegion = "NA"): ParsedCoupons {
  const sheet = workbook.getWorksheet("Coupons") ?? workbook.worksheets[0];
  if (!sheet) throw new Error("This workbook has no sheets.");
  const order = REGION_KEYS[region];
  const skuLabel = /^(coupon\s+)?sku\s*:?/i;
  // A block starts at a "SKU:" row whose column D is the "Product Title" heading, and runs to the next one.
  const starts: number[] = [];
  for (let r = 1; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    if (skuLabel.test(cellText(row.getCell(1))) && /product title/i.test(cellText(row.getCell(4)))) starts.push(r);
  }
  const requests: ParsedCoupons["requests"] = [];
  starts.forEach((start, i) => {
    const end = (starts[i + 1] ?? sheet.rowCount + 1) - 1;
    const rows = Array.from({ length: end - start + 1 }, (_, k) => sheet.getRow(start + k));
    let code = "", startText = "", endText = "", maxText = "";
    const lines: Line[] = [];
    let struck = false;
    for (const row of rows) {
      const a = cellText(row.getCell(1));
      if (/^6 character coupon code/i.test(a)) code = valueOf(row, /^6 character coupon code/i);
      else if (/^start date/i.test(a)) startText = valueOf(row, /^start date/i);
      else if (/^end date/i.test(a)) endText = valueOf(row, /^end date/i);
      else if (/^max(imum)? quantity redemption/i.test(a)) maxText = valueOf(row, /^max(imum)? quantity redemption/i);
      const key = keyOf(cellText(row.getCell(3)), region);
      if (key) {
        const t = (col: number) => cellText(row.getCell(col));
        lines.push({ key, title: t(4), price: amount(t(6)), points: amount(t(7)), savings: amount(t(8)), configurable: t(9), bom: t(10), quantity: t(11), accessories: t(12), images: t(13) });
      }
      if ([1, 2, 3].some((col) => isStruck(row.getCell(col)))) struck = true;
    }
    const sku = valueOf(rows[0], /^(coupon\s+)?sku/i).replace(/\.0+$/, "");
    // The US/Canada sheets hold a spare template block: no SKU, no code, and no real savings (the template pre-fills "0,00 $").
    if (!sku && !code && lines.every((l) => !l.savings)) return;

    const byKey = new Map(lines.map((l) => [l.key, l]));
    const has = (k: Key) => Boolean(byKey.get(k)?.title.trim() || (byKey.get(k)?.savings !== null && byKey.get(k)?.savings !== undefined));
    // Mexico: any row with content means the coupon is requested there; a missing Spanish title is flagged below.
    const markets = REGION_MARKETS[region].filter((m) => order.some((k) => MARKET_OF[k] === m && has(k)));
    const keysOf = (m: IncrementalMarket) => order.filter((k) => MARKET_OF[k] === m);
    const first = <T,>(pick: (l: Line) => T, ok: (v: T) => boolean, keys: readonly Key[] = order) => keys.map((k) => byKey.get(k)).filter((l): l is Line => Boolean(l)).map(pick).find(ok);
    const forMarket = (m: IncrementalMarket, pick: (l: Line) => number | null) => first(pick, (v) => v !== null, keysOf(m)) ?? null;
    const titles = Object.fromEntries(order.filter((k) => k !== "source").map((k) => [k, byKey.get(k)?.title.trim() ?? ""])) as Record<IncrementalCulture, string>;
    const savings = Object.fromEntries(REGION_MARKETS[region].map((m) => [m, forMarket(m, (l) => l.savings)])) as Partial<Record<IncrementalMarket, number | null>>;
    const prices = Object.fromEntries(REGION_MARKETS[region].map((m) => [m, forMarket(m, (l) => l.price)])) as Partial<Record<IncrementalMarket, number | null>>;
    // What the title states: the amount that matches the savings column, else the first amount, read from the customer-facing English
    // title for US/Canada (the Spanish one for Mexico, where English is only the source text).
    const stated = (m: IncrementalMarket) => {
      const keys: readonly Key[] = m === "US" ? ["enUS"] : m === "CA" ? ["enCA"] : ["esMX", "source"];
      const target = savings[m] ?? null;
      for (const k of keys) {
        const amounts = couponTitleAmounts(byKey.get(k)?.title ?? "").filter((a) => a > 0);
        const hit = (target !== null ? amounts.find((a) => near(a, target)) : undefined) ?? amounts[0];
        if (hit !== undefined) return hit;
      }
      return null;
    };
    const quantity = Number(first((l) => l.quantity, (v) => v.trim() !== "") ?? "");
    const configurable = first((l) => l.configurable.trim(), (v) => v !== "") ?? "";
    const bom = first((l) => l.bom.trim(), (v) => v !== "") ?? "";
    const accessories = first((l) => l.accessories.trim(), (v) => v !== "") ?? "";
    const readStart = startText ? parseFormDate(startText).date : null;
    const startDate = readStart && plausibleDate(readStart) ? readStart : null;
    const readEnd = endText ? parseFormDate(endText).date : null;
    const endDate = readEnd && plausibleDate(readEnd) ? readEnd : null;
    const maxRedemptions = /^\d+$/.test(maxText.trim()) ? Number(maxText.trim()) : null;
    const pointValues = lines.map((l) => l.points).filter((p): p is number => p !== null);

    const request: IncrementalRequest = {
      schemaVersion: 1,
      sku,
      markets,
      titles,
      ...(region === "MX" ? { sourceTitle: byKey.get("source")?.title.trim() ?? "" } : {}),
      programming: {},
      savings,
      titleSavings: Object.fromEntries(REGION_MARKETS[region].map((m) => [m, stated(m)])) as Partial<Record<IncrementalMarket, number | null>>,
      prices,
      points: pointValues[0] ?? null,
      coupon: { code: code.trim(), startDate, endDate, maxRedemptions },
      configurable,
      bom,
      quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : null,
      accessories: noneLike(accessories) ? [] : splitSkus(accessories),
      imageSkus: splitSkus(first((l) => l.images, (v) => v.trim() !== "") ?? ""),
      disqualifyingSkus: [],
      cancelled: struck,
      hidden: true,
    };

    const issues: ParseIssue[] = [];
    if (!/^\d+$/.test(sku)) issues.push(issue("error", "sku", sku ? `SKU "${sku}" is not a number.` : "No SKU number."));
    if (struck) {
      issues.push(issue("info", "cancelled", "Cancelled: struck through in the request workbook. Nothing to build."));
      requests.push({ request, issues });
      return;
    }
    // The code: six letters or digits, like the form says.
    if (!code.trim()) issues.push(issue("error", "coupon.code", "No coupon code."));
    else if (!/^[A-Za-z0-9]+$/.test(code.trim())) issues.push(issue("warning", "coupon.code", `Coupon code "${code.trim()}" has characters other than letters and digits.`));
    else if (code.trim().length !== 6) issues.push(issue("warning", "coupon.code", `Coupon code "${code.trim()}" is ${code.trim().length} characters; the form asks for 6.`));
    // Only the start date matters to the content team: it sets the sprint. The end date and the redemption limit are kept for reference, not checked.
    if (startText && !readStart) issues.push(issue("warning", "coupon.dates", `The start date "${startText}" could not be read.`));
    else if (readStart && !startDate) issues.push(issue("warning", "coupon.dates", `The start date reads as ${readStart}, which is not a plausible coupon date (a number such as a year typed into a date cell?).`));
    else if (!startText) issues.push(issue("warning", "coupon.dates", "No start date, so the sprint cannot be worked out."));

    // A choice coupon ("Yes", with the SKUs to choose from in the BOM) and a single-product coupon ("No") should agree with the BOM.
    const bomSkus = splitSkus(bom);
    if (/^no$/i.test(configurable.trim()) && bomSkus.length > 1) issues.push(issue("warning", "configurable", `Configurable is No but the BOM lists ${bomSkus.length} SKUs (${bomSkus.join(", ")}).`));
    else if (/^yes$/i.test(configurable.trim()) && bomSkus.length < 2) issues.push(issue("warning", "configurable", `Configurable is Yes but the BOM lists ${bomSkus.length === 1 ? "only one SKU" : "no SKUs"} to choose from.`));

    if (!markets.length) issues.push(issue("error", "markets", region === "MX" ? "The Mexico rows have no content." : "No US or Canadian rows have any content."));
    else if (region === "NA" && markets.length === 1) issues.push(issue("info", "markets", `${markets[0]} only: the ${markets[0] === "US" ? "Canadian" : "US"} rows are blank.`));
    for (const m of markets) {
      if ((savings[m] ?? null) === null) issues.push(issue("error", `savings.${m}`, `No Pack Savings for ${m}.`));
      for (const k of keysOf(m)) {
        const line = byKey.get(k);
        const label = LABEL[k] ?? k;
        if (!line?.title.trim()) {
          // The English source text of a Mexico coupon is a reference, not something the customer sees, so it is not required.
          if (k !== "source") issues.push(issue("error", `title.${k}`, `No ${label} title.`));
          continue;
        }
        // The title is what the customer reads: it should state the savings in this row's savings column, and nothing malformed.
        const amounts = couponTitleAmounts(line.title);
        if (!amounts.length) issues.push(issue("warning", `title.${k}`, `${label}: the title states no amount ("${line.title.trim()}").`));
        else if (amounts.includes(0) && line.savings !== 0) {
          // "Économisez 00 $6.20 sur ..." has the amount after a leftover "00 $"; "Économisez 00 $ sur ..." has no amount at all.
          const real = amounts.filter((a) => a > 0);
          issues.push(issue("warning", `title.${k}`, real.length
            ? `${label}: the title has a stray "00 $" in front of the amount ("${line.title.trim()}").`
            : `${label}: the title states no real amount, only a "00 $" fragment ("${line.title.trim()}").`));
        }
        else if (line.savings !== null && !amounts.some((a) => near(a, line.savings!))) issues.push(issue("warning", `title.${k}`, `${label}: the title says ${amounts.map(money).join(" / ")} but Savings is ${money(line.savings)}.`));
      }
      // The rows of a market are the same offer.
      const marketRows = keysOf(m).map((k) => byKey.get(k)).filter((l): l is Line => Boolean(l));
      for (const [key, label] of [["savings", "Savings"], ["price", "Price"], ["points", "Points"]] as const) {
        const values = marketRows.map((l) => l[key]).filter((v): v is number => v !== null);
        if (values.length > 1 && values.some((v) => !near(v, values[0]))) issues.push(issue("warning", `${key}.${m}`, `The ${m} rows do not agree on ${label}: ${marketRows.filter((l) => l[key] !== null).map((l) => `${LABEL[l.key]} ${l[key]}`).join(", ")}.`));
      }
    }
    if (new Set(pointValues).size > 1) issues.push(issue("warning", "points", `The rows give different Points: ${[...new Set(pointValues)].join(", ")}.`));
    requests.push({ request, issues });
  });
  if (!requests.length) {
    throw new Error(region === "MX"
      ? 'No coupons were found. Each coupon should be a block that starts with a "Coupon SKU:" row over a "Product Title" heading, with an MX English and an MX Spanish row.'
      : 'No coupons were found. Each coupon should be a block that starts with a "SKU:" row over a "Product Title" heading.');
  }
  return { requests };
}
