import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { clearCmsCache, getCmsSnapshot, readContent, readFamily, readFamilyIds } from "./cmsContent.server";

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; clearCmsCache(); });

const text = (value: string, culture: string) => ({ text: value, culture });
// The shape of /v1/products/<sku>/content for SKU 60291, trimmed.
const contentJson = {
  associatedCountries: ["UnitedStates", "Canada", "Guatemala"],
  productNames: [text("Coco & Lala Gut Health Soft Chews", "en-CA"), text("Coco & Lala Gut Health Soft Chews", "en-US")],
  optionNames: [text("Coco & Lala Gut Health Soft Chews", "en-US")],
  analyticsTrackingNames: [text("Coco & Lala Gut Health Soft Chews", "en-US")],
  shortDescriptions: [text("Daily gut support", "en-US"), text("Soporte diario", "es-US"), text("Ignored", "xx-XX")],
  tipsNTricks: [text("SEIBLT", "en-US")],
  unitOfMeasures: [text("Soft Chews", "en-US")],
  packSavings: [{ number: 2.5, culture: "en-US" }, { number: 4.5, culture: "en-CA" }],
  percentSavings: [],
  selectedStamps: [{ country: "UnitedStates", stamps: [{ id: 14, name: "NEW! " }] }, { country: "Canada", stamps: [{ id: 14, name: "NEW! " }] }, { country: "Guatemala", stamps: [{ name: "Other" }] }],
  selectedFacets: [
    { country: "UnitedStates", facets: [{ id: 347, name: "Product Store Master-Category", cultures: [text("Category", "en-US"), text("Categoría", "es-US")], refiners: [{ id: 1225, name: "Beauty", cultures: [text("Belleza", "es-US"), text("Beauty", "en-US")] }, { id: 1, name: "Family Price Range-Over 20", cultures: [text("Over $20", "en-US")] }] }] },
    { country: "Canada", facets: [] },
    { country: "Mexico", facets: null },
  ],
  mediaItemsCulture: [{ culture: "en-US", mediaItems: [
    { id: 1, type: "ProductHeroImage", sortOrder: 2, name: "global/products/60291h-01-enus.png", altTag: "x" },
    { id: 2, type: "ProductNutritionalFactsImage", sortOrder: 5, name: "global/products/60291_enus.gif", altTag: "x" },
    { id: 3, type: "ProductGlamourImage", sortOrder: 1, name: "" },
  ] }],
  associatedFamilyIds: [],
  legacyProductInformation: { productImportTransitions: [
    { countryName: "UnitedStates", isHidden: true, forceProductDetailPageFlag: true, isCoupon: false },
    { countryName: "Canada", isHidden: true, forceProductDetailPageFlag: false, isCoupon: false },
    { countryName: "Guatemala", isHidden: false },
  ] },
};
const familyIdsJson = { "60291": [4365] };
const familyJson = { cultures: [{ culture: "en-US", name: "Fam", description: "", images: [{ type: "ProductHeroImage", name: "global/products/60291h-01-enus.png" }] }, { culture: "en-CA", images: null }], skus: [{ sku: "60291", imagePath: "global/products/60291h-02-enus.jpg" }, { sku: "1", imagePath: "" }] };
const category = (sortOrder: number) => ({ categoryId: 415, categoryName: "Hidden Event", isDefaultCategory: true, sortOrder });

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
const normal = {
  "/products/60291/content": contentJson,
  "/Products/FamilyIds/60291?country=UnitedStates": familyIdsJson,
  "/Products/FamilyIds/60291?country=Canada": { "60291": [4366] },
  "/ProductFamilies/4365?country=UnitedStates": { ...familyJson, familyCategories: [category(28), { categoryId: 86, categoryName: "Extra Savings", isDefaultCategory: false, sortOrder: 0 }] },
  "/ProductFamilies/4366?country=Canada": { ...familyJson, familyCategories: [category(63)] },
};

