import { test } from "node:test";
import assert from "node:assert/strict";
import type { SkuPrecheck } from "./precheck";
import { displayDay, liveBeforeGoLive, webStartAdvice } from "./webStart";

const precheck = (web: SkuPrecheck["web"]): SkuPrecheck => ({ status: "PASSED", checkedAt: "2026-12-09T10:00:00.000Z", actorEmail: "a@b.c", fingerprint: "f", findings: [], web });
const row = (startDate: string | null, endDate: string | null, available: boolean | null = true) => ({ startDate, endDate, available });

test("each market is live, scheduled, expired, unavailable or has no Web row", () => {
  const advice = webStartAdvice(precheck({
    "United States": [row("2026-11-01", "2027-12-31")],
    Canada: [row("2027-01-02", null), row("2027-03-01", null)],
    Mexico: [],
  }), "2026-12-09")!;
  assert.deepEqual(advice, [
    { market: "US", state: "live", start: "2026-11-01", end: "2027-12-31" },
    { market: "Canada", state: "scheduled", start: "2027-01-02", end: null },
    { market: "Mexico", state: "none", start: null, end: null },
  ]);
  const others = webStartAdvice(precheck({ "United States": [row("2026-01-01", "2026-06-30")], Canada: [row("2027-01-03", null, false), row("2027-02-01", null, false)], Mexico: [row(null, null)] }), "2026-12-09")!;
  assert.deepEqual(others.map((m) => [m.market, m.state, m.start]), [["US", "expired", null], ["Canada", "unavailable", "2027-01-03"], ["Mexico", "live", null]]);
  assert.equal(webStartAdvice(precheck(undefined), "2026-12-09"), null, "a precheck from before this information has none");
  assert.equal(webStartAdvice(null, "2026-12-09"), null);
});

test("live before the go-live date is what warns against building early", () => {
  const live = webStartAdvice(precheck({ "United States": [row("2026-11-01", null)] }), "2026-12-09");
  assert.equal(liveBeforeGoLive(live, "2027-01-02", "2026-12-09"), true);
  assert.equal(liveBeforeGoLive(live, "2026-12-09", "2026-12-09"), false, "on its go-live day it is meant to be live");
  assert.equal(liveBeforeGoLive(live, null, "2026-12-09"), false);
  const later = webStartAdvice(precheck({ "United States": [row("2027-01-02", null)] }), "2026-12-09");
  assert.equal(liveBeforeGoLive(later, "2027-01-02", "2026-12-09"), false);
  assert.equal(liveBeforeGoLive(null, "2027-01-02", "2026-12-09"), false);
});

test("dates read as a short day", () => {
  assert.equal(displayDay("2027-01-02"), "Jan 2, 2027");
});
