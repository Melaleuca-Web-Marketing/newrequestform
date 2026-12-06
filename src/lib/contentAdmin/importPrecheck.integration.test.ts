import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { parseImportFile } from "../import/parseFile";
import { couponFile, couponMxFile, type CouponBlock } from "../import/testCouponWorkbook";
import { incrementalFile, incrementalMxFile } from "../import/testIncrementalWorkbook";
import { euIncrementalDocx, skuTableDocx } from "../import/testDocx";
import { vipWorkbook } from "../import/testWorkbook";
import { CheckoffInput, type CheckoffAction } from "./buildSheet";
import { importPrecheckFingerprint, importPrecheckInput } from "./importPrecheck.server";
import { canPrecheck, hasSkuConflict } from "./precheck";
import { couponRequiredSteps, isBuildComplete } from "./types";
import type { QaSkuSetupCountrySummary, QaSkuSetupResult } from "@/lib/qa/types";

/** The row an import would store for a file, as the precheck sees it. */
async function rowFor(data: Buffer, fileName: string) {
  const result = await parseImportFile(data, fileName, "");
  if (!result.ok) throw new Error(result.error);
  const e = result.entities[0];
  return { entityType: result.profile.entityType, parsedJson: JSON.stringify(e.data), launchDate: e.launchDate };
}

test("what the SKU API is asked about each kind of imported request, and what is left alone", async () => {
  // A US/Canada SKU: both markets, the launch date for each.
  const sku = importPrecheckInput(await rowFor(await skuTableDocx({ markets: ["United States", "Canada"], rows: { sku: "700" } }), "700.docx"))!;
  assert.deepEqual([sku.sku, sku.goLive, [...new Set(sku.dates.map((d) => d.culture))].sort()], ["700", "2026-11-01", ["enCA", "enUS"]]);
  assert.ok(sku.dates.every((d) => d.onSale === "2026-11-01"));
  // Incrementals: US/Canada's four languages and Mexico's one, dated by the sprint's launch date.
  const na = importPrecheckInput(await rowFor(await incrementalFile([{ sku: "100" }]), "NA Dec 2026 INC Programming Request.xlsx"))!;
  assert.deepEqual([na.sku, na.goLive, na.dates.map((d) => d.culture)], ["100", "2026-12-01", ["enUS", "esUS", "enCA", "frCA"]]);
  const mx = importPrecheckInput(await rowFor(await incrementalMxFile([{ sku: "100" }]), "MX Dec 2026 INC Programming Request.xlsx"))!;
  assert.deepEqual([mx.sku, mx.dates.map((d) => d.culture)], ["100", ["esMX"]]);
  // A coupon is dated by its own start date; a draft with an unusable one uses the month in the file name.
  const coupon = importPrecheckInput(await rowFor(await couponFile([{ sku: 100, code: "ABCDEF", start: new Date(Date.UTC(2027, 0, 2)) }]), "January Coupon Programming.xlsx"))!;
  assert.deepEqual([coupon.sku, coupon.goLive, coupon.dates.map((d) => d.culture)], ["100", "2027-01-02", ["enUS", "esUS", "enCA", "frCA"]]);
  const draft = importPrecheckInput(await rowFor(await couponMxFile([{ sku: 100, code: "ABC123", start: new Date(Date.UTC(1905, 6, 19)) }]), "MX 01_2027 Coupon Request Form - DRAFT.xlsx"))!;
  assert.deepEqual([draft.goLive, draft.dates.map((d) => d.culture)], ["2027-01-01", ["esMX"]]);

  // Nothing to ask: a cancelled one, markets the API does not cover (EU incrementals, EU VIP), and a request with no SKU number yet.
  assert.equal(importPrecheckInput(await rowFor(await incrementalFile([{ sku: "100", struck: true }]), "NA Dec 2026 INC Programming Request.xlsx")), null);
  assert.equal(importPrecheckInput(await rowFor(await couponFile([{ sku: 100, code: "ABCDEF", struck: true }]), "Coupons.xlsx")), null);
  assert.equal(importPrecheckInput(await rowFor(await euIncrementalDocx(), "IT_EU_Promo_Request_Form_1226_vs1.docx")), null, "UK, IE, NL, DE, LT and PL are not covered");
  const wb = vipWorkbook();
  assert.equal(importPrecheckInput(await rowFor(Buffer.from(await wb.xlsx.writeBuffer()), "29748_VIP Special Test_Request Form_01_2027_EN_NL_DE_PL_LT.xlsx")), null);
  const noSku = await rowFor(await skuTableDocx({ markets: ["United States", "Canada"], rows: { sku: "700" } }), "700.docx");
  assert.equal(importPrecheckInput({ ...noSku, parsedJson: JSON.stringify({ ...JSON.parse(noSku.parsedJson), sku: "" }) }), null);

  // The saved result is stale when the SKU, date or markets change, and not otherwise.
  const f = (r: Awaited<ReturnType<typeof rowFor>>) => importPrecheckFingerprint(importPrecheckInput(r)!);
  const a = await rowFor(await couponFile([{ sku: 100, code: "ABCDEF" }]), "Coupons.xlsx");
  assert.equal(f(a), f(await rowFor(await couponFile([{ sku: 100, code: "GHIJKL", max: 5 }]), "Coupons.xlsx")), "the code and redemption limit are not part of the SKU's setup");
  assert.notEqual(f(a), f(await rowFor(await couponFile([{ sku: 100, code: "ABCDEF", start: new Date(Date.UTC(2027, 0, 5)) }]), "Coupons.xlsx")));
  assert.notEqual(f(a), f(await rowFor(await couponFile([{ sku: 101, code: "ABCDEF" }]), "Coupons.xlsx")));

  assert.equal(canPrecheck({ markets: ["enUS", "frCA"] }), true);
  assert.equal(canPrecheck({ markets: ["esMX"] }), true);
  assert.equal(canPrecheck({ markets: ["enGB", "nlNL", "plPL"] }), false);
});

