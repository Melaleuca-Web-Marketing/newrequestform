import { test } from "node:test";
import assert from "node:assert/strict";
import { isOverdue, jobBadge, jobDay, jobFieldFills, jobSummary, jobTime, readTranslation, translationJobsFrom, type TranslationJob } from "./translation";

// The shape of the connector's /api/translation-requests records, trimmed.
const request = (over: Record<string, unknown> = {}) => ({
  id: "tr_a", createdAt: "2026-12-07T18:15:16.536Z", status: "submitted_to_smartling", sku: "60291", sourceLocale: "en-CA", targetLocale: "fr-CA",
  jobName: "20261207-SKU60291-skutranslations-JT", jobDueDate: "2026-12-11T00:00:00Z",
  fields: [
    { fieldKey: "productName", fieldLabel: "Product Name", sourceText: "Coco & Lala Gut Health Soft Chews", emptySource: false, translatedText: null },
    { fieldKey: "descriptionShort", fieldLabel: "Description (Short)", sourceText: "Daily gut support", emptySource: false, translatedText: null },
    { fieldKey: "unitOfMeasureTitle", fieldLabel: "Unit of Measure Title", sourceText: "", emptySource: true, translatedText: null },
  ],
  smartling: { translationJobUid: "yufgwmxoa7fw", sentAt: "2026-12-07T18:15:17.268Z", jobStatus: "IN_PROGRESS", message: "Smartling job batch submitted and marked for authorization." },
  smartlingJobStatus: { jobStatus: "IN_PROGRESS" },
  import: { mode: "not_ready", fileStatus: { totalStringCount: 3, completedStringCount: 1 } },
  ...over,
});
const NOW = new Date("2026-12-07T19:00:00.000Z");

test("a SKU's jobs are the connector's current request for each language, with the job's name, id, dates and progress", () => {
  const jobs = translationJobsFrom([request(), request({ id: "tr_b", sourceLocale: "en-US", targetLocale: "es-US", smartling: { translationJobUid: "ubmxrv9ngkmo", sentAt: "2026-12-07T18:15:20.000Z" } }), request({ id: "tr_x", sku: "99999" })], "60291", NOW);
  assert.deepEqual(jobs.map((j) => j.locale), ["es-US", "fr-CA"]);
  const fr = jobs[1];
  assert.deepEqual([fr.requestId, fr.state, fr.jobName, fr.jobUid, fr.dueDate, fr.submittedAt, fr.completedStrings, fr.totalStrings], ["tr_a", "in_progress", "20261207-SKU60291-skutranslations-JT", "yufgwmxoa7fw", "2026-12-11T00:00:00Z", "2026-12-07T18:15:17.268Z", 1, 3]);
  assert.deepEqual(fr.fields, [{ label: "Product Name", source: "Coco & Lala Gut Health Soft Chews", translated: null }, { label: "Description (Short)", source: "Daily gut support", translated: null }], "a field with no source text is left out");
  assert.equal(translationJobsFrom([request({ sourceLocale: "en-US", targetLocale: "fr-CA" })], "60291", NOW).length, 0, "only English to Spanish (US) and English to French (Canada)");
});

test("the state follows the connector's status and the Smartling job's status", () => {
  const stateOf = (over: Record<string, unknown>) => translationJobsFrom([request(over)], "60291", NOW)[0].state;
  assert.equal(stateOf({}), "in_progress");
  assert.equal(stateOf({ smartlingJobStatus: { jobStatus: "AWAITING_AUTHORIZATION" }, smartling: {} }), "awaiting");
  assert.equal(stateOf({ status: "translations_available", smartlingJobStatus: { jobStatus: "COMPLETED" } }), "ready");
  assert.equal(stateOf({ status: "smartling_error" }), "error");
  assert.equal(stateOf({ status: "cancelled" }), "cancelled");
  assert.equal(stateOf({ smartlingJobStatus: { jobStatus: "DELETED" }, smartling: {} }), "cancelled");
});

