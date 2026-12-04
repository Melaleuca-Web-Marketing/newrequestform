import { test } from "node:test";
import assert from "node:assert/strict";
import { detectFormat } from "./detect";
import { parseImportFile } from "./parseFile";
import { couponTitleAmounts } from "./couponRequest";
import { describeIncrementalChanges, type IncrementalRequest } from "./incrementalRequest";
import { couponFile, couponMxFile, withNamespacePrefix, type CouponBlock, type CouponFileOptions, type MxCouponBlock } from "./testCouponWorkbook";
import { monthFromFileName } from "./profiles";
import { incrementalFile } from "./testIncrementalWorkbook";

const parse = async (blocks: CouponBlock[], options?: CouponFileOptions, fileName = "December Coupon Programming Request.xlsx") => {
  const result = await parseImportFile(await couponFile(blocks, options), fileName, "");
  if (!result.ok) throw new Error(result.error);
  return result;
};
const issuesOf = async (block: CouponBlock) => (await parse([{ sku: 100, code: "ABCDEF", ...block }])).entities[0].issues.filter((i) => i.severity !== "info").map((i) => [i.severity, i.field]);

test("the Coupon workbook is recognised by its structure and not mistaken for the Incrementals workbook", async () => {
  const coupon = await detectFormat(await couponFile([{ sku: 100, code: "ABCDEF" }]));
  assert.equal(coupon.format, "COUPON_US_CA_XLSX");
  assert.equal(coupon.ambiguous, false);
  const incremental = await detectFormat(await incrementalFile([{ sku: "100" }]));
  assert.equal(incremental.format, "INCREMENTAL_US_CA_XLSX");
});

test("a coupon is its SKU, code, dates and redemption limit, a title and Pack Savings per language, and its own entity type", async () => {
  const result = await parse([{ sku: 39301, code: "MEBLQD", bom: "4302", image: "4302", config: "no" }]);
  assert.equal(result.profile.entityType, "COUPON_US_CA");
  const [entity] = result.entities;
  const r = entity.data as IncrementalRequest;
  assert.deepEqual([r.sku, r.coupon, r.markets], ["39301", { code: "MEBLQD", startDate: "2026-12-01", endDate: "2026-12-31", maxRedemptions: 2 }, ["US", "CA"]]);
  assert.deepEqual(r.titles, { enUS: "Save $3.25 on Item 39301", esUS: "Ahorre $3.25 en 39301", enCA: "Save $4.25 on Item 39301", frCA: "Économisez 4,25 $ sur 39301" });
  assert.deepEqual([r.savings.US, r.savings.CA, r.prices?.US, r.prices?.CA, r.points], [3.25, 4.25, 12.74, 17.24, 6]);
  assert.deepEqual([r.bom, r.imageSkus, r.configurable, r.quantity, r.hidden], ["4302", ["4302"], "no", 1, true]);
  assert.deepEqual(entity.issues.filter((i) => i.severity !== "info"), []);
  assert.deepEqual([entity.entityKey, entity.launchDate, entity.label], ["39301", "2026-12-01", "Save $3.25 on Item 39301"]);
  assert.deepEqual(entity.summary, { "savings.US": 3.25, "savings.CA": 4.25, code: "MEBLQD", status: "Build" });
});

test("the blank template block at the top of every sheet is not a coupon", async () => {
  const withTemplate = await parse([{ sku: 1, code: "ABCDEF" }, { sku: 2, code: "GHIJKL" }]);
  const without = await parse([{ sku: 1, code: "ABCDEF" }, { sku: 2, code: "GHIJKL" }], { noTemplate: true });
  assert.deepEqual(withTemplate.entities.map((e) => e.entityKey), ["1", "2"]);
  assert.deepEqual(without.entities.map((e) => e.entityKey), ["1", "2"]);
});

