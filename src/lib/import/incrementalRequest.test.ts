import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { detectFormat } from "./detect";
import { parseImportFile } from "./parseFile";
import { monthFromFileName } from "./profiles";
import { parseIncrementalWorkbook, titleSavingsAmount, type IncrementalRequest } from "./incrementalRequest";

const HEADER = ["SKU:", null, "Product Title", "Short Description", "PC Savings", "Configurable/FSKU(S)", "BOM", "Product quantity", "Accessories", "Image SKU(s)", null, "Compass Admin Programming", "Disqualifying SKU(s)"];

interface Block { sku: string; titles?: string[]; savings?: [number | string, number | string]; struck?: boolean; cultures?: number }

/** A synthetic Incrementals programming request: a repeated header row, then four culture rows per SKU. */
async function incrementalFile(blocks: Block[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Web US");
  for (const b of blocks) {
    ws.addRow(HEADER);
    const titles = b.titles ?? [`Save $20.00 on Item ${b.sku}!`, `Ahorre $20.00 en ${b.sku}`, `Save $25.00 on Item ${b.sku}!`, `Économisez 25,00 $ sur ${b.sku}`];
    const [us, ca] = b.savings ?? [20, 25];
    ["enUS", "esUS", "enCA", "frCA"].slice(0, b.cultures ?? 4).forEach((c, i) => {
      const row = ws.addRow([i === 0 ? Number(b.sku) : null, c, titles[i], i === 0 ? "Never shown to customers" : null, i < 2 ? us : ca, "F100", "1 x F100(1, 2)", 1, i === 0 ? "None" : null, i === 0 ? "63029" : null, null, titles[i], i === 0 ? " 63028, 63027" : null]);
      if (b.struck) for (const col of [1, 2, 3]) row.getCell(col).font = { strike: true };
    });
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const parse = async (blocks: Block[]) => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load((await incrementalFile(blocks)) as unknown as ArrayBuffer);
  return parseIncrementalWorkbook(wb).requests;
};

test("the workbook is recognised by its structure, not its name", async () => {
  const detection = await detectFormat(await incrementalFile([{ sku: "100" }]));
  assert.equal(detection.format, "INCREMENTAL_US_CA_XLSX");
  assert.ok(detection.confidence >= 0.9 && !detection.ambiguous);
});

test("each SKU becomes one request covering all four cultures, without the hidden short description", async () => {
  const [one, two] = await parse([{ sku: "100" }, { sku: "200", savings: [5, 6] }]);
  assert.equal(one.request.sku, "100");
  assert.deepEqual(one.request.titles, { enUS: "Save $20.00 on Item 100!", esUS: "Ahorre $20.00 en 100", enCA: "Save $25.00 on Item 100!", frCA: "Économisez 25,00 $ sur 100" });
  assert.deepEqual([one.request.savings, one.request.titleSavings], [{ US: 20, CA: 25 }, { US: 20, CA: 25 }]);
  assert.deepEqual([one.request.imageSkus, one.request.disqualifyingSkus, one.request.accessories], [["63029"], ["63028", "63027"], []]);
  assert.equal(JSON.stringify(one.request).includes("Never shown"), false);
  assert.deepEqual(one.issues, []);
  assert.equal(two.request.sku, "200");
});

test("a struck-through block imports as cancelled and is not held to the build rules", async () => {
  const [kept, cancelled] = await parse([{ sku: "100" }, { sku: "200", struck: true, titles: ["Save $5.00 on X", "", "Save $6.00 on X", ""] }]);
  assert.equal(kept.request.cancelled, false);
  assert.equal(cancelled.request.cancelled, true);
  assert.deepEqual(cancelled.issues.map((i) => [i.severity, i.field]), [["info", "cancelled"]]);
});

test("the title and the savings column are checked against each other, per market", async () => {
  const [{ issues }] = await parse([{ sku: "100", savings: [20, 30] }]);
  assert.deepEqual(issues.map((i) => [i.severity, i.field]), [["warning", "savings.CA"]]);
  const [{ issues: missing }] = await parse([{ sku: "100", titles: ["Save $20.00 on X", "", "Save $25.00 on X", "Économisez 25,00 $ sur X"] }]);
  assert.deepEqual(missing.map((i) => [i.severity, i.field]), [["error", "title.esUS"]]);
});

test("a SKU with rows for only one market is US-only or CA-only, but a half-filled market is an error", async () => {
  const [usOnly] = await parse([{ sku: "100", cultures: 2 }]);
  assert.deepEqual(usOnly.request.markets, ["US"]);
  assert.deepEqual(usOnly.issues.map((i) => [i.severity, i.field]), [["info", "markets"]]);
  const [half] = await parse([{ sku: "100", cultures: 3 }]);
  assert.deepEqual(half.request.markets, ["US", "CA"]);
  assert.deepEqual(half.issues.map((i) => [i.severity, i.field]), [["error", "title.frCA"]]);
});

test("only a single stated amount counts as savings", () => {
  assert.equal(titleSavingsAmount("Save $20.00 on Peak Performance Nutrition Pack!"), 20);
  assert.equal(titleSavingsAmount("Save $9.50 - $15.00 on a Sei Bella Moisturizer"), null);
  assert.equal(titleSavingsAmount("Buy one Renew Body Wash, get one for $1.99!"), null);
  assert.equal(titleSavingsAmount("Mint Chocolate GC Control"), null);
});

test("the month in the file name sets the sprint", () => {
  assert.equal(monthFromFileName("NA Dec 2026 INC Programming Request.xlsx"), "2026-12-01");
  assert.equal(monthFromFileName("US_CA_March-2027 incrementals.xlsx"), "2027-03-01");
  assert.equal(monthFromFileName("incrementals.xlsx"), null);
});

test("importing through the profile gives one entity per SKU and flags a SKU listed twice", async () => {
  const result = await parseImportFile(await incrementalFile([{ sku: "100" }, { sku: "200", struck: true }]), "NA Dec 2026 INC Programming Request.xlsx", "");
  assert.ok(result.ok);
  if (!result.ok) return;
  assert.equal(result.profile.entityType, "INCREMENTAL");
  assert.deepEqual(result.entities.map((e) => [e.entityKey, e.launchDate, (e.data as IncrementalRequest).cancelled]), [["100", "2026-12-01", false], ["200", "2026-12-01", true]]);
  assert.equal(result.entities[1].summary.status, "Cancelled");
  const dup = result.profile.analyzeBatch(result.entities.map((entity) => ({ fileName: "a.xlsx", folder: "", entity: { ...entity, entityKey: "100", data: { ...(entity.data as IncrementalRequest), sku: "100" } } })));
  assert.deepEqual([...dup.keys()], [1]);
});
