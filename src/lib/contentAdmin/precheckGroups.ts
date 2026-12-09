import type { SkuPrecheck } from "./precheck";

const COUNTRY_NAMES: Record<string, string> = { "United States": "US", Canada: "Canada", Mexico: "Mexico" };
const COUNTRY_PREFIX = /^(United States|Canada|Mexico)\s+([\s\S]*)$/;

export interface FindingGroup {
  /** What is wrong, without the country and the closing full stop. */
  text: string;
  /** The countries it applies to, in the order they were found. Empty when the finding is not about one country. */
  countries: string[];
  /** "info" lines explain a problem (they are not problems of their own) and do not count toward the countries with a problem. */
  severity: "info" | "warning" | "error";
  /** The longer explanation the API gave, for the first finding in the group. */
  detail?: string;
}

/**
 * The problems an API precheck found, with the same problem in several countries joined into one ("Web availability rows are currently marked
 * unavailable: US, Canada") instead of repeated once per country. Passing findings are left out; problems come before explanations.
 */
export function groupFindings(findings: SkuPrecheck["findings"]): FindingGroup[] {
  const groups = new Map<string, FindingGroup>();
  for (const finding of findings) {
    if (finding.outcome === "pass") continue;
    const match = COUNTRY_PREFIX.exec(finding.message);
    const text = (match ? match[2] : finding.message).replace(/\.\s*$/, "");
    const country = match ? COUNTRY_NAMES[match[1]] : "";
    const existing = groups.get(text);
    if (existing) {
      if (country && !existing.countries.includes(country)) existing.countries.push(country);
      if (finding.severity === "error" || (finding.severity === "warning" && existing.severity === "info")) existing.severity = finding.severity;
    } else {
      groups.set(text, { text, countries: country ? [country] : [], severity: finding.severity, ...(finding.detail ? { detail: finding.detail } : {}) });
    }
  }
  const order = { error: 0, warning: 1, info: 2 } as const;
  return [...groups.values()].sort((a, b) => order[a.severity] - order[b.severity]);
}

/** The countries that have any problem, for the one-line summary. */
export const affectedCountries = (groups: FindingGroup[]): string[] => [...new Set(groups.filter((group) => group.severity !== "info").flatMap((group) => group.countries))];
