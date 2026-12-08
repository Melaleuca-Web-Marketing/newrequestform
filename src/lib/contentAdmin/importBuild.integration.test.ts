import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { skuTableDocx } from "../import/testDocx";
import type { CheckoffAction } from "./buildSheet";
import { requiredSteps } from "./types";

test("accepted imports become build rows whose checkoffs survive revisions and flag only the steps that changed", async () => {
  const dir = await mkdtemp(join(tmpdir(), "import-build-test-"));
  const previousUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = `file:${join(dir, "build.db").replace(/\\/g, "/")}`;
  process.env.PRISMA_DB_PROVIDER = "sqlite";
  await writeFile(join(dir, "build.db"), "");
  execFileSync(process.execPath, [resolve("node_modules/prisma/build/index.js"), "db", "push", "--schema", "prisma/schema.generated.prisma"], { env: process.env, stdio: "pipe" });
  const { default: prisma } = await import("../../../lib/prisma");
  const { stageImportFiles, getBatchRows } = await import("../import/stage.server");
  const { setRowStatus } = await import("../import/review.server");
  const { getImportBuildItems, recordImportCheckoff, saveImportTracking, ImportSourceChanged, ImportTrackingConflict } = await import("./importBuild.server");
  const options = { profile: "AUTO", uploadedBy: "tester@example.com", uploadsDir: join(dir, "uploads"), sprintMonth: "2027-02" };
  const stage = async (rows: Parameters<typeof skuTableDocx>[0]["rows"], fileName: string) => {
    const result = await stageImportFiles([{ fileName, data: await skuTableDocx({ markets: ["United States", "Canada"], rows }) }], options);
    return (await getBatchRows(result.batchId))![0];
  };
  const accept = async (row: { id: number; updatedAt: string }) => setRowStatus(row.id, { status: "ACCEPTED", expectedUpdatedAt: row.updatedAt });
  const checkoff = (item: { tracking: { version: number }; sourceUpdatedAt: string }, key: string): CheckoffAction =>
    ({ action: "checkoff", version: item.tracking.version, key, status: "DONE", initials: "JT", sourceUpdatedAt: item.sourceUpdatedAt }) as CheckoffAction;

  try {
    // Staged but not accepted: nothing on the build sheet yet.
    const v1 = await stage({ sku: "700", savings: "$5.00" }, "700_v1.docx");
    assert.deepEqual(await getImportBuildItems(), []);

    // Accepting creates the build row, with the request's languages, savings and the checks recorded at import.
    await accept(v1);
    let [item] = await getImportBuildItems();
    assert.deepEqual([item.origin, item.sku, item.key.startsWith("import:")], ["import", "700", true]);
    assert.deepEqual(item.markets, ["enUS", "enCA"]);
    assert.deepEqual(item.source.savings, { enUS: "5", enCA: "5" });
    assert.equal(item.sprintMonth, "2027-02");
    assert.equal(item.tracking.version, 0);
    assert.ok(item.validation && item.validation.errorCount === 0, "no errors on the clean sample");
    const trackingId = item.id;

    // Initials are recorded per step, with an optimistic-lock version and a source check.
    for (const key of ["copy.enUS", "savings.enUS", "longDescription"]) {
      item = (await recordImportCheckoff(trackingId, checkoff(item, key), "tester@example.com"))!;
    }
    assert.deepEqual(Object.keys(item.checkoffs).sort(), ["copy.enUS", "longDescription", "savings.enUS"]);
    assert.equal(item.tracking.version, 3);
    await assert.rejects(recordImportCheckoff(trackingId, { ...checkoff(item, "stamp"), version: 0 }, "t@example.com"), ImportTrackingConflict);
    await assert.rejects(recordImportCheckoff(trackingId, { ...checkoff(item, "stamp"), sourceUpdatedAt: "2020-01-01T00:00:00.000Z" }, "t@example.com"), ImportSourceChanged);

    // Progress notes and owner are saved on the same row.
    await saveImportTracking(trackingId, item.tracking.version, { owner: "Jeff", notes: "Waiting on images" });
    [item] = await getImportBuildItems();
    assert.deepEqual([item.tracking.owner, item.tracking.notes], ["Jeff", "Waiting on images"]);

    // A revised file that changes only the savings: accepting it keeps the tracking, and only the savings steps need a re-check.
    const v2 = await stage({ sku: "700", savings: "$9.00" }, "700_v2.docx");
    assert.equal(v2.version, 2);
    assert.deepEqual(v2.changes, ["savings.US", "savings.CA"]);
    [item] = await getImportBuildItems();
    assert.equal(item.importInfo?.version, 1, "the build row still reflects the accepted version");
    assert.deepEqual([item.importInfo?.pendingVersion, item.importInfo?.pendingChanges], [2, ["savings.US", "savings.CA"]], "the newer version is shown as pending review");
    await accept(v2);
    [item] = await getImportBuildItems();
    assert.equal(item.id, trackingId, "same tracking row across versions");
    assert.equal(item.importInfo?.version, 2);
    assert.equal(item.importInfo?.pendingVersion, null);
    const current = (key: string) => item.checkoffs[key].sourceUpdatedAt === item.sourceUpdatedAt;
    assert.equal(current("copy.enUS"), true, "the copy did not change");
    assert.equal(current("longDescription"), true, "the long description did not change");
    assert.equal(current("savings.enUS"), false, "the savings changed, so that step needs another look");
    assert.equal(item.checkoffs["savings.enUS"].initials, "JT", "the earlier initials are kept as history");
    assert.equal(item.tracking.owner, "Jeff");

    // Checking the stale step again makes it current.
    item = (await recordImportCheckoff(trackingId, checkoff(item, "savings.enUS"), "tester@example.com"))!;
    assert.equal(item.checkoffs["savings.enUS"].sourceUpdatedAt, item.sourceUpdatedAt);

    // A revision that changes the copy flags the copy and long-description steps but not the savings step.
    const v3 = await stage({ sku: "700", savings: "$9.00", name: "Soap Deluxe", long: [["Brand new long copy"], ["Brand new long copy"]] }, "700_v3.docx");
    await accept(v3);
    [item] = await getImportBuildItems();
    assert.equal(current("copy.enUS"), false);
    assert.equal(current("longDescription"), false);
    assert.equal(current("savings.enUS"), true);

    // Un-accepting the only accepted version removes the row from the sheet but keeps its tracking for later.
    await setRowStatus((await getBatchRows(v3.batchId))![0].id, { status: "STAGED", expectedUpdatedAt: (await getBatchRows(v3.batchId))![0].updatedAt });
    // The latest accepted version is now the earlier one, so the row remains, reflecting it.
    [item] = await getImportBuildItems();
    assert.equal(item.importInfo?.version, 2);
    assert.equal(await prisma.importTracking.count(), 1);

    const design = { ...item.build, descriptionMode: "US_PDP_CA_TLD", pdpDesignUrl: "https://xd.adobe.com/view/example/" };
    await saveImportTracking(trackingId, item.tracking.version, { buildDetailsJson: JSON.stringify(design) });
    [item] = await getImportBuildItems();
    assert.equal(item.build.pdpDesignUrl, design.pdpDesignUrl);
    for (const key of ["pdp.us", "tld.enCA", "tld.frCA"]) {
      assert.ok(requiredSteps(item).includes(key));
      item = (await recordImportCheckoff(trackingId, checkoff(item, key), "tester@example.com"))!;
    }
    await saveImportTracking(trackingId, item.tracking.version, { buildDetailsJson: JSON.stringify({ ...design, pdpDesignUrl: "https://xd.adobe.com/view/revised/" }) });
    [item] = await getImportBuildItems();
    assert.equal(item.checkoffs["pdp.us"], undefined);
    assert.equal(current("tld.enCA"), true);
    assert.equal(current("tld.frCA"), true);
  } finally {
    await prisma.$disconnect();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    if (dir.startsWith(tmpdir() + sep)) await rm(dir, { recursive: true, force: true });
  }
});