const dates = { startDate: "2026-12-01", endDate: "2027-12-31" };
const country = (culture: "enUS" | "enCA", over: Partial<QaSkuSetupCountrySummary> = {}): QaSkuSetupCountrySummary => ({
  culture, country: culture === "enCA" ? "Canada" : "UnitedStates", label: culture === "enCA" ? "Canada" : "United States", found: true,
  webChannelAvailability: [{ ...dates, salesChannel: "Web", warehouse: "1", available: true }],
  pricing: [{ ...dates, priceType: "Preferred", price: 12 }], productPoints: [{ ...dates, productPointsType: "Base", value: 4 }], ...over,
});
/** A fake product system: answers for the cultures that were asked about. */
const lookupWith = (countries: QaSkuSetupCountrySummary[]) => async (sku: string, cultures: string[]): Promise<QaSkuSetupResult> => ({ sku, goLiveDate: "2027-01-02", countries: countries.filter((c) => cultures.includes(c.culture)) });

test("the SKU API precheck runs on an imported request, is saved on its row, goes stale when the date changes, and a conflict stops it counting as done", async () => {
  const dir = await mkdtemp(join(tmpdir(), "import-precheck-test-"));
  const previousUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = `file:${join(dir, "build.db").replace(/\\/g, "/")}`;
  process.env.PRISMA_DB_PROVIDER = "sqlite";
  await writeFile(join(dir, "build.db"), "");
  execFileSync(process.execPath, [resolve("node_modules/prisma/build/index.js"), "db", "push", "--schema", "prisma/schema.generated.prisma"], { env: process.env, stdio: "pipe" });
  const { default: prisma } = await import("../../../lib/prisma");
  const { stageImportFiles, getBatchRows } = await import("../import/stage.server");
  const { setRowStatus } = await import("../import/review.server");
  const { getImportBuildItems, recordImportCheckoff, runImportPrecheck, ImportTrackingConflict, PrecheckNotApplicable } = await import("./importBuild.server");
  const options = { profile: "AUTO", uploadedBy: "tester@example.com", uploadsDir: join(dir, "uploads"), sprintMonth: "2026-12" };
  const stage = async (data: Buffer, fileName: string) => (await getBatchRows((await stageImportFiles([{ fileName, data }], options)).batchId))!;
  const accept = async (rows: { id: number; updatedAt: string }[]) => { for (const r of rows) await setRowStatus(r.id, { status: "ACCEPTED", expectedUpdatedAt: r.updatedAt }); };
  const checkoff = (item: { tracking: { version: number }; sourceUpdatedAt: string }, key: string): CheckoffAction =>
    CheckoffInput.parse({ action: "checkoff", version: item.tracking.version, key, status: "DONE", initials: "JT", sourceUpdatedAt: item.sourceUpdatedAt });
  const coupons = async (blocks: CouponBlock[]) => accept(await stage(await couponFile(blocks), "January Coupon Programming.xlsx"));
  const current = async (sku: string) => (await getImportBuildItems()).find((i) => i.sku === sku)!;
  const both = [country("enUS"), country("enCA")];

  try {
    await coupons([{ sku: 100, code: "ABCDEF", start: new Date(Date.UTC(2027, 0, 2)) }]);
    let item = await current("100");
    assert.deepEqual([item.precheck, item.precheckStale], [null, false], "nothing is checked until someone asks");

    // A pass is saved on the row, and survives a reload.
    item = (await runImportPrecheck(item.id, item.tracking.version, "tester@example.com", lookupWith(both)))!;
    assert.deepEqual([item.precheck?.status, item.precheck?.actorEmail, item.precheckStale, item.tracking.version], ["PASSED", "tester@example.com", false, 1]);
    assert.equal((await current("100")).precheck?.status, "PASSED");
    assert.equal((await prisma.importTracking.findUniqueOrThrow({ where: { id: item.id } })).precheckJson.includes('"PASSED"'), true);

    // Someone else changed the row since this person loaded it: refused, nothing saved.
    await assert.rejects(runImportPrecheck(item.id, 0, "tester@example.com", lookupWith(both)), ImportTrackingConflict);

    // A conflict (no pricing in Canada) shows as an issue, and the row cannot count as done even with every step initialled.
    item = (await runImportPrecheck(item.id, item.tracking.version, "tester@example.com", lookupWith([country("enUS"), country("enCA", { pricing: [] })])))!;
    assert.equal(item.precheck?.status, "CONFLICT");
    assert.equal(hasSkuConflict(item), true);
    for (const key of couponRequiredSteps(item)) item = (await recordImportCheckoff(item.id, checkoff(item, key), "tester@example.com"))!;
    assert.equal(isBuildComplete(item), false, "an API conflict means it is not done");
    item = (await runImportPrecheck(item.id, item.tracking.version, "tester@example.com", lookupWith(both)))!;
    assert.equal(isBuildComplete(item), true, "and it is done once the SKU is set up");

    // Changing the go-live date makes the saved result stale; running it again makes it current.
    await coupons([{ sku: 100, code: "ABCDEF", start: new Date(Date.UTC(2027, 0, 9)) }]);
    item = await current("100");
    assert.deepEqual([item.precheck?.status, item.precheckStale], ["PASSED", true], "the old answer is kept but marked out of date");
    item = (await runImportPrecheck(item.id, item.tracking.version, "tester@example.com", lookupWith(both)))!;
    assert.equal(item.precheckStale, false);
    // Changing only the coupon code does not.
    await coupons([{ sku: 100, code: "GHIJKL", start: new Date(Date.UTC(2027, 0, 9)) }]);
    assert.equal((await current("100")).precheckStale, false);

    // Nothing to check for a cancelled coupon or a request in markets the API does not cover.
    await coupons([{ sku: 200, code: "CANCEL", struck: true }]);
    const cancelled = await current("200");
    await assert.rejects(runImportPrecheck(cancelled.id, cancelled.tracking.version, "tester@example.com", lookupWith(both)), PrecheckNotApplicable);
    await accept(await stage(await euIncrementalDocx({ products: [{ sku: 300 }] }), "IT_EU_Promo_Request_Form_1226_vs1.docx"));
    const eu = await current("300");
    assert.equal(canPrecheck(eu), false);
    await assert.rejects(runImportPrecheck(eu.id, eu.tracking.version, "tester@example.com", lookupWith(both)), PrecheckNotApplicable);
    assert.equal(eu.precheck, null);
  } finally {
    await prisma.$disconnect();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    if (dir.startsWith(tmpdir() + sep)) await rm(dir, { recursive: true, force: true });
  }
});
