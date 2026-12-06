import { isCouponEntity, isIncrementalEntity, offeredCultures, type IncrementalRequest } from "@/lib/import/incrementalRequest";
import type { SkuRequest } from "@/lib/import/skuModel";
import { PRECHECK_CULTURES } from "./precheck";
import { apiCulture, type PrecheckInput } from "./precheck.server";

/**
 * What to ask the product API about an imported request: its SKU, the date it goes live, and the cultures it is offered in. The date
 * is the launch date for a SKU, the coupon's start date for a coupon, and the sprint's launch date for an Incremental. Returns null
 * when there is nothing to check: a cancelled Incremental or Coupon, or a request only in markets the API does not cover (EU, UK,
 * Poland), so a row can never be stuck "incomplete" for a check that was never possible.
 */
export function importPrecheckInput(row: { entityType: string; parsedJson: string; launchDate: string | null }): PrecheckInput | null {
  const parsed = JSON.parse(row.parsedJson) as SkuRequest | IncrementalRequest;
  let sku: string;
  let cultures: string[];
  let goLive: string | null;
  let offSale: string | null = null;
  if (isIncrementalEntity(row.entityType) || isCouponEntity(row.entityType)) {
    const request = parsed as IncrementalRequest;
    if (request.cancelled) return null;
    sku = request.sku;
    cultures = offeredCultures(request);
    goLive = request.coupon?.startDate ?? row.launchDate;
  } else {
    const request = parsed as SkuRequest;
    sku = request.sku;
    cultures = request.variants.flatMap((v) => v.cultures);
    goLive = request.launchDate ?? row.launchDate;
    offSale = request.offSaleDate ?? null;
  }
  const supported = [...new Set(cultures)].filter((c) => PRECHECK_CULTURES.includes(c));
  // A request with no SKU number yet (a provisional key) has nothing to look up.
  if (!supported.length || !/^\d+$/.test(sku)) return null;
  return { sku, goLive, dates: supported.map((culture) => ({ culture, onSale: goLive, offSale })) };
}

/** A saved result is stale when the SKU, its dates or its markets changed since it was run. */
export const importPrecheckFingerprint = (input: PrecheckInput) =>
  JSON.stringify([input.sku, input.goLive instanceof Date ? input.goLive.toISOString().slice(0, 10) : input.goLive, input.dates.map((d) => [apiCulture(d.culture), d.onSale, d.offSale]).sort()]);
