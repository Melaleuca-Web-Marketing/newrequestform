import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { workbook } from "./testWorkbook";
import { crossCheck, parseCategories, parseEuSkuWorkbook, parseFacet, parseLaunch, parseOffSale, parseSavings } from "./euSkuRequest";
import { toSkuRequest } from "./euToSku";
import { getImportProfile } from "./profiles";

/** The whole EU pipeline: reader, mapping to the shared model, and the shared rules. */
const run = (wb: ExcelJS.Workbook, fileName = "79178_Serum_EN_NL.xlsx", folder = "") => getImportProfile("EU_SKU_FORM")!.parse({ kind: "xlsx", workbook: wb }, { fileName, folder })[0];

test("reads label-driven fields regardless of row position", () => {
  const p = parseEuSkuWorkbook(workbook({ extraRow: true }));
  assert.equal(p.sku, "79178");
  assert.deepEqual(p.locales, ["en", "nlNL"]);
  assert.equal(p.productName.nlNL, "Test Serum NL");
  assert.deepEqual(p.unitOfMeasure.en, { title: "ml", value: "50" });
  assert.deepEqual(p.facets, [{ name: "Product Type", values: ["Serum"] }]);
  assert.equal(p.detailDescription.en, "Short copy");
  assert.equal(p.longDescriptionHtml.en, "<p>Heading</p><ul><li>one</li><li>two</li></ul>");
  assert.deepEqual(p.offSale, { kind: "Limited time offer", titles: { UK: "Sold out", NL: "Uitverkocht" } });
});

test("reads a misspelled launch month and still reports the date", () => {
  const p = parseEuSkuWorkbook(workbook());
  assert.equal(p.launchDate, "2026-11-23");
  assert.ok(p.issues.some((i) => i.field === "launch"));
});

test("image hero is an image update marker, not a stamp", () => {
  const p = parseEuSkuWorkbook(workbook());
  assert.deepEqual(p.stamps, ["Black Week", "Bogus"]);
  assert.deepEqual(p.assetUpdates, ["Image hero"]);
});

test("savings keep customer tier and currency", () => {
  assert.deepEqual(parseSavings("Preferred Customer EUR 24.50 PLN 108.75 Direct Customer EUR 46.25"), [
    { tier: "PREFERRED", currency: "EUR", amount: 24.5 },
    { tier: "PREFERRED", currency: "PLN", amount: 108.75 },
    { tier: "DIRECT", currency: "EUR", amount: 46.25 },
  ]);
  assert.deepEqual(parseSavings("nothing"), []);
});

test("helper parsers handle the format variants seen in real requests", () => {
  assert.deepEqual(parseCategories("Beauty:\n- All Products\n- Premium\n\nExtra Savings:\n- Black Week"), [
    { group: "Beauty", path: ["All Products", "Premium"] },
    { group: "Extra Savings", path: ["Black Week"] },
  ]);
  assert.deepEqual(parseFacet("Product Type - Accessories"), { name: "Product Type", values: ["Accessories"] });
  assert.deepEqual(parseFacet("Dietary Need: - Halal"), { name: "Dietary Need", values: ["Halal"] });
  assert.equal(parseOffSale("Permanent item\n\nDE/AT: Bald wieder verfügbar")?.titles["DE/AT"], "Bald wieder verfügbar");
  assert.equal(parseLaunch("Launch: November 23, 2026").date, "2026-11-23");
  assert.equal(parseLaunch("Launch soon").date, null);
});

test("cross-checks the file name against the form", () => {
  const p = parseEuSkuWorkbook(workbook());
  assert.equal(crossCheck(p, "79178_Serum_EN_NL.xlsx").length, 0);
  assert.match(crossCheck(p, "59718_Serum_EN_NL.xlsx")[0].message, /59718/);
  assert.ok(crossCheck(p, "79178_Serum_EN_NL_DE.xlsx").some((i) => i.field === "locales"));
});

test("rejects workbooks that are not an EU SKU request form", () => {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet("Other").addRow(["nothing here"]);
  assert.throws(() => parseEuSkuWorkbook(wb), /EU SKU Request Form/);
});

test("markets are derived from the currencies quoted, and savings are grouped by market", () => {
  const p = parseEuSkuWorkbook(workbook());
  assert.deepEqual(p.markets, ["EU", "PL"]);
  assert.deepEqual(p.savingsByMarket, { EU: { preferred: 24.5, direct: 46.25 }, PL: { preferred: 108.75, direct: 202.5 } });
});

// --- Mapping into the shared model ---

test("maps the EU form into the shared model: variants, savings per market, renamed fields", () => {
  const request = toSkuRequest(parseEuSkuWorkbook(workbook()));
  assert.equal(request.schemaVersion, 1);
  assert.equal(request.format, "EU_SKU_FORM");
  assert.deepEqual(request.variants.map((v) => v.id), ["en", "nlNL"]);
  assert.equal(request.variants[1].shortDescription, "Test Serum NL Korte tekst", "the EU 'detail description' is the shared short description");
  assert.deepEqual(request.savings.map((s) => [s.market, s.currency, s.amount, s.reference]), [["EU", "EUR", 24.5, 46.25], ["PL", "PLN", 108.75, 202.5]]);
  assert.deepEqual(request.offSale, { kind: "Limited time offer", messages: { UK: "Sold out", NL: "Uitverkocht" } });
});

