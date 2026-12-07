import { test } from "node:test";
import assert from "node:assert/strict";
import { canCmsCheck, cmsCheckCounts, cmsCheckLabel, cmsImageUrl, cmsStatus, normalizeText, previewImages, verifyCms, type CmsExpectation, type CmsProduct, type CmsSnapshot } from "./cmsCheck";
import { readFamily, readProduct } from "@/lib/qa/cmsContent.server";

const product = (over: Partial<CmsProduct> = {}): CmsProduct => ({ title: "", description: "", longDescription: "", isHidden: true, packSavings: null, percentSavings: null, stamps: [], facets: [], familyIds: [4365], imageTypes: [], media: [], ...over });

// What the CMS holds for the coupon SKU 78975, as the product service returned it.
const couponCms = (over: Partial<CmsSnapshot> = {}): CmsSnapshot => ({
  sku: "78975",
  products: { enUS: product({ title: "Save $2.50 on Sei Bella Lip Treatment", packSavings: 2.5, stamps: ["COUPON"] }), enCA: product({ title: "Save $4.50 on Sei Bella Lip Treatment", packSavings: 4.5, stamps: ["COUPON"] }) },
  family: {
    cultures: {
      enUS: { title: "Save $2.50 on Sei Bella Lip Treatment", description: "" },
      esUS: { title: "Ahorre $2.50 en el tratamiento labial Sei Bella®", description: "" },
      enCA: { title: "Save $4.50 on Sei Bella Lip Treatment", description: "" },
      frCA: { title: "Économisez $4.50 sur Traitement pour les lèvres Sei Bella®", description: "" },
    },
    skuImages: { "78975": "global/products/78975h-01-enus.png" }, heroImage: true, images: [{ type: "ProductHeroImage", path: "global/products/78975h-01-enus.png" }],
  },
  errors: {}, ...over,
});
const couponWants: CmsExpectation = {
  sku: "78975", kind: "coupon", hidden: true,
  copy: { enUS: { title: "Save $2.50 on Sei Bella Lip Treatment" }, esUS: { title: "Ahorre $2.50 en el tratamiento labial Sei Bella" }, enCA: { title: "Save $4.50 on Sei Bella Lip Treatment" }, frCA: { title: "Économisez $4.50 sur Traitement pour les lèvres Sei Bella" } },
  savings: { "savings.enUS": { from: "enUS", amount: 2.5 }, "savings.enCA": { from: "enCA", amount: 4.5 } },
};
const outcomes = (steps: ReturnType<typeof verifyCms>) => Object.fromEntries(Object.entries(steps).map(([k, v]) => [k, v.outcome]));

test("a coupon that was built the way the request says matches on every step", () => {
  const steps = verifyCms(couponWants, couponCms());
  assert.deepEqual(outcomes(steps), {
    incrementalSku: "match", hidden: "match", "copy.enUS": "match", "copy.esUS": "match", "copy.enCA": "match", "copy.frCA": "match", "savings.enUS": "match", "savings.enCA": "match",
  });
  assert.equal(cmsStatus(steps), "MATCH");
});

test("differences are reported on the step they belong to, in words the author can act on", () => {
  const cms = couponCms();
  cms.products.enCA = product({ packSavings: 2.5, isHidden: false });
  cms.family!.cultures.frCA.title = "Économisez $4.50 sur le traitement";
  const steps = verifyCms(couponWants, cms);
  assert.equal(steps["savings.enCA"].outcome, "mismatch");
  assert.match(steps["savings.enCA"].message, /CMS 2\.5, request 4\.5/);
  assert.equal(steps.hidden.outcome, "mismatch", "one market left visible is enough");
  assert.match(steps.hidden.message, /enCA/);
  assert.equal(steps["copy.frCA"].outcome, "mismatch");
  assert.match(steps["copy.frCA"].message, /Title: CMS .*le traitement.*request/);
  assert.equal(steps["copy.enUS"].outcome, "match", "the rest are still checked");
  assert.equal(cmsStatus(steps), "MISMATCH");
});

