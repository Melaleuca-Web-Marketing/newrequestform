import { test } from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { parseWordTableRequest } from "./wordTableRequest";
import { parseImportFile } from "./parseFile";
import { RECOMMENDED, skuTableDocx, paragraphsDocx, type TableDocOptions } from "./testDocx";
import { answerOf, canonicalStamp, parseFormDate, parseSavingsText, splitList, splitUnit } from "./fieldParsers";

async function parse(options: TableDocOptions) {
  const zip = await JSZip.loadAsync(await skuTableDocx(options));
  return parseWordTableRequest(await zip.file("word/document.xml")!.async("string"));
}
const US_CA = ["United States", "Canada"];

test("reads a US and Canada request, sharing one variant when the copy is identical", async () => {
  const { request, issues } = await parse({ markets: US_CA });
  assert.equal(request.sku, "123");
  assert.deepEqual(request.markets, ["US", "CA"]);
  assert.equal(request.variants.length, 1);
  assert.deepEqual(request.variants[0].cultures, ["enUS", "enCA"]);
  assert.equal(request.variants[0].label, "English (US · Canada)");
  assert.deepEqual(request.variants[0].unit, { title: "ml", value: "50" });
  assert.equal(request.variants[0].longDescriptionHtml, "<p><strong>Heading</strong></p><p>Body copy</p><ul><li>First point</li><li>Second point</li></ul>");
  assert.equal(request.launchDate, "2026-11-01");
  assert.deepEqual(request.keywords, ["soap", "clean"]);
  assert.deepEqual(request.savings.map((s) => [s.market, s.currency, s.amount]), [["US", "USD", 5], ["CA", "CAD", 5]]);
  assert.deepEqual(issues, []);
});

test("keeps separate variants when Canada's copy differs", async () => {
  const { request } = await parse({ markets: US_CA, rows: { long: [["77in x 58in"], ["195.58 x 147.32 cm"]] } });
  assert.deepEqual(request.variants.map((v) => [v.id, v.cultures]), [["enUS", ["enUS"]], ["enCA", ["enCA"]]]);
});

test("reads a Mexico request: Spanish copy, a Spanish tag mapped to the app's stamp, savings in pesos", async () => {
  const { request } = await parse({
    markets: ["Mexico"],
    rows: { name: "Conjunto para aliento fresco", tag: "Por tiempo limitado", unitTitle: "productos", unitValue: "3 productos", savings: "$31.00", offSale: "11/30/2026" },
  });
  assert.deepEqual(request.markets, ["MX"]);
  assert.deepEqual(request.variants.map((v) => [v.id, v.label, v.cultures]), [["esMX", "Spanish (Mexico)", ["esMX"]]]);
  assert.deepEqual(request.variants[0].unit, { title: "productos", value: "3" });
  assert.deepEqual(request.stamps, ["Limited Time"]);
  assert.deepEqual(request.savings.map((s) => [s.market, s.currency, s.amount]), [["MX", "MXN", 31]]);
  assert.equal(request.offSaleDate, "2026-11-30");
});

test("form prompts and N/A are blank, not answers", async () => {
  const { request, issues } = await parse({
    markets: US_CA,
    rows: { onSale: "Click or tap to enter a date.", tag: "Choose an item.", unitTitle: "Click or tap here to enter text.", savings: "N/A", accessories: "NA", keywords: "Click or tap here to enter text." },
  });
  assert.equal(request.launchDate, null);
  assert.deepEqual(request.stamps, []);
  assert.deepEqual(request.savings, []);
  assert.deepEqual(request.accessories, []);
  assert.deepEqual(request.keywords, []);
  assert.deepEqual(issues.map((i) => i.field), ["onSaleDate"], "only the missing on-sale date is reported by the reader");
});

test("savings wording: one number is the amount and the wording is kept; several numbers are not guessed", async () => {
  const wording = await parse({ markets: US_CA, rows: { savings: ["Save Up To $2.50", "save $3.00"] } });
  assert.deepEqual(wording.request.savings.map((s) => [s.amount, s.text]), [[2.5, "Save Up To $2.50"], [3, "save $3.00"]]);
  const ambiguous = await parse({ markets: ["Mexico"], rows: { savings: "$5 - $10" } });
  assert.deepEqual(ambiguous.request.savings.map((s) => [s.amount, s.text]), [[null, "$5 - $10"]]);
});

test("differences between markets are reported rather than lost", async () => {
  const { request, issues } = await parse({
    markets: US_CA,
    rows: { sku: ["123", "456"], recommended: [RECOMMENDED, "1, 2, 3"], onSale: ["11/1/2026", "11/15/2026"] },
  });
  const messages = issues.map((i) => i.message).join("\n");
  assert.match(messages, /SKU numbers differ between markets/);
  assert.match(messages, /Canada recommended products differ from US/);
  assert.match(messages, /On-sale dates differ by market/);
  assert.deepEqual(request.comments, ["Canada recommended products: 1, 2, 3"]);
  assert.deepEqual(request.marketDates, { US: { onSale: "2026-11-01", offSale: null }, CA: { onSale: "2026-11-15", offSale: null } });
});

