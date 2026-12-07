"use client";

import CopyButton from "./CopyButton";
import { normalizeText } from "@/lib/contentAdmin/cmsCheck";
import type { CopyBlock } from "@/lib/contentAdmin/types";

const FIELDS = [["name", "product name"], ["short", "short description"], ["long", "long description"]] as const;

/**
 * One language's copy from the request, in a sheet cell: the product name and short description with copy buttons, the long description
 * folded away, and the unit. For Canadian English it says which fields differ from the US text (Canada's short description may differ
 * when the request calls for it).
 */
export default function CopyCell({ block, us, what }: { block: CopyBlock; us?: CopyBlock; what: string }) {
  const differs = us ? FIELDS.filter(([key]) => normalizeText(block[key]) !== normalizeText(us[key])).map(([, name]) => name) : [];
  return <div className="space-y-1.5 text-left text-xs">
    <div className="flex items-start justify-between gap-1">
      <span className="font-medium" title={block.name}>{block.name || <span className="text-red-700 dark:text-red-300">Name missing</span>}</span>
      {block.name && <CopyButton text={block.name} what={`${what} product name`} />}
    </div>
    <div className="flex items-start justify-between gap-1">
      <span className="line-clamp-3 text-muted-foreground" title={block.short}>{block.short || <span className="text-red-700 dark:text-red-300">Short description missing</span>}</span>
      {block.short && <CopyButton text={block.short} what={`${what} short description`} />}
    </div>
    {block.long && <details className="rounded border bg-muted/30 px-2 py-1">
      <summary className="cursor-pointer text-muted-foreground">Long description ({block.long.length.toLocaleString()} characters)</summary>
      <div className="mt-1 flex items-start justify-between gap-1"><p className="max-h-40 overflow-auto whitespace-pre-wrap">{block.long}</p><CopyButton text={block.long} what={`${what} long description`} /></div>
    </details>}
    {block.unit && <p className="text-muted-foreground">Unit: {block.unit}</p>}
    {us && (differs.length
      ? <p className="rounded bg-sky-100 px-1.5 py-0.5 text-sky-900 dark:bg-sky-950 dark:text-sky-200">Differs from US: {differs.join(", ")}</p>
      : <p className="text-muted-foreground">Same as US</p>)}
  </div>;
}
