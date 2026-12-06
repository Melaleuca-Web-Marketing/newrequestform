import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { parseImportFile } from "../import/parseFile";
import { couponFile, couponMxFile, type CouponBlock } from "../import/testCouponWorkbook";
import { incrementalFile } from "../import/testIncrementalWorkbook";
import { euIncrementalDocx, skuTableDocx } from "../import/testDocx";
import { cmsExpectationFingerprint, cmsMarkets, importCmsExpectation } from "./importCmsCheck.server";
import type { CmsProduct, CmsSnapshot } from "./cmsCheck";

/** The row an import would store for a file, as the CMS check sees it. */
async function rowFor(data: Buffer, fileName: string) {
  const result = await parseImportFile(data, fileName, "");
  if (!result.ok) throw new Error(result.error);
  return { entityType: result.profile.entityType, parsedJson: JSON.stringify(result.entities[0].data) };
}
const product = (over: Partial<CmsProduct> = {}): CmsProduct => ({ title: "", description: "", longDescription: "", isHidden: true, packSavings: null, percentSavings: null, stamps: [], facets: [], familyIds: [1], imageTypes: [], media: [], ...over });

test("what the CMS is expected to hold for each kind of imported request, and what is left alone", async () => {
  // A coupon: hidden, a title per language, Pack Savings per market.
  const coupon = importCmsExpectation(await rowFor(await couponFile([{ sku: 100, code: "ABCDEF" }]), "January Coupon Programming.xlsx"))!;
  assert.deepEqual([coupon.kind, coupon.hidden, Object.keys(coupon.copy), coupon.copy.enCA.title], ["coupon", true, ["enUS", "esUS", "enCA", "frCA"], "Save $4.25 on Item 100"]);
  assert.deepEqual(coupon.savings, { "savings.enUS": { from: "enUS", amount: 3.25 }, "savings.enCA": { from: "enCA", amount: 4.25 } });
  assert.deepEqual(cmsMarkets(coupon), ["enUS", "enCA"], "Spanish and French are read from the US and Canadian products");
  // An Incremental has no savings step: the amount is part of its title.
  const incremental = importCmsExpectation(await rowFor(await incrementalFile([{ sku: "100" }]), "NA Dec 2026 INC Programming Request.xlsx"))!;
  assert.deepEqual([incremental.kind, incremental.hidden, incremental.savings], ["incremental", true, {}]);
  // A full SKU: copy with descriptions, savings, and images.
  const sku = importCmsExpectation(await rowFor(await skuTableDocx({ markets: ["United States", "Canada"], rows: { sku: "700" } }), "700.docx"))!;
  assert.deepEqual([sku.kind, sku.images, Object.keys(sku.copy).sort()], ["sku", true, ["enCA", "enUS"]]);
  assert.ok(sku.copy.enUS.description !== undefined);
  // Mexico is its own market.
  const mx = importCmsExpectation(await rowFor(await couponMxFile([{ sku: 100, code: "ABC123" }]), "MX 01_2027 Coupon Request Form - DRAFT.xlsx"))!;
  assert.deepEqual([Object.keys(mx.copy), cmsMarkets(mx)], [["esMX"], ["esMX"]]);

  // Nothing to compare: cancelled, markets the service does not cover, no SKU number yet.
  assert.equal(importCmsExpectation(await rowFor(await couponFile([{ sku: 100, code: "ABCDEF", struck: true }]), "Coupons.xlsx")), null);
  assert.equal(importCmsExpectation(await rowFor(await euIncrementalDocx(), "IT_EU_Promo_Request_Form_1226_vs1.docx")), null);
  const noSku = await rowFor(await skuTableDocx({ markets: ["United States", "Canada"], rows: { sku: "700" } }), "700.docx");
  assert.equal(importCmsExpectation({ ...noSku, parsedJson: JSON.stringify({ ...JSON.parse(noSku.parsedJson), sku: "" }) }), null);

  // A saved result is out of date when the request changes what it expects, and not when it changes something the CMS is not checked for.
  const f = async (blocks: CouponBlock[]) => cmsExpectationFingerprint(importCmsExpectation(await rowFor(await couponFile(blocks), "Coupons.xlsx"))!);
  const base = await f([{ sku: 100, code: "ABCDEF" }]);
  assert.equal(base, await f([{ sku: 100, code: "GHIJKL", max: 5, start: new Date(Date.UTC(2027, 0, 9)) }]), "code, dates and redemption limit are not read from the CMS");
  assert.notEqual(base, await f([{ sku: 100, code: "ABCDEF", titles: ["Save $3.25 on Other", "Ahorre", "Save $4.25 on Other", "Économisez"] }]));
  assert.notEqual(base, await f([{ sku: 100, code: "ABCDEF", savings: [5, 5, 6, "6 $"] }]));
});

