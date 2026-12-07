import type { Checkoff } from "./buildSheet";
import type { CmsStepResult } from "./cmsCheck";

/** The initials an automatic tick carries, so it reads differently from a person's. */
export const AUTO_INITIALS = "CMS";

/**
 * The steps the CMS check can tick by itself: the ones it verifies against the request (copy, savings, stamp, Hidden, the SKU's
 * existence, the coupon code). The image steps only prove a file is attached, not that it is the right picture, and facets, categories,
 * configurable options and Live SKU are a person's sign-off, so they are never ticked automatically.
 */
export const isAutoStep = (key: string) => /^(copy|savings)\./.test(key) || ["stamp", "hidden", "incrementalSku", "couponCode"].includes(key);

/**
 * Apply a CMS check to a row's checkoffs. A step the CMS matches is ticked "CMS" (and an earlier automatic tick is refreshed); a step
 * the CMS now contradicts or has nothing for loses its automatic tick. Anything a person did (a tick, N/A, a clear) is never touched,
 * and a step that could not be read is not evidence either way. Only steps the request has (they have a fingerprint) are ticked.
 */
export function applyAutoCheckoffs(
  current: Record<string, Checkoff>,
  steps: Record<string, CmsStepResult>,
  fingerprints: Record<string, string>,
  sourceUpdatedAt: string,
  actorEmail: string,
  now = new Date()
): { checkoffs: Record<string, Checkoff>; ticked: string[]; cleared: string[] } {
  const checkoffs = { ...current };
  const ticked: string[] = [];
  const cleared: string[] = [];
  for (const [key, result] of Object.entries(steps)) {
    if (!isAutoStep(key) || !(key in fingerprints)) continue;
    const existing = checkoffs[key];
    if (result.outcome === "match") {
      if (existing && !existing.auto) continue;
      if (!existing) ticked.push(key);
      checkoffs[key] = { status: "DONE", initials: AUTO_INITIALS, actorEmail, at: now.toISOString(), sourceUpdatedAt, fingerprint: fingerprints[key], auto: true };
    } else if (result.outcome !== "unchecked" && existing?.auto) {
      delete checkoffs[key];
      cleared.push(key);
    }
  }
  return { checkoffs, ticked, cleared };
}
