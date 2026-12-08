import { createHash } from "node:crypto";
import { offeredCultures, type IncrementalRequest } from "@/lib/import/incrementalRequest";
import { MARKET_INFO, type Culture, type MarketCode, type SkuRequest } from "@/lib/import/skuModel";
import { effectiveStamps } from "./buildSheet";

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
 * The same idea for an Incremental: each language's title, the SKU number, and the live check (which depends on the SKU and
 * every title, since a changed title on a live SKU has to be looked at again). The Hidden toggle never depends on the request.
 */
export function incrementalFingerprints(request: IncrementalRequest): Record<string, string> {
  const out: Record<string, string> = {};
  for (const culture of offeredCultures(request)) out[`copy.${culture}`] = hash(request.titles[culture]);
  out.incrementalSku = hash(request.sku);
  out.hidden = hash(true);
  out.liveSku = hash([request.sku, offeredCultures(request).map((c) => request.titles[c])]);
  return out;
}

/**
 * A fingerprint of the request data each build step depends on, keyed like the build sheet's steps (copy.enUS,
 * savings.enCA, stamp, longDescription, ...). When a step is checked off its fingerprint is saved; if a revised request
 * changes the data behind a step the fingerprint differs and only that step needs another look. Steps that depend on
 * data the request does not have (for example copy.frCA on a US-only request) simply have no fingerprint.
 */
export function stepFingerprints(request: SkuRequest, stampOverride = ""): Record<string, string> {
  const out: Record<string, string> = {};

  for (const variant of request.variants) {
    const content = [variant.productName, variant.shortDescription, variant.longDescriptionHtml, variant.unit, variant.miniTitle ?? "", variant.optionName ?? ""];
    for (const culture of variant.cultures) out[`copy.${culture}`] = hash(content);
  }

  for (const s of request.savings) {
    for (const culture of savingsCultures(request, s.market)) out[`savings.${culture}`] = hash([s.amount, s.reference ?? null, s.currency]);
  }

  // US Spanish and CDN French are translated from the English copy, so they follow it: a change to the English means the translation needs another look.
  for (const [source, translated] of [["enUS", "esUS"], ["enCA", "frCA"]]) {
    if (out[`copy.${source}`] && !out[`copy.${translated}`]) out[`copy.${translated}`] = hash(["translated from", out[`copy.${source}`]]);
  }

  out.stamp = hash(effectiveStamps(request.stamps, stampOverride));
  out.sortOrder = out.stamp;
  out.productImage = hash(request.images.note);
  out.familyImage = hash(request.images.note);
  out.ingredientLabel = hash(request.images.labelNote ?? "");
  out.facets = hash(request.facets);
  out.configurable = hash(request.variants.map((v) => v.optionName ?? ""));
  out.defaultCategory = hash(request.categories);
  out.categoryList = hash(request.categories);
  out.longDescription = hash(request.variants.map((v) => [v.id, v.longDescriptionHtml]));
  if (out["copy.enUS"] || out["copy.esUS"]) out["pdp.us"] = hash(request.sku);
  if (out["copy.enCA"] || out["copy.frCA"]) {
    const enCA = request.variants.find((v) => v.cultures.includes("enCA"))?.longDescriptionHtml ?? "";
    const frCA = request.variants.find((v) => v.cultures.includes("frCA"))?.longDescriptionHtml;
    out["tld.enCA"] = hash(enCA);
    out["tld.frCA"] = hash(frCA || enCA);
  }
  out.liveSku = hash([request.launchDate, request.offSaleDate ?? null]);
  return out;
}

/** The culture each market's savings step is tracked under for a VIP SKU: one step per market, not one per language. */
export const VIP_SAVINGS_CULTURE: Record<string, Culture> = { UK: "enGB", EU: "enIE", PL: "plPL" };

/**
 * Fingerprints for an EU VIP SKU: each language's product name and mini title, one savings step per market, the VIP stamp, the
 * image, the SKU number, and the live check (which depends on the SKU, its dates and every product name).
 */
export function vipFingerprints(request: SkuRequest): Record<string, string> {
  const out: Record<string, string> = {};
  for (const variant of request.variants) for (const culture of variant.cultures) out[`copy.${culture}`] = hash([variant.productName, variant.miniTitle ?? ""]);
  for (const s of request.savings) {
    const culture = VIP_SAVINGS_CULTURE[s.market];
    if (culture) out[`savings.${culture}`] = hash([s.amount, s.currency]);
  }
  out.incrementalSku = hash(request.sku);
  out.stamp = hash(request.stamps);
  out.productImage = hash(request.images.note);
  out.hidden = hash(true);
  out.liveSku = hash([request.sku, request.launchDate, request.offSale?.messages ?? null, request.variants.map((v) => v.productName)]);
  return out;
}

/** The savings step each market's Pack Savings is tracked under for a Coupon (the same culture keys the SKU sheet uses). */
export const COUPON_SAVINGS_CULTURE = { US: "enUS", CA: "enCA", MX: "esMX" } as const;

/**
 * Fingerprints for a US/CA Coupon: each language's title, the Pack Savings per market, the coupon code, the SKU, and the live check
 * (which depends on the SKU, the code and every title; the coupon's dates and redemption limit are not the content team's to track).
 */
export function couponFingerprints(request: IncrementalRequest): Record<string, string> {
  const out: Record<string, string> = {};
  const cultures = offeredCultures(request);
  for (const culture of cultures) out[`copy.${culture}`] = hash(request.titles[culture] ?? "");
  for (const market of ["US", "CA", "MX"] as const) if (request.markets.includes(market)) out[`savings.${COUPON_SAVINGS_CULTURE[market]}`] = hash(request.savings[market] ?? null);
  out.couponCode = hash((request.coupon?.code ?? "").trim());
  out.incrementalSku = hash(request.sku);
  out.hidden = hash(true);
  out.liveSku = hash([request.sku, request.coupon?.code ?? "", cultures.map((c) => request.titles[c] ?? "")]);
  return out;
}
