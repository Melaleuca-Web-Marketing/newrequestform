import { test } from "node:test";
import assert from "node:assert/strict";
import { canCmsCheck, cmsCheckCounts, cmsCheckLabel, cmsImageUrl, cmsStatus, normalizeText, previewImages, verifyCms, type CmsContent, type CmsExpectation, type CmsSnapshot } from "./cmsCheck";

const content = (over: Partial<CmsContent> = {}): CmsContent => ({
  names: {}, optionNames: {}, analytics: {}, short: {}, tips: {}, unitTitles: {}, packSavings: {}, percentSavings: {}, flags: {}, stamps: {}, facets: {}, media: {}, ...over,
});
const snapshot = (c: CmsContent | null, over: Partial<CmsSnapshot> = {}): CmsSnapshot => ({ sku: "78975", content: c, family: null, familyIds: [], errors: {}, ...over });
const outcomes = (steps: ReturnType<typeof verifyCms>) => Object.fromEntries(Object.entries(steps).map(([k, v]) => [k, v.outcome]));

// What the CMS holds for the coupon SKU 78975, as the content endpoint returns it.
const couponTitles = { enUS: "Save $2.50 on Sei Bella Lip Treatment", esUS: "Ahorre $2.50 en el tratamiento labial Sei Bella®", enCA: "Save $4.50 on Sei Bella Lip Treatment", frCA: "Économisez $4.50 sur Traitement pour les lèvres Sei Bella®" };
const coupon = (over: Partial<CmsContent> = {}) => content({
  names: couponTitles, optionNames: couponTitles, analytics: { enUS: couponTitles.enUS, enCA: couponTitles.enUS },
  tips: { enUS: "SEIBLT", esUS: "SEIBLT", enCA: "SEIBLT", frCA: "SEIBLT" },
  packSavings: { enUS: 2.5, esUS: 2.5, enCA: 4.5, frCA: 4.5 },
  flags: { enUS: { hidden: true, force: false, isCoupon: false }, enCA: { hidden: true, force: false, isCoupon: false } },
  stamps: { enUS: ["COUPON"], enCA: ["COUPON"] },
  media: { enUS: [{ type: "ProductHeroImage", path: "global/products/78975h-01-enus.png", sortOrder: 0 }] },
  ...over,
});
const couponWants: CmsExpectation = {
  sku: "78975", kind: "coupon", hidden: true, markets: ["enUS", "enCA"], couponCode: "SEIBLT",
  copy: { enUS: { title: "Save $2.50 on Sei Bella Lip Treatment" }, esUS: { title: "Ahorre $2.50 en el tratamiento labial Sei Bella®" }, enCA: { title: "Save $4.50 on Sei Bella Lip Treatment" }, frCA: { title: "Économisez $4.50 sur Traitement pour les lèvres Sei Bella®" } },
  savings: { "savings.enUS": { from: "enUS", amount: 2.5 }, "savings.enCA": { from: "enCA", amount: 4.5 } },
};

test("a coupon that was built the way the request says matches on every step", () => {
  const steps = verifyCms(couponWants, snapshot(coupon()));
  assert.deepEqual(outcomes(steps), {
    incrementalSku: "match", hidden: "match", "copy.enUS": "match", "copy.esUS": "match", "copy.enCA": "match", "copy.frCA": "match", "savings.enUS": "match", "savings.enCA": "match", couponCode: "match",
  });
  assert.equal(cmsStatus(steps), "MATCH");
});

