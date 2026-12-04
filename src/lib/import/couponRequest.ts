import type { Row, Workbook } from "exceljs";
import { parseFormDate } from "./fieldParsers";
import { amount, cellText, isStruck, type IncrementalCulture, type IncrementalMarket, type IncrementalRequest } from "./incrementalRequest";
import type { ParseIssue } from "./skuModel";

/**
 * US/Canada Coupons: the "Coupon Programming Request" workbook. Each coupon is a block of rows: the SKU, a 6-character coupon code,
 * start and end dates and a redemption limit down column A/B, then one row per language (US English, US Spanish, Canada English,
 * Canada French) with the title, price, points and savings. A coupon is a hidden SKU like an Incremental, but its Pack Savings is a
 * CMS field, and its code goes in the CMS's legacy "Tips & Tricks" field. Each sheet also holds blank template blocks, which are not
 * requests. A block struck through is a cancelled coupon.
 *
 * Teams fill the form in two ways: values in column B, or typed into the label cell ("SKU: 78975", "Start Date: 11/01/2026").
 */

const CULTURES = ["enUS", "esUS", "enCA", "frCA"] as const;
const MARKET_OF: Record<(typeof CULTURES)[number], IncrementalMarket> = { enUS: "US", esUS: "US", enCA: "CA", frCA: "CA" };
const CULTURE_LABEL: Record<(typeof CULTURES)[number], string> = { enUS: "US English", esUS: "US Spanish", enCA: "Canada English", frCA: "Canada French" };

