import type { CmsContent, CmsFacet, CmsFamily, CmsFamilyCategories, CmsMarket, CmsMediaItem, CmsSnapshot } from "@/lib/contentAdmin/cmsCheck";
import { productApiGet } from "./skuSetup.server";
import { createTtlCache } from "./ttlCache.server";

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

const cache = createTtlCache(TTL_MS);
export const clearCmsCache = cache.clear;
const cached = cache.get;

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

function facetEntry(entry: Upstream, market: CmsMarket) {
  const translations = perCulture(entry.cultures, (c) => text(c.text).trim() || null);
  const label = translations[market];
  return { id: num(entry.id), name: text(entry.name).trim() || label || "", ...(label ? { label } : {}) };
}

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
    if (market) content.flags[market] = { hidden: typeof t.isHidden === "boolean" ? t.isHidden : null, force: t.forceProductDetailPageFlag === true, isCoupon: t.isCoupon === true };
  }
  for (const entry of perMarket(json.selectedStamps)) content.stamps[COUNTRY_MARKET[text(entry.country)]] = list(entry.stamps).map((s) => text(s.name)).filter(Boolean);
  for (const entry of perMarket(json.selectedFacets)) {
    const market = COUNTRY_MARKET[text(entry.country)];
    if (!Array.isArray(entry.facets)) continue;
    content.facets[market] = list(entry.facets).map((facet): CmsFacet => ({
      ...facetEntry(facet, market),
      refiners: list(facet.refiners).map((refiner) => facetEntry(refiner, market)),
    }));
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
  const categories = Array.isArray(json.familyCategories) ? list(json.familyCategories).flatMap((row) => {
    const id = num(row?.categoryId);
    if (id === null || !Number.isSafeInteger(id) || id <= 0) return [];
    const order = num(row.sortOrder);
    return [{ id, name: text(row.categoryName).trim(), isDefault: row.isDefaultCategory === true, sortOrder: Number.isSafeInteger(order) ? order : null }];
  }) : undefined;
  return { heroImage, images, skuImages, ...(categories ? { categories } : {}) };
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

async function fetchMarketFamily(sku: string, market: CmsMarket, fresh: boolean) {
  const result: { ids: number[]; family: CmsFamily | null; error?: string } = { ids: [], family: null };
  try {
    result.ids = await fetchFamilyIds(sku, market, fresh);
    if (result.ids.length) result.family = await fetchFamily(result.ids[0], FAMILY_COUNTRY[market], fresh);
  } catch (error) {
    result.error = error instanceof Error ? error.message : "Unable to read the CMS family.";
  }
  return result;
}

/**
 * Read a SKU's content once and, when `family` is set, resolve its family in each requested country. The first country still supplies
 * the family image and IDs used by the existing checks. Category assignments and read failures are specific to each market.
 */
export async function getCmsSnapshot(sku: string, markets: string[], { fresh = false, family = true }: { fresh?: boolean; family?: boolean } = {}): Promise<CmsSnapshot> {
  const snapshot: CmsSnapshot = { sku, content: null, family: null, familyIds: [], errors: {} };
  const wanted = [...new Set(markets.filter((m): m is CmsMarket => m in FAMILY_COUNTRY))];
  if (!wanted.length) return snapshot;
  const [content, families] = await Promise.all([
    fetchContent(sku, fresh).then((value) => ({ value }), (error: unknown) => ({ error })),
    family ? Promise.all(wanted.map(async (market) => [market, await fetchMarketFamily(sku, market, fresh)] as const)) : Promise.resolve([]),
  ]);
  if ("value" in content) snapshot.content = content.value;
  else snapshot.errors.content = content.error instanceof Error ? content.error.message : "Unable to read the CMS.";
  if (families.length) {
    const primary = families[0][1];
    snapshot.familyIds = primary.ids;
    snapshot.family = primary.family;
    if (primary.error) snapshot.errors.family = primary.error;
    const categoryReads: CmsFamilyCategories = {};
    for (const [market, result] of families) {
      const categories = result.family?.categories ?? null;
      const message = result.error || (!result.ids.length ? "No CMS family assigned." : "Category data unavailable.");
      categoryReads[market] = { categories, ...(categories === null ? { message } : {}) };
    }
    snapshot.familyCategories = categoryReads;
  }
  return snapshot;
}