test("the content endpoint's answer is read into what the check uses: per language, per market, per kind of picture", () => {
  const c = readContent(contentJson);
  assert.deepEqual([c.names.enUS, c.names.enCA, c.optionNames.enUS, c.analytics.enUS], ["Coco & Lala Gut Health Soft Chews", "Coco & Lala Gut Health Soft Chews", "Coco & Lala Gut Health Soft Chews", "Coco & Lala Gut Health Soft Chews"]);
  assert.deepEqual([c.short.enUS, c.short.esUS, Object.keys(c.short).length], ["Daily gut support", "Soporte diario", 2], "an unknown language is left out");
  assert.deepEqual([c.tips.enUS, c.unitTitles.enUS, c.packSavings, c.percentSavings], ["SEIBLT", "Soft Chews", { enUS: 2.5, enCA: 4.5 }, {}]);
  assert.deepEqual(c.flags, { enUS: { hidden: true, force: true, isCoupon: false }, enCA: { hidden: true, force: false, isCoupon: false } }, "other countries are left out");
  const toggles = readContent({ legacyProductInformation: { productImportTransitions: [{ countryName: "UnitedStates", isHidden: false }, { countryName: "Canada" }] } });
  assert.deepEqual([toggles.flags.enUS?.hidden, toggles.flags.enCA?.hidden], [false, null]);
  assert.deepEqual(c.stamps, { enUS: ["NEW! "], enCA: ["NEW! "] });
  assert.deepEqual(c.facets, { enUS: [{ id: 347, name: "Product Store Master-Category", label: "Category", refiners: [{ id: 1225, name: "Beauty", label: "Beauty" }, { id: 1, name: "Family Price Range-Over 20", label: "Over $20" }] }], enCA: [] }, "preserves CMS identifiers and labels and distinguishes empty from unreturned assignments");
  assert.deepEqual(c.media.enUS, [{ type: "ProductHeroImage", path: "global/products/60291h-01-enus.png", sortOrder: 2 }, { type: "ProductNutritionalFactsImage", path: "global/products/60291_enus.gif", sortOrder: 5 }], "a picture with no file name is left out");
  // An empty shell: nothing written yet.
  const shell = readContent({ associatedCountries: [], productNames: [], mediaItemsCulture: [] });
  assert.deepEqual([shell.names, shell.flags, shell.media], [{}, {}, {}]);
  const f = readFamily(familyJson);
  assert.deepEqual([f.heroImage, f.images, f.skuImages], [true, [{ type: "ProductHeroImage", path: "global/products/60291h-01-enus.png" }], { "60291": "global/products/60291h-02-enus.jpg" }]);
  assert.equal(readFamily({ cultures: [{ culture: "en-US", images: null }] }).heroImage, false);
  assert.deepEqual([readFamilyIds(familyIdsJson, "60291"), readFamilyIds({}, "60291"), readFamilyIds(familyIdsJson, "1")], [[4365], [], []], "{} means no family");
});

test("a SKU is read once, with family categories and order fetched separately per market and reused from the cache", async () => {
  const calls = fakeService(normal);
  const snapshot = await getCmsSnapshot("60291", ["enUS", "esUS", "enCA", "frCA"]);
  assert.equal(calls.length, 5, "one content request plus one family ID and one family request in each country");
  assert.ok(calls[0].startsWith("/v1/products/60291/content") || calls[1].startsWith("/v1/products/60291/content"));
  assert.deepEqual([snapshot.content?.names.enUS, snapshot.family?.heroImage, snapshot.familyIds, snapshot.errors], ["Coco & Lala Gut Health Soft Chews", true, [4365], {}]);
  assert.deepEqual(snapshot.familyCategories, {
    enUS: { categories: [{ id: 415, name: "Hidden Event", isDefault: true, sortOrder: 28 }, { id: 86, name: "Extra Savings", isDefault: false, sortOrder: 0 }] },
    enCA: { categories: [{ id: 415, name: "Hidden Event", isDefault: true, sortOrder: 63 }] },
  });

  await getCmsSnapshot("60291", ["enUS", "enCA"]);
  assert.equal(calls.length, 5, "a second look inside the cache window makes no calls");
  await getCmsSnapshot("60291", ["enUS", "enCA"], { fresh: true });
  assert.equal(calls.length, 10, "asking for a fresh read goes back to the service");
});

