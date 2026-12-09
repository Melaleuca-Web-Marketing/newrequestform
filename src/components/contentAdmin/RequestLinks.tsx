"use client";

import Link from "next/link";
import { Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { openableOriginalLink } from "@/lib/import/originalLink";
import type { ContentSku } from "@/lib/contentAdmin/types";

/** Where a SKU's request lives: the request form in SharePoint (or wherever its link points) when there is one, otherwise its page in the app. */
export function requestTarget(item: ContentSku): { href: string; where: string } {
  if (item.origin === "import" && item.importInfo) {
    return item.importInfo.originalUrl
      ? { href: openableOriginalLink(item.importInfo.originalUrl), where: "request form" }
      : { href: `/content-admin/imports?row=${item.importInfo.rowId}`, where: "imported request" };
  }
  return { href: `/workRequest/${item.requestId}`, where: "request" };
}

const hostOf = (link: string) => { try { return new URL(link).hostname.toLowerCase(); } catch { return ""; } };

/**
 * The request form for a SKU: what it is and which version, buttons to open it in a new tab and copy its link, a link to its review page in
 * the app, and where the copy is kept (SharePoint, another link, or only in the app).
 */
export default function RequestLinks({ item }: { item: ContentSku }) {
  const { href, where } = requestTarget(item);
  const info = item.origin === "import" ? item.importInfo : undefined;
  async function copy() {
    try {
      await navigator.clipboard.writeText(new URL(href, window.location.origin).toString());
      toast.success(`Link to the ${where} copied.`);
    } catch {
      toast.error("Copy was unavailable.");
    }
  }
  const button = "inline-flex h-7 items-center gap-1 rounded border px-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground";
  const kept = !info ? "" : !info.originalUrl ? "In app only" : hostOf(info.originalUrl).endsWith(".sharepoint.com") ? "In SharePoint" : "Linked file";
  return <div className="space-y-1">
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-muted-foreground">{info ? "Request form" : `Request #${item.requestId}`}</span>
      {info && <span className="rounded bg-muted px-1.5 py-0.5 font-medium tabular-nums" title={`Version ${info.version} of ${info.sourceFile}`}>v{info.version}</span>}
      {info?.pendingVersion && <span className="rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200" title={`Changes: ${info.pendingChanges.join(", ") || "none tracked"}`}>v{info.pendingVersion} pending</span>}
    </div>
    <div className="flex flex-wrap items-center gap-1">
      <a href={href} target="_blank" rel="noopener noreferrer" className={button} title={`Open the ${where} in a new tab`} aria-label={`Open the ${where} for SKU ${item.sku} in a new tab`}><ExternalLink aria-hidden className="h-3.5 w-3.5" />Open</a>
      <button type="button" onClick={() => void copy()} className={button} title={`Copy the link to the ${where}`} aria-label={`Copy the link to the ${where} for SKU ${item.sku}`}><Copy aria-hidden className="h-3.5 w-3.5" /><span className="sr-only">Copy link</span></button>
      {info && <Link className="px-1 text-xs text-primaryCol underline-offset-2 hover:underline" href={`/content-admin/imports?row=${info.rowId}`} title="Review the imported request in the app">Details</Link>}
    </div>
    {kept && <p className="text-[11px] text-muted-foreground">{kept}</p>}
  </div>;
}