test("differences are reported on the step they belong to, in words the author can act on", () => {
  const c = coupon({
    packSavings: { enUS: 2.5, esUS: 2.5, enCA: 2.5, frCA: 4.5 },
    flags: { enUS: { hidden: true, force: false, isCoupon: false }, enCA: { hidden: false, force: false, isCoupon: false } },
    tips: { enUS: "SEIBLT", esUS: "SEIBLT", enCA: "SEIBLT", frCA: "SEIBLX" },
    names: { ...couponTitles, frCA: "Économisez $4.50 sur le traitement" },
    optionNames: { ...couponTitles, enUS: "Something else" },
  });
  const steps = verifyCms(couponWants, snapshot(c));
  assert.equal(steps["savings.enCA"].outcome, "mismatch");
  assert.match(steps["savings.enCA"].message, /CMS 2\.5, request 4\.5/);
  assert.equal(steps.hidden.outcome, "mismatch", "one market left visible is enough");
  assert.match(steps.hidden.message, /Canada/);
  assert.equal(steps.couponCode.outcome, "mismatch");
  assert.match(steps.couponCode.message, /frCA "SEIBLX".*"SEIBLT"/);
  assert.equal(steps["copy.frCA"].outcome, "mismatch");
  assert.match(steps["copy.frCA"].message, /Title: CMS .*le traitement.*request/);
  assert.equal(steps["copy.enUS"].outcome, "mismatch");
  assert.match(steps["copy.enUS"].message, /Product Option Name "Something else" should equal the Product Name/);
  assert.equal(steps["copy.enCA"].outcome, "match", "the rest are still checked");
  assert.equal(cmsStatus(steps), "MISMATCH");
});

test("a SKU that is not in the CMS yet, or has nothing written on it, is not built yet, and one that could not be read is not called a mismatch", () => {
  const absent = verifyCms(couponWants, snapshot(null));
  assert.ok(Object.values(absent).every((s) => s.outcome === "missing"));
  assert.equal(cmsStatus(absent), "INCOMPLETE");
  const broken = verifyCms(couponWants, snapshot(null, { errors: { content: "ProductService returned 503" } }));
  assert.ok(Object.values(broken).every((s) => s.outcome === "unchecked"));
  assert.match(broken.hidden.message, /503/);
  // A record that exists with nothing on it (an empty shell): not built yet, not different.
  const shell = verifyCms(couponWants, snapshot(content()));
  assert.deepEqual(outcomes(shell), {
    incrementalSku: "match", hidden: "missing", "copy.enUS": "missing", "copy.esUS": "missing", "copy.enCA": "missing", "copy.frCA": "missing", "savings.enUS": "missing", "savings.enCA": "missing", couponCode: "missing",
  });
  assert.equal(shell["copy.enUS"].message, "No title in the CMS yet.");
  assert.equal(cmsStatus(shell), "INCOMPLETE");
  // Only some languages built (English done, Spanish and French waiting for the translation).
  const partial = verifyCms(couponWants, snapshot(coupon({ names: { enUS: couponTitles.enUS, enCA: couponTitles.enCA }, optionNames: { enUS: couponTitles.enUS, enCA: couponTitles.enCA }, tips: { enUS: "SEIBLT", enCA: "SEIBLT" } })));
  assert.deepEqual([partial["copy.enUS"].outcome, partial["copy.esUS"].outcome, partial.couponCode.outcome], ["match", "missing", "missing"]);
  assert.match(partial.couponCode.message, /empty for esUS, frCA/);
});

// SKU 60291 as built in the CMS on 2026-12-07 (a launch SKU: hidden, with the Force flag), with the pictures Design supplied.
const SHORT = "Daily gut support for dogs with prebiotics, probiotics, and postbiotics to help support proper digestive function, normal bowel health and stool consistency, and immune system function.";
const launched = (over: Partial<CmsContent> = {}) => content({
  names: { enUS: "Coco & Lala Gut Health Soft Chews", enCA: "Coco & Lala Gut Health Soft Chews" },
  optionNames: { enUS: "Coco & Lala Gut Health Soft Chews", enCA: "Coco & Lala Gut Health Soft Chews" },
  short: { enUS: SHORT, enCA: SHORT },
  stamps: { enUS: ["NEW"], enCA: ["NEW"] },
  media: { enUS: [
    { type: "ProductGlamourImage", path: "global/products/60291h-02-enus.jpg", sortOrder: 1 }, { type: "ProductHeroImage", path: "global/products/60291h-01-enus.png", sortOrder: 2 },
    { type: "ProductGlamourImage", path: "global/products/60291h-03-enus.jpg", sortOrder: 3 }, { type: "ProductNutritionalFactsImage", path: "global/products/60291_enus.gif", sortOrder: 5 },
  ] },
  ...over,
});
const skuWants: CmsExpectation = {
  sku: "60291", kind: "sku", images: true, label: true, markets: ["enUS", "enCA"], stamps: ["NEW!"],
  copy: { enUS: { title: "Coco & Lala Gut Health Soft Chews", description: SHORT }, enCA: { title: "Coco & Lala Gut Health Soft Chews", description: SHORT } }, savings: {},
};
const withFamily = { heroImage: true, images: [{ type: "ProductHeroImage", path: "global/products/60291h-01-enus.png" }], skuImages: { "60291": "global/products/60291h-02-enus.jpg" } };

