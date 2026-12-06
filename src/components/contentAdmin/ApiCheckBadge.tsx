import type { ContentSku } from "@/lib/contentAdmin/types";

/**
 * The result of the SKU API precheck on a row: passed, issues found, or incomplete (it could not be checked fully), with the findings
 * in its tooltip. A result that is out of date (the SKU, its date or its markets changed since) says so instead of showing as a pass.
 * Shows nothing until a precheck has been run, so unchecked rows are not cluttered with "not checked" on every line.
 */
export default function ApiCheckBadge({ item }: { item: Pick<ContentSku, "precheck" | "precheckStale"> }) {
  const check = item.precheck;
  if (!check) return null;
  const open = check.findings.filter((f) => f.outcome !== "pass");
  const issues = open.filter((f) => f.severity !== "info").length;
  const [label, tone] = item.precheckStale
    ? ["API: recheck", "amber"]
    : check.status === "PASSED" ? ["API ✓", "green"]
    : check.status === "CONFLICT" ? [`API: ${issues} issue${issues === 1 ? "" : "s"}`, "red"]
    : ["API: incomplete", "amber"];
  const colors: Record<string, string> = {
    green: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
    amber: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
    red: "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200",
  };
  const title = [
    item.precheckStale ? "The SKU, its date or its markets changed since this was checked. Run the precheck again." : "",
    open.length ? open.map((f) => f.message).join("\n") : "Web availability, price and points are set up for the go-live date.",
    `Checked ${new Date(check.checkedAt).toLocaleString()}`,
  ].filter(Boolean).join("\n");
  return <span className={`ml-1 rounded px-1.5 py-0.5 text-xs font-medium ${colors[tone]}`} title={title}>{label}</span>;
}
