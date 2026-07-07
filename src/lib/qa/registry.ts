import type { QaCheck } from "./types";
import {
  caShortDescriptionEmpty,
  imagesMissing,
  savingsPerMarket,
  uomPairMismatch,
} from "./checks/completeness";
import {
  endBeforeStart,
  missingEndNoOngoing,
  offSalePassed,
  startInPast,
} from "./checks/dates";
import {
  nonNumericSavings,
  nonNumericUom,
  veryHighSavings,
  zeroSavings,
} from "./checks/pricing";
import { notInCatalog, recommendedMinimum, selfReference } from "./checks/relatedSkus";
import {
  badExtension,
  mainSkuNotInImageList,
  notUnc,
  wrappedInQuotes,
} from "./checks/imagePaths";
import {
  allCaps,
  doubleSpaces,
  placeholderText,
  shortDescTooLong,
} from "./checks/contentStyle";
import { misspellings } from "./checks/spelling";

/**
 * All QA checks. Array order is the tie-breaker for display order within a
 * severity bucket, so keep related checks grouped.
 */
export const ALL_CHECKS: QaCheck[] = [
  // Completeness
  caShortDescriptionEmpty,
  imagesMissing,
  savingsPerMarket,
  uomPairMismatch,
  // Dates
  offSalePassed,
  endBeforeStart,
  startInPast,
  missingEndNoOngoing,
  // Pricing
  nonNumericSavings,
  veryHighSavings,
  nonNumericUom,
  zeroSavings,
  // Related SKUs
  recommendedMinimum,
  notInCatalog,
  selfReference,
  // Image / packaging paths
  notUnc,
  wrappedInQuotes,
  mainSkuNotInImageList,
  badExtension,
  // Content style
  placeholderText,
  allCaps,
  shortDescTooLong,
  doubleSpaces,
  // Spelling
  misspellings,
];
