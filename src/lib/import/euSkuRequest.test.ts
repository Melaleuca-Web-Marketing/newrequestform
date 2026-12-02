import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { workbook } from "./testWorkbook";
import { analyzeBatch, crossCheck, parseCategories, parseEuSkuWorkbook, parseFacet, parseLaunch, parseOffSale, parseSavings } from "./euSkuRequest";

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

test("reports problems instead of throwing", () => {
  const p = parseEuSkuWorkbook(workbook({ extraRow: true }));
  const fields = p.issues.map((i) => i.field);
  assert.ok(fields.includes("launch"), "misspelled launch month");
  assert.ok(fields.includes("recommended"), "too few recommended SKUs");
  assert.equal(p.issues.find((i) => i.field === "miniTitle.en")?.severity, "info", "mini title length is a soft flag");
  assert.ok(fields.includes("stamps"), "unknown stamp");
  assert.equal(p.launchDate, "2026-11-23");
});

test("image hero is an image update marker, not a stamp, and unknown stamps are flagged", () => {
  const p = parseEuSkuWorkbook(workbook());
  assert.deepEqual(p.stamps, ["Black Week", "Bogus"]);
  assert.deepEqual(p.assetUpdates, ["Image hero"]);
  assert.deepEqual(p.issues.filter((i) => i.field === "stamps").map((i) => i.message), ['"Bogus" is not a recognised stamp.']);
});

test("the team's main stamps are recognised without a Reference sheet entry", () => {
  const wb = workbook();
  const ws = wb.getWorksheet("SKU Request Form")!;
  for (const stamp of ["New", "Limited Time Offer", "Limited Shelf Life"]) ws.addRow(["Stamps Please select ONE", null, stamp]);
  wb.removeWorksheet("Reference");
  const p = parseEuSkuWorkbook(wb);
  assert.deepEqual(p.stamps, ["Black Week", "Bogus", "New", "Limited Time Offer", "Limited Shelf Life"]);
  assert.deepEqual(p.issues.filter((i) => /recognised/.test(i.message)).map((i) => i.message), ['"Bogus" is not a recognised stamp.'], "only Bogus is unrecognised");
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

test("savings are grouped by market and the markets are derived from the currencies quoted", () => {
  const p = parseEuSkuWorkbook(workbook());
  assert.deepEqual(p.markets, ["EU", "PL"]);
  assert.deepEqual(p.savingsByMarket, { EU: { preferred: 24.5, direct: 46.25 }, PL: { preferred: 108.75, direct: 202.5 } });
  assert.ok(!p.issues.some((i) => i.field === "savings.UK"), "UK is not expected when an EU column is present");
});

test("detail description over 180 characters is only a soft flag", () => {
  const wb = workbook();
  const ws = wb.getWorksheet("SKU Request Form")!;
  ws.eachRow((row) => {
    if (String(row.getCell(1).value).startsWith("Detail description")) ws.getRow(row.number + 1).getCell(4).value = "x".repeat(250);
  });
  const issue = parseEuSkuWorkbook(wb).issues.find((i) => i.field === "detailDescription.nlNL");
  assert.equal(issue?.severity, "info");
});

test("flags a SKU number that matches the image reference SKU", () => {
  const wb = workbook({ sku: "50068" });
  wb.getWorksheet("SKU Request Form")!.addRow(["Please use", null, "US image of SKU 50068"]);
  assert.ok(parseEuSkuWorkbook(wb).issues.some((i) => i.field === "sku" && /image reference/.test(i.message)));
});

test("a SKU filed twice in a batch is flagged with the market it adds and what changed", () => {
  const eu = parseEuSkuWorkbook(workbook());
  const all = parseEuSkuWorkbook(workbook());
  all.markets = ["UK", "EU", "PL"];
  all.savingsByMarket.UK = { preferred: 1, direct: 2 };
  all.launchDate = "2026-12-01";
  const result = analyzeBatch([
    { fileName: "a.xlsx", folder: "EU", parsed: eu },
    { fileName: "b.xlsx", folder: "All Markets", parsed: all },
  ]);
  const first = result.get(0)![0].message;
  assert.match(first, /supersede/);
  assert.match(first, /launchDate/);
  assert.doesNotMatch(first, /savings.UK/, "UK savings cannot differ when the older request has none");
  assert.ok(!result.get(1)![0].message.includes("supersede"), "the wider request is not superseded");
});

test("two different SKUs sharing a product name are flagged as a possible copy", () => {
  const a = parseEuSkuWorkbook(workbook({ sku: "111" }));
  const b = parseEuSkuWorkbook(workbook({ sku: "222" }));
  const result = analyzeBatch([{ fileName: "111.xlsx", folder: "", parsed: a }, { fileName: "222.xlsx", folder: "", parsed: b }]);
  assert.match(result.get(0)![0].message, /copied/);
});
