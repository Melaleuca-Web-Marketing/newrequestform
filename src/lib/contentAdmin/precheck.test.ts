import { test } from "node:test";
import assert from "node:assert/strict";
import { precheckFingerprint, precheckSku } from "./precheck.server";
import { hasSkuConflict, readPrecheck, skuIssueLabel, skuIssueTypes } from "./precheck";
import { BuildDetailsInput } from "./buildSheet";
import type { TrackedSku } from "./data.server";
import type { QaSkuSetupCountrySummary, QaSkuSetupResult } from "@/lib/qa/types";
import { getSkuSetup } from "@/lib/qa/skuSetup.server";

const item = () => ({ sku: "100", updatedAt: new Date("2026-11-16Z"), workRequestItem: { workRequest: { dueDate: new Date("2027-01-02Z") } }, content: [{ culture: "enUS", onSaleDate: new Date("2027-01-02Z"), offSaleDate: null }] } as unknown as TrackedSku);
function country(): QaSkuSetupCountrySummary {
  const dates = { startDate: "2027-01-01", endDate: "2027-12-31" };
  return { culture: "enUS", country: "UnitedStates", label: "United States", found: true,
    webChannelAvailability: [{ ...dates, salesChannel: "Web", warehouse: "1", available: true }],
    pricing: [{ ...dates, priceType: "Preferred", price: 12 }], productPoints: [{ ...dates, productPointsType: "Base", value: 4 }] };
}
const lookup = (countries = [country()]) => async (): Promise<QaSkuSetupResult> => ({ sku: "100", goLiveDate: "2027-01-02", countries });

test("API precheck reuses launch-window rules and maps conflicts without overwriting manual issues", async () => {
  const passed = await precheckSku(item(), "author@example.com", lookup());
  assert.equal(passed.status, "PASSED");
  assert.equal(passed.findings.filter((f) => f.outcome === "pass").length, 3);
  // The Web channel rows are kept (by country, Web rows only) so the dashboard can say when each market opens.
  assert.deepEqual(passed.web, { "United States": [{ startDate: "2027-01-01", endDate: "2027-12-31", available: true }] });
  assert.deepEqual(readPrecheck(JSON.stringify(passed))?.web, passed.web);
  const failed = country(); failed.pricing = []; failed.productPoints = []; failed.webChannelAvailability[0].startDate = "2027-02-01";
  const precheck = await precheckSku(item(), "author@example.com", lookup([failed]));
  const view = { precheck, precheckStale: false, build: BuildDetailsInput.parse({ issueStatus: "CONFLICT", issueTypes: ["Kit Details"] }) };
  assert.equal(precheck.status, "CONFLICT");
  assert.equal(skuIssueLabel(view), "Y");
  assert.deepEqual(skuIssueTypes(view), ["Kit Details", "Web Sales Channels", "Price", "Points"]);
  assert.equal(view.build.issueTypes.join(), "Kit Details");
  assert.equal(hasSkuConflict({ ...view, build: BuildDetailsInput.parse({}), precheckStale: true }), false);
  assert.equal(skuIssueLabel({ ...view, build: BuildDetailsInput.parse({}), precheckStale: true }), "Recheck needed");
  assert.equal(readPrecheck(JSON.stringify(precheck))?.actorEmail, "author@example.com");
  assert.equal(readPrecheck("bad"), null);
});

test("API errors, unsupported or missing markets and absent dates never produce a pass", async () => {
  const unavailable = country(); unavailable.error = "Network unavailable"; unavailable.found = false;
  assert.equal((await precheckSku(item(), "author", lookup([unavailable]))).status, "INCOMPLETE");
  const eu = item(); eu.content[0].culture = "enGB";
  assert.equal((await precheckSku(eu, "author", lookup([]))).status, "INCOMPLETE");
  const empty = item(); empty.content = [];
  assert.equal((await precheckSku(empty, "author", lookup([]))).status, "INCOMPLETE");
  const noDate = item(); noDate.content[0].onSaleDate = null;
  assert.equal((await precheckSku(noDate, "author", async () => ({ ...await lookup()(), goLiveDate: null }))).status, "INCOMPLETE");
  const missing = country(); missing.found = false;
  assert.equal((await precheckSku(item(), "author", lookup([missing]))).status, "CONFLICT");
});

test("translations share one market lookup and source or go-live changes invalidate results", async () => {
  const source = item(); source.content.push({ ...source.content[0], culture: "esUS" });
  let requested: string[] = [];
  await precheckSku(source, "author", async (sku, cultures) => { assert.equal(sku, "100"); requested = cultures; return lookup()(); });
  assert.deepEqual(requested, ["enUS"]);
  const fingerprint = precheckFingerprint(source);
  source.workRequestItem!.workRequest.dueDate = new Date("2027-02-01Z");
  assert.notEqual(precheckFingerprint(source), fingerprint);
  source.updatedAt = new Date("2026-11-17Z");
  assert.notEqual(precheckFingerprint(source), fingerprint);
});

test("shared ProductService lookup normalizes country rows and records partial failures", async () => {
  const original = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = async (input) => {
    const url = new URL(String(input)); urls.push(url.href);
    assert.equal(url.searchParams.get("skus"), "100");
    if (url.searchParams.get("country") === "Canada") return new Response("unavailable", { status: 503 });
    return Response.json([{ sku: "100", productInformation: { pricing: [
      { country: "UnitedStates", priceType: "Preferred", price: 12, startDate: "2027-01-01T00:00:00", endDate: null },
      { country: "Canada", price: 99 },
    ] } }]);
  };
  try {
    const setup = await getSkuSetup("100", ["enUS", "enUS", "enCA", "enGB"], "2027-01-02");
    assert.equal(urls.length, 2);
    assert.equal(setup.goLiveDate, "2027-01-02");
    assert.deepEqual(setup.countries[0].pricing, [{ priceType: "Preferred", price: 12, startDate: "2027-01-01", endDate: null }]);
    assert.equal(setup.countries[1].found, false);
    assert.match(setup.countries[1].error!, /503/);
  } finally { globalThis.fetch = original; }
});