test("the newest request that was not cancelled is the one that counts, and the translated strings come with a ready one", () => {
  const old = request({ id: "tr_old", createdAt: "2026-12-01T00:00:00Z", status: "translations_available" });
  const cancelledNewer = request({ id: "tr_cancel", createdAt: "2026-12-08T00:00:00Z", status: "cancelled" });
  assert.equal(translationJobsFrom([old, cancelledNewer], "60291", NOW)[0].requestId, "tr_old", "a cancelled request does not replace a live one");
  assert.equal(translationJobsFrom([cancelledNewer], "60291", NOW)[0].state, "cancelled", "all there is, so it is shown");
  const newer = request({ id: "tr_new", createdAt: "2026-12-09T00:00:00Z" });
  assert.equal(translationJobsFrom([old, newer], "60291", NOW)[0].requestId, "tr_new");
  const ready = translationJobsFrom([request({ status: "translations_available", fields: [{ fieldKey: "productName", fieldLabel: "Product Name", sourceText: "Chews", emptySource: false, translatedText: "Friandises" }] })], "60291", NOW)[0];
  assert.deepEqual(ready.fields, [{ label: "Product Name", source: "Chews", translated: "Friandises" }]);
});

test("a job reads as one line, a badge, and dates in the Boise office's time", () => {
  const job = translationJobsFrom([request()], "60291", NOW)[0];
  assert.equal(jobSummary(job), "With the translators · 1 of 3 strings · job yufgwmxoa7fw · due Dec 10, 5:00 PM");
  assert.equal(jobBadge(job), "1/3");
  assert.deepEqual([jobDay("2026-12-11T00:00:00Z"), jobDay("2026-12-07T18:15:17.268Z"), jobTime("2026-12-11T00:00:00Z"), jobDay(null)], ["2026-12-10", "2026-12-07", "Dec 10, 5:00 PM", ""]);
  assert.equal(jobBadge({ ...job, state: "ready" }), "ready");
  assert.equal(jobSummary({ ...job, state: "ready" }), "Ready to insert in the CMS · job yufgwmxoa7fw · due Dec 10, 5:00 PM", "progress is only for jobs still out with the translators");
});

test("a job is overdue only while it is still out with the translators past its due date", () => {
  const job = translationJobsFrom([request()], "60291", NOW)[0];
  assert.equal(isOverdue(job, new Date("2026-12-10T23:00:00Z")), false);
  assert.equal(isOverdue(job, new Date("2026-12-11T00:00:01Z")), true);
  assert.equal(isOverdue({ ...job, state: "ready" }, new Date("2026-12-20T00:00:00Z")), false);
  assert.equal(isOverdue({ ...job, dueDate: null }, new Date("2026-12-20T00:00:00Z")), false);
});

test("the Translation columns are filled from live jobs only where they are empty", () => {
  const jobs = translationJobsFrom([request(), request({ id: "tr_b", sourceLocale: "en-US", targetLocale: "es-US", jobDueDate: "2026-12-12T00:00:00Z", smartling: { sentAt: "2026-12-07T18:00:00.000Z" } })], "60291", NOW);
  const empty = { translationJob: "", translationSubmitted: "", translationDeadline: "" };
  assert.deepEqual(jobFieldFills(jobs, empty), { translationJob: "20261207-SKU60291-skutranslations-JT", translationSubmitted: "2026-12-07", translationDeadline: "2026-12-11" }, "the latest due date and the earliest submission");
  assert.deepEqual(jobFieldFills(jobs, { translationJob: "Mine", translationSubmitted: "2026-12-01", translationDeadline: "" }), { translationDeadline: "2026-12-11" }, "a person's entries stand");
  assert.deepEqual(jobFieldFills(jobs.map((j) => ({ ...j, state: "cancelled" as const })), empty), {}, "cancelled jobs are not what the row is waiting on");
  assert.deepEqual(jobFieldFills([], empty), {});
});

test("stored jobs are read back, and a damaged value reads as no jobs", () => {
  const jobs: TranslationJob[] = translationJobsFrom([request()], "60291", NOW);
  assert.deepEqual(readTranslation(JSON.stringify(jobs)), jobs);
  assert.deepEqual([readTranslation(""), readTranslation("nonsense"), readTranslation('[{"locale":1}]')], [[], [], []]);
});
