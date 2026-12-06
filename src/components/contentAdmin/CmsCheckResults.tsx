"use client";
import { cmsCheckLabel } from "@/lib/contentAdmin/cmsCheck";
import CmsThumbnail from "./CmsThumbnail";
import type { ContentSku } from "@/lib/contentAdmin/types";

const TONE = { match: "text-emerald-800 dark:text-emerald-300", mismatch: "text-red-800 dark:text-red-300", missing: "text-amber-800 dark:text-amber-300", unchecked: "text-muted-foreground" } as const;
const WORD = { match: "Matches", mismatch: "Differs", missing: "Not built yet", unchecked: "Not checked" } as const;

/** The CMS check on one row, step by step. */
export default function CmsCheckResults({ item }: { item: ContentSku }) {
  const steps = Object.entries(item.cmsCheck?.steps ?? {});
  return <div className="space-y-3">
    {!!item.cmsCheck?.images.length && <CmsThumbnail images={item.cmsCheck.images} size={140} label={`SKU ${item.sku}`} />}
    <p className="text-sm font-medium">{cmsCheckLabel(item)}</p>
    {item.cmsCheck && <p className="text-xs text-muted-foreground">Checked {new Date(item.cmsCheck.checkedAt).toLocaleString()} by {item.cmsCheck.actorEmail}</p>}
    {item.cmsCheckStale && <p className="text-sm text-amber-800 dark:text-amber-300">The request changed since this check. Check again.</p>}
    <p className="text-xs text-muted-foreground">Reads the SKU and its family from the CMS and compares copy, savings, stamp, facets, images and the Hidden setting with the request. It does not check dates, the BOM, categories or the coupon code. Results are cached for a few minutes; this button reads fresh.</p>
    {!!steps.length && <ul className="max-h-72 space-y-1 overflow-auto">{steps.map(([step, s]) => <li key={step} className="rounded-lg border p-2 text-sm"><p className={TONE[s.outcome]}><span className="font-medium">{step}</span> · {WORD[s.outcome]}</p>{s.outcome !== "match" && <p className="mt-1 text-xs text-muted-foreground">{s.message}</p>}</li>)}</ul>}
  </div>;
}
