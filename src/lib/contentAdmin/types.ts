import { z } from "zod";
import type { QaResult } from "@/lib/qa/types";
import { BUILD_STEPS, BuildDetailsInput, categoryWarning, type BuildDetails, type BuildSource, type Checkoff } from "./buildSheet";
import { sprintMonthSchema } from "./sprints";
import { hasSkuConflict, type SkuPrecheck } from "./precheck";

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
};
export type ContentSku = {
  /** Unique within its origin: an OpenStock id for form SKUs, an ImportTracking id for imports. */
  id: number;
  /** Where the row comes from. Form SKUs and accepted imports share one build sheet. */
  origin: "form" | "import";
  /** Unique across origins ("form:12", "import:3"); use this, not `id`, to select or key a row. */
  key: string;
  /** A full SKU, or an Incremental: a hidden promo SKU shown in the cart, which has its own short checklist. */
  kind: "sku" | "incremental";
  /** An Incremental that was cancelled for the month: kept for visibility, nothing to build. */
  cancelled: boolean;
  /** For Incrementals: the customer-facing title in each language the SKU is offered in. */
  titles?: Record<string, string>;
  importInfo?: ImportInfo;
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

export function isBuildComplete(item: ContentSku) {
  if (item.kind === "incremental") {
    // Incrementals arrive already translated and have no CMS family, categories or testing stages: the checklist is the build.
    return Boolean(!item.cancelled && !item.tracking.blocker && item.validation && item.validation.errorCount === 0 &&
      incrementalRequiredSteps(item).every((key) => item.checkoffs[key] && item.checkoffs[key].sourceUpdatedAt === item.sourceUpdatedAt));
  }
  const locales = new Set(item.markets);
  // Form SKUs always get US Spanish and CDN French copy; an imported request lists exactly the languages it has.
  if (item.origin === "form" && locales.has("enUS")) locales.add("esUS");
  if (item.origin === "form" && locales.has("enCA")) locales.add("frCA");
  const required = [...Object.keys(BUILD_STEPS).filter((k) => k !== "liveSku"), ...[...locales].map((l) => `copy.${l}`), ...Object.keys(item.source.savings).map((l) => `savings.${l}`)];
  const checked = required.every((key) => {
    const check = item.checkoffs[key];
    return check && check.sourceUpdatedAt === item.sourceUpdatedAt;
  });
  return Boolean(checked && !hasSkuConflict(item) && !item.precheckStale && item.precheck?.status !== "INCOMPLETE" && item.build.issueStatus === "PASSED" && item.build.familyId && item.build.defaultCategory && item.build.categoryList && !categoryWarning(item.build) && !item.tracking.blocker && item.tracking.cmsStatus === "READY" &&
    ["RECEIVED", "NOT_REQUIRED"].includes(item.tracking.translationStatus) &&
    item.tracking.testingStatus === "PASSED" && item.validation && !item.validationStale &&
    item.validation.errorCount === 0 && (item.origin === "import" || item.validation.warningCount === 0));
}
