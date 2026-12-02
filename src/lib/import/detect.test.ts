import { test } from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { detectFormat, detectFromStructure, readDocxStructure } from "./detect";
import { workbook } from "./testWorkbook";

const p = (text: string) => `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`;
const table = (rows: string[][]) => `<w:tbl>${rows.map((r) => `<w:tr>${r.map((c) => `<w:tc>${p(c)}</w:tc>`).join("")}</w:tr>`).join("")}</w:tbl>`;
async function docx(body: string) {
  const zip = new JSZip();
  zip.file("word/document.xml", `<?xml version="1.0"?><w:document xmlns:w="x"><w:body>${body}</w:body></w:document>`);
  return zip.generateAsync({ type: "nodebuffer" });
}

const LEGACY = ["SKU Request Form", "Product Name: Soap", "SKU Number: 123", "On sale date: 1/1/2027", "Savings Call Out (required):", "Short Description:", "Long Description:"].map(p).join("");
const SKU_TABLE = (markets: string[]) =>
  table([
    ["", ...markets],
    ["SKU Number", ...markets.map(() => "1")],
    ["Product Name", ...markets.map(() => "Soap")],
    ["On Sale Date", ...markets.map(() => "")],
    ["Recommended Products (Min. of 12)", ...markets.map(() => "")],
    ["Unit of Measure – Title", ...markets.map(() => "")],
    ["Short Description", ...markets.map(() => "")],
    ["Long Description", ...markets.map(() => "")],
  ]);

test("recognises the paragraph-style Word form", async () => {
  const d = await detectFormat(await docx(LEGACY));
  assert.equal(d.format, "SKU_WORD_PARAGRAPHS");
  assert.equal(d.container, "docx");
  assert.ok(d.confidence >= 0.9 && !d.ambiguous);
});

test("recognises the table-style Word form for any market and reads the market columns", async () => {
  const us = await detectFormat(await docx(p("Form") + SKU_TABLE(["United States", "Canada"])));
  const mx = await detectFormat(await docx(p("SKU Request Submission Form") + SKU_TABLE(["Mexico"])));
  assert.deepEqual([us.format, us.markets], ["SKU_WORD_TABLE", ["US", "CA"]]);
  assert.deepEqual([mx.format, mx.markets], ["SKU_WORD_TABLE", ["MX"]]);
});

test("recognises the EU Excel form", async () => {
  const d = await detectFormat(Buffer.from(await workbook().xlsx.writeBuffer()));
  assert.equal(d.format, "EU_SKU_XLSX");
  assert.equal(d.container, "xlsx");
});

test("recognises a translation hand-off even when its headings sit in a table", async () => {
  const d = await detectFormat(await docx(p("Translations") + p("Project Name: Bundle") + table([["English Text", "Translated Text"], ["Hello", "Bonjour"]])));
  assert.equal(d.format, "TRANSLATION_WORD");
});

test("anything else is unknown with a reason, never forced into a template", async () => {
  const notes = await detectFormat(await docx(p("Meeting notes") + p("Action items")));
  assert.equal(notes.format, "UNKNOWN");
  assert.match(notes.reason ?? "", /known request template/);
  const junk = await detectFormat(Buffer.from("not a file"));
  assert.equal(junk.format, "UNKNOWN");
  assert.match(junk.reason ?? "", /not a readable/);
  const legacyOffice = await detectFormat(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]));
  assert.equal(legacyOffice.container, "legacy-office");
  assert.match(legacyOffice.reason ?? "", /\.docx/);
});

test("a partial match below the threshold is not accepted", () => {
  const d = detectFromStructure({ docx: readDocxStructure(`<w:body>${p("SKU Request Form")}${p("Unrelated text")}</w:body>`) });
  assert.equal(d.format, "UNKNOWN");
  assert.ok(d.confidence > 0 && d.confidence < 0.6);
});

test("structure decides, not the file name or the language of the content", async () => {
  const spanish = table([
    ["", "Mexico"],
    ["SKU Number", "44096"],
    ["Product Name", "Conjunto para aliento fresco"],
    ["On Sale Date", "11/1/2026"],
    ["Recommended Products (Min. of 12)", "1, 2"],
    ["Unit of Measure – Title", "productos"],
    ["Short Description", "Frescura"],
    ["Long Description", "Texto"],
  ]);
  assert.equal((await detectFormat(await docx(spanish))).format, "SKU_WORD_TABLE");
});
