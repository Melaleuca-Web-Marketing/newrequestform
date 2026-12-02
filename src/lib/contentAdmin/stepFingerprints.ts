import { createHash } from "node:crypto";
import { MARKET_INFO, type Culture, type MarketCode, type SkuRequest } from "@/lib/import/skuModel";

const hash = (value: unknown) => createHash("sha1").update(JSON.stringify(value)).digest("hex").slice(0, 16);

/**
 * The cultures the build sheet tracks a market's savings against: the cultures of that market the request has copy for,
 * or the market's first culture when the request quotes savings there without any copy.
 */
export function savingsCultures(request: SkuRequest, market: MarketCode): Culture[] {
  const have = new Set(request.variants.flatMap((v) => v.cultures));
  const present = MARKET_INFO[market].cultures.filter((c) => have.has(c));
  return present.length ? present : [MARKET_INFO[market].cultures[0]];
}

/**
 * A fingerprint of the request data each build step depends on, keyed like the build sheet's steps (copy.enUS,
 * savings.enCA, stamp, longDescription, ...). When a step is checked off its fingerprint is saved; if a revised request
 * changes the data behind a step the fingerprint differs and only that step needs another look. Steps that depend on
 * data the request does not have (for example copy.frCA on a US-only request) simply have no fingerprint.
 */
export function stepFingerprints(request: SkuRequest): Record<string, string> {
  const out: Record<string, string> = {};

  for (const variant of request.variants) {
    const content = [variant.productName, variant.shortDescription, variant.longDescriptionHtml, variant.unit, variant.miniTitle ?? "", variant.optionName ?? ""];
    for (const culture of variant.cultures) out[`copy.${culture}`] = hash(content);
  }

  for (const s of request.savings) {
    for (const culture of savingsCultures(request, s.market)) out[`savings.${culture}`] = hash([s.amount, s.reference ?? null, s.currency]);
  }

  out.stamp = hash(request.stamps);
  out.sortOrder = hash(request.stamps);
  out.productImage = hash(request.images.note);
  out.familyImage = hash(request.images.note);
  out.ingredientLabel = hash(request.images.labelNote ?? "");
  out.facets = hash(request.facets);
  out.configurable = hash(request.variants.map((v) => v.optionName ?? ""));
  out.defaultCategory = hash(request.categories);
  out.categoryList = hash(request.categories);
  out.longDescription = hash(request.variants.map((v) => [v.id, v.longDescriptionHtml]));
  out.liveSku = hash([request.launchDate, request.offSaleDate ?? null]);
  return out;
}