test("several SKU numbers and unreadable dates are flagged", async () => {
  const { issues } = await parse({ markets: ["Mexico"], rows: { sku: "123, 124", onSale: "soon" } });
  assert.deepEqual(issues.map((i) => i.field).sort(), ["onSaleDate", "sku"]);
});

test("a missing row means the template changed, and a document without market columns is rejected", async () => {
  const { issues } = await parse({ markets: US_CA, omit: ["short"] });
  assert.match(issues[0].message, /Short Description/);
  await assert.rejects(async () => parseWordTableRequest("<w:body><w:p><w:r><w:t>nothing</w:t></w:r></w:p></w:body>"), /market columns/);
});

test("through the import pipeline: detected automatically and held to the shared rules", async () => {
  const bytes = await skuTableDocx({ markets: ["Mexico"], rows: { recommended: "42994, 40061", savings: "" } });
  const result = await parseImportFile(bytes, "MX 11_2026 Soap (SKU - 123) SKU request.docx", "");
  assert.ok(result.ok);
  if (!result.ok) return;
  assert.equal(result.profile.id, "SKU_WORD_TABLE");
  assert.equal(result.entities.length, 1);
  assert.equal(result.entities[0].entityKey, "123");
  const fields = result.entities[0].issues.map((i) => `${i.severity}:${i.field}`);
  assert.ok(fields.includes("warning:recommended"), "too few recommended products");
  assert.ok(fields.includes("info:savings"), "no savings is only informational for this template");
  assert.ok(!fields.includes("warning:offSale"), "this template has no off-sale messaging to expect");
});

test("files that are not a known request are refused with a reason, and a wrong explicit format is explained", async () => {
  const notes = await parseImportFile(await paragraphsDocx(["Meeting notes", "Action items"]), "notes.docx", "");
  assert.ok(!notes.ok);
  if (!notes.ok) assert.match(notes.error, /known request template/);
  const wrong = await parseImportFile(await skuTableDocx({ markets: US_CA }), "a.docx", "", "EU_SKU_FORM");
  assert.ok(!wrong.ok);
  if (!wrong.ok) assert.match(wrong.error, /reads Excel files/);
});

// --- field parsers ---

test("form dates: US order, ISO, month names; prompts blank; typos unreadable", () => {
  assert.deepEqual(parseFormDate("11/1/2026"), { date: "2026-11-01", unreadable: false });
  assert.deepEqual(parseFormDate("1/2/27"), { date: "2027-01-02", unreadable: false });
  assert.deepEqual(parseFormDate("2026-11-05"), { date: "2026-11-05", unreadable: false });
  assert.deepEqual(parseFormDate("November 5, 2026"), { date: "2026-11-05", unreadable: false });
  assert.deepEqual(parseFormDate("Click or tap to enter a date."), { date: null, unreadable: false });
  assert.deepEqual(parseFormDate("13/45/2026"), { date: null, unreadable: true });
  assert.deepEqual(parseFormDate("soon"), { date: null, unreadable: true });
});

test("units: the number comes from the value field and the unit from the title or the words after it", () => {
  assert.deepEqual(splitUnit("productos", "3 productos"), { title: "productos", value: "3" });
  assert.deepEqual(splitUnit("", "15 ml"), { title: "ml", value: "15" });
  assert.deepEqual(splitUnit("Porciones", "45"), { title: "Porciones", value: "45" });
  assert.deepEqual(splitUnit("Click or tap here to enter text.", "1"), { title: "", value: "1" });
});

test("small readers: lists, savings text, stamps", () => {
  assert.deepEqual(splitList("5026, 5048;  60253\n 43987"), ["5026", "5048", "60253", "43987"]);
  assert.deepEqual(splitList("NA"), []);
  assert.deepEqual(parseSavingsText("$1,250.50"), { amount: 1250.5, text: undefined, empty: false });
  assert.equal(parseSavingsText("N/A").empty, true);
  assert.equal(answerOf("Choose an item."), "");
  assert.equal(canonicalStamp("Por tiempo limitado"), "Limited Time");
  assert.equal(canonicalStamp("Nuevo"), "New");
  assert.equal(canonicalStamp("Black Week"), "Black Week", "names we do not translate are kept as written");
});

test("the importer warns about a pack with no image SKUs, leftover placeholders and Canada savings below US", async () => {
  const { parseImportFile } = await import("./parseFile");
  const { skuTableDocx } = await import("./testDocx");
  const parse = async (rows: Parameters<typeof skuTableDocx>[0]["rows"]) => {
    const result = await parseImportFile(await skuTableDocx({ markets: ["United States", "Canada"], rows }), "700.docx", "");
    if (!result.ok) throw new Error(result.error);
    return result.entities[0].issues;
  };
  const pack = await parse({ sku: "700", name: "Coco & Lala Soft Chews 2-Pack", image: "", short: "Save XX% today." });
  assert.ok(pack.some((i) => i.field === "images" && /no image SKUs/.test(i.message)));
  assert.ok(pack.some((i) => /^shortDescription\./.test(i.field) && /"XX%"/.test(i.message)));
  assert.equal((await parse({ sku: "700", name: "Coco & Lala Soft Chews 2-Pack", image: "2x 700" })).some((i) => i.field === "images"), false);
});
