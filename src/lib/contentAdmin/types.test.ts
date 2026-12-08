import { test } from "node:test";
import assert from "node:assert/strict";
import { isBuildComplete, requiredSteps, stepProgress, TrackingInput, validationLabel, type ContentSku } from "./types";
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

test("mixed PDP and TLD tracking counts the US and two Canadian deliverables independently", () => {
  const item = ready();
  item.build.descriptionMode = "US_PDP_CA_TLD";
  item.markets.push("enCA");
  item.tracking.translationStatus = "NOT_REQUIRED";
  item.checkoffs["copy.enCA"] = item.checkoffs["copy.enUS"];
  const steps = ["pdp.us", "tld.enCA", "tld.frCA"];
  assert.deepEqual(requiredSteps(item).filter((key) => steps.includes(key)), steps);
  assert.equal(requiredSteps(item).includes("longDescription"), false);
  assert.deepEqual(stepProgress(item, steps), { done: 0, total: 3 });
  for (const key of steps.slice(0, 2)) item.checkoffs[key] = item.checkoffs.longDescription;
  assert.equal(isBuildComplete(item), false);
  item.checkoffs["tld.frCA"] = item.checkoffs.longDescription;
  assert.equal(isBuildComplete(item), true);
  assert.deepEqual(requiredSteps({ ...item, markets: ["enUS"] }).filter((key) => steps.includes(key)), ["pdp.us"]);
  assert.deepEqual(requiredSteps({ ...item, markets: ["frCA"] }).filter((key) => steps.includes(key)), ["tld.enCA", "tld.frCA"]);
  assert.equal(requiredSteps({ ...item, markets: ["enGB"] }).includes("longDescription"), true);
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

test("a US or Canadian SKU is built in Spanish and French too, from the translation, unless its translation is not required", () => {
  const imported = (markets: string[], translationStatus = "NOT_STARTED") => ({ ...ready(), origin: "import" as const, markets, checkoffs: {}, tracking: { ...ready().tracking, translationStatus } }) as ContentSku;
  const copySteps = (item: ContentSku) => requiredSteps(item).filter((key) => key.startsWith("copy.")).sort();
  assert.deepEqual(copySteps(imported(["enUS", "enCA"])), ["copy.enCA", "copy.enUS", "copy.esUS", "copy.frCA"]);
  assert.deepEqual(copySteps(imported(["enUS"])), ["copy.enUS", "copy.esUS"]);
  assert.deepEqual(copySteps(imported(["enUS", "enCA"], "NOT_REQUIRED")), ["copy.enCA", "copy.enUS"], "marking the translation Not required drops them");
  assert.deepEqual(copySteps(imported(["esMX"])), ["copy.esMX"], "Mexico is written in Spanish already");
  assert.deepEqual(copySteps(imported(["enGB", "nlNL"])), ["copy.enGB", "copy.nlNL"], "Europe is not affected");
  // The copy section reads 2 of 4 once the English is done, not 2 of 2.
  const item = imported(["enUS", "enCA"]);
  const tick = { status: "DONE" as const, initials: "CA", actorEmail: "author@example.com", at: "2026-11-16T00:00:00Z", sourceUpdatedAt: item.sourceUpdatedAt };
  item.checkoffs = { "copy.enUS": tick, "copy.enCA": tick };
  const copyKeys = ["copy.enUS", "copy.esUS", "copy.enCA", "copy.frCA"];
  assert.deepEqual(stepProgress(item, copyKeys), { done: 2, total: 4 });
  assert.deepEqual(stepProgress({ ...item, tracking: { ...item.tracking, translationStatus: "NOT_REQUIRED" } }, copyKeys), { done: 2, total: 2 });
});
