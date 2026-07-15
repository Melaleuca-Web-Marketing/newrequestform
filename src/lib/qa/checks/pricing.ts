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
export const canadaImperialUom: QaCheck = {
  id: "pricing.canadaImperialUom",
  run: (ctx) => {
    if (!ctx.cultures.includes("enCA")) return [];
    const title = (cultureField(ctx.data, "unitOfMeasureTitle", "enCA") ?? "").trim();
    if (title.toLowerCase().replace(/\./g, "") !== "fl oz") return [];

    return [
      {
        checkId: "pricing.canadaImperialUom",
        severity: "warning",
        message: "Canada unit of measure is fl oz.",
        detail: "Canada product sizes should usually be metric. Check this if values were copied from the US market.",
        stepIndex: QA_STEP.Savings,
        field: "unitOfMeasureTitleenCA",
      },
    ];
  },
};

export const canadaSavingsNeedsReview: QaCheck = {
  id: "pricing.canadaSavingsNeedsReview",
  run: (ctx) => {
    if (!ctx.cultures.includes("enUS") || !ctx.cultures.includes("enCA")) return [];
    const usRaw = (cultureField(ctx.data, "savingsAmount", "enUS") ?? "").trim();
    const caRaw = (cultureField(ctx.data, "savingsAmount", "enCA") ?? "").trim();
    const us = Number(usRaw);
    const ca = Number(caRaw);

    if (!usRaw || !Number.isFinite(us) || us <= 0) return [];
    if (!caRaw) {
      return [
        {
          checkId: "pricing.canadaSavingsNeedsReview",
          severity: "warning",
          message: "Canada savings amount should be checked.",
          detail: "US has a savings amount, so Canada usually needs its own brand-provided CAD amount.",
          stepIndex: QA_STEP.Savings,
          field: "savingsAmountenCA",
        },
      ];
    }
    if (!Number.isFinite(ca) || ca !== us) return [];

    return [
      {
        checkId: "pricing.canadaSavingsNeedsReview",
        severity: "warning",
        message: "Canada savings amount matches the US amount.",
        detail: "CA savings usually differs from US because of exchange rates. Confirm the CAD amount with brand marketing.",
        stepIndex: QA_STEP.Savings,
        field: "savingsAmountenCA",
      },
    ];
  },
};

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