test("values typed into the label cells (the November form) read the same as values in column B", async () => {
  const blocks: CouponBlock[] = [{ sku: 78975, code: "SEIBLT", start: "11/01/2026", end: "11/30/2026", max: 2 }];
  const embedded = (await parse(blocks, { style: "embedded" })).entities[0];
  const column = (await parse([{ ...blocks[0], start: new Date(Date.UTC(2026, 10, 1)), end: new Date(Date.UTC(2026, 10, 30)) }], { style: "column" })).entities[0];
  const pick = (e: typeof embedded) => { const d = e.data as IncrementalRequest; return [e.entityKey, d.coupon, d.savings.US, d.titles.enUS]; };
  assert.deepEqual(pick(embedded), pick(column));
  assert.deepEqual((embedded.data as IncrementalRequest).coupon, { code: "SEIBLT", startDate: "2026-11-01", endDate: "2026-11-30", maxRedemptions: 2 });
  assert.equal(embedded.launchDate, "2026-11-01");
});

test("the coupon code must be six letters or digits", async () => {
  assert.deepEqual(await issuesOf({ code: "REREF" }), [["warning", "coupon.code"]], "a real code from the January form is 5 characters");
  assert.deepEqual(await issuesOf({ code: "AB-CDE" }), [["warning", "coupon.code"]]);
  assert.deepEqual(await issuesOf({ code: "" }), [["error", "coupon.code"]]);
  assert.deepEqual(await issuesOf({ code: "ABC123" }), []);
});

test("only the SKU and the start date (which sets the sprint) are checked: the end date and the redemption limit are not the content team's to track", async () => {
  assert.deepEqual(await issuesOf({ sku: "ABC" }), [["error", "sku"]]);
  assert.deepEqual(await issuesOf({ start: "next week" }), [["warning", "coupon.dates"]]);
  assert.deepEqual(await issuesOf({ start: "" }), [["warning", "coupon.dates"]]);
  // No end date, an end before the start, and a missing or odd redemption limit are all left alone.
  assert.deepEqual(await issuesOf({ end: "" }), []);
  assert.deepEqual(await issuesOf({ start: new Date(Date.UTC(2026, 11, 31)), end: new Date(Date.UTC(2026, 11, 1)) }), []);
  assert.deepEqual(await issuesOf({ max: "" }), []);
  assert.deepEqual(await issuesOf({ max: "two" }), []);
});

test("each title must state the savings in its own row, with no missing or leftover amounts", async () => {
  // Real titles from the forms: "Save $ on ...", "Économisez 00 $6.20 ...", "Économisez 00 $ sur ...".
  assert.deepEqual(await issuesOf({ titles: ["Save $ on Item", "Ahorre $3.25 en Item", "Save $4.25 on Item", "Économisez 4,25 $ sur Item"] }), [["warning", "title.enUS"]]);
  const stray = (await parse([{ sku: 1, code: "ABCDEF", titles: ["Save $3.25 on Item", "Ahorre $3.25 en Item", "Save $4.25 on Item", "Économisez 00 $4.25 sur Item"] }])).entities[0].issues.filter((i) => i.field === "title.frCA");
  assert.match(stray[0].message, /stray "00 \$" in front of the amount/);
  const none = (await parse([{ sku: 1, code: "ABCDEF", titles: ["Save $3.25 on Item", "Ahorre $3.25 en Item", "Save $4.25 on Item", "Économisez 00 $ sur Item"] }])).entities[0].issues.filter((i) => i.field === "title.frCA");
  assert.match(none[0].message, /no real amount, only a "00 \$" fragment/);
  assert.deepEqual(await issuesOf({ titles: ["Save $3.50 on Item", "Ahorre $3.25 en Item", "Save $4.25 on Item", "Économisez 4,25 $ sur Item"] }), [["warning", "title.enUS"]], "the title says 3.50 but Savings is 3.25");
});

test("the two languages of a market are one offer, so they must agree on savings, price and points", async () => {
  assert.deepEqual(await issuesOf({ prices: [12.74, 12.74, 9, 9.79] }), [["warning", "price.CA"]]);
  assert.deepEqual(await issuesOf({ savings: [3.25, 3.5, 4.25, 4.25], titles: ["Save $3.25 on Item", "Ahorre $3.50 en Item", "Save $4.25 on Item", "Économisez 4,25 $ sur Item"] }), [["warning", "savings.US"]]);
  assert.deepEqual(await issuesOf({ points: [6, 6, 7, 7] }), [["warning", "points"]]);
});