test("a full SKU is checked for copy, stamp, images and the label, as the CMS holds them", () => {
  assert.deepEqual(outcomes(verifyCms(skuWants, snapshot(launched(), { sku: "60291", family: withFamily }))), {
    "copy.enUS": "match", "copy.enCA": "match", stamp: "match", familyImage: "match", productImage: "match", ingredientLabel: "match",
  });
  // The NEW! stamp is reported without its "!", and another stamp is a mismatch.
  assert.equal(verifyCms({ ...skuWants, images: false, label: false }, snapshot(launched({ stamps: { enUS: ["LIMITED TIME"] } }))).stamp.outcome, "mismatch");
  assert.equal(verifyCms({ ...skuWants, stamps: ["Limited Time"], images: false, label: false }, snapshot(launched({ stamps: { enUS: ["LIMITED TIME"] } }))).stamp.outcome, "match", "case does not count");
  // No pictures yet: not built, and the label is its own step.
  const bare = verifyCms(skuWants, snapshot(launched({ media: {} }), { family: { heroImage: false, images: [], skuImages: {} } }));
  assert.deepEqual([bare.familyImage.outcome, bare.productImage.outcome, bare.ingredientLabel.outcome], ["missing", "missing", "missing"]);
  // A hero without a label picture.
  const noLabel = verifyCms(skuWants, snapshot(launched({ media: { enUS: [{ type: "ProductHeroImage", path: "global/products/x.png", sortOrder: 1 }] } }), { family: withFamily }));
  assert.deepEqual([noLabel.productImage.outcome, noLabel.ingredientLabel.outcome], ["match", "missing"]);
  // A family that could not be read does not stop the SKU's own pictures from being checked.
  const familyDown = verifyCms(skuWants, snapshot(launched(), { errors: { family: "ProductService returned 500" } }));
  assert.deepEqual([familyDown.familyImage.outcome, familyDown.productImage.outcome], ["unchecked", "match"]);
});

