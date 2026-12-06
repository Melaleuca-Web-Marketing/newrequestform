import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { clearCmsCache, getCmsSnapshot, readProduct } from "./cmsContent.server";

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; clearCmsCache(); });

const product = { productTitle: "Save $2.50", isHidden: true, packSavings: 2.5, productFamilyIds: [4365], stamps: [], facets: [] };
const family = { cultures: [{ culture: "en-US", name: "Save $2.50", description: "", images: [{ type: "ProductHeroImage" }] }], skus: [{ sku: "78975", imagePath: "a.png" }] };

/** A product service that records every request, answers the given paths, and 204s the rest. */
function fakeService(answers: Record<string, unknown | Error>) {
  const calls: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    calls.push(url.replace(/^.*ProductService\.API/i, ""));
    const hit = Object.entries(answers).find(([path]) => url.includes(path));
    if (!hit) return new Response(null, { status: 204 });
    if (hit[1] instanceof Error) return new Response("boom", { status: 503 });
    return new Response(JSON.stringify(hit[1]), { status: 200 });
  }) as typeof fetch;
  return calls;
}

test("a SKU is read once per market and once for its family, then answered from the cache", async () => {
  const calls = fakeService({ "/Products/78975?culture=en-US": product, "/Products/78975?culture=en-CA": product, "/ProductFamilies/4365?country=UnitedStates": family });
  const snapshot = await getCmsSnapshot("78975", ["enUS", "esUS", "enCA", "frCA"]);
  assert.equal(calls.length, 3, "US and Canada products, and one family; the Spanish and French rows share them");
  assert.ok(calls.every((c) => c.includes("activeProductsOnly=false") || c.includes("ProductFamilies")));
  assert.deepEqual([snapshot.products.enUS?.packSavings, snapshot.family?.heroImage, snapshot.family?.skuImages], [2.5, true, { "78975": "a.png" }]);

  await getCmsSnapshot("78975", ["enUS", "enCA"]);
  assert.equal(calls.length, 3, "a second look inside the cache window makes no calls");
  await getCmsSnapshot("78975", ["enUS", "enCA"], { fresh: true });
  assert.equal(calls.length, 6, "asking for a fresh read goes back to the service");
});

test("callers that ask at the same moment share one request", async () => {
  const calls = fakeService({ "/Products/78975?culture=en-US": product, "/ProductFamilies/4365": family });
  await Promise.all([getCmsSnapshot("78975", ["enUS"]), getCmsSnapshot("78975", ["enUS"]), getCmsSnapshot("78975", ["enUS"])]);
  assert.equal(calls.length, 2);
});

test("a SKU the CMS does not have is null, and a failed read is recorded and tried again next time", async () => {
  fakeService({ "/Products/1?culture=en-US": product });
  const none = await getCmsSnapshot("2", ["enUS"]);
  assert.deepEqual([none.products.enUS, none.family, none.errors], [null, null, {}]);

  fakeService({ "/Products/3?culture=en-US": new Error("down") });
  const failed = await getCmsSnapshot("3", ["enUS"]);
  assert.match(failed.errors["product.enUS"], /503/);
  assert.equal(failed.products.enUS, undefined, "not called missing when it could not be read");
  const again = fakeService({ "/Products/3?culture=en-US": product, "/ProductFamilies/4365": family });
  assert.equal((await getCmsSnapshot("3", ["enUS"])).products.enUS?.packSavings, 2.5);
  assert.equal(again.length, 2, "the failure was not cached");
});

test("a family that cannot be read does not lose the product records", async () => {
  fakeService({ "/Products/78975?culture=en-US": product, "/ProductFamilies/4365": new Error("down") });
  const snapshot = await getCmsSnapshot("78975", ["enUS"]);
  assert.equal(snapshot.products.enUS?.isHidden, true);
  assert.match(snapshot.errors.family, /503/);
  assert.equal(snapshot.family, null);
});

test("Mexico is read in Mexico's own market", async () => {
  const calls = fakeService({ "/Products/9?culture=es-MX": { ...product, productFamilyIds: [7] }, "/ProductFamilies/7?country=Mexico": family });
  const snapshot = await getCmsSnapshot("9", ["esMX"]);
  assert.deepEqual(calls.map((c) => c.split("?")[0]), ["/v1/Products/9", "/v1/ProductFamilies/7"]);
  assert.ok(calls[1].endsWith("country=Mexico"));
  assert.equal(snapshot.products.esMX?.isHidden, true);
  assert.deepEqual((await getCmsSnapshot("9", ["enGB", "plPL"])).products, {}, "markets the service does not cover are not asked about");
});

test("a SKU's own image kinds come from the product record, with no separate call", async () => {
  const media = { ProductHeroImage_Other: [{ mediaPath: "a.png" }], ProductHeroImage_SmallClear: [{ mediaPath: "b.png" }], ProductLabelImage_Other: [{ mediaPath: "c.png" }] };
  const calls = fakeService({ "/Products/78940?culture=en-US": { ...product, mediaInfo: media }, "/ProductFamilies/4365": family });
  const snapshot = await getCmsSnapshot("78940", ["enUS"]);
  assert.deepEqual(snapshot.products.enUS?.imageTypes, ["ProductHeroImage", "ProductLabelImage"]);
  assert.equal(calls.some((c) => c.includes("/Images")), false);
  assert.deepEqual(readProduct({ ...product, mediaInfo: media }).media, [{ type: "ProductHeroImage", size: "Other", path: "a.png" }, { type: "ProductHeroImage", size: "SmallClear", path: "b.png" }, { type: "ProductLabelImage", size: "Other", path: "c.png" }]);
  assert.deepEqual(readProduct({ ...product, mediaInfo: {} }).imageTypes, [], "a SKU with no images of its own");
  assert.deepEqual(readProduct(product).imageTypes, [], "no media at all");
});

test("reads go to the content service, and a read that fails once is tried again", async () => {
  let attempts = 0;
  const urls: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    urls.push(String(input));
    if (++attempts === 1) throw new Error("socket hang up");
    return new Response(JSON.stringify(product), { status: 200 });
  }) as typeof fetch;
  const snapshot = await getCmsSnapshot("77", ["enUS"]);
  assert.equal(snapshot.products.enUS?.isHidden, true, "the second try answered");
  assert.ok(urls.every((u) => u.startsWith("https://wcfcntus.melaleuca.net/US/Web/DataServices/ProductService.API/v1/")), urls.join("\n"));
  // Two failures in a row are recorded, not thrown.
  globalThis.fetch = (async () => { throw new Error("down"); }) as typeof fetch;
  assert.match((await getCmsSnapshot("78", ["enUS"])).errors["product.enUS"], /down/);
});
