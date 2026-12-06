import type { CmsFamily, CmsProduct, CmsSnapshot } from "@/lib/contentAdmin/cmsCheck";
import { productApiGet } from "./skuSetup.server";

/**
 * Reads what the content team built in the CMS, through the product service: the product record for a market (hidden flag, savings,
 * stamp, facets) and its family (the title and description in every language, and the images). Dates and availability are not read
 * here: they are not reliable on these endpoints, and the SKU API precheck covers them.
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
const FAMILY_COUNTRY: Record<string, string> = { enUS: "UnitedStates", enCA: "Canada", esMX: "Mexico" };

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

/** The JSON body, or null when the service has nothing for the request (204 or 404). */
async function getJson(path: string): Promise<Upstream | null> {
  const response = await productApiGet(path, { base: CMS_API_BASE_URL, timeoutMs: CMS_TIMEOUT_MS }).catch(() => productApiGet(path, { base: CMS_API_BASE_URL, timeoutMs: CMS_TIMEOUT_MS }));
  if (response.status === 204 || response.status === 404) return null;
  if (!response.ok) throw new Error(`ProductService returned ${response.status}`);
  const body = await response.text();
  return body ? (JSON.parse(body) as Upstream) : null;
}

export function readProduct(json: Upstream): CmsProduct {
  const list = (value: unknown): Upstream[] => (Array.isArray(value) ? (value as Upstream[]) : []);
  return {
    title: text(json.productTitle),
    description: text(json.description),
    longDescription: text(json.longDescription),
    isHidden: json.isHidden === true,
    packSavings: num(json.packSavings),
    percentSavings: num(json.percentSavings),
    stamps: list(json.stamps).map((s) => text(s.name)).filter(Boolean),
    facets: list(json.facets).map((f) => ({ name: text(f.facetName).trim(), refiner: text(f.refinerName).trim() })),
    imageTypes: [...new Set(Object.keys((json.mediaInfo as Upstream | null) ?? {}).map((key) => key.split("_")[0]))],
    media: Object.entries((json.mediaInfo as Record<string, Upstream[]> | null) ?? {}).flatMap(([key, items]) => (Array.isArray(items) ? items : []).filter((m) => text(m.mediaPath)).map((m) => ({ type: key.split("_")[0], size: key.split("_").slice(1).join("_"), path: text(m.mediaPath) }))),
    familyIds: Array.isArray(json.productFamilyIds) ? (json.productFamilyIds as unknown[]).filter((n): n is number => typeof n === "number") : [],
  };
}

export function readFamily(json: Upstream): CmsFamily {
  const list = (value: unknown): Upstream[] => (Array.isArray(value) ? (value as Upstream[]) : []);
  const cultures: CmsFamily["cultures"] = {};
  let heroImage = false;
  const images: CmsFamily["images"] = [];
  for (const c of list(json.cultures)) {
    const culture = APP_CULTURES[text(c.culture).toLowerCase()];
    if (culture) cultures[culture] = { title: text(c.name), description: text(c.description) };
    for (const image of list(c.images)) if (text(image.name)) images.push({ type: text(image.type), path: text(image.name) });
    if (list(c.images).some((image) => /hero/i.test(text(image.type)))) heroImage = true;
  }
  const skuImages: CmsFamily["skuImages"] = {};
  for (const s of list(json.skus)) if (text(s.sku) && text(s.imagePath)) skuImages[text(s.sku)] = text(s.imagePath);
  return { cultures, skuImages, heroImage, images };
}

const fetchProduct = (sku: string, culture: string, fresh: boolean) =>
  cached(`product|${sku}|${culture}`, fresh, async () => {
    const json = await getJson(`/v1/Products/${encodeURIComponent(sku)}?culture=${API_CULTURES[culture]}&activeProductsOnly=false`);
    return json ? readProduct(json) : null;
  });
const fetchFamily = (id: number, country: string, fresh: boolean) =>
  cached(`family|${id}|${country}`, fresh, async () => {
    const json = await getJson(`/v1/ProductFamilies/${id}?country=${country}`);
    return json ? readFamily(json) : null;
  });

/**
 * Read a SKU's product record in each market it is offered in (US, Canada, Mexico: `markets` are cultures like enUS) and its family.
 * Something that could not be read is recorded in `errors` instead of throwing, so the rest of the sheet is still checked.
 */
export async function getCmsSnapshot(sku: string, markets: string[], { fresh = false }: { fresh?: boolean } = {}): Promise<CmsSnapshot> {
  const snapshot: CmsSnapshot = { sku, products: {}, family: null, errors: {} };
  const wanted = [...new Set(markets.filter((m) => FAMILY_COUNTRY[m]))];
  const read = await Promise.allSettled(wanted.map((culture) => fetchProduct(sku, culture, fresh)));
  wanted.forEach((culture, i) => {
    const result = read[i];
    if (result.status === "fulfilled") snapshot.products[culture] = result.value;
    else snapshot.errors[`product.${culture}`] = result.reason instanceof Error ? result.reason.message : "Unable to read the CMS.";
  });
  const familyId = Object.values(snapshot.products).find((p) => p?.familyIds.length)?.familyIds[0];
  if (familyId !== undefined) {
    try { snapshot.family = await fetchFamily(familyId, FAMILY_COUNTRY[wanted[0]], fresh); }
    catch (error) { snapshot.errors.family = error instanceof Error ? error.message : "Unable to read the CMS."; }
  }
  return snapshot;
}
