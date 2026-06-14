import { QA_STEP } from "../context";
import type { QaCheck, QaFinding } from "../types";
import { cultureField, marketLabel, splitPaths } from "./helpers";

/** separateCAShortDescription ON but the CA short description is blank. */
export const caShortDescriptionEmpty: QaCheck = {
  id: "completeness.caShortDescriptionEmpty",
  run: (ctx) => {
    if (!ctx.separateCAShortDescription) return [];
    if (!ctx.cultures.includes("enCA")) return [];
    const ca = (ctx.data.shortDescriptionenCA ?? "").trim();
    if (ca) return [];
    return [
      {
        checkId: "completeness.caShortDescriptionEmpty",
        severity: "warning",
        message: "Canada has its own short description enabled, but it's empty.",
        detail: "Either fill in the Canadian short description or turn the toggle off to reuse the US copy.",
        stepIndex: QA_STEP.Descriptions,
        field: "shortDescriptionenCA",
      },
    ];
  },
};

/** No hero image path and no glamour paths at all. */
export const imagesMissing: QaCheck = {
  id: "completeness.imagesMissing",
  run: (ctx) => {
    const hero = (ctx.data.imageHeroPathUS ?? "").trim();
    const glamours = splitPaths(ctx.data.imageGlamourPathsUS);
    if (hero || glamours.length) return [];
    return [
      {
        checkId: "completeness.imagesMissing",
        severity: "warning",
        message: "No product images listed for designers.",
        detail: "Add at least a hero image path so the design team knows what to pull.",
        stepIndex: QA_STEP.Images,
        field: "imageHeroPathUS",
      },
    ];
  },
};

/** Selected market has no savings amount (often intentional → info). */
export const savingsPerMarket: QaCheck = {
  id: "completeness.savingsPerMarket",
  run: (ctx) => {
    const findings: QaFinding[] = [];
    for (const culture of ctx.cultures) {
      const savings = (cultureField(ctx.data, "savingsAmount", culture) ?? "").trim();
      if (!savings) {
        findings.push({
          checkId: "completeness.savingsPerMarket",
          severity: "info",
          message: `${marketLabel(culture)} has no savings amount.`,
          detail: "Leave blank if this market isn't on sale.",
          stepIndex: QA_STEP.Savings,
        });
      }
    }
    return findings;
  },
};

/** UOM value without title, or title without value. */
export const uomPairMismatch: QaCheck = {
  id: "completeness.uomPairMismatch",
  run: (ctx) => {
    const findings: QaFinding[] = [];
    for (const culture of ctx.cultures) {
      const value = (cultureField(ctx.data, "unitOfMeasureValue", culture) ?? "").trim();
      const title = (cultureField(ctx.data, "unitOfMeasureTitle", culture) ?? "").trim();
      if ((value && !title) || (!value && title)) {
        findings.push({
          checkId: "completeness.uomPairMismatch",
          severity: "info",
          message: `${marketLabel(culture)} unit of measure is half-filled.`,
          detail: value
            ? `Value "${value}" has no unit (e.g. "fl oz").`
            : `Unit "${title}" has no number.`,
          stepIndex: QA_STEP.Savings,
        });
      }
    }
    return findings;
  },
};
