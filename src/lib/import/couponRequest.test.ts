import { test } from "node:test";
import assert from "node:assert/strict";
import { detectFormat } from "./detect";
import { parseImportFile } from "./parseFile";
import { couponTitleAmounts } from "./couponRequest";
import { describeIncrementalChanges, type IncrementalRequest } from "./incrementalRequest";
import { couponFile, type CouponBlock, type CouponFileOptions } from "./testCouponWorkbook";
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
