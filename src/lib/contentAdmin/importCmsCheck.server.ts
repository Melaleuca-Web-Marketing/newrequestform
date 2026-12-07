import { createHash } from "node:crypto";
import { isCouponEntity, isIncrementalEntity, offeredCultures, type IncrementalRequest } from "@/lib/import/incrementalRequest";
import type { SkuRequest } from "@/lib/import/skuModel";
import { cmsStatus, marketCultureOf, previewImages, verifyCms, type CmsCheck, type CmsExpectation, type CmsSnapshot } from "./cmsCheck";
import { COUPON_SAVINGS_CULTURE, savingsCultures } from "./stepFingerprints";
import { effectiveStamps } from "./buildSheet";

/** The cultures the CMS check can read: the markets the product service covers (US, Canada, Mexico). */
const COVERED = ["enUS", "esUS", "enCA", "frCA", "esMX"];
const MARKET_FROM: Record<string, string> = { US: "enUS", CA: "enCA", MX: "esMX" };
const marketsOf = (cultures: string[]) => [...new Set(cultures.map(marketCultureOf))];

/**
 * What an imported request says the CMS should hold (`translation`: the SKU is also built in the translated languages), or null when there is nothing to check: a cancelled request, a request only in
 * markets the service does not cover (EU, UK, Poland, which includes VIP SKUs), or one with no SKU number yet.
 */
export function importCmsExpectation(row: { entityType: string; parsedJson: string }, { translation = true, stampOverride = "" }: { translation?: boolean; stampOverride?: string } = {}): CmsExpectation | null {
  const parsed = JSON.parse(row.parsedJson) as SkuRequest | IncrementalRequest;
  if (!/^\d+$/.test(parsed.sku)) return null;

  if (isIncrementalEntity(row.entityType) || isCouponEntity(row.entityType)) {
    const request = parsed as IncrementalRequest;
    if (request.cancelled) return null;
    const coupon = isCouponEntity(row.entityType);
    const copy: CmsExpectation["copy"] = {};
    for (const culture of offeredCultures(request).filter((c) => COVERED.includes(c))) copy[culture] = { title: request.titles[culture] ?? "" };
    if (!Object.keys(copy).length) return null;
    const savings: CmsExpectation["savings"] = {};
    if (coupon) for (const market of ["US", "CA", "MX"] as const) if (request.markets.includes(market)) savings[`savings.${COUPON_SAVINGS_CULTURE[market]}`] = { from: MARKET_FROM[market], amount: request.savings[market] ?? null };
    const code = request.coupon?.code.trim();
    return { sku: request.sku, kind: coupon ? "coupon" : "incremental", markets: marketsOf(Object.keys(copy)), copy, savings, hidden: true, ...(coupon && code ? { couponCode: code } : {}) };
  }

  const request = parsed as SkuRequest;
  const stamps = effectiveStamps(request.stamps, stampOverride);
  const copy: CmsExpectation["copy"] = {};
  for (const variant of request.variants) {
    for (const culture of variant.cultures.filter((c) => COVERED.includes(c))) copy[culture] = { title: variant.productName, description: variant.shortDescription };
  }
  if (!Object.keys(copy).length) return null;
  const markets = marketsOf(Object.keys(copy));
  const savings: CmsExpectation["savings"] = {};
  for (const s of request.savings) {
    if (!MARKET_FROM[s.market]) continue;
    for (const culture of savingsCultures(request, s.market)) savings[`savings.${culture}`] = { from: MARKET_FROM[s.market], amount: s.amount };
  }
  return {
    sku: request.sku,
    kind: "sku",
    markets,
    copy,
    // US Spanish and CDN French are built from the translation (unless the SKU's translation is marked Not required).
    ...(translation ? { translated: ([["enUS", "esUS"], ["enCA", "frCA"]] as const).filter(([source, target]) => copy[source] && !copy[target]).map(([, target]) => target) } : {}),
    savings,
    ...(stamps.length ? { stamps } : {}),
    ...(stampOverride ? { stampMarkets: markets } : {}),
    ...(request.facets.length ? { facets: request.facets.map((f) => ({ name: f.name, values: f.values })) } : {}),
    images: true,
    ...(request.images.labelNote?.trim() ? { label: true } : {}),
  };
}

/** The markets to read the CMS for an expectation. */
export const cmsMarkets = (expected: CmsExpectation): string[] => expected.markets;

/** A saved result is out of date once the request changes what it expects of the CMS. */
export const cmsExpectationFingerprint = (expected: CmsExpectation) => createHash("sha1").update(JSON.stringify(expected)).digest("hex").slice(0, 16);

export function buildCmsCheck(expected: CmsExpectation, snapshot: CmsSnapshot, actorEmail: string): CmsCheck {
  const steps = verifyCms(expected, snapshot);
  return { status: cmsStatus(steps), checkedAt: new Date().toISOString(), actorEmail, fingerprint: cmsExpectationFingerprint(expected), images: previewImages(snapshot), familyIds: snapshot.familyIds, steps };
}