test("a SKU that is not in the CMS yet is not built yet, and one that could not be read is not called a mismatch", () => {
  const absent = verifyCms(couponWants, { sku: "78975", products: { enUS: null, enCA: null }, family: null, errors: {} });
  assert.ok(Object.values(absent).every((s) => s.outcome === "missing"));
  assert.equal(cmsStatus(absent), "INCOMPLETE");
  const broken = verifyCms(couponWants, { sku: "78975", products: {}, family: null, errors: { "product.enUS": "ProductService returned 503", "product.enCA": "ProductService returned 503" } });
  assert.ok(Object.values(broken).every((s) => s.outcome === "unchecked"));
  assert.match(broken.hidden.message, /503/);
  // Only the family could not be read: titles are unchecked, but what the product records say is still compared.
  const noFamily = verifyCms(couponWants, couponCms({ family: null, errors: { family: "ProductService returned 500" } }));
  assert.equal(noFamily["copy.esUS"].outcome, "unchecked");
  assert.equal(noFamily["copy.enUS"].outcome, "match", "the market's own language falls back to its product record");
  assert.equal(noFamily.hidden.outcome, "match");
  assert.equal(noFamily["savings.enUS"].outcome, "match");
});

test("a full SKU is checked for description, savings, stamp, facets and images", () => {
  const cms: CmsSnapshot = {
    sku: "78940",
    products: { enUS: product({ isHidden: false, title: "Gift Set", description: "Brighten your routine—and someone else’s holiday.", longDescription: "", packSavings: 10, stamps: ["LIMITED TIME"], imageTypes: ["ProductHeroImage", "ProductLabelImage"], facets: [{ name: "Brand", refiner: "Sei Bella" }, { name: "Product Type", refiner: "Treatment" }] }) },
    family: { cultures: { enUS: { title: "Gift Set", description: "Brighten your routine—and someone else’s holiday." } }, skuImages: { "78940": "global/products/78940h-02-enus.png" }, heroImage: true, images: [] },
    errors: {},
  };
  const wants: CmsExpectation = {
    sku: "78940", kind: "sku", images: true, label: true,
    copy: { enUS: { title: "Gift Set", description: "Brighten your routine-and someone else's holiday." } },
    savings: { "savings.enUS": { from: "enUS", amount: 10 } }, stamps: ["Limited Time"],
    facets: [{ name: "Brand", values: ["Sei Bella"] }, { name: "Product Type", values: ["Treatment"] }],
  };
  assert.deepEqual(outcomes(verifyCms(wants, cms)), { "copy.enUS": "match", "savings.enUS": "match", stamp: "match", facets: "match", familyImage: "match", productImage: "match", ingredientLabel: "match" });
  // The service reports the NEW! stamp as "NEW" on a SKU and "NEW! " on a family: both are the same stamp.
  assert.equal(verifyCms({ ...wants, stamps: ["NEW!"] }, { ...cms, products: { enUS: product({ ...cms.products.enUS!, stamps: ["NEW"] }) } }).stamp.outcome, "match");
  assert.equal(verifyCms({ ...wants, stamps: ["NEW!"] }, { ...cms, products: { enUS: product({ ...cms.products.enUS!, stamps: ["Limited Time"] }) } }).stamp.outcome, "mismatch");
  // Stamp, facet and image problems.
  cms.products.enUS = product({ ...cms.products.enUS!, stamps: ["NEW"], imageTypes: [], facets: [{ name: "Brand", refiner: "Sei Bella" }] });
  cms.family!.heroImage = false;
  const steps = verifyCms({ ...wants, longDescription: { culture: "enUS", text: "A long description." } }, cms);
  assert.equal(steps.stamp.outcome, "mismatch");
  assert.equal(steps.facets.outcome, "mismatch");
  assert.match(steps.facets.message, /Product Type: Treatment/);
  assert.equal(steps.productImage.outcome, "missing");
  assert.match(steps.productImage.message, /family has one attached/, "a hint that the family image is there");
  assert.equal(steps.ingredientLabel.outcome, "missing");
  assert.equal(steps.familyImage.outcome, "missing");
  assert.equal(steps.longDescription.outcome, "missing", "the CMS has none yet");
  // Savings given as a percentage in the CMS still count.
  cms.products.enUS = product({ ...cms.products.enUS!, packSavings: 0, percentSavings: 10 });
  assert.equal(verifyCms(wants, cms)["savings.enUS"].outcome, "match");
});