test("a market with no rows is US-only or CA-only, but a half-filled market and missing Pack Savings are errors", async () => {
  const usOnly = (await parse([{ sku: 1, code: "ABCDEF", titles: ["Save $3.25 on Item", "Ahorre $3.25 en Item", "", ""], savings: [3.25, 3.25, "", ""], prices: [12, 12, "", ""], points: [6, 6, "", ""] }])).entities[0];
  assert.deepEqual((usOnly.data as IncrementalRequest).markets, ["US"]);
  assert.deepEqual(usOnly.issues.map((i) => [i.severity, i.field]), [["info", "markets"]]);
  assert.deepEqual(await issuesOf({ titles: ["Save $3.25 on Item", "", "Save $4.25 on Item", "Économisez 4,25 $ sur Item"] }), [["error", "title.esUS"]]);
  assert.deepEqual(await issuesOf({ savings: [3.25, 3.25, "", ""] }), [["error", "savings.CA"], ["warning", "title.enCA"], ["warning", "title.frCA"]].filter((i) => i[1] === "savings.CA"));
});

test("a struck-through coupon is cancelled and is not held to the build rules", async () => {
  const [kept, cancelled] = (await parse([{ sku: 1, code: "ABCDEF" }, { sku: 2, code: "BAD", struck: true }])).entities;
  assert.equal((kept.data as IncrementalRequest).cancelled, false);
  assert.equal((cancelled.data as IncrementalRequest).cancelled, true);
  assert.deepEqual(cancelled.issues.map((i) => [i.severity, i.field]), [["info", "cancelled"]]);
  assert.equal(cancelled.summary.status, "Cancelled");
});

test("a repeated SKU or a coupon code used twice in one upload is flagged", async () => {
  const result = await parse([{ sku: 1, code: "ABCDEF" }, { sku: 2, code: "abcdef" }, { sku: 1, code: "GHIJKL" }]);
  const analysis = result.profile.analyzeBatch(result.entities.map((entity) => ({ fileName: "f.xlsx", folder: "", entity })));
  assert.deepEqual(analysis.get(1)!.map((i) => [i.severity, i.field]), [["error", "coupon.code"]]);
  assert.deepEqual(analysis.get(2)!.map((i) => [i.severity, i.field]), [["error", "sku"]]);
  assert.match(analysis.get(1)![0].message, /also used by SKU 1/);
});

test("amounts in titles are read the way the forms write them", () => {
  assert.deepEqual(couponTitleAmounts("Save $3.25 on MelaBrite"), [3.25]);
  assert.deepEqual(couponTitleAmounts("Économisez 4,25 $ sur X"), [4.25]);
  assert.deepEqual(couponTitleAmounts("Économisez 00 $6.20 sur X").sort(), [0, 6.2]);
  assert.deepEqual(couponTitleAmounts("Save $ on Body Satin"), []);
  assert.deepEqual(couponTitleAmounts("Save $3.25 on MelaBrite® 9x Color Booster: 96 Loads"), [3.25]);
});

test("changes between versions include the code, the dates and the redemption limit", async () => {
  const a = (await parse([{ sku: 1, code: "ABCDEF" }])).entities[0].data as IncrementalRequest;
  const b = (await parse([{ sku: 1, code: "ABCDEG", end: new Date(Date.UTC(2027, 0, 5)), max: 3 }])).entities[0].data as IncrementalRequest;
  assert.deepEqual(describeIncrementalChanges(a, b).sort(), ["coupon.code", "coupon.dates", "coupon.maxRedemptions"]);
  assert.deepEqual(describeIncrementalChanges(a, a), []);
});

// ---- Mexico -------------------------------------------------------------------------------------------------------------

