import { test } from "node:test";
import assert from "node:assert/strict";
import { affectedCountries, groupFindings } from "./precheckGroups";

const finding = (message: string, severity: "info" | "warning" | "error" = "warning", extra: object = {}) => ({ checkId: "x", severity, message, ...extra });

test("the same problem in several countries is one line that names them", () => {
  const groups = groupFindings([
    finding("United States Web availability is not active on the Work Request go-live date.", "warning", { detail: "go-live 1/1" }),
    finding("United States Web availability rows are currently marked unavailable."),
    finding("Canada Web availability is not active on the Work Request go-live date."),
    finding("Canada Web availability rows are currently marked unavailable.", "error"),
    finding("Canada Pricing could not be checked."),
    finding("API validation is not available for: enGB.", "info"),
    finding("Canada Web availability rows are currently marked unavailable.", "info"),
    { checkId: "y", severity: "info" as const, outcome: "pass" as const, message: "United States Web availability is active on the Work Request go-live date." },
    finding("Something with no country."),
  ]);
  assert.deepEqual(groups.map((g) => [g.text, g.countries, g.severity]), [
    ["Web availability rows are currently marked unavailable", ["US", "Canada"], "error"],
    ["Web availability is not active on the Work Request go-live date", ["US", "Canada"], "warning"],
    ["Pricing could not be checked", ["Canada"], "warning"],
    ["Something with no country", [], "warning"],
    ["API validation is not available for: enGB", [], "info"],
  ]);
  assert.deepEqual(groupFindings([finding("Canada Web availability rows are currently marked unavailable.", "info")]).map((g) => g.severity), ["info"]);
  assert.equal(groups[1].detail, "go-live 1/1");
  assert.deepEqual(affectedCountries(groups), ["US", "Canada"]);
  assert.deepEqual(groupFindings([]), []);
});
