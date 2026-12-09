"use client";
import type { ContentSku } from "@/lib/contentAdmin/types";
import { precheckLabel } from "@/lib/contentAdmin/precheck";
import { cmsCheckLabel } from "@/lib/contentAdmin/cmsCheck";
import { affectedCountries, groupFindings } from "@/lib/contentAdmin/precheckGroups";

const shortTime = (iso: string) => new Date(iso).toLocaleString([], { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });
const DOT = { bad: "bg-red-600", warn: "bg-amber-500", good: "bg-emerald-500", none: "bg-slate-300" } as const;

/**
 * What the automatic checks found, under a row's own notes: one line for the SKU API precheck (with the countries that have a problem), one for
 * the CMS check, and the Kit Details reminder only for a kit. Open it for the problems themselves, with the same problem in several countries
 * joined into one line.
 */
export function PrecheckNotes({ item }: { item: ContentSku }) {
  const groups = item.precheck ? groupFindings(item.precheck.findings) : [];
  const countries = affectedCountries(groups);
  const api = !item.precheck ? null
    : item.precheckStale ? { tone: "warn" as const, text: "API: recheck needed" }
    : item.precheck.status === "PASSED" ? { tone: "good" as const, text: "API checks passed" }
    : item.precheck.status === "INCOMPLETE" ? { tone: "warn" as const, text: "API check incomplete" }
    : { tone: "bad" as const, text: `API conflicts${countries.length ? ` · ${countries.join(", ")}` : ""}` };
  const cms = item.cmsCheck ? cmsCheckLabel(item) : null;
  const cmsTone = !item.cmsCheck ? "none" : item.cmsCheckStale ? "warn" : cms === "Matches the CMS" ? "good" : /differ/.test(cms ?? "") ? "bad" : "warn";
  const kit = item.build.configurable === "YES";
  if (!api && !cms && !kit) return null;
  return <details className="group mt-2 border-t pt-2 text-xs text-muted-foreground">
    <summary className="flex cursor-pointer list-none flex-col gap-1 marker:hidden [&::-webkit-details-marker]:hidden">
      {api && <span className="flex items-center gap-1.5"><span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${DOT[api.tone]}`} /><span className="text-foreground">{api.text}</span></span>}
      {cms && <span className="flex items-center gap-1.5"><span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${DOT[cmsTone]}`} /><span className="text-foreground">{/CMS/.test(cms) ? cms : `CMS: ${cms.charAt(0).toLowerCase() + cms.slice(1)}`}</span></span>}
      {kit && <span className="flex items-center gap-1.5"><span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${DOT.warn}`} />Kit Details: manual review</span>}
      <span className="text-primaryCol group-open:hidden">Show details</span>
      <span className="hidden text-primaryCol group-open:inline">Hide details</span>
    </summary>
    <div className="mt-2 space-y-1.5">
      {groups.length ? <ul className="space-y-1">{groups.map((group) => <li key={group.text} title={group.detail} className={group.severity === "info" ? "italic" : undefined}>
        {group.text}{group.countries.length ? <span className="text-foreground">: {group.countries.join(", ")}</span> : null}
      </li>)}</ul> : item.precheck?.status === "PASSED" ? <p>Web, price and points setup passed.</p> : null}
      <p>{[item.precheck ? `API checked ${shortTime(item.precheck.checkedAt)}` : "", item.cmsCheck ? `CMS checked ${shortTime(item.cmsCheck.checkedAt)}` : ""].filter(Boolean).join(" · ")}</p>
    </div>
  </details>;
}
export default function SkuPrecheckResults({ item }: { item: ContentSku }) {
  return <div className="space-y-3">
    <p className="text-sm font-medium">{precheckLabel(item)}</p>
    {item.precheck && <p className="text-xs text-muted-foreground">Checked {new Date(item.precheck.checkedAt).toLocaleString()} by {item.precheck.actorEmail}</p>}
    {item.precheckStale && <p className="text-sm text-amber-800 dark:text-amber-300">SKU content or the request go-live date changed. Run the precheck again.</p>}
    <p className="text-xs text-muted-foreground">Uses the request form’s Global Product Information rules for Web Sales Channels, pricing and points. Checks date coverage; it does not compare price or points amounts with the request. Kit Details, CMS setup and live pages require separate review.</p>
    <ul className="max-h-72 space-y-2 overflow-auto">{item.precheck?.findings.map((f, index) => <li className="rounded-lg border p-3 text-sm" key={`${f.checkId}-${index}`}><p className={f.outcome === "pass" ? "text-emerald-800 dark:text-emerald-300" : f.severity === "info" ? "text-muted-foreground" : "text-amber-800 dark:text-amber-300"}>{f.outcome === "pass" ? "Passed" : f.severity === "info" ? "Incomplete" : "Issue"}: {f.message}</p>{f.detail && <p className="mt-1 text-xs text-muted-foreground">{f.detail}</p>}</li>)}</ul>
  </div>;
}
