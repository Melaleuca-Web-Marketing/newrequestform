import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { couponFile, type CouponBlock } from "../import/testCouponWorkbook";
import { incrementalFile } from "../import/testIncrementalWorkbook";
import { CheckoffInput, type CheckoffAction } from "./buildSheet";
import { couponRequiredSteps, isBuildComplete, stepProgress } from "./types";

test("a US/CA Coupon becomes a hidden-SKU build row with a coupon-code step, and each revision flags only the steps whose data changed", async () => {
  const dir = await mkdtemp(join(tmpdir(), "coupon-build-test-"));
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
  const stage = async (data: Buffer, fileName: string) => (await getBatchRows((await stageImportFiles([{ fileName, data }], options)).batchId))!;
  const coupons = async (blocks: CouponBlock[]) => stage(await couponFile(blocks), "December Coupon Programming Request.xlsx");
  const accept = async (rows: { id: number; updatedAt: string }[]) => { for (const r of rows) await setRowStatus(r.id, { status: "ACCEPTED", expectedUpdatedAt: r.updatedAt }); };
  const checkoff = (item: { tracking: { version: number }; sourceUpdatedAt: string }, key: string): CheckoffAction =>
    CheckoffInput.parse({ action: "checkoff", version: item.tracking.version, key, status: "DONE", initials: "JT", sourceUpdatedAt: item.sourceUpdatedAt });
  const items = async () => (await getImportBuildItems()).filter((i) => i.kind === "coupon");
  const current = async (sku: string) => (await items()).find((i) => i.sku === sku)!;
  const base: CouponBlock = { sku: 100, code: "MEBLQD" };

  try {
    const rows = await stage(await couponFile([base, { sku: 200, code: "CELLSW", struck: true }]), "December Coupon Programming Request.xlsx");
    assert.deepEqual(rows.map((r) => [r.entityType, r.entityKey, r.version]), [["COUPON_US_CA", "100", 1], ["COUPON_US_CA", "200", 1]]);
    assert.deepEqual(await getImportBuildItems(), [], "nothing on the sheet until accepted");
    await accept(rows);

    let item = await current("100");
    assert.deepEqual([item.kind, item.origin, item.cancelled, item.sprintMonth, item.goLiveDate], ["coupon", "import", false, "2026-11", "2026-12-01"]);
    assert.deepEqual(item.markets, ["enUS", "esUS", "enCA", "frCA"]);
    assert.deepEqual(item.coupon, { code: "MEBLQD", startDate: "2026-12-01", endDate: "2026-12-31", maxRedemptions: 2 });
    assert.deepEqual(item.source.savings, { enUS: "3.25", enCA: "4.25" }, "one Pack Savings step per market");
    assert.equal(item.name, "Save $3.25 on Item 100");
    assert.deepEqual(couponRequiredSteps(item), ["incrementalSku", "copy.enUS", "copy.esUS", "copy.enCA", "copy.frCA", "savings.enUS", "savings.enCA", "couponCode", "hidden", "liveSku"]);
    assert.match(item.contentBundle, /Coupon code \(CMS "Tips & Tricks" field\): MEBLQD/);
    assert.match(item.contentBundle, /Pack Savings CA: \$4.25/);
    assert.deepEqual(stepProgress(item), { done: 0, total: 10 });
    assert.equal((await current("200")).cancelled, true, "a cancelled coupon stays visible");

    for (const key of couponRequiredSteps(item)) {
      assert.equal(isBuildComplete(item), false);
      item = (await recordImportCheckoff(item.id, checkoff(item, key), "tester@example.com"))!;
    }
    assert.equal(isBuildComplete(item), true);
    const cancelled = await current("200");
    assert.equal(isBuildComplete((await recordImportCheckoff(cancelled.id, checkoff(cancelled, "hidden"), "tester@example.com"))!), false);

    const stale = () => couponRequiredSteps(item).filter((key) => item.checkoffs[key]?.sourceUpdatedAt !== item.sourceUpdatedAt);
    const revise = async (changes: Partial<CouponBlock>) => {
      await accept(await coupons([{ ...base, ...changes }, { sku: 200, code: "CELLSW", struck: true }]));
      item = await current("100");
      return stale();
    };
    const fix = async (...keys: string[]) => { for (const key of keys) item = (await recordImportCheckoff(item.id, checkoff(item, key), "tester@example.com"))!; };

    // Only the Canadian Pack Savings changes.
    assert.deepEqual(await revise({ savings: [3.25, 3.25, 4.5, "4,50 $"] }), ["savings.enCA"]);
    await fix("savings.enCA");
    // Only the coupon code changes: the code step and the live check.
    assert.deepEqual(await revise({ savings: [3.25, 3.25, 4.5, "4,50 $"], code: "MEBLQE" }), ["couponCode", "liveSku"]);
    await fix("couponCode", "liveSku");
    // Only the end date changes: the content team does not track dates, so nothing needs another look (the change is still recorded).
    assert.deepEqual(await revise({ savings: [3.25, 3.25, 4.5, "4,50 $"], code: "MEBLQE", end: new Date(Date.UTC(2027, 0, 5)) }), []);
    assert.equal(item.coupon?.endDate, "2027-01-05");
    assert.equal(item.importInfo?.version, 4);
    // A changed Canadian French title flags that language and the live check.
    assert.deepEqual(await revise({ savings: [3.25, 3.25, 4.5, "4,50 $"], code: "MEBLQE", end: new Date(Date.UTC(2027, 0, 5)), titles: ["Save $3.25 on Item 100", "Ahorre $3.25 en 100", "Save $4.25 on Item 100", "Économisez 4,50 $ sur l'article 100"] }), ["copy.frCA", "liveSku"]);

    // The same SKU number in the US/Canada Incrementals file in the same sprint is a different request.
    const inc = await stage(await incrementalFile([{ sku: "100" }]), "NA Dec 2026 INC Programming Request.xlsx");
    assert.deepEqual(inc.map((r) => [r.entityType, r.version]), [["INCREMENTAL", 1]]);
  } finally {
    await prisma.$disconnect();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    if (dir.startsWith(tmpdir() + sep)) await rm(dir, { recursive: true, force: true });
  }
});
