import { z } from "zod";
import type { BuildDetails } from "./buildSheet";

export const PrecheckSchema = z.object({
  status: z.enum(["PASSED", "CONFLICT", "INCOMPLETE"]),
  checkedAt: z.string().datetime(), actorEmail: z.string(), fingerprint: z.string(),
  findings: z.array(z.object({ checkId: z.string(), severity: z.enum(["info", "warning", "error"]), outcome: z.literal("pass").optional(), message: z.string(), detail: z.string().optional() })),
  /** The Web sales channel rows the API returned, by country label. Absent on a precheck run before this was kept. */
  web: z.record(z.string(), z.array(z.object({ startDate: z.string().nullable(), endDate: z.string().nullable(), available: z.boolean().nullable() }))).optional(),
});
export type SkuPrecheck = z.infer<typeof PrecheckSchema>;
export function readPrecheck(json?: string | null): SkuPrecheck | null {
  try { return PrecheckSchema.parse(JSON.parse(json || "null")); } catch { return null; }
}
type IssueItem = { build: BuildDetails; precheck: SkuPrecheck | null; precheckStale: boolean };
export function precheckLabel(item: Pick<IssueItem, "precheck" | "precheckStale">) {
  return !item.precheck ? "Not prechecked" : item.precheckStale ? "Recheck needed" : ({ PASSED: "API checks passed", CONFLICT: "API conflicts", INCOMPLETE: "Precheck incomplete" }[item.precheck.status]);
}
export function skuIssueTypes(item: IssueItem): string[] {
  const types: string[] = item.build.issueStatus === "CONFLICT" ? [...item.build.issueTypes] : [];
  if (item.precheck && !item.precheckStale) for (const f of item.precheck.findings) {
    if (f.outcome === "pass" || f.severity === "info") continue;
    const type = f.checkId.startsWith("skuSetup.web") ? "Web Sales Channels" : f.checkId === "skuSetup.pricing" ? "Price" : f.checkId === "skuSetup.points" ? "Points" : "Other";
    if (!types.includes(type)) types.push(type);
  }
  return types;
}
export function hasSkuConflict(item: IssueItem) {
  return item.build.issueStatus === "CONFLICT" || Boolean(item.precheck && !item.precheckStale && item.precheck.status === "CONFLICT");
}
export function skuIssueLabel(item: IssueItem) {
  if (hasSkuConflict(item)) return "Y";
  if (item.precheckStale) return "Recheck needed";
  if (item.precheck?.status === "INCOMPLETE") return "Incomplete";
  if (item.precheck?.status === "PASSED") return item.build.issueStatus === "PASSED" ? "N" : "N · API only";
  return item.build.issueStatus === "PASSED" ? "N · manual" : "Not checked";
}

/** The cultures the product API can be asked about (US, Canada and Mexico). EU, UK and Poland have no country mapping yet. */
export const PRECHECK_CULTURES = ["enUS", "esUS", "enCA", "frCA", "esMX"];

/** Whether the SKU API can check a row: at least one of its languages is in a market the API covers. */
export const canPrecheck = (item: { markets: string[] }) => item.markets.some((c) => PRECHECK_CULTURES.includes(c));