function cultureOf(label: string): (typeof CULTURES)[number] | null {
  const text = label.trim().toLowerCase();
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

interface Line { culture: (typeof CULTURES)[number]; title: string; price: number | null; points: number | null; savings: number | null; configurable: string; bom: string; quantity: string; accessories: string; images: string }

export interface ParsedCoupons {
  requests: { request: IncrementalRequest; issues: ParseIssue[] }[];
}

export function parseCouponWorkbook(workbook: Workbook): ParsedCoupons {
  const sheet = workbook.getWorksheet("Coupons") ?? workbook.worksheets[0];
  if (!sheet) throw new Error("This workbook has no sheets.");
  // A block starts at a "SKU:" row whose column D is the "Product Title" heading, and runs to the next one.
  const starts: number[] = [];
  for (let r = 1; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    if (/^sku\s*:?/i.test(cellText(row.getCell(1))) && /product title/i.test(cellText(row.getCell(4)))) starts.push(r);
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
      const culture = cultureOf(cellText(row.getCell(3)));
      if (culture) {
        const t = (col: number) => cellText(row.getCell(col));
        lines.push({ culture, title: t(4), price: amount(t(6)), points: amount(t(7)), savings: amount(t(8)), configurable: t(9), bom: t(10), quantity: t(11), accessories: t(12), images: t(13) });
      }
      if ([1, 2, 3].some((col) => isStruck(row.getCell(col)))) struck = true;
    }
    const sku = valueOf(rows[0], /^sku/i).replace(/\.0+$/, "");
    // The sheet holds spare template blocks: no SKU, no code, and no real savings (the template pre-fills "0,00 $").
    if (!sku && !code && lines.every((l) => !l.savings)) return;

    const byCulture = new Map(lines.map((l) => [l.culture, l]));
    const has = (c: (typeof CULTURES)[number]) => Boolean(byCulture.get(c)?.title.trim() || byCulture.get(c)?.savings !== null && byCulture.get(c)?.savings !== undefined);
    const markets = (["US", "CA"] as const).filter((m) => CULTURES.some((c) => MARKET_OF[c] === m && has(c)));
    const first = <T,>(pick: (l: Line) => T, ok: (v: T) => boolean, order: readonly (typeof CULTURES)[number][] = CULTURES) => order.map((c) => byCulture.get(c)).filter((l): l is Line => Boolean(l)).map(pick).find(ok);
    const forMarket = (m: IncrementalMarket, pick: (l: Line) => number | null) => first(pick, (v) => v !== null, CULTURES.filter((c) => MARKET_OF[c] === m)) ?? null;
    const titles = Object.fromEntries(CULTURES.map((c) => [c, byCulture.get(c)?.title.trim() ?? ""])) as Record<IncrementalCulture, string>;
    const savings = { US: forMarket("US", (l) => l.savings), CA: forMarket("CA", (l) => l.savings) };
    const prices = { US: forMarket("US", (l) => l.price), CA: forMarket("CA", (l) => l.price) };
    const stated = (m: IncrementalMarket) => {
      const line = byCulture.get(m === "US" ? "enUS" : "enCA");
      const amounts = couponTitleAmounts(line?.title ?? "").filter((a) => a > 0);
      const target = savings[m as "US" | "CA"];
      return (target !== null ? amounts.find((a) => near(a, target)) : undefined) ?? amounts[0] ?? null;
    };
    const quantity = Number(first((l) => l.quantity, (v) => v.trim() !== "") ?? "");
    const configurable = first((l) => l.configurable.trim(), (v) => v !== "") ?? "";
    const accessories = first((l) => l.accessories.trim(), (v) => v !== "") ?? "";
    const startDate = startText ? parseFormDate(startText).date : null;
    const endDate = endText ? parseFormDate(endText).date : null;
    const maxRedemptions = /^\d+$/.test(maxText.trim()) ? Number(maxText.trim()) : null;
    const pointValues = lines.map((l) => l.points).filter((p): p is number => p !== null);

    const request: IncrementalRequest = {
      schemaVersion: 1,
      sku,
      markets,
      titles,
      programming: {},
      savings,
      titleSavings: { US: stated("US"), CA: stated("CA") },
      prices,
      points: pointValues[0] ?? null,
      coupon: { code: code.trim(), startDate, endDate, maxRedemptions },
      configurable,
      bom: first((l) => l.bom.trim(), (v) => v !== "") ?? "",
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
    if (startText && !startDate) issues.push(issue("warning", "coupon.dates", `The start date "${startText}" could not be read.`));
    if (!startText) issues.push(issue("warning", "coupon.dates", "No start date, so the sprint cannot be worked out."));

    if (!markets.length) issues.push(issue("error", "markets", "No US or Canadian rows have any content."));
    else if (markets.length === 1) issues.push(issue("info", "markets", `${markets[0]} only: the ${markets[0] === "US" ? "Canadian" : "US"} rows are blank.`));
    for (const m of markets) {
      if (savings[m as "US" | "CA"] === null) issues.push(issue("error", `savings.${m}`, `No Pack Savings for ${m}.`));
      for (const c of CULTURES.filter((x) => MARKET_OF[x] === m)) {
        const line = byCulture.get(c);
        if (!line?.title.trim()) { issues.push(issue("error", `title.${c}`, `No ${CULTURE_LABEL[c]} title.`)); continue; }
        // The title is what the customer reads: it should state the savings in this row's savings column, and nothing malformed.
        const amounts = couponTitleAmounts(line.title);
        if (!amounts.length) issues.push(issue("warning", `title.${c}`, `${CULTURE_LABEL[c]}: the title states no amount ("${line.title.trim()}").`));
        else if (amounts.includes(0) && line.savings !== 0) {
          // "Économisez 00 $6.20 sur ..." has the amount after a leftover "00 $"; "Économisez 00 $ sur ..." has no amount at all.
          const real = amounts.filter((a) => a > 0);
          issues.push(issue("warning", `title.${c}`, real.length
            ? `${CULTURE_LABEL[c]}: the title has a stray "00 $" in front of the amount ("${line.title.trim()}").`
            : `${CULTURE_LABEL[c]}: the title states no real amount, only a "00 $" fragment ("${line.title.trim()}").`));
        }
        else if (line.savings !== null && !amounts.some((a) => near(a, line.savings!))) issues.push(issue("warning", `title.${c}`, `${CULTURE_LABEL[c]}: the title says ${amounts.map(money).join(" / ")} but Savings is ${money(line.savings)}.`));
      }
      // The two languages of a market are the same offer.
      const rows = CULTURES.filter((x) => MARKET_OF[x] === m).map((c) => byCulture.get(c)).filter((l): l is Line => Boolean(l));
      for (const [key, label] of [["savings", "Savings"], ["price", "Price"], ["points", "Points"]] as const) {
        const values = rows.map((l) => l[key]).filter((v): v is number => v !== null);
        if (values.length > 1 && values.some((v) => !near(v, values[0]))) issues.push(issue("warning", `${key === "points" ? "points" : key === "price" ? "price" : "savings"}.${m}`, `The ${m} languages do not agree on ${label}: ${rows.filter((l) => l[key] !== null).map((l) => `${CULTURE_LABEL[l.culture]} ${l[key]}`).join(", ")}.`));
      }
    }
    if (new Set(pointValues).size > 1) issues.push(issue("warning", "points", `The rows give different Points: ${[...new Set(pointValues)].join(", ")}.`));
    requests.push({ request, issues });
  });
  if (!requests.length) throw new Error('No coupons were found. Each coupon should be a block that starts with a "SKU:" row over a "Product Title" heading.');
  return { requests };
}
