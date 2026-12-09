import type { SkuPrecheck } from "./precheck";

const MARKET_NAMES: Record<string, string> = { "United States": "US", Canada: "Canada", Mexico: "Mexico" };

export type WebState = "live" | "scheduled" | "expired" | "unavailable" | "none";
export interface WebStart {
  market: string;
  state: WebState;
  /** The date the Web channel starts: when it did (live), or when it will (scheduled, or the row's date when it is marked unavailable). Null when there is none to give. */
  start: string | null;
  /** When the live row ends, if it does. */
  end: string | null;
}

const NEGATIVE_INFINITY = "0000-00-00";
const POSITIVE_INFINITY = "9999-99-99";

/**
 * Advice on when each market's Web sales channel opens, from the rows the SKU API returned with the precheck. It is advisory: the Live SKU
 * step stays a manual check. A SKU that is already live on the web must not be changed in the CMS until just before its go-live date, because
 * the changes show to customers at once. Dates are compared as YYYY-MM-DD. Null when the precheck predates this information (run it again).
 */
export function webStartAdvice(precheck: SkuPrecheck | null | undefined, today: string): WebStart[] | null {
  if (!precheck?.web) return null;
  return Object.entries(precheck.web).map(([label, rows]) => {
    const market = MARKET_NAMES[label] ?? label;
    if (!rows.length) return { market, state: "none" as const, start: null, end: null };
    const open = rows.filter((row) => row.available === true);
    if (!open.length) {
      // The rows exist but none is marked available: the start date is still the one to know, and the flag is what to fix.
      const earliest = rows.map((row) => row.startDate).filter((d): d is string => Boolean(d)).sort()[0] ?? null;
      return { market, state: "unavailable" as const, start: earliest, end: null };
    }
    const live = open.filter((row) => (row.startDate ?? NEGATIVE_INFINITY) <= today && (row.endDate ?? POSITIVE_INFINITY) >= today);
    if (live.length) {
      const row = live.reduce((best, current) => ((current.startDate ?? NEGATIVE_INFINITY) < (best.startDate ?? NEGATIVE_INFINITY) ? current : best));
      return { market, state: "live" as const, start: row.startDate, end: row.endDate };
    }
    const upcoming = open.filter((row) => (row.startDate ?? NEGATIVE_INFINITY) > today).sort((a, b) => (a.startDate ?? "").localeCompare(b.startDate ?? ""));
    if (upcoming.length) return { market, state: "scheduled" as const, start: upcoming[0].startDate, end: upcoming[0].endDate };
    return { market, state: "expired" as const, start: null, end: null };
  });
}

/** Whether the SKU is already live on the web in any market while its go-live date is still ahead: changes should wait until just before it. */
export function liveBeforeGoLive(advice: WebStart[] | null, goLiveDate: string | null, today: string): boolean {
  if (!advice || !goLiveDate) return false;
  return goLiveDate.slice(0, 10) > today && advice.some((market) => market.state === "live");
}

/** "Jan 2, 2027" for a YYYY-MM-DD date. */
export const displayDay = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
