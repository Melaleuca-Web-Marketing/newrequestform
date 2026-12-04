import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { couponFile } from "./testCouponWorkbook";

test("the original of an import row can be downloaded safely, and a link to where it is filed is shared by the file's requests without disturbing any row", async () => {
  const dir = await mkdtemp(join(tmpdir(), "originals-test-"));
  const previousUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = `file:${join(dir, "build.db").replace(/\\/g, "/")}`;
  process.env.PRISMA_DB_PROVIDER = "sqlite";
  await writeFile(join(dir, "build.db"), "");
  execFileSync(process.execPath, [resolve("node_modules/prisma/build/index.js"), "db", "push", "--schema", "prisma/schema.generated.prisma"], { env: process.env, stdio: "pipe" });
  const { default: prisma } = await import("../../../lib/prisma");
  const { stageImportFiles, getBatchRows } = await import("./stage.server");
  const { setRowStatus } = await import("./review.server");
  const { attachmentHeader, cleanOriginalLink, InvalidOriginalLink, originalFileName, originalLinks, readOriginal, setOriginalLink } = await import("./original.server");
  const { getImportBuildItems } = await import("../contentAdmin/importBuild.server");
  const root = join(dir, "uploads");
  const options = { profile: "AUTO", uploadedBy: "tester@example.com", uploadsDir: root, sprintMonth: "2026-11" };
  const data = await couponFile([{ sku: 100, code: "ABCDEF" }, { sku: 200, code: "GHIJKL" }]);
  const stage = async (fileName: string) => (await getBatchRows((await stageImportFiles([{ fileName, data }], options)).batchId))!;

  try {
    // A workbook with two coupons: two rows, one stored copy. The name is a whole Windows path, as older imports stored it.
    const rows = await stage("C:\\Users\\someone\\Desktop\\2026\\NOV Coupon Programming.xlsx");
    assert.equal(rows.length, 2);
    const [first, second] = rows;
    await accept(rows);
    const storedPath = (await prisma.importRow.findUniqueOrThrow({ where: { id: first.id } })).storagePath;

    const file = await readOriginal(first.id, root);
    assert.ok(file.ok);
    if (!file.ok) return;
    assert.deepEqual([file.fileName, file.size, file.path.startsWith(resolve(root) + sep)], ["NOV Coupon Programming.xlsx", data.length, true]);
    assert.equal(file.contentType, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    assert.deepEqual(await readFile(file.path), data, "the stored copy is byte for byte what was uploaded");
    const again = await readOriginal(second.id, root);
    assert.ok(again.ok && again.path === file.path, "both coupons share the one stored copy");

    // Header values: the real name for any browser, an ASCII fallback for old ones, and no path.
    assert.equal(originalFileName("C:\\a\\b\\NOV.xlsx"), "NOV.xlsx");
    assert.equal(originalFileName("folder/sub/NOV.xlsx"), "NOV.xlsx");
    assert.equal(attachmentHeader("Équipe \"1\".xlsx"), `attachment; filename="_quipe _1_.xlsx"; filename*=UTF-8''%C3%89quipe%20%221%22.xlsx`);

    // A tampered or missing record is refused, never followed outside the uploads folder.
    await writeFile(join(dir, "secret.txt"), "secret");
    for (const evil of ["../secret.txt", "..\\secret.txt", join(dir, "secret.txt"), "sub/../../secret.txt"]) {
      await prisma.importRow.update({ where: { id: second.id }, data: { storagePath: evil } });
      assert.deepEqual(await readOriginal(second.id, root), { ok: false, reason: "invalid" }, evil);
    }
    await prisma.importRow.update({ where: { id: second.id }, data: { storagePath: "nothing_here.xlsx" } });
    assert.deepEqual(await readOriginal(second.id, root), { ok: false, reason: "missing" });
    await prisma.importRow.update({ where: { id: second.id }, data: { storagePath: null } });
    assert.deepEqual(await readOriginal(second.id, root), { ok: false, reason: "no-copy" });
    assert.deepEqual(await readOriginal(999999, root), { ok: false, reason: "not-found" });
    await prisma.importRow.update({ where: { id: second.id }, data: { storagePath: storedPath } });

    // Links: web links only.
    assert.equal(cleanOriginalLink("  https://contoso.sharepoint.com/sites/Digital/Shared%20Documents/NOV.xlsx  "), "https://contoso.sharepoint.com/sites/Digital/Shared%20Documents/NOV.xlsx");
    assert.equal(cleanOriginalLink("   "), "");
    for (const bad of ["javascript:alert(1)", "file:///C:/secret.xlsx", "ftp://host/x", "not a link", "https://" + "a".repeat(2000)]) assert.throws(() => cleanOriginalLink(bad), InvalidOriginalLink, bad);

    // A link belongs to the file: setting it on one coupon shows on the other, and nothing on either row changes.
    const before = await prisma.importRow.findMany({ where: { id: { in: [first.id, second.id] } }, orderBy: { id: "asc" } });
    const sourceBefore = (await getImportBuildItems()).map((i) => [i.sku, i.sourceUpdatedAt]);
    const url = "https://contoso.sharepoint.com/sites/Digital/NOV.xlsx";
    assert.equal(await setOriginalLink(first.id, url, "tester@example.com"), url);
    assert.equal((await originalLinks([before[1].fileHash])).get(before[1].fileHash), url);
    const after = await prisma.importRow.findMany({ where: { id: { in: [first.id, second.id] } }, orderBy: { id: "asc" } });
    assert.deepEqual(after.map((r) => r.updatedAt.getTime()), before.map((r) => r.updatedAt.getTime()), "no row was touched, so no checkoff is disturbed");
    assert.deepEqual((await getImportBuildItems()).map((i) => [i.sku, i.sourceUpdatedAt]), sourceBefore);
    assert.deepEqual((await getImportBuildItems()).map((i) => i.importInfo?.originalUrl), [url, url], "the build rows carry the link");

    // Uploading the same file again is skipped as unchanged and the link stays; a different file does not inherit it.
    const repeat = await stageImportFiles([{ fileName: "NOV Coupon Programming (copy).xlsx", data }], options);
    assert.deepEqual(repeat.outcomes.map((o) => o.status), ["unchanged", "unchanged"]);
    assert.equal((await originalLinks([before[0].fileHash])).get(before[0].fileHash), url);
    const revised = await getBatchRows((await stageImportFiles([{ fileName: "NOV Coupon Programming v2.xlsx", data: await couponFile([{ sku: 100, code: "ABCDEG" }]) }], options)).batchId);
    const revisedHash = (await prisma.importRow.findUniqueOrThrow({ where: { id: revised![0].id } })).fileHash;
    assert.notEqual(revisedHash, before[0].fileHash);
    assert.equal((await originalLinks([revisedHash])).size, 0, "a revised file starts with no link");
    // An empty link clears it.
    assert.equal(await setOriginalLink(first.id, "", "tester@example.com"), "");
    assert.equal((await originalLinks([before[0].fileHash])).size, 0);
    assert.equal(await setOriginalLink(999999, url, "tester@example.com"), null);
    await assert.rejects(setOriginalLink(first.id, "javascript:alert(1)", "tester@example.com"), InvalidOriginalLink);
    assert.equal(await prisma.importFileLink.count(), 0);

    async function accept(list: { id: number; updatedAt: string }[]) {
      for (const r of list) await setRowStatus(r.id, { status: "ACCEPTED", expectedUpdatedAt: r.updatedAt });
    }
  } finally {
    await prisma.$disconnect();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    if (dir.startsWith(tmpdir() + sep)) await rm(dir, { recursive: true, force: true });
  }
});
