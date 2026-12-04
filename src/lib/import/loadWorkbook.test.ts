import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { loadWorkbook, removeRootPrefix } from "./loadWorkbook";
import { couponMxFile, withNamespacePrefix } from "./testCouponWorkbook";

test("a workbook with prefixed XML elements, which ExcelJS cannot read, is opened", async () => {
  const prefixed = await withNamespacePrefix(await couponMxFile([{ sku: 49780, code: "RWB031" }]));
  await assert.rejects(new ExcelJS.Workbook().xlsx.load(prefixed as unknown as ArrayBuffer), "this is the failure the loader exists for");
  const workbook = await loadWorkbook(prefixed);
  const sheet = workbook.worksheets[0];
  assert.deepEqual([sheet.name, sheet.getCell("A4").value, sheet.getCell("B4").value, sheet.getCell("B5").value], ["Sheet1", "Coupon SKU:", "49780", "RWB031"]);
});

test("an ordinary workbook is opened as it is, and a file that is not a workbook still fails", async () => {
  const workbook = await loadWorkbook(await couponMxFile([{ sku: 1, code: "ABC123" }]));
  assert.equal(workbook.worksheets[0].getCell("A4").value, "Coupon SKU:");
  await assert.rejects(loadWorkbook(Buffer.from("this is not a workbook")));
});

test("only a prefix declared on the root for a spreadsheet namespace is rewritten", () => {
  const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  assert.equal(
    removeRootPrefix(`<?xml version="1.0"?><x:workbook xmlns:x="${ns}"><x:sheets><x:sheet name="A" r:id="R1" xmlns:r="${rel}" /></x:sheets></x:workbook>`),
    `<?xml version="1.0"?><workbook xmlns="${ns}"><sheets><sheet name="A" r:id="R1" xmlns:r="${rel}" /></sheets></workbook>`,
    "element names lose the prefix; other namespaces, like r:id, are kept",
  );
  const plain = `<workbook xmlns="${ns}"><sheets /></workbook>`;
  assert.equal(removeRootPrefix(plain), plain, "already in the default namespace");
  const both = `<x:workbook xmlns:x="${ns}" xmlns="http://example.com/other"><x:sheets /></x:workbook>`;
  assert.equal(removeRootPrefix(both), both, "a root with its own default namespace is left alone");
  const foreign = `<a:doc xmlns:a="http://example.com/not-office"><a:x /></a:doc>`;
  assert.equal(removeRootPrefix(foreign), foreign, "an unrelated namespace is not touched");
  // Parts that are prefixed by design are left as they are: ExcelJS reads them that way.
  const theme = `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office Theme"><a:themeElements /></a:theme>`;
  assert.equal(removeRootPrefix(theme), theme, "the theme part");
  const core = `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"><dc:title>x</dc:title></cp:coreProperties>`;
  assert.equal(removeRootPrefix(core), core, "the document properties part");
  assert.equal(removeRootPrefix("not xml at all"), "not xml at all");
});
