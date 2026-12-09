import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { incrementalFile } from "./testIncrementalWorkbook";
import type { IncrementalRequest } from "./incrementalRequest";

test("a reviewer can correct the markets and titles of an Incremental, the file's values are kept, and the issues are worked out again", async () => {
  const dir = await mkdtemp(join(tmpdir(), "incremental-correction-test-"));
  const previousUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = `file:${join(dir, "build.db").replace(/\\/g, "/")}`;
  process.env.PRISMA_DB_PROVIDER = "sqlite";
  await writeFile(join(dir, "build.db"), "");
  execFileSync(process.execPath, [resolve("node_modules/prisma/build/index.js"), "db", "push", "--schema", "prisma/schema.generated.prisma"], { env: process.env, stdio: "pipe" });
  const { default: prisma } = await import("../../../lib/prisma");
  const { stageImportFiles, getBatchRows } = await import("./stage.server");
  const { correctImportedIncremental, IncrementalCorrectionInput, RowBlocked, RowConflict, setRowStatus } = await import("./review.server");
  const options = { profile: "AUTO", uploadedBy: "tester@example.com", uploadsDir: join(dir, "uploads"), sprintMonth: "2027-01" };
  const stage = async (data: Buffer) => (await getBatchRows((await stageImportFiles([{ fileName: "NA Jan 2027 INC Programming Request.xlsx", data }], options)).batchId))!;
  const edit = (updatedAt: string, changes: object) => IncrementalCorrectionInput.parse({ action: "correct-incremental", expectedUpdatedAt: updatedAt, ...changes });
  const stored = async (id: number) => JSON.parse((await prisma.importRow.findUniqueOrThrow({ where: { id } })).parsedJson) as IncrementalRequest;

  try {
    const [first, second] = await stage(await incrementalFile([{ sku: "400" }, { sku: "401" }]));
    assert.deepEqual(first.issues, []);

    // Unticking a market takes it out, clears its titles, and keeps what the file said.
    const sale = (await correctImportedIncremental(first.id, edit(first.updatedAt, { markets: ["CA"] }), "tester@example.com"))!;
    assert.deepEqual(sale.parsed.markets, ["CA"]);
    assert.deepEqual([sale.parsed.titles.enUS, sale.parsed.titles.esUS], ["", ""]);
    assert.deepEqual(sale.parsed.correction?.markets, ["US", "CA"]);
    assert.equal(sale.parsed.correction?.titles?.enUS, "Save $20.00 on Item 400!");
    assert.equal(sale.parsed.titleSavings.US, null);
    assert.deepEqual(sale.issues.map((i) => [i.severity, i.field]), [["info", "markets"]]);
    assert.match(sale.issues[0].message, /as corrected in the review/);
    await assert.rejects(correctImportedIncremental(first.id, edit(first.updatedAt, { markets: ["CA"] }), "tester@example.com"), RowConflict, "a stale screen is refused");

    // Putting the market back without titles is an error until the titles are given, and a note-like title is a warning.
    const back = (await correctImportedIncremental(first.id, edit(sale.row.updatedAt, { markets: ["US", "CA"] }), "tester@example.com"))!;
    assert.deepEqual(back.issues.filter((i) => i.severity === "error").map((i) => i.field), ["title.enUS", "title.esUS"]);
    const titled = (await correctImportedIncremental(first.id, edit(back.row.updatedAt, { titles: { enUS: "CANADA ONLY", esUS: "Ahorre $20.00 en 400" } }), "tester@example.com"))!;
    assert.deepEqual(titled.issues.map((i) => [i.severity, i.field]), [["warning", "title.enUS"], ["warning", "title.esUS"]]);
    assert.equal(titled.parsed.correction?.titles?.enUS, "Save $20.00 on Item 400!", "the first uploaded value stays through later corrections");
    const fixed = (await correctImportedIncremental(first.id, edit(titled.row.updatedAt, { titles: { enUS: "Save $20.00 on Item 400!" } }), "tester@example.com"))!;
    assert.deepEqual([fixed.issues, fixed.row.errorCount, fixed.parsed.titleSavings.US], [[], 0, 20]);
    assert.deepEqual((await stored(first.id)).titles, fixed.parsed.titles);

    // Nothing changes when nothing differs; a language the request is not offered in, a Mexico market change and a rejected row are refused.
    const same = (await correctImportedIncremental(first.id, edit(fixed.row.updatedAt, { titles: { enUS: "Save $20.00 on Item 400!" } }), "tester@example.com"))!;
    assert.equal(same.row.updatedAt, fixed.row.updatedAt);
    assert.throws(() => IncrementalCorrectionInput.parse({ action: "correct-incremental", expectedUpdatedAt: first.updatedAt }), /Nothing to correct/);
    await correctImportedIncremental(second.id, edit(second.updatedAt, { markets: ["US"] }), "tester@example.com");
    const usOnly = (await prisma.importRow.findUniqueOrThrow({ where: { id: second.id } })).updatedAt.toISOString();
    await assert.rejects(correctImportedIncremental(second.id, edit(usOnly, { titles: { enCA: "Save $25.00 on Item 401!" } }), "tester@example.com"), RowBlocked);
    await setRowStatus(second.id, { status: "REJECTED", expectedUpdatedAt: usOnly });
    const rejected = (await prisma.importRow.findUniqueOrThrow({ where: { id: second.id } })).updatedAt.toISOString();
    await assert.rejects(correctImportedIncremental(second.id, edit(rejected, { titles: { enUS: "Save $20.00 on Item 401!!" } }), "tester@example.com"), RowBlocked);
  } finally {
    await prisma.$disconnect();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    if (dir.startsWith(tmpdir() + sep)) await rm(dir, { recursive: true, force: true });
  }
});