const MX_FILE = "MX 01_2027 Coupon Request Form - DRAFT.xlsx";
const parseMx = async (blocks: MxCouponBlock[], fileName = MX_FILE, wrap?: (file: Buffer) => Promise<Buffer>) => {
  const file = await couponMxFile(blocks);
  const result = await parseImportFile(wrap ? await wrap(file) : file, fileName, "");
  if (!result.ok) throw new Error(result.error);
  return result;
};
const mxIssues = async (block: MxCouponBlock, fileName = MX_FILE) =>
  (await parseMx([{ sku: 100, code: "ABC123", ...block }], fileName)).entities[0].issues.filter((i) => i.severity !== "info" && i.field !== "format").map((i) => [i.severity, i.field]);
const JUNK_DATE = new Date(Date.UTC(1905, 6, 19)); // Excel serial 2026: a year typed into a date cell

test("the Mexico coupon form is recognised by its MX Spanish row, and US/Canada coupons are not mistaken for it", async () => {
  const mx = await detectFormat(await couponMxFile([{ sku: 100, code: "ABC123" }]));
  assert.equal(mx.format, "COUPON_MX_XLSX");
  assert.equal(mx.ambiguous, false);
  const na = await detectFormat(await couponFile([{ sku: 100, code: "ABCDEF" }]));
  assert.equal(na.format, "COUPON_US_CA_XLSX");
  assert.equal(na.ambiguous, false);
});

test("a Mexico coupon is its SKU and code, the Spanish title customers see, the English source, and Pack Savings in pesos", async () => {
  const result = await parseMx([{ sku: 49780, code: "RWB031", english: "Save $31.00 on Renew Body Wash", spanish: "Ahorre $31.00 en Jabón líquido para el cuerpo Renew", savings: 31, prices: [139, 139], points: 4, bom: "3620", image: "3620" }]);
  assert.equal(result.profile.entityType, "COUPON_MX");
  const [entity] = result.entities;
  const r = entity.data as IncrementalRequest;
  assert.deepEqual([r.sku, r.markets, r.coupon?.code, r.coupon?.startDate], ["49780", ["MX"], "RWB031", "2027-01-01"]);
  assert.deepEqual(r.titles, { esMX: "Ahorre $31.00 en Jabón líquido para el cuerpo Renew" });
  assert.equal(r.sourceTitle, "Save $31.00 on Renew Body Wash");
  assert.deepEqual([r.savings, r.prices, r.titleSavings, r.points], [{ MX: 31 }, { MX: 139 }, { MX: 31 }, 4]);
  assert.deepEqual([r.configurable, r.bom, r.imageSkus, r.quantity, r.accessories], ["No", "3620", ["3620"], 1, []]);
  assert.deepEqual(entity.issues.filter((i) => i.severity !== "info"), []);
  assert.deepEqual([entity.entityKey, entity.launchDate, entity.label], ["49780", "2027-01-01", "Save $31.00 on Renew Body Wash"]);
  assert.deepEqual(entity.summary, { "savings.MX": 31, code: "RWB031", status: "Build" });
});

test("a date that is really a number typed into a date cell is not used; a draft falls back to the month in the file name", async () => {
  const bad = (await parseMx([{ sku: 1, code: "ABC123", start: JUNK_DATE, end: JUNK_DATE }])).entities[0];
  assert.equal((bad.data as IncrementalRequest).coupon?.startDate, null);
  assert.equal(bad.launchDate, "2027-01-01", "from 'MX 01_2027' in the file name");
  assert.deepEqual(bad.issues.map((i) => [i.severity, i.field]), [["warning", "coupon.dates"], ["info", "coupon.dates"]]);
  assert.match(bad.issues[0].message, /reads as 1905-07-19, which is not a plausible coupon date/);
  assert.match(bad.issues[1].message, /taken from the month in the file name \(2027-01\)/);
  // Unreadable text is flagged too.
  assert.deepEqual(await mxIssues({ start: "TBD" }), [["warning", "coupon.dates"]]);
  // No month in the file name to fall back on: no sprint, and no note about it.
  const none = (await parseMx([{ sku: 1, code: "ABC123", start: JUNK_DATE }], "Coupon Request Form.xlsx")).entities[0];
  assert.equal(none.launchDate, null);
  assert.deepEqual(none.issues.map((i) => i.severity), ["warning"]);
  // A real start date wins over the file name.
  assert.equal((await parseMx([{ sku: 1, code: "ABC123", start: new Date(Date.UTC(2027, 1, 3)) }])).entities[0].launchDate, "2027-02-03");
});

