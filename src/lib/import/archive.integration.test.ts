import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { incrementalFile } from "./testIncrementalWorkbook";

type Call = { url: string; body: Record<string, string> };

test("a staged file is sent to the SharePoint flow in the background, its link becomes the original link, and a failure can be retried", async () => {
  const dir = await mkdtemp(join(tmpdir(), "import-archive-test-"));
  const previousUrl = process.env.DATABASE_URL;
  const previousFlow = process.env.POWER_AUTOMATE_IMPORT_ARCHIVE_URL;
  process.env.DATABASE_URL = `file:${join(dir, "build.db").replace(/\\/g, "/")}`;
  process.env.PRISMA_DB_PROVIDER = "sqlite";
  process.env.POWER_AUTOMATE_IMPORT_ARCHIVE_URL = "";
  await writeFile(join(dir, "build.db"), "");
  execFileSync(process.execPath, [resolve("node_modules/prisma/build/index.js"), "db", "push", "--schema", "prisma/schema.generated.prisma"], { env: process.env, stdio: "pipe" });
  const { default: prisma } = await import("../../../lib/prisma");
  const { stageImportFiles, getBatchRows } = await import("./stage.server");
  const { archiveEnabled, archiveOriginalFile, archiveStatuses, queueArchive, retryArchive, ArchiveDisabled } = await import("./archive.server");
  const { originalLinks, setOriginalLink } = await import("./original.server");
  const options = { profile: "AUTO", uploadedBy: "tester@example.com", uploadsDir: join(dir, "uploads"), sprintMonth: "2027-01" };
  const calls: Call[] = [];
  const flow = (reply: () => Response) => (async (url: string, init?: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init?.body)) });
    return reply();
  }) as unknown as typeof fetch;
  const ok = (webUrl: string) => () => new Response(JSON.stringify({ webUrl, itemId: 7 }), { status: 200 });

  try {
    // Off: an unset or empty URL sends nothing, and the import is unaffected.
    assert.equal(archiveEnabled(), false);
    const first = await stageImportFiles([{ fileName: "NA Jan 2027 INC Programming Request.xlsx", data: await incrementalFile([{ sku: "500" }]), modifiedAt: new Date("2026-11-25T00:00:00Z") }], options);
    const [row] = (await getBatchRows(first.batchId))!;
    assert.equal(await queueArchive([]), null);
    assert.equal((await prisma.importFileArchive.findMany()).length, 0, "nothing is recorded while the archive is off");
    await assert.rejects(retryArchive(row.id), ArchiveDisabled);

    // On: the file goes to the flow with its sprint, type, hash and uploader, and the SharePoint link becomes the link to the original.
    process.env.POWER_AUTOMATE_IMPORT_ARCHIVE_URL = "https://flow.example.test/invoke?sig=secret";
    const stored = await prisma.importRow.findUniqueOrThrow({ where: { id: row.id } });
    const fileBytes = await incrementalFile([{ sku: "500" }]);
    const file = { fileHash: stored.fileHash, fileName: stored.sourceFile, data: fileBytes, sprintMonth: "2027-01", entityType: "INCREMENTAL", sourceModifiedAt: new Date("2026-11-25T00:00:00Z"), uploadedBy: "tester@example.com" };
    const queued = (await queueArchive([file, file], { fetchImpl: flow(ok("https://sharepoint.example.test/a.xlsx")) }))!;
    assert.deepEqual((await archiveStatuses([file.fileHash])).get(file.fileHash)?.status, "PENDING", "marked as uploading before the upload finishes");
    await queued.done;
    assert.equal(calls.length, 1, "the same file is sent once");
    assert.equal(calls[0].url, "https://flow.example.test/invoke?sig=secret");
    assert.deepEqual({ ...calls[0].body, contentBase64: Buffer.from(calls[0].body.contentBase64, "base64").equals(fileBytes) }, {
      fileName: "NA Jan 2027 INC Programming Request.xlsx", contentBase64: true, sprintMonth: "2027-01", entityType: "INCREMENTAL",
      sourceModifiedAt: "2026-11-25T00:00:00.000Z", uploadedBy: "tester@example.com", sha256: file.fileHash,
    });
    const done = (await archiveStatuses([file.fileHash])).get(file.fileHash)!;
    assert.deepEqual([done.status, done.webUrl, done.attempts, done.lastError], ["ARCHIVED", "https://sharepoint.example.test/a.xlsx", 1, ""]);
    assert.equal((await originalLinks([file.fileHash])).get(file.fileHash), "https://sharepoint.example.test/a.xlsx");
    // Already archived: nothing more is sent.
    await (await queueArchive([file], { fetchImpl: flow(ok("https://sharepoint.example.test/b.xlsx")) }))!.done;
    assert.equal(calls.length, 1);

    // A link a person set is kept; a failed upload is recorded with its reason and can be tried again from the review screen.
    await prisma.importFileArchive.deleteMany();
    await setOriginalLink(row.id, "https://team.example.test/their-link", "person@example.com");
    const broken = await archiveOriginalFile(file, { fetchImpl: flow(() => new Response("nope", { status: 502, statusText: "Bad Gateway" })) });
    assert.deepEqual([broken?.status, broken?.attempts, broken?.lastError], ["FAILED", 1, "The flow answered 502 Bad Gateway."]);
    const noLink = await archiveOriginalFile(file, { fetchImpl: flow(() => new Response(JSON.stringify({ itemId: 1 }), { status: 200 })) });
    assert.deepEqual([noLink?.status, noLink?.attempts, noLink?.lastError], ["FAILED", 2, "The flow did not return a link to the SharePoint copy."]);
    const badLink = await archiveOriginalFile(file, { fetchImpl: flow(ok("javascript:alert(1)")) });
    assert.equal(badLink?.lastError, "The flow returned a link that is not a web address.");
    const down = await archiveOriginalFile(file, { fetchImpl: (async () => { throw new Error("fetch failed"); }) as unknown as typeof fetch });
    assert.deepEqual([down?.status, down?.lastError], ["FAILED", "fetch failed"]);
    const big = await archiveOriginalFile({ ...file, data: Buffer.alloc(21 * 1024 * 1024) }, { fetchImpl: flow(ok("https://sharepoint.example.test/c.xlsx")) });
    assert.match(big!.lastError, /larger than 20 MB/);
    assert.equal(calls.length, 4, "the broken calls were made, the oversized file was not sent");

    const retried = await retryArchive(row.id, { uploadsRoot: join(dir, "uploads"), fetchImpl: flow(ok("https://sharepoint.example.test/c.xlsx")) });
    assert.deepEqual([retried?.status, retried?.webUrl, retried?.attempts], ["ARCHIVED", "https://sharepoint.example.test/c.xlsx", 6]);
    assert.equal((await originalLinks([file.fileHash])).get(file.fileHash), "https://team.example.test/their-link", "a person's own link is not replaced");
    assert.equal((await retryArchive(row.id, { uploadsRoot: join(dir, "uploads"), fetchImpl: flow(ok("https://sharepoint.example.test/d.xlsx")) }))?.webUrl, "https://sharepoint.example.test/c.xlsx", "an archived file is not sent again");
    assert.equal(await retryArchive(999999), null);

    // An upload that never finished shows as failed so it can be retried.
    await prisma.importFileArchive.update({ where: { fileHash: file.fileHash }, data: { status: "PENDING", webUrl: "", updatedAt: new Date(Date.now() - 10 * 60_000) } });
    const stalled = (await archiveStatuses([file.fileHash])).get(file.fileHash)!;
    assert.deepEqual([stalled.status, stalled.lastError], ["FAILED", "The upload did not finish."]);

    // Staging starts the upload on its own and the import does not wait for it or fail when the flow is down.
    await prisma.importFileArchive.deleteMany();
    const realFetch = globalThis.fetch;
    let reached = 0;
    globalThis.fetch = (async () => { reached += 1; throw new Error("flow unreachable"); }) as unknown as typeof fetch;
    try {
      const second = await stageImportFiles([{ fileName: "NA Jan 2027 INC Programming Request.xlsx", data: await incrementalFile([{ sku: "501" }]) }], options);
      assert.equal(second.outcomes[0].status, "staged");
      for (let wait = 0; wait < 50 && reached === 0; wait += 1) await new Promise((r) => setTimeout(r, 20));
      assert.equal(reached, 1);
      let status;
      for (let wait = 0; wait < 50 && status?.status !== "FAILED"; wait += 1) {
        await new Promise((r) => setTimeout(r, 20));
        status = [...(await archiveStatuses((await prisma.importFileArchive.findMany()).map((r) => r.fileHash))).values()][0];
      }
      assert.deepEqual([status?.status, status?.lastError], ["FAILED", "flow unreachable"]);
    } finally {
      globalThis.fetch = realFetch;
    }
  } finally {
    await prisma.$disconnect();
    if (previousFlow === undefined) delete process.env.POWER_AUTOMATE_IMPORT_ARCHIVE_URL;
    else process.env.POWER_AUTOMATE_IMPORT_ARCHIVE_URL = previousFlow;
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    if (dir.startsWith(tmpdir() + sep)) await rm(dir, { recursive: true, force: true });
  }
});
