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
    assert.deepEqual(bad.outcomes.map((o) => o.status), ["failed", "failed", "failed"]);
    assert.equal(await prisma.importRow.count(), before);

    await assert.rejects(stageImportFiles([], { ...options, profile: "NOPE" }), UnknownImportProfile);
  } finally {
    await prisma.$disconnect();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    if (dir.startsWith(tmpdir() + sep)) await rm(dir, { recursive: true, force: true });
  }
});
