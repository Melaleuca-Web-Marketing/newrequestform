import { test } from "node:test";
import assert from "node:assert/strict";
import type ExcelJS from "exceljs";
import { detectFormat } from "./detect";
import { parseImportFile } from "./parseFile";
import { repairMissingLocaleHeading, validateVip } from "./euVipRequest";
import { vipWorkbook, workbook, type VipOptions } from "./testWorkbook";

const bytes = async (wb: ExcelJS.Workbook) => Buffer.from(await wb.xlsx.writeBuffer());
const FILE = "29748_VIP Special Test Pack_Request Form_01_2027_EN_NL_DE_PL_LT.xlsx";
const parse = async (options: VipOptions = {}, fileName = FILE) => {
  const result = await parseImportFile(await bytes(vipWorkbook(options)), fileName, "");
  if (!result.ok) throw new Error(result.error);
  return result;
};
// A form made deliberately odd can also draw the "close call" format warning; these tests are about the rules, not the detection.
const issuesOf = async (options: VipOptions = {}, fileName = FILE) => (await parse(options, fileName)).entities[0].issues.filter((i) => i.severity !== "info" && i.field !== "format").map((i) => [i.severity, i.field]);

test("a VIP special is recognised as its own format, and a regular EU form is not mistaken for one", async () => {
  const vip = await detectFormat(await bytes(vipWorkbook()));
  assert.equal(vip.format, "EU_VIP_XLSX");
  assert.equal(vip.ambiguous, false);
  const regular = await detectFormat(await bytes(workbook()));
  assert.equal(regular.format, "EU_SKU_XLSX");
  assert.equal(regular.ambiguous, false);
  // "VIP" in a regular SKU's name is not enough to make it a VIP special.
  const named = await detectFormat(await bytes(workbook({ productName: "VIP Serum" })));
  assert.equal(named.format, "EU_SKU_XLSX");
});

test("a VIP special is its own entity type, with a name and mini title per language and no description errors", async () => {
  const result = await parse();
  assert.equal(result.profile.entityType, "SKU_VIP_EU");
  const [entity] = result.entities;
  const request = entity.data as { sku: string; stamps: string[]; format: string; variants: { id: string; productName: string; miniTitle?: string; shortDescription: string }[]; markets: string[] };
  assert.deepEqual([entity.entityKey, request.format, request.stamps, request.markets], ["29748", "EU_VIP_FORM", ["VIP"], ["UK", "EU", "PL"]]);
  assert.deepEqual(request.variants.map((v) => v.id), ["en", "nlNL", "deDE", "plPL", "ltLT"]);
  assert.ok(request.variants.every((v) => v.productName && v.miniTitle && !v.shortDescription));
  assert.deepEqual(entity.issues.filter((i) => i.severity !== "info"), []);
  assert.equal(entity.launchDate, "2027-01-01");
});

test("a regular EU form without descriptions is still an error: only a VIP special is relaxed", async () => {
  // The same workbook with no VIP title, stamp or category is just an incomplete regular form.
  const result = await parseImportFile(await bytes(vipWorkbook({ title: "EU SKU Request Form Test Pack", stamp: "New", category: "Bath & Body" })), "29748_Test Pack_Request Form_EN_NL_DE_PL_LT.xlsx", "");
  assert.ok(result.ok);
  if (!result.ok) return;
  assert.equal(result.profile.entityType, "SKU");
  assert.ok(result.entities[0].issues.some((i) => i.severity === "error" && /^(long|short)Description/.test(i.field)), "the description rules still apply");
});

test("the VIP stamp is required, and extra stamps are flagged", async () => {
  assert.deepEqual(await issuesOf({ stamp: "New" }), [["error", "stamps"]]);
  assert.deepEqual(await issuesOf({ stamp: null }), [["error", "stamps"]]);
  assert.deepEqual(await issuesOf({ extraStamp: "New" }), [["warning", "stamps"]]);
});

test("the category, the VIP wording and the mini titles are checked", async () => {
  assert.deepEqual(await issuesOf({ category: "Bath & Body" }), [["warning", "category"]]);
  const names = ["VIP Special Test Pack - Save 25%", "Test pakket - Bespaar 25%", "VIP Special Test Paket - Sparen Sie 25%", "VIP Special Test Zestaw - Zaoszczędź 25%", "VIP Test - Sutaupykite 25%"];
  assert.deepEqual(await issuesOf({ names }), [["warning", "productName.nlNL"]]);
  assert.deepEqual(await issuesOf({ minis: ["a", "b", null, "d", "e"] }), [["warning", "miniTitle.deDE"]]);
});

test("every language must state the same percentage saving", async () => {
  const names = ["VIP Special Test Pack - Save 25%", "VIP Special Test pakket - Bespaar 15%", "VIP Special Test Paket - Sparen Sie 25%", "VIP Special Test Zestaw - Zaoszczędź 25%", "VIP Special Test - Sutaupykite 25%"];
  const issues = (await parse({ names })).entities[0].issues.filter((i) => i.severity === "warning");
  assert.deepEqual(issues.map((i) => i.field), ["productName"]);
  assert.match(issues[0].message, /English \(UK · IE\) 25%, Dutch 15%/);
  const none = ["VIP Special Test Pack - Save 25%", "VIP Special Test pakket - Bespaar", "VIP Special Test Paket - Sparen Sie 25%", "VIP Special Test Zestaw - Zaoszczędź 25%", "VIP Special Test - Sutaupykite 25%"];
  assert.deepEqual(await issuesOf({ names: none }), [["warning", "productName.nlNL"]]);
});

test("a missing language heading is repaired only when the file name lists the language and the column has content", async () => {
  const repaired = await parse({ noLtHeading: true });
  assert.deepEqual(repaired.entities[0].issues.filter((i) => i.severity !== "info").map((i) => [i.severity, i.field]), [["warning", "locales"]]);
  assert.match(repaired.entities[0].issues.find((i) => i.field === "locales")!.message, /Column G has content but no language heading\. It was read as LT/);
  assert.deepEqual((repaired.entities[0].data as { variants: { id: string }[] }).variants.map((v) => v.id), ["en", "nlNL", "deDE", "plPL", "ltLT"]);
  // Not listed in the file name: left alone (the column is simply not a language the form claims).
  assert.deepEqual(repairMissingLocaleHeading(vipWorkbook({ noLtHeading: true }), "29748_VIP Special Test Pack_Request Form_EN_NL_DE_PL.xlsx"), []);
  // Listed in the file name, but the column is empty: nothing to read.
  const wb = vipWorkbook({ noLtHeading: true });
  for (const r of [18, 19, 20, 21]) wb.getWorksheet("SKU Request Form")!.getCell(`G${r}`).value = null;
  assert.deepEqual(repairMissingLocaleHeading(wb, FILE), []);
});

test("a VIP special with no stamps or content is reported, not crashed on", () => {
  const issues = validateVip({ stamps: [], categoriesRaw: "", variants: [] } as never);
  assert.deepEqual(issues.map((i) => [i.severity, i.field]), [["error", "stamps"], ["warning", "category"]]);
});