test("languages built from the translation are checked for being there, not for their wording", () => {
  const wants = { ...skuWants, images: false, label: false, stamps: undefined, translated: ["esUS", "frCA"] };
  const waiting = verifyCms(wants, snapshot(launched()));
  assert.deepEqual([waiting["copy.esUS"].outcome, waiting["copy.frCA"].outcome], ["missing", "missing"]);
  assert.match(waiting["copy.esUS"].message, /Waiting for the translation/);
  const base = launched();
  const translated = launched({
    names: { ...base.names, esUS: "Coco & Lala Chews para la salud intestinal", frCA: "Coco & Lala Gâteries pour la santé intestinale" },
    optionNames: { ...base.optionNames, esUS: "Coco & Lala Chews para la salud intestinal", frCA: "Coco & Lala Gâteries pour la santé intestinale" },
    short: { ...base.short, esUS: "Apoyo diario", frCA: "Soutien quotidien" },
  });
  const done = verifyCms(wants, snapshot(translated));
  assert.deepEqual([done["copy.esUS"].outcome, done["copy.frCA"].outcome, done["copy.enUS"].outcome], ["match", "match", "match"]);
  // A title that has arrived without its short description is still waiting; an option name that is not the title is a difference to fix.
  const noShort = verifyCms(wants, snapshot(launched({ names: { ...base.names, esUS: "Chews" }, optionNames: { ...base.optionNames, esUS: "Chews" }, short: base.short })))["copy.esUS"];
  assert.equal(noShort.outcome, "missing");
  assert.match(noShort.message, /Waiting for the translation: short description not in the CMS yet/);
  const wrongOption = verifyCms(wants, snapshot(launched({ names: { ...base.names, esUS: "Chews" }, optionNames: { ...base.optionNames, esUS: "Other" }, short: base.short })))["copy.esUS"];
  assert.equal(wrongOption.outcome, "mismatch");
  assert.match(wrongOption.message, /Product Option Name "Other".*Still waiting for: short description/);
  // The job also sends the Unit of Measure Title, so a translation without it has not fully arrived.
  const withUnit = { names: { ...base.names, esUS: "Chews", frCA: "Gâteries" }, optionNames: { ...base.optionNames, esUS: "Chews", frCA: "Gâteries" }, short: { ...base.short, esUS: "Apoyo", frCA: "Soutien" } };
  const noUnit = verifyCms(wants, snapshot(launched({ ...withUnit, unitTitles: { enUS: "Soft Chews", enCA: "Soft Chews" } })));
  assert.deepEqual([noUnit["copy.esUS"].outcome, noUnit["copy.frCA"].outcome], ["missing", "missing"]);
  assert.match(noUnit["copy.esUS"].message, /Unit of Measure Title not in the CMS yet/);
  assert.equal(verifyCms(wants, snapshot(launched({ ...withUnit, unitTitles: { enUS: "Soft Chews", enCA: "Soft Chews", esUS: "Chuches", frCA: "Gâteries" } })))["copy.esUS"].outcome, "match");
  assert.equal(verifyCms(wants, snapshot(launched(withUnit)))["copy.esUS"].outcome, "match", "no unit title in English, so none is expected back");
  assert.equal(verifyCms(wants, snapshot(null))["copy.esUS"].outcome, "missing");
});

test("typographical differences are normalized and product name trademarks are checked", () => {
  assert.equal(normalizeText("Sei Bella® “Serum”  —  now"), normalizeText('Sei Bella "Serum" - now'));
  assert.equal(normalizeText("It’s here"), "It's here");
  assert.equal(normalizeText("​This product was a Limited Time item."), "This product was a Limited Time item.", "a zero-width space at the start of a CMS message is ignored");
  assert.notEqual(normalizeText("Save $2.50"), normalizeText("Save $2.55"));
  const title = "Coco & Lala™ Gut Health Soft Chews";
  const expected = { ...skuWants, images: false, label: false, stamps: undefined, copy: { enUS: { title, description: SHORT.replace("function,", "function—") } } };
  const short = { enUS: SHORT.replace("function,", "function-") };
  const missingMark = verifyCms(expected, snapshot(launched({ short })))["copy.enUS"];
  assert.equal(missingMark.outcome, "mismatch");
  assert.match(missingMark.message, /Title:.*Lala™/);
  const names = { enUS: title };
  const differentOption = verifyCms(expected, snapshot(launched({ names, optionNames: { enUS: title.replace("™", "®") }, short })))["copy.enUS"];
  assert.equal(differentOption.outcome, "mismatch");
  assert.match(differentOption.message, /Product Option Name/);
  assert.equal(verifyCms(expected, snapshot(launched({ names, optionNames: names, short })))["copy.enUS"].outcome, "match");
});

test("Pack Savings goes in Pack Savings: a filled percent is a difference, and savings with nothing in the CMS yet are not built", () => {
  const wants = { ...skuWants, images: false, label: false, savings: { "savings.enUS": { from: "enUS", amount: 3 } } };
  assert.equal(verifyCms(wants, snapshot(launched({ packSavings: { enUS: 3 } })))["savings.enUS"].outcome, "match");
  const percent = verifyCms(wants, snapshot(launched({ packSavings: { enUS: 3 }, percentSavings: { enUS: 10 } })))["savings.enUS"];
  assert.equal(percent.outcome, "mismatch");
  assert.match(percent.message, /Pack Savings Percent is filled/);
  assert.equal(verifyCms(wants, snapshot(launched()))["savings.enUS"].outcome, "missing");
  assert.equal("savings.enUS" in verifyCms({ ...wants, savings: { "savings.enUS": { from: "enUS", amount: null } } }, snapshot(launched())), false, "no amount in the request, nothing to check");
});

