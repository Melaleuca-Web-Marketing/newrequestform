import { test } from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { parseWordParagraphRequests } from "./wordParagraphRequest";
import { parseImportFile } from "./parseFile";
import { paragraphFormDocx, type ParagraphFormOptions } from "./testDocx";

async function parse(options: ParagraphFormOptions = {}) {
  const zip = await JSZip.loadAsync(await paragraphFormDocx(options));
  return parseWordParagraphRequests(await zip.file("word/document.xml")!.async("string"));
}
const one = async (options: ParagraphFormOptions = {}) => (await parse(options))[0];

test("reads a US and Canada form: instructions stripped, labels split, Canada inherits what it leaves blank", async () => {
  const { request, issues } = await one();
  assert.equal(request.sku, "60292");
  assert.equal(request.launchDate, "2027-01-02");
  assert.deepEqual(request.markets, ["US", "CA"], "Canada is covered because it has its own savings and unit");
  assert.equal(request.variants.length, 1, "identical copy shares one variant");
  assert.deepEqual(request.variants[0].cultures, ["enUS", "enCA"]);
  assert.equal(request.variants[0].productName, "Soft Chews");
  assert.equal(request.variants[0].shortDescription, "Daily support for dogs.");
  assert.deepEqual(request.variants[0].unit, { title: "Soft Chew", value: "30" }, "Canada's blank title inherits the US one");
  assert.equal(request.recommended.length, 12, "the colon that ends the instruction is not part of the answer");
  assert.deepEqual(issues, []);
});

test("savings: a label with no colon still counts, and wording like 'save $8.00' gives an amount", async () => {
  const { request } = await one();
  assert.deepEqual(request.savings.map((s) => [s.market, s.currency, s.amount, s.text]), [["US", "USD", 8, "save $8.00"], ["CA", "CAD", 10, "save $10.00"]]);
  const prose = await one({ savings: ["US English: Save Up To $2.50", "CDN English: $NA"] });
  assert.deepEqual(prose.request.savings.map((s) => [s.amount, s.text]), [[2.5, "Save Up To $2.50"], [null, "$NA"]]);
});

test("copy in parentheses is kept; only a section's leading instructions are removed", async () => {
  const { request } = await one({ long: ["US English:  Free shipping (see page 2) on all sizes.", { text: "Why it works", bold: true }, { text: "Soft chew", list: true }, { text: "Daily use", list: true }, "__"] });
  assert.equal(request.variants[0].longDescriptionHtml, "<p>Free shipping (see page 2) on all sizes.</p><p><strong>Why it works</strong></p><ul><li>Soft chew</li><li>Daily use</li></ul><hr>");
  assert.doesNotMatch(request.variants[0].longDescriptionHtml, /detail page/);
});

test("Canada gets its own variant when its copy differs, and still inherits the rest", async () => {
  const { request } = await one({ short: ["US English:  US copy.", "CDN English:  Canadian copy."] });
  assert.deepEqual(request.variants.map((v) => [v.id, v.shortDescription]), [["enUS", "US copy."], ["enCA", "Canadian copy."]]);
  assert.equal(request.variants[1].longDescriptionHtml, request.variants[0].longDescriptionHtml, "the long description was left blank for Canada");
});

test("a US-only form stays US-only when every Canada answer is blank", async () => {
  const { request } = await one({ unitTitle: ["US:  Soft Chew", "CDN:  Click here to enter text."], unitValue: ["US:  30", "CDN: "], savings: ["US English: $3 Savings", "CDN English: Click here to enter text."] });
  assert.deepEqual(request.markets, ["US"]);
  assert.deepEqual(request.savings.map((s) => [s.market, s.amount]), [["US", 3]]);
});

test("a form listing several SKUs becomes one request per SKU, keeping size codes as option names", async () => {
  const requests = await parse({ sku: "SM 11000, MD 11001, LG 11002, XL 11003, " });
  assert.deepEqual(requests.map((r) => [r.request.sku, r.request.variants[0].optionName]), [["11000", "SM"], ["11001", "MD"], ["11002", "LG"], ["11003", "XL"]]);
  assert.match(requests[0].issues.find((i) => i.field === "sku")!.message, /lists 4 SKUs/);
});

test("'Unknown' SKU numbers are kept as a request with no SKU yet", async () => {
  const requests = await parse({ sku: "Unknown" });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].request.sku, "");
  assert.ok(requests[0].issues.some((i) => i.severity === "info" && /not been assigned yet/.test(i.message)));
});