test("a failed category read in a second market leaves the primary family's data intact", async () => {
  fakeService({ ...normal, "/ProductFamilies/4366?country=Canada": new Error("down") });
  const snapshot = await getCmsSnapshot("60291", ["enUS", "enCA"]);
  assert.equal(snapshot.familyCategories?.enUS?.categories?.length, 2);
  assert.equal(snapshot.familyCategories?.enCA?.categories, null);
  assert.match(snapshot.familyCategories?.enCA?.message ?? "", /503/);
  assert.equal(snapshot.errors.family, undefined);
});

test("a hidden promo SKU needs only the content call", async () => {
  const calls = fakeService(normal);
  const snapshot = await getCmsSnapshot("60291", ["enUS"], { family: false });
  assert.equal(calls.length, 1);
  assert.deepEqual([snapshot.content !== null, snapshot.family], [true, null]);
});

test("callers that ask at the same moment share one request", async () => {
  const calls = fakeService(normal);
  await Promise.all([getCmsSnapshot("60291", ["enUS"], { family: false }), getCmsSnapshot("60291", ["enUS"], { family: false }), getCmsSnapshot("60291", ["enUS"], { family: false })]);
  assert.equal(calls.length, 1);
});

test("a SKU the CMS does not have has no content, and a failed read is recorded and tried again next time", async () => {
  fakeService({});
  const none = await getCmsSnapshot("2", ["enUS"]);
  assert.deepEqual([none.content, none.family, none.errors], [null, null, {}]);

  fakeService({ "/products/3/content": new Error("down") });
  const failed = await getCmsSnapshot("3", ["enUS"], { family: false });
  assert.match(failed.errors.content, /503/);
  assert.equal(failed.content, null);
  const again = fakeService({ "/products/3/content": contentJson });
  assert.equal((await getCmsSnapshot("3", ["enUS"], { family: false })).content?.packSavings.enUS, 2.5);
  assert.equal(again.length, 1, "the failure was not cached");
});

test("a family that cannot be read does not lose the SKU's content", async () => {
  fakeService({ "/ProductFamilies/4365": new Error("down"), ...normal });
  const snapshot = await getCmsSnapshot("60291", ["enUS"]);
  assert.equal(snapshot.content?.flags.enUS?.hidden, true);
  assert.match(snapshot.errors.family, /503/);
  assert.equal(snapshot.family, null);
});

test("Mexico's family is read in Mexico, and markets the service does not cover are not asked about", async () => {
  const calls = fakeService({ "/products/9/content": contentJson, "/Products/FamilyIds/9?country=Mexico": { "9": [7] }, "/ProductFamilies/7?country=Mexico": familyJson });
  await getCmsSnapshot("9", ["esMX"]);
  assert.ok(calls.some((c) => c.endsWith("country=Mexico")));
  const quiet = fakeService({});
  const snapshot = await getCmsSnapshot("9", ["enGB", "plPL"]);
  assert.deepEqual([quiet.length, snapshot.content], [0, null]);
});

test("reads go to the content service, and a read that fails once is tried again", async () => {
  let attempts = 0;
  const urls: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    urls.push(String(input));
    if (++attempts === 1) throw new Error("socket hang up");
    return new Response(JSON.stringify(contentJson), { status: 200 });
  }) as typeof fetch;
  const snapshot = await getCmsSnapshot("77", ["enUS"], { family: false });
  assert.equal(snapshot.content?.flags.enUS?.hidden, true, "the second try answered");
  assert.ok(urls.every((u) => u.startsWith("https://wcfcntus.melaleuca.net/US/Web/DataServices/ProductService.API/v1/products/77/content")), urls.join("\n"));
  // Two failures in a row are recorded, not thrown.
  globalThis.fetch = (async () => { throw new Error("down"); }) as typeof fetch;
  assert.match((await getCmsSnapshot("78", ["enUS"], { family: false })).errors.content, /down/);
});
