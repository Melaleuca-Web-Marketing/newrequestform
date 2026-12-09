import { test } from "node:test";
import assert from "node:assert/strict";
import { CONTENT_AUTHORS, ownerInitials, ownerOptions } from "./authors";

test("the author dropdown offers the team, plus a current author who is not on it", () => {
  assert.deepEqual(ownerOptions(""), [...CONTENT_AUTHORS]);
  assert.deepEqual(ownerOptions("Jeff Torres"), [...CONTENT_AUTHORS]);
  assert.deepEqual(ownerOptions("  Pat Example "), [...CONTENT_AUTHORS, "Pat Example"]);
  assert.equal(new Set(CONTENT_AUTHORS).size, CONTENT_AUTHORS.length, "no name is listed twice");
});

test("initials come from the first and last name", () => {
  assert.deepEqual(["Jeff Torres", "Christian Guevara Landaverde", "Cher", ""].map(ownerInitials), ["JT", "CL", "CH", ""]);
});