test("off-sale messaging: the standard option, an unselected prompt, and custom wording that needs approval", async () => {
  assert.deepEqual((await one({ standardOffSale: "Temporarily Unavailable (Used for Ongoing SKUs)" })).request.offSale, { kind: "Temporarily Unavailable", messages: {} });
  assert.equal((await one({ standardOffSale: "Select Off Sale Message" })).request.offSale, null);
  const custom = await one({ standardOffSale: "Select Off Sale Message", customOffSale: "Back in March!" });
  assert.deepEqual(custom.request.offSale, { kind: "Custom", messages: { custom: "Back in March!" } });
  assert.ok(custom.issues.some((i) => /needs approval/.test(i.message)));
});

test("dates: an unreadable date and a missing one are flagged differently", async () => {
  const bad = await one({ onSale: "soon", offSaleDate: "13/45/2026" });
  assert.deepEqual(bad.issues.map((i) => i.field).sort(), ["offSaleDate", "onSaleDate"]);
  const missing = await one({ onSale: "Click here to enter text." });
  assert.deepEqual(missing.issues.map((i) => i.message), ["The on-sale date is missing."]);
});

test("Spanish and French answers: 'US SP:', 'CDN FR:' and bare 'SP:' / 'FR:' product names", async () => {
  const { request } = await one({
    names: ["US English: Jogger", "US SP: Pantalón", "CDN English: Click here to enter text.", "CDN FR: Pantalon"],
    short: ["US English: Soft.", "US SP: Suave.", "CDN FR: Doux."],
    long: ["US English: Long.", "US SP: Largo.", "CDN FR: Long fr."],
    unitTitle: ["US: Jogger", "US SP: Pantalón", "CDN FR: Pantalon"],
    unitValue: ["US: 1", "US SP: 1", "CDN FR: 1"],
    savings: [],
  });
  assert.deepEqual(request.variants.map((v) => [v.id, v.productName]), [["enUS", "Jogger"], ["esUS", "Pantalón"], ["frCA", "Pantalon"]]);
  assert.deepEqual(request.markets, ["US", "CA"]);
  const bare = await one({ topName: "Jogger\nSP: Pantalón deportivo\nFR: Pantalon confort", names: [] });
  assert.deepEqual(bare.request.variants.map((v) => v.productName).sort(), ["Jogger", "Pantalon confort", "Pantalón deportivo"].sort());
});

test("a Mexico form with 'Same as US Spanish' answers has no copy to inherit and says so", async () => {
  const { request, issues } = await one({
    topName: "Sei Bella Glow Gel Peel Mask (***Needs to be translated to US Spanish***)",
    names: ["Same as US Spanish"],
    short: ["US Spanish: ", "MX: "],
    long: ["US Spanish: ", "MX: "],
    unitTitle: ["MX:  Same as US Spanish"],
    unitValue: ["MX:   1"],
    savings: ["US Spanish:"],
  });
  assert.deepEqual(request.markets, ["MX"]);
  assert.equal(request.variants[0].id, "esMX");
  assert.equal(request.variants[0].productName, "Sei Bella Glow Gel Peel Mask", "the top-of-form name is the fallback, without the translation note");
  assert.ok(issues.some((i) => /may need translating/.test(i.message)));
});

test("image and label sections keep the lines that carry a value", async () => {
  const { request } = await one();
  assert.equal(request.images.note, "US SKU:  60292".replace(/\s+/g, " ") + "\n\\\\melaleuca.net\\Public\\hero.png\nCDN SKU:60292");
  assert.equal(request.images.labelNote, "US Packaging file path: Chews_0127.pdf");
});

test("through the import pipeline: detected automatically, one entity per SKU, shared rules applied", async () => {
  const result = await parseImportFile(await paragraphFormDocx({ sku: "11000, 11001", recommended: "1, 2, 3" }), "Soft Chews SKU request.docx", "");
  assert.ok(result.ok);
  if (!result.ok) return;
  assert.equal(result.profile.id, "SKU_WORD_PARAGRAPHS");
  assert.deepEqual(result.entities.map((e) => e.entityKey), ["11000", "11001"]);
  const fields = result.entities[0].issues.map((i) => `${i.severity}:${i.field}`);
  assert.ok(fields.includes("warning:recommended"), "too few recommended products");
  assert.ok(!fields.includes("warning:sku") || result.entities[0].issues.every((i) => !/image reference/.test(i.message)), "the request's own SKU in the image section is expected, not a typo");
  const unknown = await parseImportFile(await paragraphFormDocx({ sku: "Unknown" }), "New bundle.docx", "");
  assert.ok(unknown.ok && unknown.entities[0].entityKey.startsWith("NEW-"));
  assert.ok(unknown.ok && unknown.entities[0].issues.some((i) => i.severity === "error" && i.field === "sku"));
});