test("the English column covers the English storefronts the request is for", () => {
  const eu = toSkuRequest(parseEuSkuWorkbook(workbook()));
  assert.deepEqual(eu.variants[0].cultures, ["enIE"], "EUR savings and a 'GBEN - IE' heading: Ireland, not the UK");
  const base = parseEuSkuWorkbook(workbook());
  const ukOnly = toSkuRequest({ ...base, englishHeader: "GBEN", locales: ["en"], markets: ["UK"], savingsByMarket: { UK: { preferred: 1, direct: 2 } } });
  assert.deepEqual(ukOnly.variants[0].cultures, ["enGB"]);
  const all = toSkuRequest({ ...base, markets: ["UK", "EU", "PL"] });
  assert.deepEqual(all.variants[0].cultures, ["enGB", "enIE"]);
  assert.equal(all.variants[0].label, "English (UK · IE)");
});

// --- The EU pipeline: shared rules applied to EU requests ---

test("applies the shared rules to an EU request and keeps guidelines soft", () => {
  const { issues } = run(workbook({ extraRow: true }));
  const fields = issues.map((i) => i.field);
  assert.ok(fields.includes("recommended"), "too few recommended SKUs");
  assert.equal(issues.find((i) => i.field === "miniTitle.en")?.severity, "info", "mini title length is a soft flag");
  assert.deepEqual(issues.filter((i) => /recognised/.test(i.message)).map((i) => i.message), ['"Bogus" is not a recognised stamp.']);
  assert.ok(!issues.some((i) => i.field === "savings.UK"), "UK is not expected when an EU column is present");
});

test("the team's main stamps are recognised without a Reference sheet entry", () => {
  const wb = workbook();
  const ws = wb.getWorksheet("SKU Request Form")!;
  for (const stamp of ["New", "Limited Time Offer", "Limited Shelf Life"]) ws.addRow(["Stamps Please select ONE", null, stamp]);
  wb.removeWorksheet("Reference");
  const { data, issues } = run(wb);
  assert.deepEqual((data as { stamps: string[] }).stamps, ["Black Week", "Bogus", "New", "Limited Time Offer", "Limited Shelf Life"]);
  assert.deepEqual(issues.filter((i) => /recognised/.test(i.message)).map((i) => i.message), ['"Bogus" is not a recognised stamp.'], "only Bogus is unrecognised");
});

test("a short description over 180 characters is only a soft flag", () => {
  const wb = workbook();
  const ws = wb.getWorksheet("SKU Request Form")!;
  ws.eachRow((row) => {
    if (String(row.getCell(1).value).startsWith("Detail description")) ws.getRow(row.number + 1).getCell(4).value = "x".repeat(250);
  });
  assert.equal(run(wb).issues.find((i) => i.field === "shortDescription.nlNL")?.severity, "info");
});

test("flags a SKU number that matches the image reference SKU", () => {
  const wb = workbook({ sku: "50068" });
  wb.getWorksheet("SKU Request Form")!.addRow(["Please use", null, "US image of SKU 50068"]);
  assert.ok(run(wb, "50068_x_EN_NL.xlsx").issues.some((i) => i.field === "sku" && /image reference/.test(i.message)));
});

test("a SKU filed twice in an upload is flagged with the market it adds and what changed", () => {
  const profile = getImportProfile("EU_SKU_FORM")!;
  const eu = run(workbook());
  const all = run(workbook());
  const data = all.data as ReturnType<typeof toSkuRequest>;
  data.markets = ["UK", "EU", "PL"];
  data.savings = [{ market: "UK", currency: "GBP", amount: 1, reference: 2 }, ...data.savings];
  data.launchDate = "2026-12-01";
  const result = profile.analyzeBatch([
    { fileName: "a.xlsx", folder: "EU", entity: eu },
    { fileName: "b.xlsx", folder: "All Markets", entity: all },
  ]);
  const first = result.get(0)![0].message;
  assert.match(first, /supersede/);
  assert.match(first, /launchDate/);
  assert.doesNotMatch(first, /savings.UK/, "UK savings cannot differ when the older request has none");
  assert.ok(!result.get(1)![0].message.includes("supersede"), "the wider request is not superseded");
});

test("two different SKUs sharing a product name are flagged as a possible copy", () => {
  const profile = getImportProfile("EU_SKU_FORM")!;
  const result = profile.analyzeBatch([
    { fileName: "111.xlsx", folder: "", entity: run(workbook({ sku: "111" }), "111.xlsx") },
    { fileName: "222.xlsx", folder: "", entity: run(workbook({ sku: "222" }), "222.xlsx") },
  ]);
  assert.match(result.get(0)![0].message, /copied/);
});
