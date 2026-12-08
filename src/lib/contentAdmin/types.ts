import { z } from "zod";
import type { QaResult } from "@/lib/qa/types";
import { BUILD_STEPS, BuildDetailsInput, categoryWarning, descriptionSteps, type BuildDetails, type BuildSource, type Checkoff } from "./buildSheet";
import { sprintMonthSchema } from "./sprints";
import type { CouponDetails } from "@/lib/import/incrementalRequest";
import { hasSkuConflict, type SkuPrecheck } from "./precheck";
import type { CmsCheck } from "./cmsCheck";
import type { BuildPacket } from "./buildPacket";
import type { TranslationJob } from "./translation";

export const CMS_STATES = { NOT_STARTED: "Not started", IN_PROGRESS: "Building", READY: "Built" } as const;
export const TRANSLATION_STATES = { NOT_STARTED: "Not started", REQUESTED: "Requested", RECEIVED: "Received", NOT_REQUIRED: "Not required" } as const;
export const TESTING_STATES = { NOT_STARTED: "Not started", IN_PROGRESS: "Testing", PASSED: "Passed", FAILED: "Failed" } as const;
export const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;
const link = z.string().trim().max(2000).refine((value) => {
  if (!value) return true;
  try { return ["http:", "https:"].includes(new URL(value).protocol); } catch { return false; }
}, "Enter a full http or https link.");
export const TrackingInput = z.object({
  version: z.number().int().nonnegative(),
  sprintMonth: sprintMonthSchema.nullable(),
  sprintOverride: z.boolean().default(false),
  owner: z.string().trim().max(150),
  cmsStatus: z.enum(["NOT_STARTED", "IN_PROGRESS", "READY"]),
  cmsUrl: link,
  translationStatus: z.enum(["NOT_STARTED", "REQUESTED", "RECEIVED", "NOT_REQUIRED"]),
  translationUrl: link,
  testingStatus: z.enum(["NOT_STARTED", "IN_PROGRESS", "PASSED", "FAILED"]),
  testUrl: link,
  blocker: z.string().trim().max(2000),
  notes: z.string().trim().max(10000),
  build: BuildDetailsInput.optional(),
});
export type TrackingForm = z.infer<typeof TrackingInput>;
/** Extra facts about a build row that came from an accepted import. */
export type ImportInfo = {
  rowId: number;
  version: number;
  sourceFile: string;
  /** Set when the request was produced by an AI assistant, so a person should keep checking it against the original. */
  aiExtracted: boolean;
  /** A newer version of this request is staged but not yet accepted; the build row still reflects the accepted one. */
  pendingVersion: number | null;
  pendingChanges: string[];
  /** Where the original file lives outside the app (SharePoint, OneDrive, a shared folder), if someone attached a link. */
  originalUrl: string;
};
/** One language's copy as the request gives it, for the SKU sheet's copy cells. `long` is plain text. */
export type CopyBlock = { name: string; short: string; long: string; unit: string };
export type ContentSku = {
  /** Unique within its origin: an OpenStock id for form SKUs, an ImportTracking id for imports. */
  id: number;
  /** Where the row comes from. Form SKUs and accepted imports share one build sheet. */
  origin: "form" | "import";
  /** Unique across origins ("form:12", "import:3"); use this, not `id`, to select or key a row. */
  key: string;
  /** A full SKU, or an Incremental: a hidden promo SKU shown in the cart, which has its own short checklist. */
  kind: "sku" | "incremental" | "vip" | "coupon";
  /** An Incremental that was cancelled for the month: kept for visibility, nothing to build. */
  cancelled: boolean;
  /** For Incrementals: the customer-facing title in each language the SKU is offered in. */
  titles?: Record<string, string>;
  /** For EU VIP SKUs: each language's mini title (the product name is in `titles`). */
  miniTitles?: Record<string, string>;
  /** For EU VIP SKUs: the form's image instruction, e.g. "US image of 2x 2468". */
  imageNote?: string;
  /** For Coupons: the code (kept in the CMS "Tips & Tricks" field), its dates and its redemption limit. */
  coupon?: CouponDetails;
  importInfo?: ImportInfo;
  /** The copy per culture (full SKUs), so the sheet can show and copy it. */
  copy?: Record<string, CopyBlock>;
  /** What to enter in the CMS, in the CMS's order (imported requests). */
  packet?: BuildPacket;
  /** The US Spanish and CDN French translation jobs, as the Smartling connector last reported them (imported SKUs). */
  translation?: TranslationJob[];
  sku: string;
  name: string;
  requestId: number;
  requestTitle: string;
  requester: string;
  submissionStatus: string;
  receivedAt: string | null;
  goLiveDate: string | null;
  sourceUpdatedAt: string;
  sprintMonth: string | null;
  requestSprintMonth: string | null;
  requestSprintOverride: string | null;
  requestUpdatedAt: string;
  markets: string[];
  tracking: TrackingForm;
  validation: QaResult | null;
  validationStale: boolean;
  precheck: SkuPrecheck | null;
  precheckStale: boolean;
  /** The last comparison of the built content in the CMS with the request (imported requests only). */
  cmsCheck: CmsCheck | null;
  cmsCheckStale: boolean;
  contentBundle: string;
  build: BuildDetails;
  source: BuildSource;
  checkoffs: Record<string, Checkoff>;
};
export function validationLabel(item: Pick<ContentSku, "validation" | "validationStale">) {
  if (!item.validation) return "Not checked";
  if (item.validationStale) return "Recheck needed";
  if (item.validation.errorCount) return `${item.validation.errorCount} ${item.validation.errorCount === 1 ? "error" : "errors"}`;
  if (item.validation.warningCount) return `${item.validation.warningCount} ${item.validation.warningCount === 1 ? "warning" : "warnings"}`;
  return "No content issues";
}
/** The steps an Incremental needs: its SKU, a title in every language it is offered in, the Hidden toggle, and the live check. */
export function incrementalRequiredSteps(item: Pick<ContentSku, "markets">) {
  return ["incrementalSku", ...item.markets.map((l) => `copy.${l}`), "hidden", "liveSku"];
}

