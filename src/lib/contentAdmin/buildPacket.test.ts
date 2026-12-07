import { test } from "node:test";
import assert from "node:assert/strict";
import { parseImportFile } from "../import/parseFile";
import { couponFile } from "../import/testCouponWorkbook";
import { incrementalFile } from "../import/testIncrementalWorkbook";
import { skuTableDocx } from "../import/testDocx";
import { vipWorkbook } from "../import/testWorkbook";
import type { IncrementalRequest } from "../import/incrementalRequest";
import type { SkuRequest } from "../import/skuModel";
import { BuildDetailsInput } from "./buildSheet";
import { attentionItems, checksPassed, worstLevel } from "./attention";
import { buildPacket, copyBlocks } from "./buildPacket.server";
import { heroFileName, type BuildPacket } from "./buildPacket";
import { PAGE_ORDER, stepLabel, stepPage } from "./stepLabels";
import { translationJobsFrom, type TranslationJob } from "./translation";
import type { CmsCheck } from "./cmsCheck";
import type { ContentSku } from "./types";

async function parsed(data: Buffer, fileName: string) {
  const result = await parseImportFile(data, fileName, "");
  if (!result.ok) throw new Error(result.error);
  return { entityType: result.profile.entityType, data: result.entities[0].data as SkuRequest | IncrementalRequest };
}
const rows = (packet: BuildPacket, section: string) => packet.sections.find((s) => s.id === section)!.rows;
const value = (packet: BuildPacket, section: string, field: string) => rows(packet, section).find((r) => r.field === field)?.value;

test("a full SKU's packet follows the CMS order, and says what the request does not", async () => {
  const { entityType, data } = await parsed(await skuTableDocx({ markets: ["United States", "Canada"], rows: { sku: "700", name: "Test Chews 2-Pack" } }), "700.docx");
  const packet = buildPacket(entityType, data)!;
  assert.equal(packet.typeLabel, "Full SKU");
  assert.deepEqual(packet.sections.map((s) => s.id), ["start", "family", "country", "lang-enUS", "lang-enCA", "translation", "facets", "media"]);
  assert.equal(value(packet, "start", "Software System"), "NorthAmerica");
  assert.equal(value(packet, "family", "SKUs in Family"), "700");
  assert.equal(value(packet, "country", "Hidden"), "Off");
  // Product Name and Product Option Name hold the same text; Canada's Analytics Tracking Name is the US English title.
  assert.equal(value(packet, "lang-enCA", "Product Option Name"), value(packet, "lang-enCA", "Product Name"));
  assert.equal(value(packet, "lang-enCA", "Analytics Tracking Name"), value(packet, "lang-enUS", "Product Name"));
  assert.equal(value(packet, "lang-enUS", "Description (Short)"), value(packet, "lang-enUS", "Detail Description"));
  // Rows that map to a checklist step name it, so the build view can put initials beside them.
  assert.equal(rows(packet, "lang-enUS").find((r) => r.field === "Product Name")!.step, "copy.enUS");
  assert.equal(rows(packet, "media").find((r) => r.field === "Hero Image")!.value, "global/products/700h-01-enus.png");
  // Mini title is never used; the request has no stamp or off-sale wording, so those are for a person to confirm.
  assert.match(rows(packet, "lang-enUS").find((r) => r.field === "Product Mini Title")!.note!, /Not used/);
  assert.equal(rows(packet, "media").find((r) => r.field === "Stamp")!.confirm, true);
  assert.equal(rows(packet, "lang-enUS").find((r) => r.field === "Item Off-Sale Title")!.confirm, true);
  assert.equal(rows(packet, "lang-enUS").find((r) => r.field === "Pack Savings")!.step, "savings.enUS", "the request has savings, so a Pack Savings row ties to its step");
  const without = await parsed(await skuTableDocx({ markets: ["United States", "Canada"], rows: { sku: "700" }, omit: ["savings"] }), "700.docx");
  assert.equal(rows(buildPacket(without.entityType, without.data)!, "lang-enUS").some((r) => r.field === "Pack Savings"), false, "no savings in the request, so no Pack Savings row");
});

