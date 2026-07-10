import { QA_STEP } from "../context";
import type {
  QaCheck,
  QaFinding,
  QaSkuSetupDatedRow,
  QaSkuSetupPointsRow,
  QaSkuSetupPricingRow,
} from "../types";
import { cultureField, normalizeSku } from "./helpers";

const DAY_MS = 24 * 60 * 60 * 1000;

function parseDateOnly(value: string | null | undefined): number | null {
  if (!value) return null;
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return null;
  return Date.UTC(year, month - 1, day);
}

function formatWindow(startDate: string | null, endDate: string | null) {
  return `${formatDisplayDate(startDate) || "no start"} to ${formatDisplayDate(endDate) || "open ended"}`;
}

function formatDisplayDate(value: string | null | undefined) {
  if (!value) return "";
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return value;
  return `${String(month).padStart(2, "0")}/${String(day).padStart(2, "0")}/${String(year).slice(-2)}`;
}

function describeRows<T extends QaSkuSetupDatedRow>(
  rows: T[],
  getLabel: (row: T) => string | null | undefined
) {
  return rows
    .slice(0, 4)
    .map((row) => {
      const label = getLabel(row);
      return `${label ? `${label}: ` : ""}${formatWindow(row.startDate, row.endDate)}`;
    })
    .join("; ");
}

function describePricingRows(rows: QaSkuSetupPricingRow[]) {
  return describeRows(rows, (row) => {
    const price = row.price == null ? "no price" : row.price.toFixed(2);
    return `${row.priceType || "Price"} ${price}`;
  });
}

function describePointRows(rows: QaSkuSetupPointsRow[]) {
  return describeRows(rows, (row) => {
    const value = row.value == null ? "no value" : String(row.value);
    return `${row.productPointsType || "Points"} ${value}`;
  });
}

function passFinding(message: string, detail: string): QaFinding {
  return {
    checkId: "skuSetup.pass",
    severity: "info",
    outcome: "pass",
    message,
    detail,
    stepIndex: QA_STEP.Savings,
  };
}

function rowActiveOnDate(row: QaSkuSetupDatedRow, date: string) {
  const target = parseDateOnly(date);
  if (target == null) return false;
  const start = parseDateOnly(row.startDate) ?? Number.NEGATIVE_INFINITY;
  const end = parseDateOnly(row.endDate) ?? Number.POSITIVE_INFINITY;
  return start <= target && end >= target;
}

function rowNotExpiredBefore(row: QaSkuSetupDatedRow, date: string) {
  const target = parseDateOnly(date);
  if (target == null) return true;
  const end = parseDateOnly(row.endDate) ?? Number.POSITIVE_INFINITY;
  return end >= target;
}

function rowsRelevantToWindow<T extends QaSkuSetupDatedRow>(
  rows: T[],
  startDate: string,
  endDate: string | null
) {
  const start = parseDateOnly(startDate);
  const end = endDate ? parseDateOnly(endDate) : null;
  return rows.filter((row) => {
    if (start != null && !rowNotExpiredBefore(row, startDate)) return false;
    if (end != null) {
      const rowStart = parseDateOnly(row.startDate) ?? Number.NEGATIVE_INFINITY;
      return rowStart <= end;
    }
    return true;
  });
}

function rowsCoverWindow(rows: QaSkuSetupDatedRow[], startDate: string, endDate: string | null) {
  const start = parseDateOnly(startDate);
  if (start == null) return false;
  if (!endDate) return rows.some((row) => rowActiveOnDate(row, startDate));

  const end = parseDateOnly(endDate);
  if (end == null || end < start) return false;

  const intervals = rows
    .map((row) => ({
      start: parseDateOnly(row.startDate) ?? Number.NEGATIVE_INFINITY,
      end: parseDateOnly(row.endDate) ?? Number.POSITIVE_INFINITY,
    }))
    .filter((row) => row.end >= start)
    .sort((a, b) => a.start - b.start);

  let cursor = start;
  for (const interval of intervals) {
    if (interval.start > cursor) break;
    if (interval.end < cursor) continue;
    if (interval.end >= end) return true;
    cursor = interval.end + DAY_MS;
  }

  return false;
}

function requestedLiveWindow(
  culture: string,
  goLiveDate: string | null,
  ctx: Parameters<QaCheck["run"]>[0]
) {
  const requestedStart = cultureField(ctx.data, "onSaleDate", culture) || goLiveDate;
  const requestedEnd = cultureField(ctx.data, "offSaleDate", culture) || null;
  return { requestedStart, requestedEnd };
}

