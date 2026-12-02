import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultSprintMonth, RequestSprintInput, resolveSprintMonth } from "./sprints";

test("the default sprint is the previous calendar month, including January rollover", () => {
  assert.equal(defaultSprintMonth("2027-01-02"), "2026-12");
  assert.equal(defaultSprintMonth("2026-12-01"), "2026-11");
  assert.equal(defaultSprintMonth("2027-01-31"), "2026-12");
  assert.equal(defaultSprintMonth("2028-02-29"), "2028-01");
  assert.equal(defaultSprintMonth(new Date("2027-01-02T00:00:00Z")), "2026-12");
  assert.equal(defaultSprintMonth(null), null);
  assert.equal(defaultSprintMonth("bad date"), null);
  assert.equal(defaultSprintMonth(new Date("bad date")), null);
});

test("SKU overrides take precedence, inherited SKUs follow the request, and explicit unassigned stays unassigned", () => {
  const due = "2027-01-02";
  assert.equal(resolveSprintMonth(due, null), "2026-12");
  assert.equal(resolveSprintMonth(due, "2026-11"), "2026-11");
  assert.equal(resolveSprintMonth(due, "2026-11", { sprintOverride: false, sprintMonth: null }), "2026-11");
  assert.equal(resolveSprintMonth(due, "2026-11", { sprintOverride: true, sprintMonth: "2027-02" }), "2027-02");
  assert.equal(resolveSprintMonth(due, "2026-11", { sprintOverride: true, sprintMonth: null }), null);
  assert.equal(resolveSprintMonth(null, "2026-11"), "2026-11");
});

test("request sprint updates accept automatic mode and valid months with a concurrency timestamp", () => {
  const expectedUpdatedAt = "2026-11-16T12:00:00.000Z";
  assert.equal(RequestSprintInput.safeParse({ sprintMonth: null, expectedUpdatedAt }).success, true);
  assert.equal(RequestSprintInput.safeParse({ sprintMonth: "2026-12", expectedUpdatedAt }).success, true);
  for (const sprintMonth of ["2026-13", "2026-00", "0000-01", "December", "2026-12-01"]) {
    assert.equal(RequestSprintInput.safeParse({ sprintMonth, expectedUpdatedAt }).success, false);
  }
  assert.equal(RequestSprintInput.safeParse({ sprintMonth: "2026-12" }).success, false);
});