test("build names keep trademark symbols and flag conflicting source fields", async () => {
  const title = "Test™ Chews®";
  const { entityType, data } = await parsed(await skuTableDocx({ markets: ["United States", "Canada"], rows: { sku: "700", name: title } }), "700.docx");
  const request = data as SkuRequest;
  const packet = buildPacket(entityType, request)!;
  assert.equal(value(packet, "family", "Family Name"), title);
  assert.equal(value(packet, "lang-enUS", "Product Name"), title);
  assert.equal(value(packet, "lang-enCA", "Product Option Name"), title);
  const conflict = buildPacket(entityType, { ...request, title: "Test Chews" })!;
  for (const [section, field] of [["family", "Family Name"], ["lang-enUS", "Product Name"]]) {
    const row = rows(conflict, section).find((r) => r.field === field)!;
    assert.equal(row.value, title);
    assert.equal(row.confirm, true);
    assert.match(row.note ?? "", /Confirm the trademark symbols/);
  }
});

test("a Coupon's packet is hidden, named cp-, and carries the code in Tips & Tricks", async () => {
  const { entityType, data } = await parsed(await couponFile([{ sku: 100, code: "ABCDEF" }]), "January Coupon Programming.xlsx");
  const packet = buildPacket(entityType, data)!;
  assert.equal(packet.typeLabel, "Coupon");
  assert.equal(value(packet, "family", "Family Name"), "cp-100-Save $3.25 on Item 100");
  const hidden = rows(packet, "country").find((r) => r.field === "Hidden")!;
  assert.deepEqual([hidden.value, hidden.step], ["ON", "hidden"]);
  assert.equal(rows(packet, "country").find((r) => r.field.startsWith("Is Coupon"))!.value, "Off");
  const us = rows(packet, "lang-enUS");
  assert.deepEqual([us.find((r) => r.field === "Tips & Tricks")!.value, us.find((r) => r.field === "Tips & Tricks")!.step], ["ABCDEF", "couponCode"]);
  assert.equal(us.find((r) => r.field === "Pack Savings")!.value, "3.25");
  assert.equal(value(packet, "lang-enCA", "Pack Savings"), "4.25");
  assert.equal(value(packet, "lang-enCA", "Tips & Tricks"), "ABCDEF", "the same code in every language");
  assert.equal(value(packet, "lang-enUS", "Analytics Tracking Name"), "Save $3.25 on Item 100");
  assert.equal(value(packet, "media", "Stamp"), "COUPON");
  assert.equal(rows(packet, "facets")[0].value, "");
});

test("an Incremental has no Pack Savings or coupon code, and is named cop-", async () => {
  const { entityType, data } = await parsed(await incrementalFile([{ sku: "100" }]), "NA Dec 2026 INC Programming Request.xlsx");
  const packet = buildPacket(entityType, data)!;
  assert.equal(packet.typeLabel, "Incremental");
  assert.match(value(packet, "family", "Family Name")!, /^cop-100-/);
  assert.equal(rows(packet, "lang-enUS").some((r) => r.field === "Pack Savings" || r.field === "Tips & Tricks"), false);
  assert.equal(value(packet, "media", "Stamp"), "SPECIAL OFFER");
  assert.deepEqual(packet.sections.filter((s) => s.id.startsWith("lang-")).map((s) => s.id), ["lang-enUS", "lang-esUS", "lang-enCA", "lang-frCA"]);
  // Spanish and French rows use their own unit word.
  assert.equal(value(packet, "lang-esUS", "Unit of Measure Title"), "producto");
  // A cancelled request has nothing to build.
  const cancelled = await parsed(await incrementalFile([{ sku: "100", struck: true }]), "NA Dec 2026 INC Programming Request.xlsx");
  assert.equal(buildPacket(cancelled.entityType, cancelled.data), null);
});

