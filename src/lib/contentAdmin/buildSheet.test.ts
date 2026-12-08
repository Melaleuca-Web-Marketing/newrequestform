import { test } from "node:test";
import assert from "node:assert/strict";
import { BuildDetailsInput, CheckoffInput, applyCheckoff, categoryWarning, readBuildDetails, readCheckoffs } from "./buildSheet";

test("build fields preserve separate PDP, translation milestones, issue types, and category membership", () => {
  const build = BuildDetailsInput.parse({ issueStatus: "CONFLICT", issueTypes: ["Price", "Kit Details"], familyId: "4146", configurable: "YES", fskus: "F1301, F2209", defaultCategory: "369", categoryList: "370, 375", descriptionMode: "PDP", pdpStory: "365941", translationSubmitted: "2026-11-04", translationDeadline: "2026-11-07", translationReceived: "2026-11-09", urlPath: "/productstore/Personal Care/Product Name" });
  assert.match(categoryWarning(build), /does not include/);
  assert.equal(categoryWarning({ ...build, categoryList: "369, 370, 375" }), "");
  assert.equal(build.descriptionMode, "PDP");
  assert.equal(build.translationReceived, "2026-11-09");
  assert.equal(build.urlPath, "/productstore/Personal Care/Product Name");
  assert.equal(readBuildDetails(null).issueStatus, "UNCHECKED");
  assert.equal(readBuildDetails("not json").descriptionMode, "REQUEST");
});

test("rejects invalid calendar dates, IDs, protocols, and unknown checkoff fields", () => {
  for (const value of [{ translationSubmitted: "2026-02-30" }, { translationDeadline: "2026-13-01" }, { familyId: "abc" }, { defaultCategory: "cat" }, { categoryList: "369, cat" }, { urlPath: "javascript:alert(1)" }, { urlPath: "//external.example/path" }, { pdpDesignUrl: "javascript:alert(1)" }, { pdpDesignUrl: "https:relative" }]) {
    assert.equal(BuildDetailsInput.safeParse(value).success, false);
  }
  assert.equal(CheckoffInput.safeParse({ action: "checkoff", version: 0, key: "unknown", status: "DONE", initials: "JT", sourceUpdatedAt: "2026-11-16T12:00:00Z" }).success, false);
});

test("checkoffs record the acting account and time independently from assignment and allow N/A and reset", () => {
  const source = "2026-11-16T12:00:00.000Z";
  const input = CheckoffInput.parse({ action: "checkoff", version: 0, key: "copy.esUS", status: "DONE", initials: "JT", sourceUpdatedAt: source });
  const now = new Date("2026-11-16T13:00:00Z");
  const first = applyCheckoff({}, input, "worker@example.com", source, now);
  assert.deepEqual(first["copy.esUS"], { status: "DONE", initials: "JT", actorEmail: "worker@example.com", at: now.toISOString(), sourceUpdatedAt: source });
  assert.equal(first.longDescription, undefined, "Language completion does not complete the designed PDP");
  assert.equal(first["copy.frCA"], undefined, "Language checkoffs are independent");
  const na = applyCheckoff(first, { ...input, key: "ingredientLabel", status: "NA" }, "worker@example.com", source, now);
  assert.equal(na.ingredientLabel.status, "NA");
  const cleared = applyCheckoff(na, { ...input, status: "TODO" }, "worker@example.com", source, now);
  assert.equal(cleared["copy.esUS"], undefined);
  assert.equal(cleared.ingredientLabel.status, "NA");
  assert.deepEqual(readCheckoffs(JSON.stringify({ ...first, malicious: { status: "DONE" } })), first);
  assert.deepEqual(readCheckoffs("bad json"), {});
});
