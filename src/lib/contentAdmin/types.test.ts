import { test } from "node:test";
import assert from "node:assert/strict";
import { isBuildComplete, stepProgress, TrackingInput, validationLabel, type ContentSku } from "./types";
import { BUILD_STEPS, BuildDetailsInput } from "./buildSheet";

function ready(): ContentSku {
  return {
    id: 1, origin: "form", key: "form:1", kind: "sku", cancelled: false, sku: "123", name: "Product", requestId: 1, requestTitle: "Launch", requester: "Author",
    submissionStatus: "SUBMITTED", receivedAt: "2026-11-16T00:00:00Z", goLiveDate: "2027-01-02",
    sourceUpdatedAt: "2026-11-16T00:00:00Z", markets: ["enUS"], contentBundle: "Product content",
    sprintMonth: "2026-12", requestSprintMonth: "2026-12", requestSprintOverride: null, requestUpdatedAt: "2026-11-16T00:00:00Z",
    build: BuildDetailsInput.parse({ issueStatus: "PASSED", familyId: "100", defaultCategory: "370", categoryList: "370,375" }), source: { adoStory: "", adoUrl: "", stamp: "", savings: {}, isPdpRequested: false, pdpStory: "" },
    checkoffs: Object.fromEntries([...Object.keys(BUILD_STEPS), "copy.enUS", "copy.esUS"].map((key) => [key, { status: "DONE", initials: "CA", actorEmail: "author@example.com", at: "2026-11-16T00:00:00Z", sourceUpdatedAt: "2026-11-16T00:00:00Z" }])),
    precheck: null, precheckStale: false, cmsCheck: null, cmsCheckStale: false,
    validationStale: false, validation: { findings: [], errorCount: 0, warningCount: 0, infoCount: 0, passed: true, ranAt: 1 },
    tracking: { version: 0, sprintMonth: null, sprintOverride: false, owner: "Content Author", cmsStatus: "READY", cmsUrl: "",
      translationStatus: "RECEIVED", translationUrl: "", testingStatus: "PASSED", testUrl: "", blocker: "", notes: "" },
  };
}

test("build completion requires every stage and current content validation", () => {
  assert.equal(isBuildComplete(ready()), true);
  for (const stage of ["cmsStatus", "translationStatus", "testingStatus"] as const) {
    const item = ready(); item.tracking[stage] = "NOT_STARTED";
    assert.equal(isBuildComplete(item), false, stage);
  }
  const blocked = ready(); blocked.tracking.blocker = "Missing artwork";
  assert.equal(isBuildComplete(blocked), false);
  const stale = ready(); stale.validationStale = true;
  assert.equal(isBuildComplete(stale), false);
  const unchecked = ready(); unchecked.validation = null;
  assert.equal(isBuildComplete(unchecked), false);
  const warning = ready(); warning.validation!.warningCount = 1;
  assert.equal(isBuildComplete(warning), false);
  const error = ready(); error.validation!.errorCount = 1;
  assert.equal(isBuildComplete(error), false);
  const noTranslations = ready(); noTranslations.tracking.translationStatus = "NOT_REQUIRED";
  assert.equal(isBuildComplete(noTranslations), true);
  const pdpPending = ready(); delete pdpPending.checkoffs.longDescription;
  pdpPending.build.descriptionMode = "PDP";
  assert.equal(isBuildComplete(pdpPending), false);
  const noSetup = ready(); noSetup.build.issueStatus = "UNCHECKED";
  assert.equal(isBuildComplete(noSetup), false);
});

test("validation labels distinguish unchecked, outdated, errors, and warnings", () => {
  const item = ready();
  assert.equal(validationLabel(item), "No content issues");
  item.validation!.warningCount = 2;
  assert.equal(validationLabel(item), "2 warnings");
  item.validation!.errorCount = 1;
  assert.equal(validationLabel(item), "1 error");
  item.validationStale = true;
  assert.equal(validationLabel(item), "Recheck needed");
  item.validation = null;
  assert.equal(validationLabel(item), "Not checked");
});

test("tracking input validates calendar months, workflow values, and safe links", () => {
  const form = ready().tracking;
  assert.equal(TrackingInput.safeParse(form).success, true);
  assert.equal(TrackingInput.safeParse({ ...form, sprintMonth: null }).success, true);
  for (const changes of [
    { sprintMonth: "2027-13" }, { sprintMonth: "2027-00" }, { cmsUrl: "javascript:alert(1)" },
    { translationUrl: "file:///private" }, { testingStatus: "DONE" }, { version: -1 },
  ]) assert.equal(TrackingInput.safeParse({ ...form, ...changes }).success, false);
  assert.equal(TrackingInput.safeParse({ ...form, cmsUrl: "https://cms.example.com/record/123" }).success, true);
});

test("step progress counts only checkoffs that are still current, overall or for one group of steps", () => {
  const item = ready();
  const total = Object.keys(BUILD_STEPS).length + 2;
  assert.deepEqual(stepProgress(item), { done: total, total });
  assert.deepEqual(stepProgress(item, ["copy.enUS", "copy.esUS"]), { done: 2, total: 2 });
  item.checkoffs["copy.enUS"] = { ...item.checkoffs["copy.enUS"], sourceUpdatedAt: "2026-11-01T00:00:00Z" };
  assert.deepEqual(stepProgress(item, ["copy.enUS", "copy.esUS"]), { done: 1, total: 2 }, "a step whose source changed is not done");
  assert.deepEqual(stepProgress(item, ["savings.enUS"]), { done: 0, total: 0 }, "steps the row does not have are not counted");
});
