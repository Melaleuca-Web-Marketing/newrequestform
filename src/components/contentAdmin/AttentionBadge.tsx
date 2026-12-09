import { attentionItems, checksPassed, worstLevel, type AttentionItem } from "@/lib/contentAdmin/attention";
import type { ContentSku } from "@/lib/contentAdmin/types";

const COLORS = {
  red: "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200",
  amber: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  green: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
};
const DOT = { red: "bg-red-600", amber: "bg-amber-500", info: "bg-slate-400" } as const;

/**
 * The one indicator on a row: "Needs attention · N" (red or amber) with the reasons in its tooltip, or "Checks passed" when the SKU API
 * and the CMS check both pass. It replaces the separate API, CMS and content-warning badges. Clicking it opens the SKU.
 */
export default function AttentionBadge({ item, onOpen, className: extra = "ml-1" }: { item: ContentSku; onOpen?: () => void; className?: string }) {
  const items = attentionItems(item);
  const actionable = items.filter((i) => i.level !== "info");
  const level = worstLevel(actionable);
  if (!actionable.length && !checksPassed(item)) return null;
  const label = actionable.length ? `Needs attention · ${actionable.length}` : "Checks passed";
  const color = level ? COLORS[level === "info" ? "amber" : level] : COLORS.green;
  const title = (items.length ? items.map((i) => `• ${i.text}`).join("\n") : "The SKU API precheck passed and the CMS matches the request.") + (onOpen ? "\nClick to open." : "");
  const className = `${extra} rounded px-1.5 py-0.5 text-xs font-medium ${color}`;
  return onOpen
    ? <button type="button" onClick={onOpen} title={title} className={`${className} hover:opacity-80`}>{label}</button>
    : <span title={title} className={className}>{label}</span>;
}

/** The same list, written out, for the top of the SKU's detail view. */
export function AttentionSummary({ items }: { items: AttentionItem[] }) {
  if (!items.length) return null;
  return <ul aria-label="Needs attention" className="space-y-1 rounded-lg border bg-muted/30 p-3 text-sm">
    {items.map((i, index) => <li key={index} className="flex items-start gap-2"><span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[i.level]}`} /><span>{i.text}</span></li>)}
  </ul>;
}

/** The key for the CMS check marks next to each step. */
export function CmsLegend({ items }: { items: ContentSku[] }) {
  if (!items.some((i) => i.cmsCheck)) return null;
  return <p className="mt-1 text-[13px] leading-5 text-foreground/80"><span className="font-semibold text-emerald-700 dark:text-emerald-300">✓</span> matches the CMS · <span className="font-semibold text-red-700 dark:text-red-300">⚠</span> differs from the request · <span className="font-semibold text-amber-700 dark:text-amber-300">…</span> not built in the CMS yet · <span className="font-semibold">?</span> not checked · <span className="rounded border border-sky-200 bg-sky-50 px-1 text-sky-800 dark:bg-sky-950 dark:text-sky-200">blue</span> ticked by the CMS check, <span className="rounded border border-emerald-200 bg-emerald-50 px-1 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">green</span> ticked by a person. Hover a mark for the detail.</p>;
}
