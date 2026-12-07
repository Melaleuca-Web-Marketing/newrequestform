"use client";

import { Copy } from "lucide-react";
import { toast } from "sonner";

/** A small copy-to-clipboard button for a value the author has to type into the CMS. */
export default function CopyButton({ text, what, className = "" }: { text: string; what: string; className?: string }) {
  async function copy(event: React.MouseEvent) {
    event.stopPropagation();
    try { await navigator.clipboard.writeText(text); toast.success(`${what} copied.`); }
    catch { toast.error("Copy was unavailable. Select the text to copy it."); }
  }
  return <button type="button" onClick={copy} aria-label={`Copy ${what}`} title={`Copy ${what}`}
    className={`shrink-0 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground ${className}`}><Copy className="h-3.5 w-3.5" /></button>;
}
