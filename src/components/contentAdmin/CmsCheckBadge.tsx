import { cmsCheckCounts, cmsCheckLabel } from "@/lib/contentAdmin/cmsCheck";
import type { ContentSku } from "@/lib/contentAdmin/types";

/**
 * The result of comparing the CMS with the request, for the whole row: matches, N steps differ, or some steps not built there yet.
 * Shows nothing until a check has been run, like the API badge, so unchecked rows are not cluttered.
 */
export default function CmsCheckBadge({ item }: { item: Pick<ContentSku, "cmsCheck" | "cmsCheckStale"> }) {
  const check = item.cmsCheck;
  if (!check) return null;
  const { differ, pending } = cmsCheckCounts(item);
  const [label, tone] = item.cmsCheckStale ? ["CMS: recheck", "amber"] : differ ? [`CMS: ${differ} differ`, "red"] : pending ? [`CMS: ${pending} not built`, "amber"] : ["CMS ✓", "green"];
  const colors: Record<string, string> = {
    green: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
    amber: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
    red: "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200",
  };
  const lines = Object.entries(check.steps).filter(([, s]) => s.outcome !== "match").map(([step, s]) => `${step}: ${s.message}`);
  const title = [cmsCheckLabel(item), item.cmsCheckStale ? "The request changed since this was checked. Check again." : "", ...lines, `Checked ${new Date(check.checkedAt).toLocaleString()}`].filter(Boolean).join("\n");
  return <span className={`ml-1 rounded px-1.5 py-0.5 text-xs font-medium ${colors[tone]}`} title={title}>{label}</span>;
}
