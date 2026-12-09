import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { incrementalFile, incrementalMxFile, type Block, type MxBlock } from "./testIncrementalWorkbook";
import { detectFormat } from "./detect";
import { parseImportFile } from "./parseFile";
import { monthFromFileName } from "./profiles";
import { describeIncrementalChanges, onlyMarketNote, parseIncrementalWorkbook, titleSavingsAmount, type IncrementalRequest } from "./incrementalRequest";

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
  assert.deepEqual(one.request.titles, { enUS: "Save $20.00 on Item 100!", esUS: "Ahorre $20.00 en 100", enCA: "Save $25.00 on Item 100!", frCA: "Économisez 25,00 $ sur 100", esMX: "" });
  assert.deepEqual([one.request.savings, one.request.titleSavings], [{ US: 20, CA: 25, MX: null }, { US: 20, CA: 25, MX: null }]);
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

// ---- Mexico -------------------------------------------------------------------------------------------------------------

const parseMx = async (blocks: MxBlock[]) => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load((await incrementalMxFile(blocks)) as unknown as ArrayBuffer);
  return parseIncrementalWorkbook(wb, "MX").requests;
};

test("the Mexico and US/Canada workbooks share their columns but are told apart by their rows", async () => {
  const mx = await detectFormat(await incrementalMxFile([{ sku: "100" }]));
  assert.equal(mx.format, "INCREMENTAL_MX_XLSX");
  assert.equal(mx.ambiguous, false);
  const na = await detectFormat(await incrementalFile([{ sku: "100" }]));
  assert.equal(na.format, "INCREMENTAL_US_CA_XLSX");
  assert.equal(na.ambiguous, false);
});

test("a Mexico SKU is its Spanish title plus the English source text, in pesos", async () => {
  const [one] = await parseMx([{ sku: 44010, english: "Buy one Renew, get one for $40!", spanish: "Compre una loción Renew y llévese otra por solo $40", savings: 130, image: "6969, 3604" }]);
  const r = one.request;
  assert.equal(r.sku, "44010");
  assert.deepEqual(r.markets, ["MX"]);
  assert.equal(r.titles.esMX, "Compre una loción Renew y llévese otra por solo $40");
  assert.equal(r.sourceTitle, "Buy one Renew, get one for $40!");
  assert.deepEqual([r.savings.MX, r.titleSavings.MX], [130, null], "a buy-one-get-one states no savings, so there is nothing to compare");
  assert.deepEqual(r.imageSkus, ["6969", "3604"]);
  assert.equal(JSON.stringify(r).includes("Never shown"), false);
  assert.deepEqual(one.issues, []);
});

test("Spanish and English savings titles are both read, and compared with the PC Savings column", async () => {
  const [ok, bad] = await parseMx([{ sku: "1" }, { sku: "2", savings: 250 }]);
  assert.equal(ok.request.titleSavings.MX, 300);
  assert.deepEqual(ok.issues, []);
  assert.deepEqual(bad.issues.map((i) => [i.severity, i.field]), [["warning", "savings.MX"]]);
  assert.equal(titleSavingsAmount("Ahorre $1,200 en dos frascos"), 1200, "thousands separators are read");
  assert.equal(titleSavingsAmount("Ahorre entre $189 y $300 en una crema"), null, "a Spanish range has no single amount");
  assert.equal(titleSavingsAmount("Save $189 - $300 on a Sei Bella Cream"), null);
});

test("a Mexico SKU needs its Spanish title; a struck-through one is cancelled", async () => {
  const [noSpanish, empty, cancelled] = await parseMx([{ sku: "1", rows: 1 }, { sku: "2", spanish: "" }, { sku: "3", struck: true }]);
  assert.deepEqual(noSpanish.issues.map((i) => [i.severity, i.field]), [["error", "title.esMX"]]);
  assert.deepEqual(empty.issues.map((i) => [i.severity, i.field]), [["error", "title.esMX"]]);
  assert.equal(cancelled.request.cancelled, true);
  assert.deepEqual(cancelled.issues.map((i) => [i.severity, i.field]), [["info", "cancelled"]]);
});

test("the spare template block at the end of the sheet (SKU 0) is not a request, and a quantity after x is not an image SKU", async () => {
  const requests = await parseMx([{ sku: "1", image: "2855 x 2" }, { sku: 0 }]);
  assert.deepEqual(requests.map((r) => r.request.sku), ["1"]);
  assert.deepEqual(requests[0].request.imageSkus, ["2855"]);
});