test("the CMS check runs on an imported request, is saved on its row, goes stale when the request changes, and never blocks completion", async () => {
  const dir = await mkdtemp(join(tmpdir(), "import-cms-test-"));
  const previousUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = `file:${join(dir, "build.db").replace(/\\/g, "/")}`;
  process.env.PRISMA_DB_PROVIDER = "sqlite";
  await writeFile(join(dir, "build.db"), "");
  execFileSync(process.execPath, [resolve("node_modules/prisma/build/index.js"), "db", "push", "--schema", "prisma/schema.generated.prisma"], { env: process.env, stdio: "pipe" });
  const { default: prisma } = await import("../../../lib/prisma");
  const { stageImportFiles, getBatchRows } = await import("../import/stage.server");
  const { setRowStatus } = await import("../import/review.server");
  const { getImportBuildItems, runImportCmsCheck, ImportTrackingConflict, CmsCheckNotApplicable } = await import("./importBuild.server");
  const options = { profile: "AUTO", uploadedBy: "tester@example.com", uploadsDir: join(dir, "uploads"), sprintMonth: "2026-12" };
  const stage = async (data: Buffer, fileName: string) => (await getBatchRows((await stageImportFiles([{ fileName, data }], options)).batchId))!;
  const accept = async (rows: { id: number; updatedAt: string }[]) => { for (const r of rows) await setRowStatus(r.id, { status: "ACCEPTED", expectedUpdatedAt: r.updatedAt }); };
  const coupons = async (blocks: CouponBlock[]) => accept(await stage(await couponFile(blocks), "January Coupon Programming.xlsx"));
  const current = async (sku: string) => (await getImportBuildItems()).find((i) => i.sku === sku)!;

  // A CMS that holds exactly what the default coupon asks for (the titles and savings the test workbook gives SKU 100).
  const built = (over: Partial<CmsSnapshot> = {}): CmsSnapshot => ({
    sku: "100",
    products: { enUS: product({ packSavings: 3.25 }), enCA: product({ packSavings: 4.25 }) },
    family: { cultures: {
      enUS: { title: "Save $3.25 on Item 100", description: "" }, esUS: { title: "Ahorre $3.25 en 100", description: "" },
      enCA: { title: "Save $4.25 on Item 100", description: "" }, frCA: { title: "Économisez 4,25 $ sur 100", description: "" },
    }, skuImages: {}, heroImage: false, images: [] },
    errors: {}, ...over,
  });
  const asked: { sku: string; markets: string[]; fresh?: boolean }[] = [];
  const reading = (snapshot: CmsSnapshot) => async (sku: string, markets: string[], o: { fresh?: boolean }) => { asked.push({ sku, markets, fresh: o.fresh }); return snapshot; };

  try {
    await coupons([{ sku: 100, code: "ABCDEF" }]);
    let item = await current("100");
    assert.deepEqual([item.cmsCheck, item.cmsCheckStale], [null, false], "nothing is checked until someone asks");

    // A match is saved on the row, and survives a reload.
    item = (await runImportCmsCheck(item.id, item.tracking.version, "tester@example.com", { read: reading(built()) }))!;
    assert.deepEqual([item.cmsCheck?.status, item.cmsCheck?.actorEmail, item.cmsCheckStale, item.tracking.version], ["MATCH", "tester@example.com", false, 1]);
    assert.deepEqual(asked[0], { sku: "100", markets: ["enUS", "enCA"], fresh: false });
    assert.equal((await current("100")).cmsCheck?.status, "MATCH");
    assert.equal((await prisma.importTracking.findUniqueOrThrow({ where: { id: item.id } })).cmsCheckJson.includes('"MATCH"'), true);

    // Someone changed the row since this person loaded it: refused, and nothing is read.
    const before = asked.length;
    await assert.rejects(runImportCmsCheck(item.id, 0, "tester@example.com", { read: reading(built()) }), ImportTrackingConflict);
    assert.equal(asked.length, before);

    // A fresh read is passed through; differences are kept per step and the other steps are still checked.
    const wrong = built();
    wrong.products.enCA = product({ packSavings: 3.25, isHidden: false });
    item = (await runImportCmsCheck(item.id, item.tracking.version, "tester@example.com", { fresh: true, read: reading(wrong) }))!;
    assert.equal(asked.at(-1)!.fresh, true);
    assert.equal(item.cmsCheck?.status, "MISMATCH");
    assert.deepEqual([item.cmsCheck?.steps["savings.enCA"].outcome, item.cmsCheck?.steps.hidden.outcome, item.cmsCheck?.steps["copy.enUS"].outcome], ["mismatch", "mismatch", "match"]);
    assert.equal(item.cmsCheck?.steps["savings.enUS"].outcome, "match");

    // A CMS difference warns but never decides whether the row is done: that stays with the checklist and the SKU API.
    const { isBuildComplete } = await import("./types");
    assert.equal(isBuildComplete(item), false, "no steps are initialled yet, whatever the CMS says");

    // Changing a title makes the saved result stale; running it again makes it current. Changing only the code does not.
    await coupons([{ sku: 100, code: "ABCDEF", titles: ["Save $3.25 on Renamed", "Ahorre $3.25 en 100", "Save $4.25 on Item 100", "Économisez 4,25 $ sur 100"] }]);
    item = await current("100");
    assert.deepEqual([item.cmsCheck?.status, item.cmsCheckStale], ["MISMATCH", true], "the old answer is kept but marked out of date");
    item = (await runImportCmsCheck(item.id, item.tracking.version, "tester@example.com", { read: reading(built()) }))!;
    assert.equal(item.cmsCheckStale, false);
    assert.equal(item.cmsCheck?.steps["copy.enUS"].outcome, "mismatch", "the CMS still has the old title");
    await coupons([{ sku: 100, code: "GHIJKL", titles: ["Save $3.25 on Renamed", "Ahorre $3.25 en 100", "Save $4.25 on Item 100", "Économisez 4,25 $ sur 100"] }]);
    assert.equal((await current("100")).cmsCheckStale, false);

    // Nothing to compare for a cancelled coupon or a request in markets the service does not cover.
    await coupons([{ sku: 200, code: "CANCEL", struck: true }]);
    const cancelled = await current("200");
    await assert.rejects(runImportCmsCheck(cancelled.id, cancelled.tracking.version, "tester@example.com", { read: reading(built()) }), CmsCheckNotApplicable);
    await accept(await stage(await euIncrementalDocx({ products: [{ sku: 300 }] }), "IT_EU_Promo_Request_Form_1226_vs1.docx"));
    const eu = await current("300");
    await assert.rejects(runImportCmsCheck(eu.id, eu.tracking.version, "tester@example.com", { read: reading(built()) }), CmsCheckNotApplicable);
    assert.equal(eu.cmsCheck, null);
  } finally {
    await prisma.$disconnect();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    if (dir.startsWith(tmpdir() + sep)) await rm(dir, { recursive: true, force: true });
  }
});
