import type { Workbook } from "exceljs";
import { crossCheck, parseEuSkuWorkbook } from "./euSkuRequest";
import { toSkuRequest } from "./euToSku";
import { EU_VIP_ENTITY, isVipEntity, validateSkuRequest, type ParseIssue, type SkuRequest } from "./skuModel";

export { EU_VIP_ENTITY, isVipEntity };

/**
 * EU VIP SKUs: the EU SKU Request Form for a "VIP Special" pack. It sits between an EU limited-time SKU and an Incremental: like
 * a limited-time SKU it has a product name, a mini title, savings per market, a stamp (VIP) and an image, and like an Incremental
 * it is a hidden SKU that customers are offered rather than browse to, so it has no short or long description. The form is the
 * same workbook as a regular EU SKU with those sections removed, so it is read by the same parser and held to different rules.
 */

export const EU_VIP_FORMAT_ID = "EU_VIP_FORM";

const issue = (severity: ParseIssue["severity"], field: string, message: string): ParseIssue => ({ severity, field, message });

/**
 * A form can lose a language's heading while keeping its content (the Diamond Brite form has no "LT" over a Lithuanian column).
 * When the file name lists exactly one language the headings lack, and the column after the last heading has a product name,
 * give that column the missing heading so it is read, and say so, instead of dropping the language's content.
 */
export function repairMissingLocaleHeading(workbook: Workbook, fileName: string): ParseIssue[] {
  const ws = workbook.getWorksheet("SKU Request Form") ?? workbook.worksheets[0];
  if (!ws) return [];
  const listed = (fileName.match(/_EN(?:_[A-Z]{2})*(?=[\s._(]|$)/)?.[0] ?? "").split("_").filter((code) => /^[A-Z]{2}$/.test(code) && code !== "EN");
  const text = (value: unknown) => {
    if (value == null) return "";
    if (typeof value === "object") {
      const o = value as { richText?: { text: string }[]; text?: string; result?: unknown };
      return o.richText ? o.richText.map((r) => r.text).join("") : typeof o.text === "string" ? o.text : o.result != null ? String(o.result) : "";
    }
    return String(value);
  };
  let headerRow = 0;
  const headed = new Map<number, string>();
  ws.eachRow((row, n) => {
    if (headerRow || n >= 40) return;
    const cells = new Map<number, string>();
    row.eachCell({ includeEmpty: false }, (cell, col) => {
      const value = text(cell.value).replace(/\s+/g, " ").trim();
      if (col >= 3 && value.length <= 20 && /^(gb|en|nl|de|at|pl|lt)/i.test(value)) cells.set(col, value);
    });
    if ([...cells.values()][0] && /^(gb|en)/i.test([...cells.values()][0])) {
      headerRow = n;
      for (const [col, value] of cells) headed.set(col, value);
    }
  });
  if (!headerRow || !headed.size) return [];
  const has = (code: string) => [...headed.values()].some((h) => h.toUpperCase().startsWith(code === "DE" ? "DE" : code));
  const missing = listed.filter((code) => ["NL", "DE", "PL", "LT"].includes(code) && !has(code));
  if (missing.length !== 1) return [];
  const column = Math.max(...headed.keys()) + 1;
  let nameRow = 0;
  ws.eachRow((row, n) => { if (!nameRow && /^product name/i.test(text(row.getCell(1).value).trim())) nameRow = n; });
  if (!nameRow || !text(ws.getCell(nameRow, column).value).trim()) return [];
  ws.getCell(headerRow, column).value = missing[0];
  return [issue("warning", "locales", `Column ${ws.getColumn(column).letter} has content but no language heading. It was read as ${missing[0]} because the file name lists ${missing[0]}; check it.`)];
}

const percentIn = (title: string) => title.match(/(\d+(?:[.,]\d+)?)\s*%/)?.[1].replace(",", ".") ?? null;

/** What a VIP form must have beyond the shared rules. */
export function validateVip(request: SkuRequest): ParseIssue[] {
  const issues: ParseIssue[] = [];
  if (!request.stamps.some((s) => /^vip$/i.test(s))) issues.push(issue("error", "stamps", "A VIP SKU needs the VIP stamp."));
  else if (request.stamps.length > 1) issues.push(issue("warning", "stamps", `The form says to select one stamp, but ${request.stamps.length} are selected: ${request.stamps.join(", ")}.`));
  if (!request.categoriesRaw.trim()) issues.push(issue("warning", "category", 'No category. VIP specials are listed under "Extra Savings - VIP Specials".'));
  else if (!/vip special/i.test(request.categoriesRaw)) issues.push(issue("warning", "category", `The category is "${request.categoriesRaw.replace(/\s+/g, " ").trim()}", not the VIP Specials category.`));
  for (const v of request.variants) {
    if (v.productName && !/\bvip\b/i.test(v.productName)) issues.push(issue("warning", `productName.${v.id}`, `The ${v.label} product name does not mention VIP.`));
    if (!v.miniTitle) issues.push(issue("warning", `miniTitle.${v.id}`, `No mini title for ${v.label}.`));
  }
  // The title states the discount as a percentage ("Save 25%"); every language should state the same one.
  const percents = request.variants.filter((v) => v.productName).map((v) => ({ v, pct: percentIn(v.productName) }));
  for (const { v, pct } of percents) if (pct === null) issues.push(issue("warning", `productName.${v.id}`, `The ${v.label} product name states no percentage saving.`));
  const distinct = [...new Set(percents.flatMap(({ pct }) => (pct === null ? [] : [pct])))];
  if (distinct.length > 1) issues.push(issue("warning", "productName", `The product names state different savings: ${percents.filter((p) => p.pct !== null).map(({ v, pct }) => `${v.label} ${pct}%`).join(", ")}.`));
  return issues;
}

export function parseEuVipWorkbook(workbook: Workbook, fileName: string, folder: string): { request: SkuRequest; issues: ParseIssue[] } {
  const repaired = repairMissingLocaleHeading(workbook, fileName);
  const eu = parseEuSkuWorkbook(workbook, { descriptionsOptional: true });
  const request = { ...toSkuRequest(eu), format: EU_VIP_FORMAT_ID };
  const issues = [
    ...repaired,
    ...eu.issues,
    ...validateSkuRequest(request, { knownStamps: eu.referenceStamps, descriptionsRequired: false }),
    ...crossCheck(eu, fileName, folder),
    ...validateVip(request),
  ];
  return { request, issues };
}
