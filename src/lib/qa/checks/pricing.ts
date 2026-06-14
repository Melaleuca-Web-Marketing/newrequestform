import { QA_STEP } from "../context";
import type { QaCheck, QaFinding } from "../types";
import { cultureField, marketLabel } from "./helpers";

const HIGH_SAVINGS_THRESHOLD = 500;

/** Savings present but not a valid number → error. */
export const nonNumericSavings: QaCheck = {
  id: "pricing.nonNumericSavings",
  run: (ctx) => {
    const findings: QaFinding[] = [];
    for (const culture of ctx.cultures) {
      const raw = (cultureField(ctx.data, "savingsAmount", culture) ?? "").trim();
      if (raw && !Number.isFinite(Number(raw))) {
        findings.push({
          checkId: "pricing.nonNumericSavings",
          severity: "error",
          message: `${marketLabel(culture)} savings amount isn't a number.`,
          detail: `Got "${raw}".`,
          stepIndex: QA_STEP.Savings,
        });
      }
    }
    return findings;
  },
};

/** Savings above a sanity threshold → warning (likely extra-zero typo). */
export const veryHighSavings: QaCheck = {
  id: "pricing.veryHighSavings",
  run: (ctx) => {
    const findings: QaFinding[] = [];
    for (const culture of ctx.cultures) {
      const raw = (cultureField(ctx.data, "savingsAmount", culture) ?? "").trim();
      const num = Number(raw);
      if (raw && Number.isFinite(num) && num > HIGH_SAVINGS_THRESHOLD) {
        findings.push({
          checkId: "pricing.veryHighSavings",
          severity: "warning",
          message: `${marketLabel(culture)} savings of $${num} looks unusually high.`,
          detail: "Double-check for an extra zero.",
          stepIndex: QA_STEP.Savings,
        });
      }
    }
    return findings;
  },
};

/** UOM value present but not numeric → warning. */
export const nonNumericUom: QaCheck = {
  id: "pricing.nonNumericUom",
  run: (ctx) => {
    const findings: QaFinding[] = [];
    for (const culture of ctx.cultures) {
      const raw = (cultureField(ctx.data, "unitOfMeasureValue", culture) ?? "").trim();
      if (raw && !Number.isFinite(Number(raw))) {
        findings.push({
          checkId: "pricing.nonNumericUom",
          severity: "warning",
          message: `${marketLabel(culture)} unit-of-measure value isn't a number.`,
          detail: `Got "${raw}" — the number and unit are separate fields (e.g. 8 and "fl oz").`,
          stepIndex: QA_STEP.Savings,
        });
      }
    }
    return findings;
  },
};

/** Savings present and parses to exactly 0 → info. */
export const zeroSavings: QaCheck = {
  id: "pricing.zeroSavings",
  run: (ctx) => {
    const findings: QaFinding[] = [];
    for (const culture of ctx.cultures) {
      const raw = (cultureField(ctx.data, "savingsAmount", culture) ?? "").trim();
      if (raw && Number.isFinite(Number(raw)) && Number(raw) === 0) {
        findings.push({
          checkId: "pricing.zeroSavings",
          severity: "info",
          message: `${marketLabel(culture)} savings amount is $0.`,
          detail: "Leave blank instead if this market isn't on sale.",
          stepIndex: QA_STEP.Savings,
        });
      }
    }
    return findings;
  },
};
