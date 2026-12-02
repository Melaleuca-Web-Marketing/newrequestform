import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";

test("tracking persists separately, protects concurrent edits, and invalidates changed source content", async () => {
  const dir = await mkdtemp(join(tmpdir(), "content-admin-test-"));
  const previousUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = `file:${join(dir, "tracking.db").replace(/\\/g, "/")}`;
  process.env.PRISMA_DB_PROVIDER = "sqlite";
  await writeFile(join(dir, "tracking.db"), "");
  execFileSync(process.execPath, [resolve("node_modules/prisma/build/index.js"), "db", "push", "--schema", "prisma/schema.generated.prisma"], { env: process.env, stdio: "pipe" });
  const { default: prisma } = await import("../../../lib/prisma");
  const { getContentSkus, saveTrackingChanges, skuInclude, TrackingConflict, validateContentSku, serializeSku } = await import("./data.server");
  const { BuildDetailsInput, applyCheckoff, CheckoffInput } = await import("./buildSheet");
  const { saveRequestSprint, RequestSprintConflict } = await import("./requestSprint.server");
  try {
    const request = await prisma.workRequest.create({ data: { title: "Sprint test", dueDate: new Date("2027-01-02Z"), submissionStatus: "SUBMITTED" } });
    const sku = await prisma.openStock.create({ data: {
      sku: "100", status: "NEW", workRequestItem: { create: { workRequestId: request.id } },
      content: { create: [{ culture: "enUS", productName: "Product", shortDescription: "Product copy.", longDescription: "<p>Full product copy.</p>", savingsAmount: "3.69", onSaleDate: new Date("2027-01-02Z"), unitOfMeasureTitle: "products", unitOfMeasureValue: "1" }] },
    }, include: skuInclude });
    assert.equal(serializeSku(sku).sprintMonth, "2026-12");
    assert.equal(serializeSku(sku).tracking.sprintOverride, false);
    const details = BuildDetailsInput.parse({ familyId: "4146", defaultCategory: "370", categoryList: "370,375", descriptionMode: "PDP", pdpStory: "365941", translationJob: "20261104-SKU100", translationSubmitted: "2026-11-04", translationDeadline: "2026-11-07" });
    const input = CheckoffInput.parse({ action: "checkoff", version: 0, key: "copy.enUS", status: "DONE", initials: "JT", sourceUpdatedAt: sku.updatedAt.toISOString() });
    const checkoffs = applyCheckoff({}, input, "admin@example.com", sku.updatedAt.toISOString());
    const first = await saveTrackingChanges(sku, 0, { sprintMonth: "2027-02", sprintOverride: true, owner: "Author", cmsStatus: "IN_PROGRESS", blocker: "Artwork pending", buildDetailsJson: JSON.stringify(details), checkoffsJson: JSON.stringify(checkoffs) }, "admin@example.com");
    assert.equal(first.tracking.owner, "Author");
    assert.equal(first.tracking.sprintMonth, "2027-02");
    assert.equal(first.sprintMonth, "2027-02");
    assert.equal(first.tracking.version, 1);
    assert.equal(first.build.familyId, "4146");
    assert.equal(first.build.descriptionMode, "PDP");
    assert.equal(first.checkoffs["copy.enUS"].actorEmail, "admin@example.com");
    assert.equal(first.checkoffs.longDescription, undefined);
    assert.equal(first.source.savings.enUS, "3.69", "Savings are read directly from the request, without calculation");
    await assert.rejects(saveTrackingChanges(sku, 0, { owner: "Other author" }, "admin@example.com"), TrackingConflict);
    const stored = await prisma.openStock.findUniqueOrThrow({ where: { id: sku.id }, include: skuInclude });
    assert.deepEqual(stored.content, sku.content);
    assert.equal(stored.status, "NEW");
    const validation = await validateContentSku(stored);
    assert.ok(validation.findings.some((f) => f.message.includes("12 recommended")));
    assert.ok(validation.findings.some((f) => f.checkId === "contentAdmin.scope"));
    const checked = await saveTrackingChanges(stored, 1, { validationJson: JSON.stringify(validation), validatedSourceAt: stored.updatedAt }, "admin@example.com", validation);
    assert.equal(checked.validationStale, false);
    assert.equal(checked.tracking.version, 2);
    const latest = await prisma.openStock.findUniqueOrThrow({ where: { id: sku.id }, include: skuInclude });
    await assert.rejects(saveTrackingChanges(latest, 1, { owner: "Overwrite" }, "admin@example.com"), TrackingConflict);
    await prisma.openStock.update({ where: { id: sku.id }, data: { updatedAt: new Date(stored.updatedAt.getTime() + 1000), notes: "Source revised" } });
    await assert.rejects(saveTrackingChanges(latest, 2, { owner: "Overwrite" }, "admin@example.com"), TrackingConflict);
    const revised = await prisma.openStock.findUniqueOrThrow({ where: { id: sku.id }, include: skuInclude });
    assert.equal(serializeSku(revised).validationStale, true);
    assert.equal((await getContentSkus()).length, 1);
    await prisma.workItemStatus.create({ data: { workRequestId: request.id, entityType: "open-stock-sku", entityId: String(sku.id), status: "REMOVED" } });
    assert.equal((await getContentSkus()).length, 0);
    await prisma.workItemStatus.deleteMany({ where: { workRequestId: request.id } });
    await prisma.openStock.update({ where: { id: sku.id }, data: { deletedAt: new Date() } });
    assert.equal((await getContentSkus()).length, 0);
    assert.equal(await prisma.workRequestActivity.count({ where: { workRequestId: request.id } }), 2);

    // Request edits move inherited SKUs without overwriting individual assignments.
    const plan = await prisma.workRequest.create({ data: { title: "Sprint inheritance", dueDate: new Date("2027-01-02Z") } });
    const inherited = await prisma.openStock.create({ data: { sku: "200", workRequestItem: { create: { workRequestId: plan.id } } }, include: skuInclude });
    const override = await prisma.openStock.create({ data: { sku: "300", workRequestItem: { create: { workRequestId: plan.id } }, contentTracking: { create: { sprintMonth: "2027-02", sprintOverride: true } } }, include: skuInclude });
    assert.equal(serializeSku(inherited).sprintMonth, "2026-12");
    const changed = await saveRequestSprint(plan.id, "2026-11", plan.updatedAt.toISOString(), "admin@example.com");
    assert.ok(changed);
    let all = await getContentSkus();
    assert.equal(all.find((i) => i.id === inherited.id)?.sprintMonth, "2026-11");
    assert.equal(all.find((i) => i.id === override.id)?.sprintMonth, "2027-02");
    await assert.rejects(saveRequestSprint(plan.id, "2026-10", plan.updatedAt.toISOString(), "admin@example.com"), RequestSprintConflict);
    await saveRequestSprint(plan.id, null, changed.updatedAt, "admin@example.com");
    await prisma.workRequest.update({ where: { id: plan.id }, data: { dueDate: new Date("2026-12-01Z") } });
    all = await getContentSkus();
    assert.equal(all.find((i) => i.id === inherited.id)?.sprintMonth, "2026-11");
    assert.equal(all.find((i) => i.id === override.id)?.sprintMonth, "2027-02");
    const latestOverride = await prisma.openStock.findUniqueOrThrow({ where: { id: override.id }, include: skuInclude });
    const following = await saveTrackingChanges(latestOverride, 0, { sprintOverride: false, sprintMonth: null }, "admin@example.com");
    assert.equal(following.sprintMonth, "2026-11");
    assert.equal(following.tracking.sprintOverride, false);

    // API snapshots survive reloads and do not overwrite author-entered work.
    const { precheckFingerprint } = await import("./precheck.server");
    await prisma.contentSkuTracking.create({ data: { openStockId: inherited.id, notes: "Waiting on artwork", buildDetailsJson: JSON.stringify(BuildDetailsInput.parse({ familyId: "4146", issueStatus: "CONFLICT", issueTypes: ["Kit Details"] })) } });
    const beforePrecheck = await prisma.openStock.findUniqueOrThrow({ where: { id: inherited.id }, include: skuInclude });
    const snapshot = { status: "PASSED", checkedAt: new Date().toISOString(), actorEmail: "admin@example.com", fingerprint: precheckFingerprint(beforePrecheck), findings: [] };
    const prechecked = await saveTrackingChanges(beforePrecheck, 0, { precheckJson: JSON.stringify(snapshot) }, "admin@example.com");
    assert.equal(prechecked.precheck?.status, "PASSED");
    assert.equal(prechecked.precheckStale, false);
    assert.equal(prechecked.tracking.notes, "Waiting on artwork");
    assert.equal(prechecked.build.familyId, "4146");
    assert.deepEqual(prechecked.build.issueTypes, ["Kit Details"]);
    assert.equal((await getContentSkus()).find((i) => i.id === inherited.id)?.precheck?.status, "PASSED");
    await assert.rejects(saveTrackingChanges(beforePrecheck, 0, { precheckJson: JSON.stringify(snapshot) }, "admin@example.com"), TrackingConflict);
    await prisma.workRequest.update({ where: { id: plan.id }, data: { dueDate: new Date("2027-03-01Z") } });
    assert.equal((await getContentSkus()).find((i) => i.id === inherited.id)?.precheckStale, true);
    assert.equal(await prisma.workRequestActivity.count({ where: { action: "content.sku-prechecked" } }), 1);
  } finally {
    await prisma.$disconnect();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    assert.ok(resolve(dir).startsWith(resolve(tmpdir()) + sep + "content-admin-test-"));
    await rm(dir, { recursive: true, force: true });
  }
});