test("a VIP SKU uses the product title when the request has no short description", async () => {
  const wb = vipWorkbook();
  const { entityType, data } = await parsed(Buffer.from(await wb.xlsx.writeBuffer()), "29748_VIP Special Test_Request Form_01_2027_EN_NL_DE_PL_LT.xlsx");
  const packet = buildPacket(entityType, data)!;
  assert.equal(packet.typeLabel, "EU VIP SKU");
  assert.equal(value(packet, "country", "Hidden"), "ON");
  assert.equal(rows(packet, "family").find((r) => r.field === "Family Categories")!.value, "VIP");
  for (const section of packet.sections.filter((s) => s.id.startsWith("lang-"))) {
    const short = rows(packet, section.id.replace(/^/, "")).find((r) => r.field === "Description (Short)")!;
    assert.ok(short.value, section.title);
  }
});

test("copy blocks give each language's name, descriptions and unit for the sheet", async () => {
  const { data } = await parsed(await skuTableDocx({ markets: ["United States", "Canada"], rows: { sku: "700", name: "Test Chews" } }), "700.docx");
  const blocks = copyBlocks(data as SkuRequest);
  assert.deepEqual(Object.keys(blocks).sort(), ["enCA", "enUS"]);
  assert.equal(blocks.enUS.name, "Test Chews");
  assert.ok(!blocks.enUS.long.includes("<"), "the long description is plain text");
  assert.equal(heroFileName("78940", "enus", 2, "jpg"), "global/products/78940h-02-enus.jpg");
});

const sku = (over: Partial<ContentSku> = {}): ContentSku => ({
  cancelled: false, tracking: { blocker: "" }, build: BuildDetailsInput.parse({}), precheck: null, precheckStale: false, validation: null, validationStale: false,
  cmsCheck: null, cmsCheckStale: false, ...over,
} as unknown as ContentSku);
const check = (steps: CmsCheck["steps"]): CmsCheck => ({ status: "MISMATCH", checkedAt: new Date().toISOString(), actorEmail: "a@b.c", fingerprint: "x", images: [], familyIds: [], steps });
const passed = { status: "PASSED" as const, checkedAt: new Date().toISOString(), actorEmail: "a@b.c", fingerprint: "x", findings: [] };

test("everything that needs attention on a row is one list, worst first in colour", () => {
  assert.deepEqual(attentionItems(sku()), []);
  assert.deepEqual(attentionItems(sku({ cancelled: true, tracking: { blocker: "Waiting" } as never })), [], "a cancelled request needs nothing");
  const items = attentionItems(sku({
    tracking: { blocker: "Waiting on images" } as never,
    precheck: { ...passed, status: "CONFLICT", findings: [{ checkId: "skuSetup.web", severity: "error", message: "No web" }] },
    validation: { errorCount: 1, warningCount: 2 } as never,
    cmsCheck: check({ "copy.enUS": { outcome: "mismatch", message: "x" }, hidden: { outcome: "missing", message: "y" }, "savings.enCA": { outcome: "mismatch", message: "z" } }),
  }));
  assert.deepEqual(items.map((i) => [i.level, i.text]), [
    ["red", "Blocked: Waiting on images"],
    ["red", "SKU API: Web Sales Channels does not cover the go-live date."],
    ["red", "1 error in the request."],
    ["amber", "2 warnings in the request."],
    ["red", "2 steps differ from the CMS: US English copy, Canada savings."],
    ["info", "1 step is not built in the CMS yet."],
  ]);
  assert.equal(worstLevel(items), "red");
  assert.equal(worstLevel([{ level: "info", text: "" }]), "info");
  assert.equal(worstLevel([]), null);
  // An out-of-date check is a prompt to run it again, not a finding.
  assert.deepEqual(attentionItems(sku({ precheck: passed, precheckStale: true })).map((i) => i.level), ["amber"]);
  assert.equal(checksPassed(sku({ precheck: passed })), true);
  assert.equal(checksPassed(sku({ precheck: passed, cmsCheck: check({ hidden: { outcome: "mismatch", message: "" } }) })), false);
  assert.equal(checksPassed(sku()), false, "nothing was checked, so nothing passed");
});

