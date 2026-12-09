import { test } from "node:test";
import assert from "node:assert/strict";
import type { SkuPrecheck } from "./precheck";
import { displayDay, earlyOpeningText, earlyOpenings, webStartAdvice } from "./webStart";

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

test("a Web channel that starts before the go-live date is an early opening, even when its availability flag is off", () => {
  // SKU 60304: go-live Jan 2, Web rows start Jan 1 (and are marked unavailable).
  const sku60304 = webStartAdvice(precheck({ "United States": [row("2027-01-01", "2040-12-31", false)], Canada: [row("2027-01-01", "2040-12-31", false)] }), "2026-12-09");
  assert.deepEqual(earlyOpenings(sku60304, "2027-01-02"), [
    { market: "US", start: "2027-01-01", daysEarly: 1, live: false },
    { market: "Canada", start: "2027-01-01", daysEarly: 1, live: false },
  ]);
  assert.equal(earlyOpeningText(earlyOpenings(sku60304, "2027-01-02")[0], "2027-01-02"), "US opens Jan 1, 2027, 1 day before go-live (Jan 2, 2027)");
  // On the go-live date is right; after it is the API's own conflict; open now with go-live ahead is early and live.
  assert.deepEqual(earlyOpenings(webStartAdvice(precheck({ "United States": [row("2027-01-02", null)] }), "2026-12-09"), "2027-01-02"), []);
  assert.deepEqual(earlyOpenings(webStartAdvice(precheck({ "United States": [row("2027-01-03", null)] }), "2026-12-09"), "2027-01-02"), []);
  const live = earlyOpenings(webStartAdvice(precheck({ "United States": [row("2026-11-01", null)] }), "2026-12-09"), "2027-01-02");
  assert.deepEqual(live.map((e) => [e.market, e.daysEarly, e.live]), [["US", 62, true]]);
  assert.deepEqual(earlyOpenings(null, "2027-01-02"), []);
  assert.deepEqual(earlyOpenings(sku60304, null), []);
  // Rows that ended, or no Web row, are not early openings.
  assert.deepEqual(earlyOpenings(webStartAdvice(precheck({ "United States": [row("2026-01-01", "2026-06-30")], Canada: [] }), "2026-12-09"), "2027-01-02"), []);
});

test("dates read as a short day", () => {
  assert.equal(displayDay("2027-01-02"), "Jan 2, 2027");
});