test("facets are matched by name, whatever the IDs", () => {
  const wants = { ...skuWants, images: false, label: false, stamps: undefined, facets: [{ name: "Brand", values: ["Sei Bella"] }, { name: "Product Type", values: ["Treatment"] }] };
  const brand = { id: 342, name: "Product Store Master-Brand", refiners: [{ id: 10, name: "Sei Bella" }] };
  const facets = { enUS: [{ id: 347, name: "Product Store Master-Category", refiners: [{ id: 11, name: "Beauty" }] }, brand, { id: 343, name: "Product Store Master-Product Type", refiners: [{ id: 12, name: "Skin Treatment", label: "Treatment" }] }] };
  assert.equal(verifyCms(wants, snapshot(launched({ facets }))).facets.outcome, "match");
  const absent = verifyCms(wants, snapshot(launched({ facets: { enUS: [brand] } }))).facets;
  assert.equal(absent.outcome, "mismatch");
  assert.match(absent.message, /Product Type: Treatment/);
  assert.equal(verifyCms(wants, snapshot(launched())).facets.outcome, "missing");
});

test("the pictures shown beside a row: the SKU's hero first, then its family's, then glamour shots, each only once", () => {
  const cms = snapshot(launched(), { family: { heroImage: true, images: [{ type: "ProductHeroImage", path: "global/products/family.png" }, { type: "ProductHeroImage", path: "global/products/60291h-01-enus.png" }], skuImages: {} } });
  assert.deepEqual(previewImages(cms).map((i) => [i.label, i.path]), [
    ["SKU hero image", "global/products/60291h-01-enus.png"], ["Family image", "global/products/family.png"],
    ["SKU glamour image 1", "global/products/60291h-02-enus.jpg"], ["SKU glamour image 2", "global/products/60291h-03-enus.jpg"],
  ], "the label picture is not one to browse, and a repeated path is dropped");
  assert.deepEqual(previewImages(snapshot(coupon(), { family: { heroImage: true, images: [{ type: "ProductHeroImage", path: "global/products/78975h-01-enus.png" }], skuImages: {} } })).map((i) => i.label), ["SKU hero image"]);
  assert.deepEqual(previewImages(snapshot(null)), []);
  assert.equal(cmsImageUrl("global/products/1.png"), "https://cdnsc1.melaleuca.com/global/products/1.png");
});

test("labels and eligibility", () => {
  const steps = verifyCms(couponWants, snapshot(coupon()));
  const check = { status: cmsStatus(steps), checkedAt: new Date().toISOString(), actorEmail: "a@b.c", fingerprint: "x", images: [], familyIds: [], steps };
  assert.equal(cmsCheckLabel({ cmsCheck: null, cmsCheckStale: false }), "Not checked against the CMS");
  assert.equal(cmsCheckLabel({ cmsCheck: check, cmsCheckStale: false }), "Matches the CMS");
  assert.equal(cmsCheckLabel({ cmsCheck: check, cmsCheckStale: true }), "CMS check out of date");
  const mixed = { cmsCheck: { ...check, steps: { a: { outcome: "mismatch", message: "" }, b: { outcome: "missing", message: "" }, c: { outcome: "unchecked", message: "Connection failed" } } }, cmsCheckStale: false } as const;
  assert.deepEqual(cmsCheckCounts(mixed), { differ: 1, pending: 1, unchecked: 1, total: 3 });
  assert.equal(cmsCheckLabel(mixed), "CMS check incomplete (1 step not checked)");
  const row = { origin: "import", kind: "coupon", cancelled: false, sku: "78975", markets: ["enUS"] };
  assert.equal(canCmsCheck(row), true);
  assert.equal(canCmsCheck({ ...row, cancelled: true }), false);
  assert.equal(canCmsCheck({ ...row, kind: "vip" }), false);
  assert.equal(canCmsCheck({ ...row, origin: "form" }), false);
  assert.equal(canCmsCheck({ ...row, markets: ["enGB"] }), false);
  assert.equal(canCmsCheck({ ...row, sku: "NEW-thing" }), false);
});