test("Mexico imports as its own entity type so the same SKU in the US/Canada file is a different request", async () => {
  const mx = await parseImportFile(await incrementalMxFile([{ sku: "100" }]), "MX January 2027 INC Programming Request.xlsx", "");
  const na = await parseImportFile(await incrementalFile([{ sku: "100" }]), "NA January 2027 INC Programming Request.xlsx", "");
  assert.ok(mx.ok && na.ok);
  if (!mx.ok || !na.ok) return;
  assert.deepEqual([mx.profile.entityType, na.profile.entityType], ["INCREMENTAL_MX", "INCREMENTAL"]);
  assert.deepEqual([mx.entities[0].entityKey, na.entities[0].entityKey, mx.entities[0].launchDate], ["100", "100", "2027-01-01"]);
  assert.equal(mx.entities[0].label, "Save $300 on Item 100!", "the English title is the label");
  assert.deepEqual(mx.entities[0].summary, { "savings.MX": 300, status: "Build" });
});

test("requests saved before Mexico existed do not look changed when the same US/Canada file is imported again", async () => {
  const [{ request }] = await parse([{ sku: "100" }]);
  // What was stored then: no esMX title, no MX savings.
  const old = JSON.parse(JSON.stringify(request)) as typeof request;
  delete (old.titles as Partial<typeof old.titles>).esMX;
  delete (old.programming as Partial<typeof old.programming>).esMX;
  delete (old.savings as Partial<typeof old.savings>).MX;
  delete (old.titleSavings as Partial<typeof old.titleSavings>).MX;
  assert.deepEqual(describeIncrementalChanges(old, request), []);
  assert.deepEqual(describeIncrementalChanges(request, { ...request, sourceTitle: "x" }), ["sourceTitle"]);
});

test("an Incremental title with leftover placeholder text, or Canada savings below the US ones, is flagged", async () => {
  const issuesFor = async (block: Block) => (await parseImportFile(await incrementalFile([block]), "NA Dec 2026 INC Programming Request.xlsx", "")) as { ok: true; entities: { issues: { severity: string; field: string; message: string }[] }[] };
  const clean = await issuesFor({ sku: "100" });
  assert.deepEqual(clean.entities[0].issues, []);
  const placeholder = (await issuesFor({ sku: "100", titles: ["Save XX% on Item 100!", "Ahorre $20.00 en 100", "Save $25.00 on Item 100!", "Économisez 25,00 $ sur 100"] })).entities[0].issues;
  assert.deepEqual(placeholder.map((i) => [i.severity, i.field]), [["warning", "title.enUS"]]);
  assert.match(placeholder[0].message, /placeholder text: "XX%"/);
  const lower = (await issuesFor({ sku: "100", savings: [20, 15], titles: ["Save $20.00 on Item 100!", "Ahorre $20.00 en 100", "Save $15.00 on Item 100!", "Économisez 15,00 $ sur 100"] })).entities[0].issues;
  assert.deepEqual(lower.map((i) => i.field), ["savings.CA", "savings.CA"], "the column and the amount the title states");
  assert.match(lower[0].message, /Canada savings \(\$15\.00\) is lower than US savings \(\$20\.00\)/);
  assert.equal((await issuesFor({ sku: "100", savings: [20, 20] })).entities[0].issues.filter((i) => /lower than US/.test(i.message)).length, 0);
});

test('a US title that says "CANADA ONLY" means the SKU is offered in Canada only, not that "CANADA ONLY" is its US title', async () => {
  const [{ request, issues }] = await parse([{ sku: "79255", titles: ["CANADA ONLY", "CANADA ONLY", "Buy the set, get Serum Free!", "Achetez le set et obtenez le sérum gratuit !"] }]);
  assert.deepEqual(request.markets, ["CA"]);
  assert.equal(request.titles.enUS, "");
  assert.equal(request.titles.esUS, "");
  assert.equal(request.titles.enCA, "Buy the set, get Serum Free!");
  assert.deepEqual(issues.map((i) => [i.severity, i.field]), [["info", "markets"]]);
  const [{ request: usOnly }] = await parse([{ sku: "100", titles: ["Save $20.00 on X", "Ahorre $20.00 en X", "US only", "us ONLY."] }]);
  assert.deepEqual(usOnly.markets, ["US"]);
  // One real title in the market keeps it offered.
  const [{ request: real }] = await parse([{ sku: "101", titles: ["CANADA ONLY", "Ahorre $20.00 en X", "Save $25.00 on X", "Économisez 25,00 $ sur X"] }]);
  assert.deepEqual(real.markets, ["US", "CA"]);
  assert.deepEqual(["Canada only", "CDN ONLY", "Save on Canada only items"].map((t) => onlyMarketNote(t)), ["CA", "CA", null]);
});