test("a SKU record with nothing written on it yet is not built yet, not a difference", () => {
  const shell: CmsSnapshot = { sku: "11559", products: { enUS: product({ isHidden: false, familyIds: [] }) }, family: null, errors: {} };
  const steps = verifyCms({ sku: "11559", kind: "sku", images: true, copy: { enUS: { title: "Travel Set", description: "A set." } }, savings: { "savings.enUS": { from: "enUS", amount: 5 } } }, shell);
  assert.deepEqual(outcomes(steps), { "copy.enUS": "missing", "savings.enUS": "missing", familyImage: "missing", productImage: "missing" });
  assert.equal(cmsStatus(steps), "INCOMPLETE");
  // A title that is there but a description that is not is a difference to fix.
  shell.family = { cultures: { enUS: { title: "Travel Set", description: "" } }, skuImages: {}, heroImage: false, images: [] };
  assert.match(verifyCms({ sku: "11559", kind: "sku", copy: { enUS: { title: "Travel Set", description: "A set." } }, savings: {} }, shell)["copy.enUS"].message, /Short description: not in the CMS yet/);
});

test("SKU images are read from the product record, and unreadable ones are not called missing", () => {
  const wants: CmsExpectation = { sku: "1", kind: "sku", images: true, label: true, copy: {}, savings: {} };
  const base: CmsSnapshot = { sku: "1", products: { enUS: product({ isHidden: false, imageTypes: ["ProductHeroImage"] }) }, family: { cultures: {}, skuImages: {}, heroImage: true, images: [] }, errors: {} };
  assert.deepEqual(outcomes(verifyCms(wants, base)), { familyImage: "match", productImage: "match", ingredientLabel: "missing" });
  assert.equal(verifyCms({ ...wants, label: false }, base).ingredientLabel, undefined, "no label asked for");
  assert.deepEqual(outcomes(verifyCms(wants, { ...base, products: {}, errors: { "product.enUS": "ProductService returned 500" } })), { familyImage: "match", productImage: "unchecked", ingredientLabel: "unchecked" });
  // Canada alone: its own record is used.
  assert.equal(verifyCms(wants, { ...base, products: { enCA: product({ imageTypes: ["ProductHeroImage", "ProductLabelImage"] }) } }).ingredientLabel.outcome, "match");
});

test("text is compared the way people read it", () => {
  assert.equal(normalizeText("Sei Bella® “Serum”  —  now"), normalizeText('Sei Bella "Serum" - now'));
  assert.equal(normalizeText("It’s here"), "It's here");
  assert.notEqual(normalizeText("Save $2.50"), normalizeText("Save $2.55"));
});

test("the service's answers are read into the few fields the check uses", () => {
  const p = readProduct({ productTitle: "T", description: "D", longDescription: "", isHidden: true, packSavings: 2.5, percentSavings: 0, stamps: [{ id: 10, name: "COUPON" }], facets: [{ facetName: "Brand ", refinerName: "Sei Bella " }], productFamilyIds: [4365], mediaInfo: { x: [] } });
  assert.deepEqual([p.title, p.isHidden, p.packSavings, p.stamps, p.facets, p.familyIds], ["T", true, 2.5, ["COUPON"], [{ name: "Brand", refiner: "Sei Bella" }], [4365]]);
  const f = readFamily({ cultures: [{ culture: "es-US", name: "A", description: "a", images: null }, { culture: "en-US", name: "B", description: "b", images: [{ type: "ProductHeroImage" }] }, { culture: "xx-XX", name: "Z" }], skus: [{ sku: "78975", imagePath: "p.png" }, { sku: "1", imagePath: "" }] });
  assert.deepEqual([Object.keys(f.cultures).sort(), f.heroImage, f.skuImages], [["enUS", "esUS"], true, { "78975": "p.png" }]);
  assert.equal(readFamily({ cultures: [{ culture: "en-US", images: null }] }).heroImage, false);
});

