import type { Culture } from "@prisma/client";
import type { OpenStockSKUFormData } from "@/components/openStock/OpenStockTypes";
import { richTextToPlainText } from "@/lib/richText";
import type { QaCatalogRow, QaContext, QaSkuSetupResult, QaSpellField } from "./types";

/**
 * Wizard step indices, mirroring the STEPS array in OpenStockSKUForm.
 * Used by checks to set a finding's "Go to step" target.
 */
export const QA_STEP = {
  Markets: 0,
  Product: 1,
  Descriptions: 2,
  Savings: 3,
  Related: 4,
  Images: 5,
  Finalize: 6,
} as const;

export interface QaContextExtras {
  cultures: Culture[];
  recommendedProducts: string[];
  accessories: string[];
  existingSkus: Set<string>;
  ongoingByCulture: Record<string, boolean>;
  separateCAShortDescription: boolean;
  separateCAImages: boolean;
  today?: Date;
  lookupCatalog: (skus: string[]) => Promise<Record<string, QaCatalogRow>>;
  checkSpelling: (fields: QaSpellField[]) => Promise<Record<string, string[]>>;
  checkSkuSetup: (sku: string, cultures: string[]) => Promise<QaSkuSetupResult | null>;
}

/**
 * Assemble a QaContext from form data plus the component state that lives
 * outside the form (related SKUs, toggles, existing SKUs) and the injected
 * async helpers. Keeping this pure means a server caller can build an
 * equivalent context from Prisma rows.
 */
export function buildQaContext(
  data: OpenStockSKUFormData,
  extras: QaContextExtras
): QaContext {
  return {
    data,
    cultures: extras.cultures,
    recommendedProducts: extras.recommendedProducts,
    accessories: extras.accessories,
    existingSkus: extras.existingSkus,
    ongoingByCulture: extras.ongoingByCulture,
    separateCAShortDescription: extras.separateCAShortDescription,
    separateCAImages: extras.separateCAImages,
    plainLongDescription: richTextToPlainText(data.longDescription),
    today: extras.today ?? new Date(),
    lookupCatalog: extras.lookupCatalog,
    checkSpelling: extras.checkSpelling,
    checkSkuSetup: extras.checkSkuSetup,
  };
}
