"use client";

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

/** Buttons to open the request in a new tab and to copy its link. */
export default function RequestLinks({ item }: { item: ContentSku }) {
  const { href, where } = requestTarget(item);
  async function copy() {
    try {
      await navigator.clipboard.writeText(new URL(href, window.location.origin).toString());
      toast.success(`Link to the ${where} copied.`);
    } catch {
      toast.error("Copy was unavailable.");
    }
  }
  const button = "inline-flex h-7 items-center gap-1 rounded border px-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground";
  return <div className="mt-1 flex flex-wrap items-center gap-1">
    <a href={href} target="_blank" rel="noopener noreferrer" className={button} title={`Open the ${where} in a new tab`} aria-label={`Open the ${where} for SKU ${item.sku} in a new tab`}><ExternalLink aria-hidden className="h-3.5 w-3.5" />Open</a>
    <button type="button" onClick={() => void copy()} className={button} title={`Copy the link to the ${where}`} aria-label={`Copy the link to the ${where} for SKU ${item.sku}`}><Copy aria-hidden className="h-3.5 w-3.5" /><span className="sr-only">Copy link</span></button>
  </div>;
}
