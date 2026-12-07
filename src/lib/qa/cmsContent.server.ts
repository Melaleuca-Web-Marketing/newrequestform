import type { CmsContent, CmsFacet, CmsFamily, CmsMarket, CmsMediaItem, CmsSnapshot } from "@/lib/contentAdmin/cmsCheck";
import { productApiGet } from "./skuSetup.server";

/**
 * Reads what the content team built in the CMS, through the product service: the SKU's content endpoint (/v1/products/<sku>/content, the
 * same call the CMS pages make: text per language, savings, stamps, facets, the flags per country and the SKU's pictures with their
 * types) and, when the family is wanted, the family's own record. Dates and availability are not read here: the SKU API precheck covers them.
 *
 * Results are cached in memory for a few minutes, keyed by what was asked, and concurrent callers share one request, so checking a
 * sheet of SKUs does not call the service again for each click. A person fixing something in the CMS asks for a fresh read.
 */

const TTL_MS = 5 * 60_000;
/** The CMS reads use their own host (the content service); the SKU precheck keeps PRODUCT_API_BASE_URL. Override with CMS_API_BASE_URL. */
const CMS_API_BASE_URL = (process.env.CMS_API_BASE_URL ?? "https://wcfcntus.melaleuca.net/US/Web/DataServices/ProductService.API").replace(/\/$/, "");
/** The content service can take half a minute to answer the first request after sitting idle, so reads wait longer than the SKU precheck does and try once more. */
const CMS_TIMEOUT_MS = 60_000;
const API_CULTURES: Record<string, string> = { enUS: "en-US", esUS: "es-US", enCA: "en-CA", frCA: "fr-CA", esMX: "es-MX" };
const APP_CULTURES = Object.fromEntries(Object.entries(API_CULTURES).map(([app, api]) => [api.toLowerCase(), app]));
const COUNTRY_MARKET: Record<string, CmsMarket> = { UnitedStates: "enUS", Canada: "enCA", Mexico: "esMX" };
const FAMILY_COUNTRY: Record<CmsMarket, string> = { enUS: "UnitedStates", enCA: "Canada", esMX: "Mexico" };

const cache = new Map<string, { at: number; value: Promise<unknown> }>();
export const clearCmsCache = () => cache.clear();

/** Run `load` once per key within the TTL. A failed load is not kept, so the next call tries again. */
function cached<T>(key: string, fresh: boolean, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && !fresh && Date.now() - hit.at < TTL_MS) return hit.value as Promise<T>;
  const value = load();
  cache.set(key, { at: Date.now(), value });
  value.catch(() => { if (cache.get(key)?.value === value) cache.delete(key); });
  return value;
}

type Upstream = Record<string, unknown>;
const text = (value: unknown) => (typeof value === "string" ? value : "");
const num = (value: unknown) => (typeof value === "number" ? value : null);
const list = (value: unknown): Upstream[] => (Array.isArray(value) ? (value as Upstream[]) : []);

/** The JSON body, or null when the service has nothing for the request (204 or 404). */
async function getJson(path: string): Promise<Upstream | null> {
  const response = await productApiGet(path, { base: CMS_API_BASE_URL, timeoutMs: CMS_TIMEOUT_MS }).catch(() => productApiGet(path, { base: CMS_API_BASE_URL, timeoutMs: CMS_TIMEOUT_MS }));
  if (response.status === 204 || response.status === 404) return null;
  if (!response.ok) throw new Error(`ProductService returned ${response.status}`);
  const body = await response.text();
  return body ? (JSON.parse(body) as Upstream) : null;
}

/** One value per language from a list of { culture, ... } entries. */
function perCulture<T>(entries: unknown, pick: (entry: Upstream) => T | null): Record<string, T> {
  const out: Record<string, T> = {};
  for (const entry of list(entries)) {
    const culture = APP_CULTURES[text(entry.culture).toLowerCase()];
    const value = pick(entry);
    if (culture && value !== null) out[culture] = value;
  }
  return out;
}
const perMarket = (value: unknown): Upstream[] => list(value).filter((entry) => COUNTRY_MARKET[text(entry.country)]);

