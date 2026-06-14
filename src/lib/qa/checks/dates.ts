import { QA_STEP } from "../context";
import type { QaCheck, QaFinding } from "../types";
import { cultureField, marketLabel, parseDate, startOfDay } from "./helpers";

/** Off-sale date already in the past (sale ended) → error. */
export const offSalePassed: QaCheck = {
  id: "dates.offSalePassed",
  run: (ctx) => {
    const today = startOfDay(ctx.today);
    const findings: QaFinding[] = [];
    for (const culture of ctx.cultures) {
      const off = parseDate(cultureField(ctx.data, "offSaleDate", culture));
      if (off && off < today) {
        findings.push({
          checkId: "dates.offSalePassed",
          severity: "error",
          message: `${marketLabel(culture)} sale end date is already in the past.`,
          stepIndex: QA_STEP.Savings,
        });
      }
    }
    return findings;
  },
};

/** End before start → error (zod also blocks save; reported for summary). */
export const endBeforeStart: QaCheck = {
  id: "dates.endBeforeStart",
  run: (ctx) => {
    const findings: QaFinding[] = [];
    for (const culture of ctx.cultures) {
      const on = parseDate(cultureField(ctx.data, "onSaleDate", culture));
      const off = parseDate(cultureField(ctx.data, "offSaleDate", culture));
      if (on && off && off < on) {
        findings.push({
          checkId: "dates.endBeforeStart",
          severity: "error",
          message: `${marketLabel(culture)} sale ends before it starts.`,
          stepIndex: QA_STEP.Savings,
        });
      }
    }
    return findings;
  },
};

/** On-sale start in the past → warning. */
export const startInPast: QaCheck = {
  id: "dates.startInPast",
  run: (ctx) => {
    const today = startOfDay(ctx.today);
    const findings: QaFinding[] = [];
    for (const culture of ctx.cultures) {
      const on = parseDate(cultureField(ctx.data, "onSaleDate", culture));
      if (on && on < today) {
        findings.push({
          checkId: "dates.startInPast",
          severity: "warning",
          message: `${marketLabel(culture)} sale start date is in the past.`,
          stepIndex: QA_STEP.Savings,
        });
      }
    }
    return findings;
  },
};

/** Has a start, no end, and the per-market "No end date" toggle is OFF → info. */
export const missingEndNoOngoing: QaCheck = {
  id: "dates.missingEndNoOngoing",
  run: (ctx) => {
    const findings: QaFinding[] = [];
    for (const culture of ctx.cultures) {
      const on = parseDate(cultureField(ctx.data, "onSaleDate", culture));
      const off = parseDate(cultureField(ctx.data, "offSaleDate", culture));
      const ongoing = ctx.ongoingByCulture[culture] ?? false;
      if (on && !off && !ongoing) {
        findings.push({
          checkId: "dates.missingEndNoOngoing",
          severity: "info",
          message: `${marketLabel(culture)} has a start date but no end date.`,
          detail: 'Turn on "No end date" if the sale is ongoing, or add an end date.',
          stepIndex: QA_STEP.Savings,
        });
      }
    }
    return findings;
  },
};