test("steps are named for people and grouped by the CMS page they are entered on", () => {
  assert.equal(stepLabel("copy.enUS"), "US English copy");
  assert.equal(stepLabel("copy.frCA"), "CDN French copy");
  assert.equal(stepLabel("savings.enCA"), "Canada savings");
  assert.equal(stepLabel("savings.plPL"), "Poland savings");
  assert.equal(stepLabel("hidden"), "Hidden toggle on");
  assert.equal(stepLabel("couponCode"), "Coupon code");
  assert.equal(stepLabel("productImage"), "Product image");
  assert.equal(stepLabel("somethingNew"), "somethingNew", "an unknown key is shown as it is rather than hidden");
  assert.deepEqual(["familyImage", "hidden", "copy.enUS", "savings.esMX", "stamp", "productImage", "facets", "liveSku"].map(stepPage), [
    "Product Family", "SKU page · country-wide", "SKU page · localized", "SKU page · localized", "SKU page · stamp", "SKU page · media", "Facets & Refiners", "Go live",
  ]);
  assert.ok(["Product Family", "SKU page · localized", "Facets & Refiners"].every((p) => PAGE_ORDER.includes(p)));
});

test("a Family ID that differs from the family the CMS has the SKU in is flagged, and one that agrees or is empty is not", () => {
  const withCheck = (familyId: string, familyIds: number[], stale = false) => sku({ build: BuildDetailsInput.parse({ familyId }), cmsCheck: { ...check({}), familyIds }, cmsCheckStale: stale });
  assert.deepEqual(attentionItems(withCheck("4460", [4460])), []);
  assert.deepEqual(attentionItems(withCheck("", [4460])), [], "an empty cell is filled by the next check, not flagged");
  assert.deepEqual(attentionItems(withCheck("4460", [])), [], "the CMS has no family to compare with");
  const items = attentionItems(withCheck("4373", [4460]));
  assert.deepEqual(items.map((i) => [i.level, i.text]), [["amber", "Family ID 4373 differs from the CMS, which has this SKU in family 4460."]]);
  assert.deepEqual(attentionItems(withCheck("4373", [4460], true)).filter((i) => /Family ID/.test(i.text)), [], "not while the check is out of date");
});

test("a US/CA SKU's packet has a Translation section for Spanish and French, unless translation is not required", async () => {
  const { entityType, data } = await parsed(await skuTableDocx({ markets: ["United States", "Canada"], rows: { sku: "700" } }), "700.docx");
  const packet = buildPacket(entityType, data)!;
  const translation = packet.sections.find((s) => s.id === "translation")!;
  assert.match(translation.rows[0].value, /Product Name, Description \(Short\), Unit of Measure Title/);
  assert.deepEqual(translation.rows.slice(1).map((r) => [r.field, r.step]), [["US Spanish (es-US)", "copy.esUS"], ["CDN French (fr-CA)", "copy.frCA"]]);
  assert.equal(buildPacket(entityType, data, { translation: false })!.sections.some((s) => s.id === "translation"), false);
  const usOnly = await parsed(await skuTableDocx({ markets: ["United States"], rows: { sku: "700" } }), "700.docx");
  assert.deepEqual(buildPacket(usOnly.entityType, usOnly.data)!.sections.find((s) => s.id === "translation")!.rows.slice(1).map((r) => r.step), ["copy.esUS"]);
  // Hidden promo SKUs already carry all four languages in their request.
  const coupon = await parsed(await couponFile([{ sku: 100, code: "ABCDEF" }]), "January Coupon Programming.xlsx");
  assert.equal(buildPacket(coupon.entityType, coupon.data)!.sections.some((s) => s.id === "translation"), false);
});