export function readContent(json: Upstream): CmsContent {
  const content: CmsContent = {
    names: perCulture(json.productNames, (e) => text(e.text)),
    optionNames: perCulture(json.optionNames, (e) => text(e.text)),
    analytics: perCulture(json.analyticsTrackingNames, (e) => text(e.text)),
    short: perCulture(json.shortDescriptions, (e) => text(e.text)),
    tips: perCulture(json.tipsNTricks, (e) => text(e.text)),
    unitTitles: perCulture(json.unitOfMeasures, (e) => text(e.text)),
    packSavings: perCulture(json.packSavings, (e) => num(e.number)),
    percentSavings: perCulture(json.percentSavings, (e) => num(e.number)),
    flags: {}, stamps: {}, facets: {}, media: {},
  };
  const legacy = (json.legacyProductInformation ?? {}) as Upstream;
  for (const t of list(legacy.productImportTransitions)) {
    const market = COUNTRY_MARKET[text(t.countryName)];
    if (market) content.flags[market] = { hidden: t.isHidden === true, force: t.forceProductDetailPageFlag === true, isCoupon: t.isCoupon === true };
  }
  for (const entry of perMarket(json.selectedStamps)) content.stamps[COUNTRY_MARKET[text(entry.country)]] = list(entry.stamps).map((s) => text(s.name)).filter(Boolean);
  for (const entry of perMarket(json.selectedFacets)) {
    content.facets[COUNTRY_MARKET[text(entry.country)]] = list(entry.facets).map((facet): CmsFacet => {
      const english = list(facet.cultures).find((c) => /^en-/i.test(text(c.culture)));
      const name = text(english?.text) || text(facet.name).replace(/^.*?-/, "");
      const refiners = list(facet.refiners).flatMap((r) => [text(r.name), text(list(r.cultures).find((c) => /^en-/i.test(text(c.culture)))?.text)]).map((s) => s.trim()).filter(Boolean);
      return { name: name.trim(), refiners: [...new Set(refiners)] };
    });
  }
  for (const entry of list(json.mediaItemsCulture)) {
    const culture = APP_CULTURES[text(entry.culture).toLowerCase()];
    if (!culture) continue;
    content.media[culture] = list(entry.mediaItems).filter((m) => text(m.name)).map((m): CmsMediaItem => ({ type: text(m.type), path: text(m.name), sortOrder: num(m.sortOrder) ?? 0 }));
  }
  return content;
}

export function readFamily(json: Upstream): CmsFamily {
  let heroImage = false;
  const images: CmsFamily["images"] = [];
  for (const c of list(json.cultures)) {
    for (const image of list(c.images)) if (text(image.name)) images.push({ type: text(image.type), path: text(image.name) });
    if (list(c.images).some((image) => /hero/i.test(text(image.type)))) heroImage = true;
  }
  const skuImages: CmsFamily["skuImages"] = {};
  for (const s of list(json.skus)) if (text(s.sku) && text(s.imagePath)) skuImages[text(s.sku)] = text(s.imagePath);
  return { heroImage, images, skuImages };
}

/** The family ids from the family-ids endpoint the CMS pages call: { "<sku>": [id] }, or {} when the SKU is in no family. (The content endpoint's own family list is always empty.) */
export const readFamilyIds = (json: Upstream, sku: string): number[] => (Array.isArray(json[sku]) ? (json[sku] as unknown[]).filter((n): n is number => typeof n === "number") : []);

const fetchContent = (sku: string, fresh: boolean) =>
  cached(`content|${sku}`, fresh, async () => {
    const json = await getJson(`/v1/products/${encodeURIComponent(sku)}/content`);
    return json ? readContent(json) : null;
  });
const fetchFamilyIds = (sku: string, market: CmsMarket, fresh: boolean) =>
  cached(`familyIds|${sku}|${market}`, fresh, async () => {
    const json = await getJson(`/v1/Products/FamilyIds/${encodeURIComponent(sku)}?country=${FAMILY_COUNTRY[market]}`);
    return json ? readFamilyIds(json, sku) : [];
  });
const fetchFamily = (id: number, country: string, fresh: boolean) =>
  cached(`family|${id}|${country}`, fresh, async () => {
    const json = await getJson(`/v1/ProductFamilies/${id}?country=${country}`);
    return json ? readFamily(json) : null;
  });

/**
 * Read a SKU's content (one call that covers every country and language) and, when `family` is set, its family (two more calls: the family
 * id from the family-ids endpoint, then the family). `markets` are cultures like enUS; a request only in markets the service does not cover
 * is not asked about. Something that could not be read is recorded in `errors` instead of throwing, so the rest of the sheet is still checked.
 */
export async function getCmsSnapshot(sku: string, markets: string[], { fresh = false, family = true }: { fresh?: boolean; family?: boolean } = {}): Promise<CmsSnapshot> {
  const snapshot: CmsSnapshot = { sku, content: null, family: null, familyIds: [], errors: {} };
  const wanted = [...new Set(markets.filter((m): m is CmsMarket => m in FAMILY_COUNTRY))];
  if (!wanted.length) return snapshot;
  const [content, ids] = await Promise.allSettled([fetchContent(sku, fresh), family ? fetchFamilyIds(sku, wanted[0], fresh) : Promise.resolve([] as number[])]);
  if (content.status === "fulfilled") snapshot.content = content.value;
  else snapshot.errors.content = content.reason instanceof Error ? content.reason.message : "Unable to read the CMS.";
  if (ids.status === "rejected") snapshot.errors.family = ids.reason instanceof Error ? ids.reason.message : "Unable to read the CMS.";
  else if (ids.value.length) {
    snapshot.familyIds = ids.value;
    try { snapshot.family = await fetchFamily(ids.value[0], FAMILY_COUNTRY[wanted[0]], fresh); }
    catch (error) { snapshot.errors.family = error instanceof Error ? error.message : "Unable to read the CMS."; }
  }
  return snapshot;
}