export const globalProductSetup: QaCheck = {
  id: "skuSetup.globalProductInfo",
  run: async (ctx) => {
    const sku = normalizeSku(ctx.data.skuNumber ?? "");
    if (!sku) return [];

    const setup = await ctx.checkSkuSetup(sku, ctx.cultures);
    if (!setup) {
      return [
        {
          checkId: "skuSetup.globalProductInfo",
          severity: "info",
          message: "SKU setup check could not run.",
          detail: "The Global Product Info API is unavailable or not configured. Re-run quality checks later.",
          stepIndex: QA_STEP.Finalize,
        },
      ];
    }

    const findings: QaFinding[] = [];
    for (const country of setup.countries) {
      if (country.error) {
        findings.push({
          checkId: "skuSetup.globalProductInfo",
          severity: "info",
          message: `${country.label} SKU setup could not be checked.`,
          detail: country.error,
          stepIndex: QA_STEP.Finalize,
        });
        continue;
      }

      if (!country.found) {
        findings.push({
          checkId: "skuSetup.globalProductInfo",
          severity: "warning",
          message: `${country.label} has no Global Product Info setup for SKU ${setup.sku}.`,
          detail: "No ProductService data was returned for this market.",
          stepIndex: QA_STEP.Product,
          field: "skuNumber",
        });
        continue;
      }

      const { requestedStart, requestedEnd } = requestedLiveWindow(
        country.culture,
        setup.goLiveDate,
        ctx
      );
      if (!requestedStart) {
        findings.push({
          checkId: "skuSetup.globalProductInfo",
          severity: "info",
          message: `${country.label} setup dates could not be fully checked.`,
          detail: "Add a Work Request go-live date or market on-sale date to compare ProductService setup.",
          stepIndex: QA_STEP.Savings,
        });
        continue;
      }

      const webRows = country.webChannelAvailability.filter((row) =>
        (row.salesChannel ?? "").toLowerCase().includes("web")
      );
      const webComparisonDate = setup.goLiveDate ?? requestedStart;
      const unexpiredWebRows = webRows.filter((row) =>
        rowNotExpiredBefore(row, webComparisonDate)
      );

      if (!webRows.length) {
        findings.push({
          checkId: "skuSetup.webAvailability",
          severity: "warning",
          message: `${country.label} has no Web Sales Channel Availability row.`,
          detail: "ProductService returned no available Web sales channel setup for this SKU.",
          stepIndex: QA_STEP.Savings,
        });
      } else if (!unexpiredWebRows.length) {
        findings.push({
          checkId: "skuSetup.webAvailability",
          severity: "warning",
          message: `${country.label} has no unexpired Web Sales Channel Availability row.`,
          detail: `Expired Web rows ignored: ${describeRows(webRows, (row) => row.salesChannel)}.`,
          stepIndex: QA_STEP.Savings,
        });
      } else if (
        setup.goLiveDate &&
        !unexpiredWebRows.some((row) => rowActiveOnDate(row, setup.goLiveDate!))
      ) {
        findings.push({
          checkId: "skuSetup.webAvailability",
          severity: "warning",
          message: `${country.label} Web availability is not active on the Work Request go-live date.`,
          detail: `Work Request go-live: ${formatDisplayDate(setup.goLiveDate)}. Unexpired Web rows: ${describeRows(unexpiredWebRows, (row) => row.salesChannel)}.`,
          stepIndex: QA_STEP.Savings,
        });
      } else if (setup.goLiveDate) {
        findings.push(
          passFinding(
            `${country.label} Web availability is active on the Work Request go-live date.`,
            `Work Request go-live: ${formatDisplayDate(setup.goLiveDate)}. Unexpired Web rows: ${describeRows(unexpiredWebRows, (row) => row.salesChannel)}.`
          )
        );
      }

      const hasWebRowActiveOnGoLive =
        setup.goLiveDate &&
        unexpiredWebRows.some((row) => rowActiveOnDate(row, setup.goLiveDate!));

      if (
        unexpiredWebRows.length &&
        !hasWebRowActiveOnGoLive &&
        !unexpiredWebRows.some((row) => row.available === true)
      ) {
        findings.push({
          checkId: "skuSetup.webAvailabilityFlag",
          severity: "info",
          message: `${country.label} Web availability rows are currently marked unavailable.`,
          detail: `Unexpired Web rows: ${describeRows(unexpiredWebRows, (row) => row.salesChannel)}.`,
          stepIndex: QA_STEP.Savings,
        });
      }

      const relevantPricingRows = rowsRelevantToWindow(
        country.pricing,
        requestedStart,
        requestedEnd
      );
      const relevantPointRows = rowsRelevantToWindow(
        country.productPoints,
        requestedStart,
        requestedEnd
      );

      if (!rowsCoverWindow(relevantPricingRows, requestedStart, requestedEnd)) {
        findings.push({
          checkId: "skuSetup.pricing",
          severity: "warning",
          message: `${country.label} does not have active pricing for the requested live window.`,
          detail: `Requested live window: ${formatWindow(requestedStart, requestedEnd)}. Unexpired pricing rows: ${describePricingRows(relevantPricingRows) || "none"}.`,
          stepIndex: QA_STEP.Savings,
        });
      } else {
        findings.push(
          passFinding(
            `${country.label} pricing is active for the requested live window.`,
            `Requested live window: ${formatWindow(requestedStart, requestedEnd)}. Unexpired pricing rows: ${describePricingRows(relevantPricingRows)}.`
          )
        );
      }

      if (!rowsCoverWindow(relevantPointRows, requestedStart, requestedEnd)) {
        findings.push({
          checkId: "skuSetup.points",
          severity: "warning",
          message: `${country.label} does not have active points for the requested live window.`,
          detail: `Requested live window: ${formatWindow(requestedStart, requestedEnd)}. Unexpired points rows: ${describePointRows(relevantPointRows) || "none"}.`,
          stepIndex: QA_STEP.Savings,
        });
      } else {
        findings.push(
          passFinding(
            `${country.label} points are active for the requested live window.`,
            `Requested live window: ${formatWindow(requestedStart, requestedEnd)}. Unexpired points rows: ${describePointRows(relevantPointRows)}.`
          )
        );
      }
    }

    return findings;
  },
};
