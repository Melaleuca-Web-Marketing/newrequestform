import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { workbook } from "./testWorkbook";

async function xlsx(opts: Parameters<typeof workbook>[0] = {}) {
  return Buffer.from(await workbook(opts).xlsx.writeBuffer());
}

test("staging versions repeat requests per sprint, skips identical re-uploads, and reports failures", async () => {
  const dir = await mkdtemp(join(tmpdir(), "import-staging-test-"));
  const previousUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = `file:${join(dir, "staging.db").replace(/\\/g, "/")}`;
  process.env.PRISMA_DB_PROVIDER = "sqlite";
  await writeFile(join(dir, "staging.db"), "");
  execFileSync(process.execPath, [resolve("node_modules/prisma/build/index.js"), "db", "push", "--schema", "prisma/schema.generated.prisma"], { env: process.env, stdio: "pipe" });
  const { default: prisma } = await import("../../../lib/prisma");
  const { stageImportFiles, getBatchRows, UnknownImportProfile } = await import("./stage.server");
  const uploadsDir = join(dir, "uploads");
  const options = { profile: "EU_SKU_FORM", uploadedBy: "tester@example.com", uploadsDir };
  try {
    const first = await xlsx({ sku: "111", launch: "Launch: November 23, 2026" });
    const one = await stageImportFiles([{ fileName: "111_Serum_EN_NL.xlsx", folder: "EU", data: first }], options);
    assert.deepEqual(one.outcomes.map((o) => o.status), ["staged"]);
    const staged = one.outcomes[0];
    assert.ok(staged.status === "staged");
    assert.equal(staged.version, 1);
    assert.equal(staged.sprintMonth, "2026-10", "sprint is the month before go-live unless one is chosen");
    assert.equal((await readdir(uploadsDir)).length, 1, "the original upload is kept");

    // Same bytes again: nothing new is staged.
    const again = await stageImportFiles([{ fileName: "111_Serum_EN_NL.xlsx", folder: "EU", data: first }], options);
    assert.equal(again.outcomes[0].status, "unchanged");
    assert.equal(await prisma.importRow.count(), 1);
    assert.equal((await readdir(uploadsDir)).length, 1, "originals are content-addressed");

    // A changed file for the same SKU and sprint becomes version 2 with a change list.
    const edited = await xlsx({ sku: "111", launch: "Launch: December 1, 2026", productName: "Test Serum Renamed" });
    const two = await stageImportFiles([{ fileName: "111_Serum_EN_NL_v2.xlsx", folder: "EU", data: edited }], options);
    const v2 = two.outcomes[0];
    assert.ok(v2.status === "staged");
    assert.equal(v2.sprintMonth, "2026-11", "a new launch date lands in a different sprint, so it starts at version 1");
    assert.equal(v2.version, 1);

    const sameSprint = await xlsx({ sku: "111", launch: "Launch: November 23, 2026", productName: "Test Serum Renamed" });
    const three = await stageImportFiles([{ fileName: "111_Serum_EN_NL_v3.xlsx", folder: "All Markets", data: sameSprint }], options);
    const v3 = three.outcomes[0];
    assert.ok(v3.status === "staged");
    assert.equal(v3.version, 2);
    assert.ok(v3.changes.includes("productName"), `changes were ${v3.changes.join(", ")}`);

    const firstBatch = await getBatchRows(one.batchId);
    assert.equal(firstBatch![0].current, false, "version 1 is superseded by version 2");
    const thirdBatch = await getBatchRows(three.batchId);
    assert.equal(thirdBatch![0].current, true);

    // The same SKU twice in one upload: the file saved later is the higher version.
    const older = await xlsx({ sku: "222", productName: "Older" });
    const newer = await xlsx({ sku: "222", productName: "Newer" });
    const pair = await stageImportFiles(
      [
        { fileName: "222_new.xlsx", data: newer, modifiedAt: new Date("2026-11-10T10:00:00Z") },
        { fileName: "222_old.xlsx", data: older, modifiedAt: new Date("2026-11-01T10:00:00Z") },
      ],
      { ...options, sprintMonth: "2027-01" }
    );
    const byFile = Object.fromEntries(pair.outcomes.map((o) => [o.fileName, o]));
    assert.ok(byFile["222_old.xlsx"].status === "staged" && byFile["222_old.xlsx"].version === 1);
    assert.ok(byFile["222_new.xlsx"].status === "staged" && byFile["222_new.xlsx"].version === 2);
    assert.equal(byFile["222_old.xlsx"].status === "staged" && byFile["222_old.xlsx"].sprintMonth, "2027-01");

    // A stale launch date on one copy must not move it to another sprint and hide the duplicate.
    const current = await xlsx({ sku: "333", productName: "Same", launch: "Launch: November 23, 2026" });
    const stale = await xlsx({ sku: "333", productName: "Same", launch: "Launch: April 1, 2026" });
    const other = await xlsx({ sku: "444", launch: "Launch: November 23, 2026" });
    const mixed = await stageImportFiles(
      [
        { fileName: "333_all.xlsx", folder: "All Markets", data: stale, modifiedAt: new Date("2026-11-01T10:00:00Z") },
        { fileName: "333_uk.xlsx", folder: "UK", data: current, modifiedAt: new Date("2026-11-05T10:00:00Z") },
        { fileName: "444.xlsx", folder: "UK", data: other },
      ],
      options
    );
    const rowsFor333 = mixed.outcomes.filter((o) => o.status === "staged" && o.entityKey === "333");
    assert.deepEqual(rowsFor333.map((o) => o.status === "staged" && [o.sprintMonth, o.version]), [["2026-10", 1], ["2026-10", 2]]);
    const changed = rowsFor333[1].status === "staged" && rowsFor333[1].changes;
    assert.ok(changed && changed.includes("launchDate"), "the stale launch date shows up as a change");

    // Failures are reported per file and stage nothing.
    const before = await prisma.importRow.count();
    const bad = await stageImportFiles(
      [
        { fileName: "notes.txt", data: Buffer.from("hello") },
        { fileName: "broken.xlsx", data: Buffer.from("not a workbook") },
        { fileName: "nosku.xlsx", data: await xlsx({ sku: "" }) },
      ],
      options
    );
    // Unreadable files fail; a request with no SKU number yet is staged under a provisional key and flagged.
    assert.deepEqual(bad.outcomes.map((o) => o.status), ["failed", "failed", "staged"]);
    assert.equal(await prisma.importRow.count(), before + 1);
    const noSku = bad.outcomes[2];
    assert.ok(noSku.status === "staged" && noSku.entityKey.startsWith("NEW-"), "tracked by a provisional key made from the product name");
    assert.ok(noSku.status === "staged" && noSku.issues.some((i) => i.severity === "error" && i.field === "sku"), "the missing SKU number is an error");

    await assert.rejects(stageImportFiles([], { ...options, profile: "NOPE" }), UnknownImportProfile);

    // Mixed formats in one upload: each file is detected and read by its own parser; non-requests are refused.
    const { skuTableDocx, paragraphsDocx } = await import("./testDocx");
    const mixedFormats = await stageImportFiles(
      [
        { fileName: "555.docx", data: await skuTableDocx({ markets: ["United States", "Canada"], rows: { sku: "555" } }) },
        { fileName: "556_EN_NL.xlsx", data: await xlsx({ sku: "556" }) },
        { fileName: "notes.docx", data: await paragraphsDocx(["Meeting notes", "Action items"]) },
      ],
      { ...options, profile: "AUTO", sprintMonth: "2027-02" }
    );
    assert.deepEqual(mixedFormats.outcomes.map((o) => o.status), ["staged", "staged", "failed"]);
    const formatRows = (await getBatchRows(mixedFormats.batchId))!;
    assert.deepEqual(formatRows.map((r) => [r.entityKey, r.markets]).sort(), [["555", ["US", "CA"]], ["556", ["EU", "PL"]]]);
    const failedNotes = mixedFormats.outcomes[2];
    assert.ok(failedNotes.status === "failed" && /known request template/.test(failedNotes.error));

    // An AI-extracted JSON file stages beside real documents, and a broken one is refused with a precise reason.
    const aiFile = JSON.stringify({ schema: "sku-request/1", sourceDocument: "odd.docx", requests: [{ sku: "558", onSaleDate: "11/1/2026", copy: [{ cultures: ["enUS"], productName: "Odd Soap", shortDescription: "s", longDescriptionHtml: "<p>l</p>" }] }] });
    const withAi = await stageImportFiles(
      [
        { fileName: "odd.json", data: Buffer.from("```json\n" + aiFile + "\n```") },
        { fileName: "broken.json", data: Buffer.from('{"schema": "sku-request/1", "requests": [{"sku": "1"') },
      ],
      { ...options, profile: "AUTO", sprintMonth: "2027-02" }
    );
    assert.deepEqual(withAi.outcomes.map((o) => o.status), ["staged", "failed"]);
    const aiRow = (await getBatchRows(withAi.batchId))![0];
    assert.deepEqual([aiRow.entityKey, aiRow.markets], ["558", ["US"]]);
    assert.ok(aiRow.issues.some((i) => i.field === "ai" && /Extracted by an AI assistant/.test(i.message)));
    const brokenAi = withAi.outcomes[1];
    assert.ok(brokenAi.status === "failed" && /cut off/.test(brokenAi.error));

    // The same SKU arriving in two different formats is caught like any other duplicate.
    const crossFormat = await stageImportFiles(
      [
        { fileName: "557.docx", data: await skuTableDocx({ markets: ["Mexico"], rows: { sku: "557" } }), modifiedAt: new Date("2026-11-01T10:00:00Z") },
        { fileName: "557_EN_NL.xlsx", data: await xlsx({ sku: "557" }), modifiedAt: new Date("2026-11-02T10:00:00Z") },
      ],
      { ...options, profile: "AUTO", sprintMonth: "2027-02" }
    );
    const [wordOutcome, excelOutcome] = crossFormat.outcomes;
    assert.ok(wordOutcome.status === "staged" && excelOutcome.status === "staged");
    assert.ok(wordOutcome.status === "staged" && wordOutcome.issues.some((i) => /SKU 557 is also requested/.test(i.message)));
    assert.ok(excelOutcome.status === "staged" && excelOutcome.version === 2 && excelOutcome.changes.includes("added market EU"));

    // Review: a superseded version cannot be accepted, errors need an explicit acknowledgement, stale edits conflict.
    const { setRowStatus, acceptCleanRows, RowBlocked, RowConflict } = await import("./review.server");
    const oldRow = firstBatch![0];
    await assert.rejects(setRowStatus(oldRow.id, { status: "ACCEPTED", expectedUpdatedAt: oldRow.updatedAt }), RowBlocked);
    const rejectedOld = await setRowStatus(oldRow.id, { status: "REJECTED", expectedUpdatedAt: oldRow.updatedAt });
    assert.equal(rejectedOld?.status, "REJECTED", "an older version can still be rejected");

    const currentRow = (await getBatchRows(three.batchId))![0];
    assert.equal(currentRow.previousStatus, "REJECTED", "the screen can tell what the previous version was");
    await assert.rejects(setRowStatus(currentRow.id, { status: "ACCEPTED", expectedUpdatedAt: "2020-01-01T00:00:00.000Z" }), RowConflict);
    if (currentRow.errorCount > 0) {
      await assert.rejects(setRowStatus(currentRow.id, { status: "ACCEPTED", expectedUpdatedAt: currentRow.updatedAt }), RowBlocked);
    }
    const accepted = await setRowStatus(currentRow.id, { status: "ACCEPTED", expectedUpdatedAt: currentRow.updatedAt, acknowledgeErrors: true });
    assert.equal(accepted?.status, "ACCEPTED");
    await assert.rejects(setRowStatus(currentRow.id, { status: "REJECTED", expectedUpdatedAt: currentRow.updatedAt }), RowConflict, "the old timestamp is now stale");
    assert.equal(await setRowStatus(999999, { status: "REJECTED", expectedUpdatedAt: currentRow.updatedAt }), null);

    // Bulk accept takes only current, error-free, still-staged rows.
    const mixedRows = (await getBatchRows(mixed.batchId))!;
    const expected = mixedRows.filter((r) => r.status === "STAGED" && r.errorCount === 0 && r.current).length;
    const bulk = await acceptCleanRows(mixed.batchId);
    assert.equal(bulk.accepted, expected);
    assert.equal(bulk.skippedSuperseded, mixedRows.filter((r) => r.status === "STAGED" && r.errorCount === 0 && !r.current).length);
    const after = (await getBatchRows(mixed.batchId))!;
    assert.ok(after.filter((r) => !r.current).every((r) => r.status === "STAGED"), "superseded rows are left alone");
    assert.equal((await acceptCleanRows(mixed.batchId)).accepted, 0, "running it again changes nothing");

    // A new version of an accepted request is never swept up by the bulk action.
    const revised = await xlsx({ sku: "111", launch: "Launch: November 23, 2026", productName: "Third revision" });
    const resubmitted = await stageImportFiles([{ fileName: "111_v4.xlsx", folder: "All Markets", data: revised }], options);
    const v4 = resubmitted.outcomes[0];
    assert.ok(v4.status === "staged" && v4.version === 3);
    const v4Row = (await getBatchRows(resubmitted.batchId))![0];
    assert.equal(v4Row.previousStatus, "ACCEPTED");
    assert.equal(v4Row.errorCount, 0, "the sample form has no errors, so only the changed-after-accepted rule can exclude it");
    assert.deepEqual(await acceptCleanRows(resubmitted.batchId), { accepted: 0, skippedSuperseded: 0, skippedChanged: 1 });
  } finally {
    await prisma.$disconnect();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    if (dir.startsWith(tmpdir() + sep)) await rm(dir, { recursive: true, force: true });
  }
});
