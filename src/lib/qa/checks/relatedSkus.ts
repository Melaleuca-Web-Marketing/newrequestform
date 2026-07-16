import { QA_STEP } from "../context";
import type { QaCheck } from "../types";
import { normalizeSku } from "./helpers";

const MAX_RECOMMENDED_SKUS = 20;
const MAX_ACCESSORY_SKUS = 3;

/** Recommended products should stay within a practical carousel length. */
export const recommendedMaximum: QaCheck = {
  id: "relatedSkus.recommendedMaximum",
  run: (ctx) => {
    const recommended = Array.from(
      new Set(ctx.recommendedProducts.map(normalizeSku).filter(Boolean))
    );
    if (recommended.length <= MAX_RECOMMENDED_SKUS) return [];

    return [
      {
        checkId: "relatedSkus.recommendedMaximum",
        severity: "warning",
        message: `Recommended Products has more than ${MAX_RECOMMENDED_SKUS} SKUs.`,
        detail: `Recommended soft max is ${MAX_RECOMMENDED_SKUS}. Current count: ${recommended.length}.`,
        stepIndex: QA_STEP.Related,
      },
    ];
  },
};

/** Accessories should stay short enough to be useful in the PDP panel. */
export const accessoryMaximum: QaCheck = {
  id: "relatedSkus.accessoryMaximum",
  run: (ctx) => {
    const accessories = Array.from(
      new Set(ctx.accessories.map(normalizeSku).filter(Boolean))
    );
    if (accessories.length <= MAX_ACCESSORY_SKUS) return [];

    return [
      {
        checkId: "relatedSkus.accessoryMaximum",
        severity: "warning",
        message: `Accessories has more than ${MAX_ACCESSORY_SKUS} SKUs.`,
        detail: `Recommended soft max is ${MAX_ACCESSORY_SKUS}. Current count: ${accessories.length}.`,
        stepIndex: QA_STEP.Related,
      },
    ];
  },
};

/** A related/accessory SKU equals the main SKU: informational only. */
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
