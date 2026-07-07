import { QA_STEP } from "../context";
import type { QaCheck } from "../types";
import { normalizeSku } from "./helpers";

const MIN_RECOMMENDED_SKUS = 12;

/** Recommended products should include enough SKUs to fill the PDP carousel. */
export const recommendedMinimum: QaCheck = {
  id: "relatedSkus.recommendedMinimum",
  run: (ctx) => {
    const recommended = Array.from(
      new Set(ctx.recommendedProducts.map(normalizeSku).filter(Boolean))
    );
    if (recommended.length >= MIN_RECOMMENDED_SKUS) return [];

    return [
      {
        checkId: "relatedSkus.recommendedMinimum",
        severity: "warning",
        message: `Recommended Products has fewer than ${MIN_RECOMMENDED_SKUS} SKUs.`,
        detail: `Enter a minimum of ${MIN_RECOMMENDED_SKUS} product SKU numbers. Current count: ${recommended.length}.`,
        stepIndex: QA_STEP.Related,
      },
    ];
  },
};

/** Recommended/accessory SKU not found in the catalog index → warning. */
export const notInCatalog: QaCheck = {
  id: "relatedSkus.notInCatalog",
  run: async (ctx) => {
    const all = [...ctx.recommendedProducts, ...ctx.accessories]
      .map(normalizeSku)
      .filter(Boolean);
    const unique = Array.from(new Set(all));
    if (!unique.length) return [];

    const catalog = await ctx.lookupCatalog(unique);
    const missing = unique.filter((sku) => !catalog[sku]);
    if (!missing.length) return [];

    return [
      {
        checkId: "relatedSkus.notInCatalog",
        severity: "warning",
        message: `${missing.length} related SKU${missing.length === 1 ? "" : "s"} not found in the catalog.`,
        detail: `Not in catalog: ${missing.join(", ")}. The catalog is updated by CSV upload and may be out of date.`,
        stepIndex: QA_STEP.Related,
      },
    ];
  },
};

/** A related/accessory SKU equals the main SKU → info. */
export const selfReference: QaCheck = {
  id: "relatedSkus.selfReference",
  run: (ctx) => {
    const main = normalizeSku(ctx.data.skuNumber ?? "");
    if (!main) return [];
    const related = [...ctx.recommendedProducts, ...ctx.accessories].map(normalizeSku);
    if (!related.includes(main)) return [];
    return [
      {
        checkId: "relatedSkus.selfReference",
        severity: "info",
        message: "This SKU lists itself as a related product or accessory.",
        stepIndex: QA_STEP.Related,
      },
    ];
  },
};
