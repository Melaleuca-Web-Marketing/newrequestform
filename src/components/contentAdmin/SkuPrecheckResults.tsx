"use client";
import type { ContentSku } from "@/lib/contentAdmin/types";
import { precheckLabel } from "@/lib/contentAdmin/precheck";
import { cmsCheckLabel } from "@/lib/contentAdmin/cmsCheck";

export function PrecheckNotes({ item }: { item: ContentSku }) {
  if (!item.precheck) return null;
  const issues = item.precheck.findings.filter((f) => f.outcome !== "pass");
  return <div className="mt-2 space-y-1 border-t pt-2 text-xs text-muted-foreground">
    <p className="font-medium">{precheckLabel(item)} · {new Date(item.precheck.checkedAt).toLocaleString()}</p>
    <p>{issues.length ? issues.map((f) => f.message).join(" ") : "Web, price and points setup passed."}</p>
    {item.cmsCheck && <p>{cmsCheckLabel(item)}.</p>}
    <p>Kit Details: manual review required.</p>
  </div>;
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
