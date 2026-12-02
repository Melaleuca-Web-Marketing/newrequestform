import assert from "node:assert/strict";
import { test } from "node:test";
import JSZip from "jszip";
import { importWordSku } from "./wordImport";

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const template = [
  "SKU Request Form", "Product Name: Pet Care", "SKU Number: 00123",
  "Off Sale Messaging:", "Standard off sale messaging: Sold Out",
  "Custom off sale messaging (requires approval):", "Click here to enter text.",
  "On sale date: 1/2/2027", "Off sale date:",
  "Recommended Products (Enter a minimum of 12 product SKU numbers, comma separated): 100, 200",
  "Accessories: Click here to enter text.",
  "Unit of Measure-Title: (Example: bottles)", "US: FL OZ", "CDN: mL",
  "Unit of Measure-Value: (Numeric value)", "US: 16", "CDN: 473Click here to enter text.",
  "Savings Call Out (required for bundles, packs, etc.):", "(Actual dollar amount)", "US English $3 Savings", "CDN English: $3.69 Savings",
  "Product Name: (Title shown in list)", "US English: Pet Care", "CDN English: Pet Care",
  "Short Description: (Max 180 characters)US English: A & B skin care.", "CDN English: Canadian copy.",
  "Long Description: (Full description) US English:", "Daily support <safe>", "__", "Directions: Give daily.__",
  "CDN English:", "Canada directions.",
  "Product Images:", "List all individual SKU numbers to be featured.", "US SKU: 00123",
  "US Image path if applicable: \\\\server\\photos\\hero.jpg",
  "Labels: List the individual label to be featured.", "US: : Click here to enter text.",
  "US Packaging file path: label.pdf", "CDN: Click here to enter text.", "CDN Packaging file path:",
];

async function document(lines = template, extraXml = "") {
  const zip = new JSZip();
  zip.file("word/document.xml", `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:tbl><w:tr><w:tc>${lines.map((line) => `<w:p><w:r><w:t>${escape(line)}</w:t></w:r></w:p>`).join("")}${extraXml}</w:tc></w:tr></w:tbl></w:body></w:document>`);
  return zip.generateAsync({ type: "arraybuffer" });
}

test("imports the legacy Word SKU form, including inline labels, Canada, dates and savings", async () => {
  const { items, warnings } = await importWordSku(await document());
  assert.equal(items.length, 1);
  const { fields, recommendedProducts, accessories } = items[0];
  assert.equal(fields.skuNumber, "00123");
  assert.equal(fields.productName, "Pet Care");
  assert.deepEqual(fields.cultures, ["enUS", "enCA"]);
  assert.equal(fields.offSaleMessage, "SOLD_OUT");
  assert.equal(fields.shortDescriptionenUS, "A & B skin care.");
  assert.equal(fields.shortDescriptionenCA, "Canadian copy.");
  assert.equal(fields.onSaleDateenUS, "2027-01-02");
  assert.equal(fields.onSaleDateenCA, "2027-01-02");
  assert.equal(fields.offSaleDateenUS, undefined);
  assert.equal(fields.unitOfMeasureTitleenUS, "FL OZ");
  assert.equal(fields.unitOfMeasureTitleenCA, "mL");
  assert.equal(fields.unitOfMeasureValueenCA, "473");
  assert.equal(fields.savingsAmountenUS, "3");
  assert.equal(fields.savingsAmountenCA, "3.69");
  assert.deepEqual(recommendedProducts, ["100", "200"]);
  assert.deepEqual(accessories, []);
  assert.equal(fields.labelInfoUS, undefined);
  assert.equal(fields.labelPackagingPathUS, "label.pdf");
  assert.equal(fields.imageHeroPathUS, "\\\\server\\photos\\hero.jpg");
  assert.equal(fields.longDescription, "<p>Daily support &lt;safe&gt;</p><hr><p>Directions: Give daily.</p><hr>");
  assert.equal(fields.longDescriptionenCA, "<p>Canada directions.</p>");
  assert.deepEqual(warnings, []);
});

test("splits multiple SKU numbers without guessing size assignments or truncating copy", async () => {
  const lines = template.map((line) => line === "SKU Number: 00123" ? "SKU Number: 11560,11561,11560" :
    line.startsWith("Short Description:") ? `Short Description: US English: ${"A".repeat(194)}` :
    line.startsWith("Recommended Products") ? "Recommended Products (Enter SKU numbers):" : line);
  const result = await importWordSku(await document(lines));
  assert.deepEqual(result.items.map((item) => item.fields.skuNumber), ["11560", "11561"]);
  assert.equal(result.items[0].fields.shortDescriptionenUS.length, 194);
  assert.ok(result.warnings.some((warning) => warning.includes("194 characters")));
  assert.ok(result.warnings.some((warning) => warning.includes("Recommended product")));
  assert.ok(result.warnings.some((warning) => warning.includes("multiple SKUs")));
});

test("keeps absent fields empty and warns about unrecognized dates and custom messaging", async () => {
  const lines = template.filter((line) => !line.startsWith("CDN") && line !== "Canada directions.").map((line) =>
    line === "On sale date: 1/2/2027" ? "On sale date: TBD" :
      line === "Click here to enter text." ? "Check with Marketing" : line);
  const result = await importWordSku(await document(lines));
  assert.deepEqual(result.items[0].fields.cultures, ["enUS"]);
  assert.equal(result.items[0].fields.onSaleDateenUS, undefined);
  assert.match(result.items[0].fields.notes ?? "", /Custom off-sale messaging from source: Check with Marketing/);
  assert.ok(result.warnings.some((warning) => warning.includes("TBD")));
});

test("preserves bold, italic, line breaks, entities, and escapes document HTML", async () => {
  const lines = [...template];
  const index = lines.indexOf("Daily support <safe>");
  // Add rich runs within the long-description section, before the Canada boundary.
  const zip = await JSZip.loadAsync(await document(lines));
  let xml = await zip.file("word/document.xml")!.async("string");
  const encoded = `<w:p><w:r><w:t>${escape(lines[index])}</w:t></w:r></w:p>`;
  xml = xml.replace(encoded, '<w:p><w:r><w:rPr><w:b/><w:i/></w:rPr><w:t>A &amp; B</w:t><w:br/><w:t>&lt;script&gt;</w:t></w:r></w:p>');
  zip.file("word/document.xml", xml);
  const result = await importWordSku(await zip.generateAsync({ type: "arraybuffer" }));
  assert.match(result.items[0].fields.longDescription, /<strong>A &amp; B<br>&lt;script&gt;<\/strong>/);
  assert.match(result.items[0].fields.longDescription, /<em>/);
  assert.doesNotMatch(result.items[0].fields.longDescription, /<script>/);
});

test("rejects invalid archives, unrelated Word documents, and non-SKU identifiers", async () => {
  await assert.rejects(importWordSku(new ArrayBuffer(5)), /readable Word document/);
  await assert.rejects(importWordSku(await document(["An unrelated letter"])), /SKU Request Form/);
  await assert.rejects(importWordSku(await document(template.map((line) => line === "SKU Number: 00123" ? "SKU Number: pending approval" : line))), /SKU Number field/);
});
