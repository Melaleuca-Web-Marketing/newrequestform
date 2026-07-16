import type { QaCheck } from "./types";
import {
  caShortDescriptionEmpty,
  imagesMissing,
  onSaleStartMissing,
  savingsPerMarket,
  unitOfMeasureMissing,
  uomPairMismatch,
} from "./checks/completeness";
import {
  endBeforeStart,
  missingEndNoOngoing,
  offSalePassed,
  startInPast,
} from "./checks/dates";
import {
  canadaImperialUom,
  canadaSavingsNeedsReview,
  nonNumericSavings,
  nonNumericUom,
  veryHighSavings,
  zeroSavings,
} from "./checks/pricing";
import {
  accessoryMaximum,
  recommendedMaximum,
  selfReference,
} from "./checks/relatedSkus";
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
import { globalProductSetup } from "./checks/skuSetup";

/**
 * All QA checks. Array order is the tie-breaker for display order within a
 * severity bucket, so keep related checks grouped.
 */
export const ALL_CHECKS: QaCheck[] = [
  // Completeness
  caShortDescriptionEmpty,
  imagesMissing,
  savingsPerMarket,
  onSaleStartMissing,
  unitOfMeasureMissing,
  uomPairMismatch,
  // External SKU setup
  globalProductSetup,
  // Dates
  offSalePassed,
  endBeforeStart,
  startInPast,
  missingEndNoOngoing,
  // Pricing
  nonNumericSavings,
  veryHighSavings,
  nonNumericUom,
  canadaImperialUom,
  canadaSavingsNeedsReview,
  zeroSavings,
  // Related SKUs
  recommendedMaximum,
  accessoryMaximum,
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
