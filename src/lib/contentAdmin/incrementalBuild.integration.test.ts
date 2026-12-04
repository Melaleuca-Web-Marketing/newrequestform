import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { incrementalFile, incrementalMxFile } from "../import/testIncrementalWorkbook";
import { euIncrementalDocx } from "../import/testDocx";
import { CheckoffInput, type CheckoffAction } from "./buildSheet";
import { incrementalRequiredSteps, isBuildComplete } from "./types";

test("accepted Incrementals become build rows with their own checklist, cancelled ones are kept, and a revised title flags only its step", async () => {
  const dir = await mkdtemp(join(tmpdir(), "incremental-build-test-"));
  const previousUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = `file:${join(dir, "build.db").replace(/\\/g, "/")}`;
  process.env.PRISMA_DB_PROVIDER = "sqlite";
  await writeFile(join(dir, "build.db"), "");
  execFileSync(process.execPath, [resolve("node_modules/prisma/build/index.js"), "db", "push", "--schema", "prisma/schema.generated.prisma"], { env: process.env, stdio: "pipe" });
  const { default: prisma } = await import("../../../lib/prisma");
  const { stageImportFiles, getBatchRows } = await import("../import/stage.server");
  const { setRowStatus } = await import("../import/review.server");
  const { getImportBuildItems, recordImportCheckoff } = await import("./importBuild.server");
  const options = { profile: "AUTO", uploadedBy: "tester@example.com", uploadsDir: join(dir, "uploads"), sprintMonth: "2026-11" };
  const fileName = "NA Dec 2026 INC Programming Request.xlsx";
  const stage = async (blocks: Parameters<typeof incrementalFile>[0]) => (await getBatchRows((await stageImportFiles([{ fileName, data: await incrementalFile(blocks) }], options)).batchId))!;
  const accept = async (rows: { id: number; updatedAt: string }[]) => { for (const r of rows) await setRowStatus(r.id, { status: "ACCEPTED", expectedUpdatedAt: r.updatedAt }); };
  const items = async () => Object.fromEntries((await getImportBuildItems()).map((i) => [i.sku, i]));
  const checkoff = (item: { tracking: { version: number }; sourceUpdatedAt: string }, key: string): CheckoffAction =>
    CheckoffInput.parse({ action: "checkoff", version: item.tracking.version, key, status: "DONE", initials: "JT", sourceUpdatedAt: item.sourceUpdatedAt });

  try {
    const rows = await stage([{ sku: "100" }, { sku: "200", struck: true }, { sku: "300", cultures: 2 }]);
    assert.deepEqual(await getImportBuildItems(), [], "nothing on the sheet until accepted");
    await accept(rows);

    let all = await items();
    assert.deepEqual(Object.keys(all).sort(), ["100", "200", "300"]);
    const [normal, cancelled, usOnly] = [all["100"], all["200"], all["300"]];
    assert.deepEqual([normal.kind, normal.cancelled, normal.origin], ["incremental", false, "import"]);
    assert.deepEqual(normal.markets, ["enUS", "esUS", "enCA", "frCA"]);
    assert.deepEqual(usOnly.markets, ["enUS", "esUS"], "a US-only incremental has no Canadian steps");
    assert.equal(cancelled.cancelled, true);
    assert.equal(normal.name, "Save $20.00 on Item 100!");
    assert.equal(normal.sprintMonth, "2026-11");
    assert.match(normal.contentBundle, /Canada French title: Économisez 25,00 \$ sur 100/);
    assert.match(normal.contentBundle, /Hidden toggle on/);
    assert.deepEqual(incrementalRequiredSteps(normal), ["incrementalSku", "copy.enUS", "copy.esUS", "copy.enCA", "copy.frCA", "hidden", "liveSku"]);

    // Initialling every step completes the build; a cancelled incremental never counts as complete.
    let item = normal;
    for (const key of incrementalRequiredSteps(normal)) {
      assert.equal(isBuildComplete(item), false);
      item = (await recordImportCheckoff(item.id, checkoff(item, key), "tester@example.com"))!;
    }
    assert.equal(isBuildComplete(item), true);
    const cancelledDone = (await recordImportCheckoff(cancelled.id, checkoff(cancelled, "hidden"), "tester@example.com"))!;
    assert.equal(isBuildComplete(cancelledDone), false);

    // A revision that changes only the Canadian French title: that title and the live check need another look.
    await accept(await stage([{ sku: "100", titles: ["Save $20.00 on Item 100!", "Ahorre $20.00 en 100", "Save $25.00 on Item 100!", "Économisez 25 $ sur l'article 100"] }]));
    item = (await items())["100"];
    assert.equal(item.importInfo?.version, 2);
    const current = (key: string) => item.checkoffs[key].sourceUpdatedAt === item.sourceUpdatedAt;
    assert.deepEqual(incrementalRequiredSteps(item).filter((key) => !current(key)), ["copy.frCA", "liveSku"]);
    assert.equal(isBuildComplete(item), false);
    item = (await recordImportCheckoff(item.id, checkoff(item, "copy.frCA"), "tester@example.com"))!;
    item = (await recordImportCheckoff(item.id, checkoff(item, "liveSku"), "tester@example.com"))!;
    assert.equal(isBuildComplete(item), true);

    // Reinstating a cancelled incremental (the strikethrough removed) makes it buildable again.
    await accept(await stage([{ sku: "200" }]));
    all = await items();
    assert.equal(all["200"].cancelled, false);
    assert.equal(all["200"].id, cancelled.id, "same tracking row");

    // Mexico: the same SKU number in the same sprint is a separate request with its own checklist, not a new version of the US/Canada one.
    const mxFile = await incrementalMxFile([{ sku: "100", english: "Buy one Renew, get one for $40!", spanish: "Compre una loción Renew y llévese otra por solo $40", savings: 130 }]);
    const mxRows = (await getBatchRows((await stageImportFiles([{ fileName: "MX Dec 2026 INC Programming Request.xlsx", data: mxFile }], options)).batchId))!;
    assert.deepEqual(mxRows.map((r) => [r.entityType, r.version]), [["INCREMENTAL_MX", 1]], "version 1 of its own entity, not version 3 of the US/Canada SKU");
    await accept(mxRows);
    const sameSku = (await getImportBuildItems()).filter((i) => i.sku === "100");
    assert.equal(sameSku.length, 2);
    let mx = sameSku.find((i) => i.markets.includes("esMX"))!;
    assert.deepEqual(sameSku.find((i) => !i.markets.includes("esMX"))!.markets, ["enUS", "esUS", "enCA", "frCA"], "the US/Canada row is untouched");
    assert.deepEqual([mx.kind, mx.markets, mx.name, mx.titles], ["incremental", ["esMX"], "Buy one Renew, get one for $40!", { esMX: "Compre una loción Renew y llévese otra por solo $40" }]);
    assert.match(mx.contentBundle, /MX Spanish title: Compre una loción/);
    assert.match(mx.contentBundle, /English source title \(not shown to customers\): Buy one Renew/);
    assert.deepEqual(incrementalRequiredSteps(mx), ["incrementalSku", "copy.esMX", "hidden", "liveSku"]);
    for (const key of incrementalRequiredSteps(mx)) {
      assert.equal(isBuildComplete(mx), false);
      mx = (await recordImportCheckoff(mx.id, checkoff(mx, key), "tester@example.com"))!;
    }
    assert.equal(isBuildComplete(mx), true);
    // Changing only the English source text is a tracked change but leaves the customer-facing step current.
    await accept(await getBatchRows((await stageImportFiles([{ fileName: "MX Dec 2026 INC Programming Request.xlsx", data: await incrementalMxFile([{ sku: "100", english: "Buy one Renew lotion, get one for $40!", spanish: "Compre una loción Renew y llévese otra por solo $40", savings: 130 }]) }], options)).batchId).then((r) => r!));
    mx = (await getImportBuildItems()).find((i) => i.sku === "100" && i.markets.includes("esMX"))!;
    assert.equal(mx.importInfo?.version, 2);
    assert.equal(isBuildComplete(mx), true, "the Spanish title the customer sees did not change");

    // Europe: a third request with the same SKU number, from a Word form, with a title in each of six languages.
    const euStage = async (options: Parameters<typeof euIncrementalDocx>[0]) => (await getBatchRows((await stageImportFiles([{ fileName: "IT_EU_Promo_Request_Form_1226_vs1.docx", data: await euIncrementalDocx(options) }], options2)).batchId))!;
    const options2 = { ...options, sprintMonth: "2026-11" };
    const euRows = await euStage({ specialRequests: ["Please use the mini title rather than the product title."], products: [{ sku: 100 }, { sku: 200, struck: true }] });
    assert.deepEqual(euRows.map((r) => [r.entityType, r.entityKey, r.version]), [["INCREMENTAL_EU", "100", 1], ["INCREMENTAL_EU", "200", 1]]);
    await accept(euRows);
    const all3 = await getImportBuildItems();
    assert.equal(all3.filter((i) => i.sku === "100").length, 3, "US/Canada, Mexico and Europe each keep their own row");
    let eu = all3.find((i) => i.sku === "100" && i.markets.includes("enGB"))!;
    assert.deepEqual(eu.markets, ["enGB", "enIE", "nlNL", "deDE", "ltLT", "plPL"]);
    assert.equal(eu.name, "Buy 1 Item 100 and save £4.00!");
    assert.deepEqual(incrementalRequiredSteps(eu), ["incrementalSku", "copy.enGB", "copy.enIE", "copy.nlNL", "copy.deDE", "copy.ltLT", "copy.plPL", "hidden", "liveSku"]);
    assert.match(eu.contentBundle, /UK English title: Buy 1 Item 100 and save £4.00!/);
    assert.match(eu.contentBundle, /Promotion: EU December 2026 \(2026-12-01 to 2026-12-31\)/);
    assert.match(eu.contentBundle, /Please use the mini title rather than the product title\./);
    assert.equal(all3.find((i) => i.sku === "200" && i.markets.includes("enGB"))!.cancelled, true);
    for (const key of incrementalRequiredSteps(eu)) eu = (await recordImportCheckoff(eu.id, checkoff(eu, key), "tester@example.com"))!;
    assert.equal(isBuildComplete(eu), true);

    // Only the Dutch title changes: that language and the live check need another look, nothing else does.
    await accept(await euStage({ products: [{ sku: 100, nl: { title: "Koop 1 Item 100 en bespaar € 5,00 vandaag!" } }, { sku: 200, struck: true }] }));
    eu = (await getImportBuildItems()).find((i) => i.sku === "100" && i.markets.includes("enGB"))!;
    assert.equal(eu.importInfo?.version, 2);
    assert.deepEqual(incrementalRequiredSteps(eu).filter((key) => eu.checkoffs[key]?.sourceUpdatedAt !== eu.sourceUpdatedAt), ["copy.nlNL", "liveSku"]);
  } finally {
    await prisma.$disconnect();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    if (dir.startsWith(tmpdir() + sep)) await rm(dir, { recursive: true, force: true });
  }
});
