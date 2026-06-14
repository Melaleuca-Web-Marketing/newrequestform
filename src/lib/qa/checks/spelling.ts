import { QA_STEP } from "../context";
import type { QaCheck, QaFinding, QaSpellField } from "../types";

/** Map each spell-checked field to its label + step for the finding. */
const FIELD_META: Record<string, { label: string; stepIndex: number }> = {
  productName: { label: "Product name", stepIndex: QA_STEP.Product },
  shortDescriptionenUS: { label: "Short description", stepIndex: QA_STEP.Descriptions },
  shortDescriptionenCA: { label: "Canada short description", stepIndex: QA_STEP.Descriptions },
  longDescription: { label: "Long description", stepIndex: QA_STEP.Descriptions },
};

/**
 * Spell-check the product name and descriptions against the dictionary +
 * brand allow-list. One warning per field that has unrecognized words.
 */
export const misspellings: QaCheck = {
  id: "spelling.misspellings",
  run: async (ctx) => {
    const fields: QaSpellField[] = [
      { key: "productName", text: ctx.data.productName ?? "" },
      { key: "shortDescriptionenUS", text: ctx.data.shortDescriptionenUS ?? "" },
      { key: "longDescription", text: ctx.plainLongDescription },
    ];
    if (ctx.separateCAShortDescription && ctx.cultures.includes("enCA")) {
      fields.push({ key: "shortDescriptionenCA", text: ctx.data.shortDescriptionenCA ?? "" });
    }

    const toCheck = fields.filter((f) => f.text.trim());
    if (!toCheck.length) return [];

    const results = await ctx.checkSpelling(toCheck);

    const findings: QaFinding[] = [];
    for (const field of toCheck) {
      const words = results[field.key] ?? [];
      if (!words.length) continue;
      const meta = FIELD_META[field.key] ?? { label: field.key, stepIndex: QA_STEP.Descriptions };
      findings.push({
        checkId: "spelling.misspellings",
        severity: "warning",
        message: `${meta.label}: ${words.length} possible misspelling${words.length === 1 ? "" : "s"}.`,
        detail: words.join(", "),
        stepIndex: meta.stepIndex,
        field: field.key,
      });
    }
    return findings;
  },
};
