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
import { attentionItems } from "./attention";
import { cmsExpectationFingerprint, cmsMarkets, importCmsExpectation } from "./importCmsCheck.server";
import { cmsCheckCounts, cmsFindingReview, CmsReviewInput } from "./cmsCheck";
import type { CmsContent, CmsSnapshot } from "./cmsCheck";
import type { TranslationJob } from "./translation";

/** The row an import would store for a file, as the CMS check sees it. */
async function rowFor(data: Buffer, fileName: string) {
  const result = await parseImportFile(data, fileName, "");
  if (!result.ok) throw new Error(result.error);
  return { entityType: result.profile.entityType, parsedJson: JSON.stringify(result.entities[0].data) };
}

test("what the CMS is expected to hold for each kind of imported request, and what is left alone", async () => {
  // A coupon: hidden, a title per language, Pack Savings per market, and the code.
  const coupon = importCmsExpectation(await rowFor(await couponFile([{ sku: 100, code: "ABCDEF" }]), "January Coupon Programming.xlsx"))!;
  assert.deepEqual([coupon.kind, coupon.hidden, Object.keys(coupon.copy), coupon.copy.enCA.title], ["coupon", true, ["enUS", "esUS", "enCA", "frCA"], "Save $4.25 on Item 100"]);
  assert.deepEqual(coupon.savings, { "savings.enUS": { from: "enUS", amount: 3.25 }, "savings.enCA": { from: "enCA", amount: 4.25 } });
  assert.deepEqual([coupon.markets, coupon.couponCode], [["enUS", "enCA"], "ABCDEF"]);
  assert.deepEqual(cmsMarkets(coupon), ["enUS", "enCA"], "Spanish and French belong to the US and Canadian markets");
  // An Incremental has no savings step (the amount is part of its title) and no code.
  const incremental = importCmsExpectation(await rowFor(await incrementalFile([{ sku: "100" }]), "NA Dec 2026 INC Programming Request.xlsx"))!;
  assert.deepEqual([incremental.kind, incremental.hidden, incremental.savings, incremental.couponCode], ["incremental", true, {}, undefined]);
  // A full SKU: copy with descriptions, savings, and images. The long description is not checked (the CMS copy is only a backup).
  const sku = importCmsExpectation(await rowFor(await skuTableDocx({ markets: ["United States", "Canada"], rows: { sku: "700" } }), "700.docx"))!;
  assert.deepEqual([sku.kind, sku.images, Object.keys(sku.copy).sort(), sku.markets], ["sku", true, ["enCA", "enUS"], ["enUS", "enCA"]]);
  assert.ok(sku.copy.enUS.description !== undefined);
  assert.equal("longDescription" in sku, false);
  assert.deepEqual(sku.translated, ["esUS", "frCA"], "built in Spanish and French too, from the translation");
  const notTranslated = importCmsExpectation(await rowFor(await skuTableDocx({ markets: ["United States", "Canada"], rows: { sku: "700" } }), "700.docx"), { translation: false })!;
  assert.equal(notTranslated.translated, undefined, "unless the SKU's translation is marked Not required");
  assert.equal(coupon.translated, undefined, "a coupon's request already has all four languages");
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
  assert.equal(base, await f([{ sku: 100, code: "ABCDEF", max: 5, start: new Date(Date.UTC(2027, 0, 9)) }]), "dates and redemption limit are not read from the CMS");
  assert.notEqual(base, await f([{ sku: 100, code: "GHIJKL" }]), "the code is: it goes in Tips & Tricks");
  assert.notEqual(base, await f([{ sku: 100, code: "ABCDEF", titles: ["Save $3.25 on Other", "Ahorre", "Save $4.25 on Other", "Économisez"] }]));
  assert.notEqual(base, await f([{ sku: 100, code: "ABCDEF", savings: [5, 5, 6, "6 $"] }]));
});

