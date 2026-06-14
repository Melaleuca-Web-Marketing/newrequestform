import type { Culture } from "@prisma/client";
import type { OpenStockSKUFormData } from "@/components/openStock/OpenStockTypes";

export type QaSeverity = "error" | "warning" | "info";

export interface QaFinding {
  checkId: string; // stable, e.g. "dates.offSalePassed"
  severity: QaSeverity;
  message: string; // one-line, user-facing
  detail?: string; // secondary line (e.g. list of misspelled words)
  stepIndex?: number; // for "Go to step" (setStep)
  field?: string; // optional form field (future: focus/scroll)
}

/** Minimal catalog row shape the checks rely on (subset of CatalogIndex). */
export interface QaCatalogRow {
  sku: string;
  productTitle?: string | null;
  imagePath?: string | null;
  imageId?: string | null;
}

/** One text field to spell-check, keyed so findings can map back to a step. */
export interface QaSpellField {
  key: string; // e.g. "productName", "shortDescriptionenUS", "longDescription"
  text: string;
}

export interface QaContext {
  data: OpenStockSKUFormData;
  cultures: Culture[];
  recommendedProducts: string[];
  accessories: string[];
  existingSkus: Set<string>; // upper-cased
  ongoingByCulture: Record<string, boolean>;
  separateCAShortDescription: boolean;
  separateCAImages: boolean;
  plainLongDescription: string; // precomputed richTextToPlainText(...)
  today: Date; // injectable for tests

  /** Async catalog lookup; injected so checks stay framework-agnostic. */
  lookupCatalog: (skus: string[]) => Promise<Record<string, QaCatalogRow>>;
  /**
   * Async spell-check; injected (runs server-side in v1). Returns the
   * unrecognized words per field key, in the order requested.
   */
  checkSpelling: (fields: QaSpellField[]) => Promise<Record<string, string[]>>;
}

export interface QaCheck {
  id: string;
  run: (ctx: QaContext) => QaFinding[] | Promise<QaFinding[]>;
}

export interface QaResult {
  findings: QaFinding[];
  errorCount: number;
  warningCount: number;
  infoCount: number;
  passed: boolean; // errorCount === 0
  ranAt: number;
}
