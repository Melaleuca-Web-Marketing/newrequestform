import { test } from "node:test";
import assert from "node:assert/strict";
import { AUTO_INITIALS, advancesToReceived, applyAutoCheckoffs, familyIdToFill, isAutoStep, translationArrived } from "./autoCheckoff";
import type { Checkoff } from "./buildSheet";
import type { CmsStepResult } from "./cmsCheck";

const NOW = new Date("2026-12-07T18:00:00.000Z");
const SOURCE = "2026-12-07T12:00:00.000Z";
const fingerprints = { "copy.enUS": "a", "copy.enCA": "b", "savings.enUS": "c", stamp: "d", hidden: "e", productImage: "f", facets: "g", liveSku: "h" };
const step = (outcome: CmsStepResult["outcome"]): CmsStepResult => ({ outcome, message: "" });
const person = (initials = "JT", status: Checkoff["status"] = "DONE"): Checkoff => ({ status, initials, actorEmail: "jt@example.com", at: "2026-12-01T00:00:00.000Z", sourceUpdatedAt: SOURCE, fingerprint: "old" });
const run = (current: Record<string, Checkoff>, steps: Record<string, CmsStepResult>) => applyAutoCheckoffs(current, steps, fingerprints, SOURCE, "checker@example.com", NOW);

test("only the steps the CMS check verifies against the request can be ticked automatically", () => {
  for (const key of ["copy.enUS", "copy.frCA", "savings.enCA", "stamp", "hidden", "incrementalSku", "couponCode"]) assert.equal(isAutoStep(key), true, key);
  for (const key of ["productImage", "familyImage", "ingredientLabel", "facets", "configurable", "defaultCategory", "categoryList", "sortOrder", "longDescription", "liveSku"]) assert.equal(isAutoStep(key), false, key);
});

test("a step the CMS matches is ticked CMS, with the request data it was checked against", () => {
  const { checkoffs, ticked, cleared } = run({}, { "copy.enUS": step("match"), stamp: step("match"), "copy.enCA": step("mismatch") });
  assert.deepEqual(Object.keys(checkoffs).sort(), ["copy.enUS", "stamp"]);
  assert.deepEqual(checkoffs["copy.enUS"], { status: "DONE", initials: AUTO_INITIALS, actorEmail: "checker@example.com", at: NOW.toISOString(), sourceUpdatedAt: SOURCE, fingerprint: "a", auto: true });
  assert.deepEqual([ticked.sort(), cleared], [["copy.enUS", "stamp"], []]);
});

test("the steps that need a person are never ticked, even when the check passes them", () => {
  const { checkoffs } = run({}, { productImage: step("match"), facets: step("match"), liveSku: step("match") });
  assert.deepEqual(checkoffs, {});
});

test("a step the request does not have is not ticked", () => {
  assert.deepEqual(run({}, { "copy.frCA": step("match"), couponCode: step("match") }).checkoffs, {}, "no fingerprint for the step, so the request has no such step");
});

test("a person's tick, N/A or clear is never overwritten, whatever the CMS says", () => {
  const mine = { "copy.enUS": person("JT"), stamp: person("AB", "NA") };
  const matching = run(mine, { "copy.enUS": step("match"), stamp: step("match") });
  assert.deepEqual(matching.checkoffs, mine);
  assert.deepEqual(matching.ticked, []);
  const contradicting = run(mine, { "copy.enUS": step("mismatch"), stamp: step("missing") });
  assert.deepEqual(contradicting.checkoffs, mine, "a person's tick stays even when the CMS differs");
  // A step a person cleared has no tick, so the CMS can tick it again.
  assert.deepEqual(Object.keys(run({}, { hidden: step("match") }).checkoffs), ["hidden"]);
});

test("an automatic tick is refreshed while the CMS matches, and taken back when the CMS differs or has nothing; unreadable is not evidence", () => {
  const auto: Checkoff = { status: "DONE", initials: AUTO_INITIALS, actorEmail: "old@example.com", at: "2026-12-01T00:00:00.000Z", sourceUpdatedAt: "2026-12-01T00:00:00.000Z", fingerprint: "stale", auto: true };
  const current = { "copy.enUS": auto, "copy.enCA": auto, "savings.enUS": auto, stamp: auto };
  const result = run(current, { "copy.enUS": step("match"), "copy.enCA": step("mismatch"), "savings.enUS": step("missing"), stamp: step("unchecked") });
  assert.deepEqual(Object.keys(result.checkoffs).sort(), ["copy.enUS", "stamp"]);
  assert.deepEqual([result.checkoffs["copy.enUS"].actorEmail, result.checkoffs["copy.enUS"].fingerprint, result.checkoffs["copy.enUS"].sourceUpdatedAt, result.checkoffs.stamp.actorEmail], ["checker@example.com", "a", SOURCE, "old@example.com"], "a matching step is refreshed to the current request; an unreadable one is left as it was");
  assert.deepEqual([result.ticked, result.cleared.sort()], [[], ["copy.enCA", "savings.enUS"]]);
});

test("the Family ID cell is filled from the CMS only when it is empty and the SKU is in exactly one family", () => {
  assert.equal(familyIdToFill("", [4460]), "4460");
  assert.equal(familyIdToFill("  ", [4460]), "4460");
  assert.equal(familyIdToFill("4373", [4460]), null, "a value a person entered is never replaced");
  assert.equal(familyIdToFill("", []), null, "the SKU is in no family yet");
  assert.equal(familyIdToFill("", [1, 2]), null, "more than one: a person chooses");
});

test("the translation has arrived when every translated language the SKU needs is in the CMS, and the status only moves forward to Received", () => {
  const steps = (...outcomes: CmsStepResult["outcome"][]) => ({ "copy.esUS": step(outcomes[0]), "copy.frCA": step(outcomes[1]) });
  assert.equal(translationArrived(["esUS", "frCA"], steps("match", "match")), true);
  assert.equal(translationArrived(["esUS", "frCA"], steps("match", "missing")), false, "one language is still waiting");
  assert.equal(translationArrived(["esUS", "frCA"], steps("match", "mismatch")), false);
  assert.equal(translationArrived([], {}), false, "nothing was expected to be translated");
  assert.equal(translationArrived(undefined, steps("match", "match")), false);
  assert.equal(advancesToReceived("NOT_STARTED", true), true);
  assert.equal(advancesToReceived("REQUESTED", true), true);
  assert.equal(advancesToReceived("RECEIVED", true), false, "already there");
  assert.equal(advancesToReceived("NOT_REQUIRED", true), false, "a person said it is not needed");
  assert.equal(advancesToReceived("REQUESTED", false), false);
});