test("the CMS check runs on an imported request, is saved on its row, goes stale when the request changes, and never blocks completion", async () => {
  const dir = await mkdtemp(join(tmpdir(), "import-cms-test-"));
  const previousUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = `file:${join(dir, "build.db").replace(/\\/g, "/")}`;
  process.env.PRISMA_DB_PROVIDER = "sqlite";
  // These checks never call the live Smartling connector: its lookup is off, and a test gives the jobs it wants.
  const previousConnector = process.env.SMARTLING_CONNECTOR_URL;
  process.env.SMARTLING_CONNECTOR_URL = "";
  await writeFile(join(dir, "build.db"), "");
  execFileSync(process.execPath, [resolve("node_modules/prisma/build/index.js"), "db", "push", "--schema", "prisma/schema.generated.prisma"], { env: process.env, stdio: "pipe" });
  const { default: prisma } = await import("../../../lib/prisma");
  const { stageImportFiles, getBatchRows } = await import("../import/stage.server");
  const { correctImportedProductName, ProductNameCorrectionInput, RowConflict, setRowStatus } = await import("../import/review.server");
  const { getImportBuildItems, runImportCmsCheck, recordImportCheckoff, recordImportCmsReview, saveImportTracking, ImportTrackingConflict, CmsCheckNotApplicable, CmsFindingChanged, CmsUnreachable } = await import("./importBuild.server");
  const { CheckoffInput } = await import("./buildSheet");
  const options = { profile: "AUTO", uploadedBy: "tester@example.com", uploadsDir: join(dir, "uploads"), sprintMonth: "2026-12" };
  const stage = async (data: Buffer, fileName: string) => (await getBatchRows((await stageImportFiles([{ fileName, data }], options)).batchId))!;
  const accept = async (rows: { id: number; updatedAt: string }[]) => { for (const r of rows) await setRowStatus(r.id, { status: "ACCEPTED", expectedUpdatedAt: r.updatedAt }); };
  const coupons = async (blocks: CouponBlock[]) => accept(await stage(await couponFile(blocks), "January Coupon Programming.xlsx"));
  const current = async (sku: string) => (await getImportBuildItems()).find((i) => i.sku === sku)!;

  // A CMS that holds exactly what the default coupon asks for (the titles, savings and code the test workbook gives SKU 100).
  const titles = { enUS: "Save $3.25 on Item 100", esUS: "Ahorre $3.25 en 100", enCA: "Save $4.25 on Item 100", frCA: "Économisez 4,25 $ sur 100" };
  const content = (over: Partial<CmsContent> = {}): CmsContent => ({
    names: titles, optionNames: titles, analytics: {}, short: {}, tips: { enUS: "ABCDEF", esUS: "ABCDEF", enCA: "ABCDEF", frCA: "ABCDEF" }, unitTitles: {},
    packSavings: { enUS: 3.25, esUS: 3.25, enCA: 4.25, frCA: 4.25 }, percentSavings: {},
    flags: { enUS: { hidden: true, force: false, isCoupon: false }, enCA: { hidden: true, force: false, isCoupon: false } }, stamps: {}, facets: {}, media: {}, ...over,
  });
  const built = (over: Partial<CmsContent> = {}): CmsSnapshot => ({ sku: "100", content: content(over), family: null, familyIds: [], errors: {} });
  const asked: { sku: string; markets: string[]; fresh?: boolean; family?: boolean }[] = [];
  const reading = (snapshot: CmsSnapshot) => async (sku: string, markets: string[], o: { fresh?: boolean; family?: boolean }) => { asked.push({ sku, markets, fresh: o.fresh, family: o.family }); return snapshot; };

  try {
    await coupons([{ sku: 100, code: "ABCDEF" }]);
    let item = await current("100");
    assert.deepEqual([item.cmsCheck, item.cmsCheckStale], [null, false], "nothing is checked until someone asks");

    // A match is saved on the row, and survives a reload. A hidden promo SKU needs no family.
    item = (await runImportCmsCheck(item.id, item.tracking.version, "tester@example.com", { read: reading(built()) }))!;
    assert.deepEqual([item.cmsCheck?.status, item.cmsCheck?.actorEmail, item.cmsCheckStale, item.tracking.version], ["MATCH", "tester@example.com", false, 1]);
    assert.deepEqual(asked[0], { sku: "100", markets: ["enUS", "enCA"], fresh: false, family: false });
    assert.equal((await current("100")).cmsCheck?.status, "MATCH");

    // The steps the CMS matches are ticked for the author, as "CMS".
    assert.deepEqual(Object.keys(item.checkoffs).sort(), ["copy.enCA", "copy.enUS", "copy.esUS", "copy.frCA", "couponCode", "hidden", "incrementalSku", "savings.enCA", "savings.enUS"]);
    assert.ok(Object.values(item.checkoffs).every((c) => c.auto && c.initials === "CMS" && c.status === "DONE"));
    // A person's tick replaces an automatic one.
    item = (await recordImportCheckoff(item.id, CheckoffInput.parse({ action: "checkoff", version: item.tracking.version, key: "copy.enUS", status: "DONE", initials: "JT", sourceUpdatedAt: item.sourceUpdatedAt }), "tester@example.com"))!;
    assert.deepEqual([item.checkoffs["copy.enUS"].initials, item.checkoffs["copy.enUS"].auto], ["JT", undefined]);
    assert.equal((await prisma.importTracking.findUniqueOrThrow({ where: { id: item.id } })).cmsCheckJson.includes('"MATCH"'), true);

    // Someone changed the row since this person loaded it: refused, and nothing is read.
    const before = asked.length;
    await assert.rejects(runImportCmsCheck(item.id, 0, "tester@example.com", { read: reading(built()) }), ImportTrackingConflict);
    assert.equal(asked.length, before);

    // A fresh read is passed through; differences are kept per step and the other steps are still checked.
    item = (await runImportCmsCheck(item.id, item.tracking.version, "tester@example.com", {
      fresh: true, read: reading(built({ packSavings: { enUS: 3.25, esUS: 3.25, enCA: 3.25, frCA: 3.25 }, flags: { enUS: { hidden: true, force: false, isCoupon: false }, enCA: { hidden: false, force: false, isCoupon: false } } })),
    }))!;
    assert.equal(asked.at(-1)!.fresh, true);
    assert.equal(item.cmsCheck?.status, "MISMATCH");
    assert.deepEqual([item.cmsCheck?.steps["savings.enCA"].outcome, item.cmsCheck?.steps.hidden.outcome, item.cmsCheck?.steps["copy.enUS"].outcome, item.cmsCheck?.steps.couponCode.outcome], ["mismatch", "mismatch", "match", "match"]);
    assert.equal(item.cmsCheck?.steps["savings.enUS"].outcome, "match");
    // The steps the CMS no longer backs lose their automatic tick; the person's tick and the steps that still match stay.
    assert.deepEqual(Object.keys(item.checkoffs).sort(), ["copy.enCA", "copy.enUS", "copy.esUS", "copy.frCA", "couponCode", "incrementalSku", "savings.enUS"]);
    assert.equal(item.checkoffs["copy.enUS"].initials, "JT");

    const reviewInput = (key: string, decision: "CONFIRMED" | "EXCEPTION" | "REOPEN", reason = "") => ({
      action: "cms-review" as const, version: item.tracking.version, evidence: item.cmsCheck!.steps[key].evidence!, key, decision, reason,
    });
    const savings = "savings.enCA";
    assert.equal(CmsReviewInput.safeParse(reviewInput(savings, "EXCEPTION")).success, false);
    item = (await recordImportCmsReview(item.id, CmsReviewInput.parse(reviewInput(savings, "EXCEPTION", "Approved Canadian promotion amount.")), "reviewer@example.com"))!;
    assert.equal(item.cmsCheck?.steps[savings].outcome, "mismatch");
    assert.equal(cmsCheckCounts(item).differ, 1);
    assert.equal(cmsFindingReview((await current("100")).cmsCheck, savings)?.actorEmail, "reviewer@example.com");
    assert.equal(item.checkoffs[savings], undefined);
    const mismatched = (amount: number) => reading(built({ packSavings: { enUS: 3.25, enCA: amount }, flags: { enCA: { hidden: false, force: false, isCoupon: false } } }));
    item = (await runImportCmsCheck(item.id, item.tracking.version, "tester@example.com", { read: mismatched(3.25) }))!;
    assert.equal(cmsFindingReview(item.cmsCheck, savings)?.decision, "EXCEPTION");
    const oldEvidence = reviewInput(savings, "CONFIRMED").evidence;
    item = (await runImportCmsCheck(item.id, item.tracking.version, "tester@example.com", { read: mismatched(3.5) }))!;
    assert.equal(cmsFindingReview(item.cmsCheck, savings), undefined);
    await assert.rejects(recordImportCmsReview(item.id, { ...reviewInput(savings, "CONFIRMED"), evidence: oldEvidence }, "reviewer@example.com"), CmsFindingChanged);
    item = (await recordImportCmsReview(item.id, CmsReviewInput.parse(reviewInput(savings, "CONFIRMED")), "reviewer@example.com"))!;
    assert.equal(cmsFindingReview(item.cmsCheck, savings)?.decision, "CONFIRMED");
    item = (await recordImportCmsReview(item.id, CmsReviewInput.parse(reviewInput(savings, "REOPEN")), "reviewer@example.com"))!;
    assert.equal(cmsFindingReview(item.cmsCheck, savings), undefined);

    // A CMS difference warns but never decides whether the row is done: that stays with the checklist and the SKU API.
    const { isBuildComplete } = await import("./types");
    assert.equal(isBuildComplete(item), false, "no steps are initialled yet, whatever the CMS says");

    // Changing a title makes the saved result stale; running it again makes it current. So does changing the code; the redemption limit does not.
    const renamed = ["Save $3.25 on Renamed", "Ahorre $3.25 en 100", "Save $4.25 on Item 100", "Économisez 4,25 $ sur 100"];
    await coupons([{ sku: 100, code: "ABCDEF", titles: renamed }]);
    item = await current("100");
    assert.deepEqual([item.cmsCheck?.status, item.cmsCheckStale], ["MISMATCH", true], "the old answer is kept but marked out of date");
    item = (await runImportCmsCheck(item.id, item.tracking.version, "tester@example.com", { read: reading(built()) }))!;
    assert.equal(item.cmsCheckStale, false);
    assert.equal(item.cmsCheck?.steps["copy.enUS"].outcome, "mismatch", "the CMS still has the old title");
    await coupons([{ sku: 100, code: "ABCDEF", max: 5, titles: renamed }]);
    assert.equal((await current("100")).cmsCheckStale, false, "the redemption limit is not read from the CMS");
    await coupons([{ sku: 100, code: "GHIJKL", titles: renamed }]);
    assert.equal((await current("100")).cmsCheckStale, true, "a new code has to be in Tips & Tricks");

    // A full SKU: the family the CMS has it in goes in the Family ID cell when it is empty, and a person's value is never replaced.
    await accept(await stage(await skuTableDocx({ markets: ["United States", "Canada"], rows: { sku: "700" } }), "700.docx"));
    let full = await current("700");
    assert.equal(full.build.familyId, "");
    const inFamily = (ids: number[]) => reading({ ...built(), sku: "700", familyIds: ids });
    const assigned = { id: 342, name: "Product Store Master-Brand", refiners: [{ id: 7078, name: "Coco & Lala" }] };
    const familyCategories = { enUS: { categories: [{ id: 415, name: "Hidden Event", isDefault: true, sortOrder: 28 }] }, enCA: { categories: [{ id: 415, name: "Hidden Event", isDefault: true, sortOrder: 63 }] } };
    const withFacets = { ...built({ facets: { enUS: [assigned], enCA: [] }, flags: { enUS: { hidden: true, force: false, isCoupon: false }, enCA: { hidden: false, force: false, isCoupon: false } } }), sku: "700", familyIds: [4460], familyCategories };
    full = (await runImportCmsCheck(full.id, full.tracking.version, "tester@example.com", { read: reading(withFacets) }))!;
    assert.equal(full.build.familyId, "4460");
    assert.deepEqual((await current("700")).cmsCheck?.skuFacets?.markets, { enUS: [assigned], enCA: [] });
    assert.deepEqual((await current("700")).cmsCheck?.familyCategories, familyCategories);
    assert.deepEqual((await current("700")).cmsCheck?.skuHidden, { enUS: true, enCA: false });
    assert.equal(full.cmsCheck?.steps.hidden, undefined, "the saved toggle is available even when Hidden is not a checklist comparison");
    assert.deepEqual([full.build.defaultCategory, full.build.categoryList], ["", ""], "CMS display data does not overwrite tracking fields");
    assert.equal(full.cmsCheck?.steps.facets, undefined, "saved assignments are visible even when the request specifies no facets");
    full = (await runImportCmsCheck(full.id, full.tracking.version, "tester@example.com", { read: inFamily([4461]) }))!;
    assert.deepEqual(full.cmsCheck?.skuFacets?.markets, { enUS: null, enCA: null }, "a later read with no assignment data replaces the previous snapshot");
    assert.equal(full.build.familyId, "4460", "a value already in the cell is not replaced");
    assert.ok(attentionItems(full).some((i) => /Family ID 4460 differs from the CMS.*4461/.test(i.text)));

    // A stamp override works even when the imported request omits the stamp.
    assert.equal(full.source.stamp, "");
    assert.equal(full.cmsCheck?.steps.stamp, undefined);
    full = (await recordImportCheckoff(full.id, CheckoffInput.parse({ action: "checkoff", version: full.tracking.version, key: "stamp", status: "DONE", initials: "JT", sourceUpdatedAt: full.sourceUpdatedAt }), "tester@example.com"))!;
    await saveImportTracking(full.id, full.tracking.version, { buildDetailsJson: JSON.stringify({ ...full.build, stampOverride: "NEW!" }) });
    full = await current("700");
    assert.deepEqual([full.source.stamp, full.build.stampOverride, full.cmsCheckStale, full.checkoffs.stamp], ["", "NEW!", true, undefined]);
    assert.equal(full.packet?.sections.flatMap((section) => section.rows).find((row) => row.step === "stamp")?.value, "NEW!");
    assert.match(full.contentBundle, /Stamps \(override\): NEW!/);
    const withStamps = (stamps: CmsContent["stamps"]) => reading({ ...built({ stamps }), sku: "700", familyIds: [4460] });
    full = (await runImportCmsCheck(full.id, full.tracking.version, "tester@example.com", { read: withStamps({ enUS: ["NEW!"] }) }))!;
    assert.equal(full.cmsCheck?.steps.stamp.outcome, "missing");
    assert.match(full.cmsCheck?.steps.stamp.message ?? "", /Canada/);
    full = (await runImportCmsCheck(full.id, full.tracking.version, "tester@example.com", { read: withStamps({ enUS: ["NEW"], enCA: ["NEW!"] }) }))!;
    assert.deepEqual([full.cmsCheck?.steps.stamp.outcome, full.checkoffs.stamp?.auto, full.cmsCheckStale], ["match", true, false]);
    await saveImportTracking(full.id, full.tracking.version, { buildDetailsJson: JSON.stringify({ ...full.build, stampOverride: "" }) });
    full = await current("700");
    assert.deepEqual([full.build.stampOverride, full.cmsCheckStale, full.checkoffs.stamp], ["", true, undefined]);
    full = (await runImportCmsCheck(full.id, full.tracking.version, "tester@example.com", { read: inFamily([4460]) }))!;
    assert.equal(full.cmsCheck?.steps.stamp, undefined);

    // The Smartling connector's jobs fill the Translation columns and move the status to Requested; an unreachable connector leaves what was stored.
    const job = (locale: string, state: TranslationJob["state"]): TranslationJob => ({
      requestId: `tr_${locale}`, locale, state, jobName: "20261207-SKU700-skutranslations-JT", jobUid: `uid-${locale}`, submittedAt: "2026-12-07T18:15:17.268Z", dueDate: "2026-12-11T00:00:00Z",
      completedStrings: 0, totalStrings: 3, fields: [], message: null, checkedAt: "2026-12-07T18:20:00.000Z",
    });
    full = (await runImportCmsCheck(full.id, full.tracking.version, "tester@example.com", { read: inFamily([4460]), jobs: async () => [job("es-US", "in_progress"), job("fr-CA", "in_progress")] }))!;
    assert.deepEqual([full.tracking.translationStatus, full.build.translationJob, full.build.translationSubmitted, full.build.translationDeadline], ["REQUESTED", "20261207-SKU700-skutranslations-JT", "2026-12-07", "2026-12-10"]);
    assert.deepEqual(full.translation?.map((j) => [j.locale, j.state]), [["es-US", "in_progress"], ["fr-CA", "in_progress"]]);
    full = (await runImportCmsCheck(full.id, full.tracking.version, "tester@example.com", { read: inFamily([4460]), jobs: async () => { throw new Error("connector down"); } }))!;
    assert.equal(full.translation?.length, 2, "what was stored stays");
    assert.equal(full.tracking.translationStatus, "REQUESTED");

    // The translation arrives: once the CMS holds the Spanish and French copy, the status moves to Received with today's date, and never back.
    assert.deepEqual([full.tracking.translationStatus, full.build.translationReceived], ["REQUESTED", ""], "requested, and not received while the translated copy is not in the CMS");
    const arrived = { ...built(), sku: "700", familyIds: [4460], content: content({ names: { ...titles, esUS: "Titulo", frCA: "Titre" }, optionNames: { ...titles, esUS: "Titulo", frCA: "Titre" }, short: { esUS: "Corto", frCA: "Court" } }) };
    full = (await runImportCmsCheck(full.id, full.tracking.version, "tester@example.com", { read: reading(arrived), jobs: async () => [job("es-US", "ready"), job("fr-CA", "ready")] }))!;
    assert.equal(full.tracking.translationStatus, "RECEIVED");
    assert.match(full.build.translationReceived, /^\d{4}-\d{2}-\d{2}$/);
    assert.deepEqual([full.checkoffs["copy.esUS"]?.auto, full.checkoffs["copy.frCA"]?.auto], [true, true], "the Spanish and French steps tick themselves");
    full = (await runImportCmsCheck(full.id, full.tracking.version, "tester@example.com", { read: inFamily([4460]) }))!;
    assert.equal(full.tracking.translationStatus, "RECEIVED", "a later check that no longer sees the translation does not take it back");

    // An accepted localized title correction reaches the dashboard without replacing the original upload.
    const [correctionRow] = await stage(await skuTableDocx({ markets: ["United States", "Canada"], rows: { sku: "701", name: ["Test Chews", "Test Chews Canada"] } }), "701.docx");
    await accept([correctionRow]);
    let corrected = await current("701");
    const original = await prisma.importRow.findUniqueOrThrow({ where: { id: correctionRow.id } });
    corrected = (await runImportCmsCheck(corrected.id, corrected.tracking.version, "tester@example.com", {
      read: reading({ ...built(), sku: "701" }),
    }))!;
    for (const key of ["copy.enUS", "copy.enCA"]) {
      corrected = (await recordImportCheckoff(corrected.id, CheckoffInput.parse({
        action: "checkoff", version: corrected.tracking.version, key, status: "DONE", initials: "JT", sourceUpdatedAt: corrected.sourceUpdatedAt,
      }), "tester@example.com"))!;
    }
    const edit = ProductNameCorrectionInput.parse({
      action: "correct-product-name", expectedUpdatedAt: corrected.sourceUpdatedAt, variantId: "enUS", productName: "Test™ Chews",
    });
    const result = (await correctImportedProductName(correctionRow.id, edit, "tester@example.com"))!;
    assert.deepEqual([result.row.label, result.row.status], ["Test™ Chews", "ACCEPTED"]);
    const stored = await prisma.importRow.findUniqueOrThrow({ where: { id: correctionRow.id } });
    assert.deepEqual([stored.fileHash, stored.storagePath, stored.version], [original.fileHash, original.storagePath, original.version]);
    assert.deepEqual(result.parsed.variants[0].productNameCorrection, { original: "Test Chews", updatedBy: "tester@example.com", updatedAt: result.row.updatedAt });
    await assert.rejects(correctImportedProductName(correctionRow.id, edit, "tester@example.com"), RowConflict);

    const refreshed = await current("701");
    assert.deepEqual([refreshed.name, refreshed.copy?.enCA.name, refreshed.cmsCheckStale], ["Test™ Chews", "Test Chews Canada", true]);
    assert.equal(refreshed.tracking.version, corrected.tracking.version + 1);
    assert.notEqual(refreshed.checkoffs["copy.enUS"].sourceUpdatedAt, refreshed.sourceUpdatedAt);
    assert.equal(refreshed.checkoffs["copy.enCA"].sourceUpdatedAt, refreshed.sourceUpdatedAt);
    assert.equal(importCmsExpectation(stored)?.copy.enUS.title, "Test™ Chews");

    // A read that fails outright (no VPN, a DNS failure) leaves the last result, with its pictures and ticks, as it was.
    const lastResult = await current("701");
    assert.ok(lastResult.cmsCheck);
    const offline = async () => ({ sku: "701", content: null, family: null, familyIds: [], errors: { content: "getaddrinfo ENOTFOUND cms.example" } }) as CmsSnapshot;
    await assert.rejects(runImportCmsCheck(lastResult.id, lastResult.tracking.version, "tester@example.com", { read: offline }), CmsUnreachable);
    const keptResult = await current("701");
    assert.deepEqual([keptResult.cmsCheck, keptResult.tracking.version], [lastResult.cmsCheck, lastResult.tracking.version]);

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
    if (previousConnector === undefined) delete process.env.SMARTLING_CONNECTOR_URL;
    else process.env.SMARTLING_CONNECTOR_URL = previousConnector;
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    if (dir.startsWith(tmpdir() + sep)) await rm(dir, { recursive: true, force: true });
  }
});