test("labels and eligibility", () => {
  const steps = verifyCms(couponWants, couponCms());
  const check = { status: cmsStatus(steps), checkedAt: new Date().toISOString(), actorEmail: "a@b.c", fingerprint: "x", images: [], steps };
  assert.equal(cmsCheckLabel({ cmsCheck: null, cmsCheckStale: false }), "Not checked against the CMS");
  assert.equal(cmsCheckLabel({ cmsCheck: check, cmsCheckStale: false }), "Matches the CMS");
  assert.equal(cmsCheckLabel({ cmsCheck: check, cmsCheckStale: true }), "CMS check out of date");
  assert.deepEqual(cmsCheckCounts({ cmsCheck: { ...check, steps: { a: { outcome: "mismatch", message: "" }, b: { outcome: "missing", message: "" }, c: { outcome: "match", message: "" } } }, cmsCheckStale: false }), { differ: 1, pending: 1, total: 3 });
  const row = { origin: "import", kind: "coupon", cancelled: false, sku: "78975", markets: ["enUS"] };
  assert.equal(canCmsCheck(row), true);
  assert.equal(canCmsCheck({ ...row, cancelled: true }), false);
  assert.equal(canCmsCheck({ ...row, kind: "vip" }), false);
  assert.equal(canCmsCheck({ ...row, origin: "form" }), false);
  assert.equal(canCmsCheck({ ...row, markets: ["enGB"] }), false);
  assert.equal(canCmsCheck({ ...row, sku: "NEW-thing" }), false);
});

test("the pictures shown beside a row: the SKU's own first, then its family's, each only once", () => {
  const cms = couponCms();
  cms.products.enUS = product({ media: [
    { type: "ProductHeroImage", size: "Other", path: "global/products/1.png" },
    { type: "ProductHeroImage", size: "Other", path: "global/products/2.png" },
    { type: "ProductHeroImage", size: "SmallClear", path: "ProductContent/117h_01_enUs_SmallClear.png" },
    { type: "ProductHeroImage", size: "MediumClear", path: "ProductContent/117h_01_enUs_MediumClear.png" },
    { type: "ProductLabelImage", size: "Other", path: "global/products/label.png" },
    { type: "ProductGlamourImage", size: "Other", path: "global/products/glam.png" },
  ] });
  cms.family!.images = [{ type: "ProductHeroImage", path: "global/products/family.png" }, { type: "ProductHeroImage", path: "global/products/1.png" }];
  assert.deepEqual(previewImages(cms).map((i) => [i.label, i.path]), [
    ["SKU image 1", "global/products/1.png"], ["SKU image 2", "global/products/2.png"], ["SKU image", "ProductContent/117h_01_enUs_MediumClear.png"],
    ["Family image", "global/products/family.png"], ["SKU glamour image", "global/products/glam.png"],
  ], "one rendition stands for the sized set, labels are not pictures to browse, and a repeated path is dropped");
  // A SKU with none of its own (a hidden promo) shows its family's picture; nothing at all when there is none.
  assert.deepEqual(previewImages(couponCms()).map((i) => i.label), ["Family image"]);
  assert.deepEqual(previewImages({ sku: "1", products: {}, family: null, errors: {} }), []);
  assert.equal(cmsImageUrl("global/products/1.png"), "https://cdnsc1.melaleuca.com/global/products/1.png");
});
