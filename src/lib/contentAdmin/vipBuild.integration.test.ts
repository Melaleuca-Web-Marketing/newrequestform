import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { vipWorkbook, workbook, type VipOptions } from "../import/testWorkbook";
import { CheckoffInput, type CheckoffAction } from "./buildSheet";
import { isBuildComplete, stepProgress, vipRequiredSteps } from "./types";

test("an EU VIP special becomes a hidden-SKU build row with its own checklist, separate from a regular SKU, and a revision flags only what changed", async () => {
  const dir = await mkdtemp(join(tmpdir(), "vip-build-test-"));
  const previousUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = `file:${join(dir, "build.db").replace(/\\/g, "/")}`;
  process.env.PRISMA_DB_PROVIDER = "sqlite";
  await writeFile(join(dir, "build.db"), "");
  execFileSync(process.execPath, [resolve("node_modules/prisma/build/index.js"), "db", "push", "--schema", "prisma/schema.generated.prisma"], { env: process.env, stdio: "pipe" });
  const { default: prisma } = await import("../../../lib/prisma");
  const { stageImportFiles, getBatchRows } = await import("../import/stage.server");
  const { setRowStatus } = await import("../import/review.server");
  const { getImportBuildItems, recordImportCheckoff } = await import("./importBuild.server");
  const options = { profile: "AUTO", uploadedBy: "tester@example.com", uploadsDir: join(dir, "uploads"), sprintMonth: "2026-12" };
  const stage = async (wb: ReturnType<typeof vipWorkbook>, fileName: string) =>
    (await getBatchRows((await stageImportFiles([{ fileName, data: Buffer.from(await wb.xlsx.writeBuffer()) }], options)).batchId))!;
  const accept = async (rows: { id: number; updatedAt: string }[]) => { for (const r of rows) await setRowStatus(r.id, { status: "ACCEPTED", expectedUpdatedAt: r.updatedAt }); };
  const vip = (o: VipOptions = {}) => stage(vipWorkbook({ sku: "100", ...o }), "100_VIP Special Test Pack_Request Form_01_2027_EN_NL_DE_PL_LT.xlsx");
  const checkoff = (item: { tracking: { version: number }; sourceUpdatedAt: string }, key: string): CheckoffAction =>
    CheckoffInput.parse({ action: "checkoff", version: item.tracking.version, key, status: "DONE", initials: "JT", sourceUpdatedAt: item.sourceUpdatedAt });
  const current = async () => (await getImportBuildItems()).find((i) => i.kind === "vip")!;

  try {
    const rows = await vip();
    assert.deepEqual(rows.map((r) => [r.entityType, r.entityKey, r.version]), [["SKU_VIP_EU", "100", 1]]);
    assert.deepEqual(await getImportBuildItems(), [], "nothing on the sheet until accepted");
    await accept(rows);

    let item = await current();
    assert.deepEqual([item.kind, item.cancelled, item.origin, item.sku, item.sprintMonth], ["vip", false, "import", "100", "2026-12"]);
    assert.deepEqual(item.markets, ["enGB", "enIE", "nlNL", "deDE", "plPL", "ltLT"]);
    assert.equal(item.name, "VIP Special Test Pack - Save 25%");
    assert.deepEqual(item.titles?.nlNL, "VIP Special Test pakket - Bespaar 25%");
    assert.deepEqual(item.miniTitles?.deDE, "Test Paket - Sonderangebot");
    assert.deepEqual(item.source.savings, { enGB: "3.12", enIE: "3.84", plPL: "16.74" }, "one savings step per market");
    assert.equal(item.source.stamp, "VIP");
    assert.equal(item.imageNote, "US image of 2x 2468");
    assert.deepEqual(vipRequiredSteps(item), ["incrementalSku", "copy.enGB", "copy.enIE", "copy.nlNL", "copy.deDE", "copy.plPL", "copy.ltLT", "savings.enGB", "savings.enIE", "savings.plPL", "stamp", "productImage", "hidden", "liveSku"]);
    assert.match(item.contentBundle, /Hidden SKU: turn the CMS Hidden toggle on/);
    assert.match(item.contentBundle, /Mini title: Test Paket - Sonderangebot/);
    assert.match(item.contentBundle, /Savings EU: 3.84 EUR/);
    assert.deepEqual(stepProgress(item), { done: 0, total: 14 });

    // Initialling every step completes it.
    for (const key of vipRequiredSteps(item)) {
      assert.equal(isBuildComplete(item), false);
      item = (await recordImportCheckoff(item.id, checkoff(item, key), "tester@example.com"))!;
    }
    assert.equal(isBuildComplete(item), true);
    assert.deepEqual(stepProgress(item), { done: 14, total: 14 });

    // A revision that changes only the UK savings: that step, and nothing else, needs another look.
    await accept(await vip({ savings: "Preferred Customer EUR 3.84 GBP 3.50 PLN 16.74" }));
    item = await current();
    assert.equal(item.importInfo?.version, 2);
    const stale = () => vipRequiredSteps(item).filter((key) => item.checkoffs[key]?.sourceUpdatedAt !== item.sourceUpdatedAt);
    assert.deepEqual(stale(), ["savings.enGB"]);
    item = (await recordImportCheckoff(item.id, checkoff(item, "savings.enGB"), "tester@example.com"))!;
    assert.equal(isBuildComplete(item), true);

    // Changing only a mini title flags that language and not the live check; changing the name flags both.
    await accept(await vip({ savings: "Preferred Customer EUR 3.84 GBP 3.50 PLN 16.74", minis: ["Test Pack - Special offer", "Aangepaste mini titel", "Test Paket - Sonderangebot", "Test Zestaw - Oferta", "Test pakuotė - Pasiūlymas"] }));
    item = await current();
    assert.deepEqual(stale(), ["copy.nlNL"]);
    item = (await recordImportCheckoff(item.id, checkoff(item, "copy.nlNL"), "tester@example.com"))!;
    const renamed = ["VIP Special Test Pack - Save 25%", "VIP Special Test pakket - Bespaar 25%", "VIP Special Test Paket - Sparen Sie 25%", "VIP Special Test Zestaw - Zaoszczędź 25%", "VIP Special NEW - Sutaupykite 25%"];
    await accept(await vip({ savings: "Preferred Customer EUR 3.84 GBP 3.50 PLN 16.74", minis: ["Test Pack - Special offer", "Aangepaste mini titel", "Test Paket - Sonderangebot", "Test Zestaw - Oferta", "Test pakuotė - Pasiūlymas"], names: renamed }));
    item = await current();
    assert.deepEqual(stale(), ["copy.ltLT", "liveSku"]);

    // A regular EU SKU with the same number is a different request: it does not become a version of the VIP one.
    const regular = await stage(workbook({ sku: "100" }) as never, "100_Test Serum_Request Form.xlsx");
    assert.deepEqual(regular.map((r) => [r.entityType, r.version]), [["SKU", 1]]);
  } finally {
    await prisma.$disconnect();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    if (dir.startsWith(tmpdir() + sep)) await rm(dir, { recursive: true, force: true });
  }
});
