import { test } from "node:test";
import assert from "node:assert/strict";
import { savingsCultures, stepFingerprints } from "./stepFingerprints";
import type { SkuRequest } from "../import/skuModel";

function request(overrides: Partial<SkuRequest> = {}): SkuRequest {
  return {
    schemaVersion: 1,
    format: "SKU_WORD_TABLE",
    sku: "1",
    title: "Soap",
    launchDate: "2027-01-01",
    markets: ["US", "CA"],
    savings: [{ market: "US", currency: "USD", amount: 5 }, { market: "CA", currency: "CAD", amount: 6 }],
    variants: [{ id: "enUS", label: "English", cultures: ["enUS", "enCA"], productName: "Soap", shortDescription: "Clean.", longDescriptionHtml: "<p>Long</p>", unit: { title: "ml", value: "50" } }],
    categories: [],
    categoriesRaw: "",
    facets: [],
    recommended: [],
    accessories: [],
    stamps: ["Black Week"],
    assetUpdates: [],
    images: { note: "hero.png" },
    offSale: null,
    comments: [],
    highlights: {},
    ...overrides,
  };
}

test("only the steps a request actually has get a fingerprint", () => {
  const keys = Object.keys(stepFingerprints(request()));
  assert.ok(keys.includes("copy.enUS") && keys.includes("copy.enCA") && keys.includes("savings.enUS") && keys.includes("savings.enCA"));
  assert.ok(keys.includes("copy.esUS") && keys.includes("copy.frCA"), "US Spanish and CDN French are built too, from the translation");
  assert.ok(!keys.includes("copy.esMX") && !keys.includes("savings.esMX") && !keys.includes("savings.esUS"), "no Mexico steps on a US/CA request, and savings only for the languages the request has");
});

test("a change only moves the fingerprints of the steps that depend on it", () => {
  const base = stepFingerprints(request());
  const changed = (r: SkuRequest) => Object.keys(base).filter((k) => stepFingerprints(r)[k] !== base[k]).sort();
  assert.deepEqual(changed(request({ savings: [{ market: "US", currency: "USD", amount: 9 }, { market: "CA", currency: "CAD", amount: 6 }] })), ["savings.enUS"]);
  assert.deepEqual(changed(request({ stamps: ["New"] })), ["sortOrder", "stamp"]);
  assert.deepEqual(changed(request({ images: { note: "new.png" } })), ["familyImage", "productImage"]);
  assert.deepEqual(changed(request({ launchDate: "2027-02-01" })), ["liveSku"]);
  const longer = request();
  longer.variants[0] = { ...longer.variants[0], longDescriptionHtml: "<p>Different</p>" };
  assert.deepEqual(changed(longer), ["copy.enCA", "copy.enUS", "copy.esUS", "copy.frCA", "longDescription", "tld.enCA", "tld.frCA"], "changed shared text also affects Canadian French when sourced from English");
  const french: SkuRequest["variants"][number] = { ...longer.variants[0], id: "frCA", cultures: ["frCA"], longDescriptionHtml: "<p>Texte français</p>" };
  const localized = request({ variants: [...request().variants, french] });
  const first = stepFingerprints(localized);
  localized.variants[1] = { ...localized.variants[1], longDescriptionHtml: "<p>Texte mis à jour</p>" };
  const revised = stepFingerprints(localized);
  assert.equal(revised["pdp.us"], first["pdp.us"]);
  assert.equal(revised["tld.enCA"], first["tld.enCA"]);
  assert.notEqual(revised["tld.frCA"], first["tld.frCA"]);
});

test("savings follow the cultures of the market that the request has copy for", () => {
  assert.deepEqual(savingsCultures(request(), "US"), ["enUS"]);
  assert.deepEqual(savingsCultures(request(), "MX"), ["esMX"], "savings quoted for a market with no copy still get that market's first culture");
});
