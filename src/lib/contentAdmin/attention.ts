import { cmsCheckCounts, cmsFindingReview } from "./cmsCheck";
import { hasSkuConflict, skuIssueTypes } from "./precheck";
import { stepLabel } from "./stepLabels";
import { earlyOpeningText, earlyOpenings, todayLocal, webStartAdvice } from "./webStart";
import { isOverdue, jobTime } from "./translation";
import type { ContentSku } from "./types";

export interface AttentionItem {
  level: "red" | "amber" | "info";
  text: string;
}

const list = (keys: string[], max = 3) => `${keys.slice(0, max).join(", ")}${keys.length > max ? ` and ${keys.length - max} more` : ""}`;

/**
 * Everything about a row that needs a person's attention, in one list: a blocker, a waiting revision, the SKU API result, the importer's
 * content checks and the CMS check. Replaces the separate badges, so the row says one thing and the list says why.
 */
export function attentionItems(item: ContentSku): AttentionItem[] {
  if (item.cancelled) return [];
  const out: AttentionItem[] = [];
  if (item.tracking.blocker) out.push({ level: "red", text: `Blocked: ${item.tracking.blocker.slice(0, 120)}` });
  if (item.importInfo?.pendingVersion) out.push({ level: "red", text: `Version ${item.importInfo.pendingVersion} of the request is waiting for review.` });

  if (hasSkuConflict(item)) {
    const types = skuIssueTypes(item);
    out.push({ level: "red", text: `SKU API: ${types.length ? types.join(", ") : "setup"} does not cover the go-live date.` });
  } else if (item.precheck && item.precheckStale) out.push({ level: "amber", text: "The SKU API result is out of date. Run the precheck again." });
  else if (item.precheck?.status === "INCOMPLETE") out.push({ level: "amber", text: "The SKU API check was incomplete." });

  // The Web sales channel must not open before go-live: customers would see the launch changes early. (Hidden promotions have no such channel.)
  if (item.kind === "sku" && item.goLiveDate) {
    const early = earlyOpenings(webStartAdvice(item.precheck, todayLocal()), item.goLiveDate);
    if (early.length) out.push({ level: early.some((e) => e.live) ? "red" : "amber", text: `Web sales channel starts before go-live: ${early.map((e) => earlyOpeningText(e, item.goLiveDate!)).join("; ")}.` });
  }

  if (item.validation && !item.validationStale) {
    if (item.validation.errorCount) out.push({ level: "red", text: `${item.validation.errorCount} ${item.validation.errorCount === 1 ? "error" : "errors"} in the request.` });
    if (item.validation.warningCount) out.push({ level: "amber", text: `${item.validation.warningCount} ${item.validation.warningCount === 1 ? "warning" : "warnings"} in the request.` });
  }

  if (item.cmsCheck) {
    if (item.cmsCheckStale) out.push({ level: "amber", text: "Expected CMS values changed. Check again." });
    else {
      const { differ, pending, unchecked } = cmsCheckCounts(item);
      const steps = Object.entries(item.cmsCheck.steps).filter(([key]) => !cmsFindingReview(item.cmsCheck, key));
      if (unchecked) out.push({ level: "amber", text: `The CMS check could not verify ${unchecked} ${unchecked === 1 ? "step" : "steps"}.` });
      if (differ) out.push({ level: "red", text: `${differ} ${differ === 1 ? "step differs" : "steps differ"} from the CMS: ${list(steps.filter(([, s]) => s.outcome === "mismatch").map(([k]) => stepLabel(k)))}.` });
      if (pending) out.push({ level: "info", text: `${pending} ${pending === 1 ? "step is" : "steps are"} not built in the CMS yet.` });
    }
  }
  // The translations: an error to fix, one ready to insert in the CMS, or one past its due date.
  for (const job of item.translation ?? []) {
    const arrived = item.cmsCheck?.steps[`copy.${job.locale.replace("-", "")}`]?.outcome === "match";
    if (job.state === "error") out.push({ level: "red", text: `Smartling reported an error for the ${job.locale} translation${job.message ? `: ${job.message}` : ""}.` });
    else if (job.state === "ready" && !arrived) out.push({ level: "amber", text: `The ${job.locale} translation is ready: insert it in the CMS and save.` });
    else if (isOverdue(job)) out.push({ level: "amber", text: `The ${job.locale} translation was due ${jobTime(job.dueDate)} and has not arrived.` });
  }
  const entered = item.build.familyId.trim();
  if (entered && item.cmsCheck && !item.cmsCheckStale && item.cmsCheck.familyIds.length && !item.cmsCheck.familyIds.includes(Number(entered))) {
    out.push({ level: "amber", text: `Family ID ${entered} differs from the CMS, which has this SKU in family ${item.cmsCheck.familyIds.join(", ")}.` });
  }
  return out;
}

/** The worst level in a list: what colour the row's indicator takes. */
export const worstLevel = (items: AttentionItem[]): "red" | "amber" | "info" | null =>
  items.some((i) => i.level === "red") ? "red" : items.some((i) => i.level === "amber") ? "amber" : items.length ? "info" : null;

/** Something was checked and everything passed: the positive counterpart to the attention list. */
export const checksPassed = (item: ContentSku) =>
  !item.cancelled && Boolean(item.precheck && !item.precheckStale && item.precheck.status === "PASSED") &&
  Boolean(!item.cmsCheck || (!item.cmsCheckStale && item.cmsCheck.status === "MATCH")) && attentionItems(item).every((i) => i.level === "info");