test("the Spanish title is required, the English source is not, and each row's title must state its savings", async () => {
  assert.deepEqual(await mxIssues({ spanish: "" }), [["error", "title.esMX"]]);
  assert.deepEqual(await mxIssues({ english: "" }), [], "the English text is a reference, not what customers see");
  assert.deepEqual(await mxIssues({ spanish: "Ahorre $35.00 en Item" }), [["warning", "title.esMX"]]);
  assert.deepEqual(await mxIssues({ english: "Save $35.00 on Item" }), [["warning", "title.source"]]);
  assert.deepEqual(await mxIssues({ spanish: "Ahorre $ en Item" }), [["warning", "title.esMX"]]);
  assert.deepEqual(await mxIssues({ prices: [139, 150] }), [["warning", "price.MX"]]);
  assert.ok((await mxIssues({ savings: "" })).some((i) => i[0] === "error" && i[1] === "savings.MX"), "no Pack Savings is an error");
});

test("a choice coupon (Yes) lists the SKUs to choose from, and a single-product coupon (No) lists one", async () => {
  assert.deepEqual(await mxIssues({ config: "Yes", bom: "60124, 60125" }), []);
  assert.deepEqual(await mxIssues({ config: "No", bom: "3620" }), []);
  assert.deepEqual(await mxIssues({ config: "Yes", bom: "60124" }), [["warning", "configurable"]]);
  assert.deepEqual(await mxIssues({ config: "No", bom: "60124, 60125" }), [["warning", "configurable"]]);
});

test("a struck-through Mexico coupon is cancelled; several coupons come out in order; a repeated SKU or code is flagged", async () => {
  const result = await parseMx([{ sku: 1, code: "AAA111" }, { sku: 2, code: "BBB222", struck: true }, { sku: 3, code: "aaa111" }, { sku: 1, code: "CCC333" }]);
  assert.deepEqual(result.entities.map((e) => e.entityKey), ["1", "2", "3", "1"]);
  assert.deepEqual([(result.entities[1].data as IncrementalRequest).cancelled, result.entities[1].summary.status], [true, "Cancelled"]);
  const analysis = result.profile.analyzeBatch(result.entities.map((entity) => ({ fileName: "f.xlsx", folder: "", entity })));
  assert.deepEqual(analysis.get(2)!.map((i) => i.field), ["coupon.code"]);
  assert.deepEqual(analysis.get(3)!.map((i) => i.field), ["sku"]);
});

test("a workbook whose XML elements all carry a namespace prefix is imported", async () => {
  const result = await parseMx([{ sku: 49780, code: "RWB031" }], MX_FILE, withNamespacePrefix);
  assert.deepEqual(result.entities.map((e) => e.entityKey), ["49780"]);
  assert.equal(result.detection.format, "COUPON_MX_XLSX");
});

test("the month in a file name: a month name and year, or a month number and year", () => {
  assert.equal(monthFromFileName("MX 01_2027 Coupon Request Form - DRAFT.xlsx"), "2027-01-01");
  assert.equal(monthFromFileName("Coupons 12-2026.xlsx"), "2026-12-01");
  assert.equal(monthFromFileName("MX January 2027 INC Programming Request.xlsx"), "2027-01-01");
  assert.equal(monthFromFileName("IT_EU_Promo_Request_Form_1126_vs1.docx"), null);
  assert.equal(monthFromFileName("13_2027 draft.xlsx"), null);
  assert.equal(monthFromFileName("Coupon Request Form.xlsx"), null);
});