/**
 * An EU VIP SKU is hidden like an Incremental but has the things a limited-time SKU has: its SKU, a name and mini title in each language,
 * savings per market (one step each, kept in `source.savings`), the VIP stamp and the image. It has no descriptions to check.
 */
export function vipRequiredSteps(item: Pick<ContentSku, "markets" | "source">) {
  return ["incrementalSku", ...item.markets.map((l) => `copy.${l}`), ...Object.keys(item.source.savings).map((l) => `savings.${l}`), "stamp", "productImage", "hidden", "liveSku"];
}

/**
 * A Coupon is a hidden SKU with a Pack Savings amount per market (one step each, kept in `source.savings`) and a coupon code, which
 * goes in the CMS's legacy "Tips & Tricks" field.
 */
export function couponRequiredSteps(item: Pick<ContentSku, "markets" | "source">) {
  return ["incrementalSku", ...item.markets.map((l) => `copy.${l}`), ...Object.keys(item.source.savings).map((l) => `savings.${l}`), "couponCode", "hidden", "liveSku"];
}

/** The checklist steps a row has to finish before it counts as built. */
export function requiredSteps(item: ContentSku): string[] {
  if (item.kind === "incremental") return incrementalRequiredSteps(item);
  if (item.kind === "vip") return vipRequiredSteps(item);
  if (item.kind === "coupon") return couponRequiredSteps(item);
  const locales = new Set(item.markets);
  // A US or Canadian SKU is also built in US Spanish and CDN French, which come from the translation job rather than the request, unless
  // the SKU's translation is marked Not required. (A request only lists the languages it writes.)
  if (item.tracking.translationStatus !== "NOT_REQUIRED") {
    if (locales.has("enUS")) locales.add("esUS");
    if (locales.has("enCA")) locales.add("frCA");
  }
  return [
    ...Object.keys(BUILD_STEPS).filter((key) => key !== "liveSku" && key !== "longDescription"),
    ...descriptionSteps(item.build.descriptionMode, item.markets),
    ...[...locales].map((l) => `copy.${l}`), ...Object.keys(item.source.savings).map((l) => `savings.${l}`),
  ];
}

/** Every step shown on the row's checklist: the required ones, plus the final Live SKU confirmation for a full SKU. */
export const trackedSteps = (item: ContentSku): string[] => (item.kind === "sku" ? [...requiredSteps(item), "liveSku"] : requiredSteps(item));

const isCurrent = (item: ContentSku, key: string) => Boolean(item.checkoffs[key] && item.checkoffs[key].sourceUpdatedAt === item.sourceUpdatedAt);

/** How many of a row's steps are checked off and still current (a step whose source changed counts as not done). Pass `keys` for one group. */
export function stepProgress(item: ContentSku, keys?: string[]): { done: number; total: number } {
  const all = trackedSteps(item);
  const relevant = keys ? all.filter((key) => keys.includes(key)) : all;
  return { done: relevant.filter((key) => isCurrent(item, key)).length, total: relevant.length };
}

export function isBuildComplete(item: ContentSku) {
  if (item.kind === "incremental" || item.kind === "vip" || item.kind === "coupon") {
    // Incrementals, VIP specials and Coupons arrive already translated and have no CMS family, categories or testing stages: the checklist is the build.
    // A conflict from the SKU API (not set up for its go-live date) means it is not done.
    return Boolean(!item.cancelled && !item.tracking.blocker && !hasSkuConflict(item) && item.validation && item.validation.errorCount === 0 &&
      requiredSteps(item).every((key) => isCurrent(item, key)));
  }
  const checked = requiredSteps(item).every((key) => isCurrent(item, key));
  return Boolean(checked && !hasSkuConflict(item) && !item.precheckStale && item.precheck?.status !== "INCOMPLETE" && item.build.issueStatus === "PASSED" && item.build.familyId && item.build.defaultCategory && item.build.categoryList && !categoryWarning(item.build) && !item.tracking.blocker && item.tracking.cmsStatus === "READY" &&
    ["RECEIVED", "NOT_REQUIRED"].includes(item.tracking.translationStatus) &&
    item.tracking.testingStatus === "PASSED" && item.validation && !item.validationStale &&
    item.validation.errorCount === 0 && (item.origin === "import" || item.validation.warningCount === 0));
}

export type IncrementalRegion = "na" | "mx" | "eu";
export const INCREMENTAL_REGION_LABEL: Record<IncrementalRegion, string> = { na: "US/CA", mx: "MX", eu: "EU" };

/** Which region's Incremental a row is, from the languages it is offered in (a row's `markets` are its cultures). */
export function incrementalRegion(item: Pick<ContentSku, "markets">): IncrementalRegion {
  if (item.markets.includes("esMX")) return "mx";
  return item.markets.some((c) => ["enGB", "enIE", "nlNL", "deDE", "ltLT", "plPL"].includes(c)) ? "eu" : "na";
}