const jobOf = (over: Record<string, unknown> = {}): TranslationJob => translationJobsFrom([{
  id: "tr_a", createdAt: "2026-12-07T18:15:16.536Z", status: "submitted_to_smartling", sku: "700", sourceLocale: "en-US", targetLocale: "es-US", jobName: "20261207-SKU700-skutranslations-JT",
  jobDueDate: "2026-12-11T00:00:00Z", fields: [{ fieldKey: "productName", fieldLabel: "Product Name", sourceText: "Chews", emptySource: false, translatedText: null }],
  smartling: { translationJobUid: "ubmxrv9ngkmo", sentAt: "2026-12-07T18:15:17.268Z" }, import: { fileStatus: { totalStringCount: 3, completedStringCount: 0 } }, ...over,
}], "700")[0];

test("the Translation section shows each language's job, and the translated strings to copy once a job is ready", async () => {
  const { entityType, data } = await parsed(await skuTableDocx({ markets: ["United States", "Canada"], rows: { sku: "700" } }), "700.docx");
  const rowsOf = (jobs: TranslationJob[]) => buildPacket(entityType, data, { translations: jobs })!.sections.find((s) => s.id === "translation")!.rows.slice(1);
  const none = rowsOf([]);
  assert.deepEqual(none.map((r) => [r.field, r.value]), [["US Spanish (es-US)", ""], ["CDN French (fr-CA)", ""]]);
  assert.match(none[0].note!, /Not submitted yet/);
  const waiting = rowsOf([jobOf()]);
  assert.equal(waiting[0].value, "With the translators · 0 of 3 strings · job ubmxrv9ngkmo · due Dec 10, 5:00 PM");
  assert.equal(waiting[1].value, "", "French has no job yet");
  const ready = rowsOf([jobOf({ status: "translations_available", fields: [{ fieldKey: "productName", fieldLabel: "Product Name", sourceText: "Chews", emptySource: false, translatedText: "Golosinas" }] })]);
  assert.deepEqual(ready.map((r) => [r.field, r.value]).slice(0, 2), [["US Spanish (es-US)", "Ready to insert in the CMS · job ubmxrv9ngkmo · due Dec 10, 5:00 PM"], ["Product Name (es-US)", "Golosinas"]]);
  assert.match(ready[0].note!, /Insert it with the Smartling panel/);
  assert.equal(ready[0].step, "copy.esUS");
});

test("a translation that is ready to insert, overdue or in error needs attention; one that is in the CMS or still on time does not", () => {
  const withJob = (job: TranslationJob, arrived = false) => sku({ translation: [job], cmsCheck: arrived ? { ...check({ "copy.esUS": { outcome: "match", message: "" } }) } : null });
  const texts = (item: ContentSku) => attentionItems(item).map((i) => [i.level, i.text]);
  assert.deepEqual(texts(withJob(jobOf({ status: "translations_available" }))), [["amber", "The es-US translation is ready: insert it in the CMS and save."]]);
  assert.deepEqual(texts(withJob(jobOf({ status: "translations_available" }), true)), [], "it is in the CMS already");
  assert.deepEqual(texts(withJob(jobOf({ status: "smartling_error", smartling: { message: "Locale not enabled" } }))), [["red", "Smartling reported an error for the es-US translation: Locale not enabled."]]);
  assert.deepEqual(texts(withJob(jobOf({ jobDueDate: "2020-01-01T00:00:00Z" }))), [["amber", "The es-US translation was due Dec 31, 5:00 PM and has not arrived."]]);
  assert.deepEqual(texts(withJob(jobOf({ jobDueDate: "2999-01-01T00:00:00Z" }))), [], "still on time");
  assert.deepEqual(texts(withJob(jobOf({ status: "cancelled" }))), []);
});
