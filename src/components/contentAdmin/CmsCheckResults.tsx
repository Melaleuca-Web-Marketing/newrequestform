"use client";
import CmsThumbnail from "./CmsThumbnail";
import { cmsCheckLabel } from "@/lib/contentAdmin/cmsCheck";
import { PAGE_ORDER, stepLabel, stepPage } from "@/lib/contentAdmin/stepLabels";
import type { ContentSku } from "@/lib/contentAdmin/types";

const TONE = { match: "text-emerald-800 dark:text-emerald-300", mismatch: "text-red-800 dark:text-red-300", missing: "text-amber-800 dark:text-amber-300", unchecked: "text-muted-foreground" } as const;
const WORD = { match: "Matches", mismatch: "Differs", missing: "Not built yet", unchecked: "Not checked" } as const;

/** The CMS check on one row, grouped by the CMS page each step is entered on and named the way the checklist names it. */
export default function CmsCheckResults({ item }: { item: ContentSku }) {
  const steps = Object.entries(item.cmsCheck?.steps ?? {});
  const groups = PAGE_ORDER.map((page) => [page, steps.filter(([key]) => stepPage(key) === page)] as const).filter(([, list]) => list.length);
  return <div className="space-y-3">
    {!!item.cmsCheck?.images.length && <CmsThumbnail images={item.cmsCheck.images} size={140} label={`SKU ${item.sku}`} />}
    <p className="text-sm font-medium">{cmsCheckLabel(item)}</p>
    {item.cmsCheck && <p className="text-xs text-muted-foreground">Checked {new Date(item.cmsCheck.checkedAt).toLocaleString()} by {item.cmsCheck.actorEmail}</p>}
    {item.cmsCheckStale && <p className="text-sm text-amber-800 dark:text-amber-300">The request changed since this check. Check again.</p>}
    <details className="text-xs text-muted-foreground">
      <summary className="cursor-pointer">What this checks</summary>
      <p className="mt-1">Copy, savings, stamp, facets, images and the Hidden setting, read from the CMS and compared with the request. It does not check dates, the BOM, categories or the coupon code. Reads are cached for a few minutes; the button reads fresh.</p>
    </details>
    {groups.map(([page, list]) => <section key={page} aria-label={page} className="space-y-1">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{page}</h4>
      <ul className="space-y-1">{list.map(([step, s]) => <li key={step} className="rounded-lg border p-2 text-sm">
        <p className={TONE[s.outcome]}><span className="font-medium">{stepLabel(step)}</span> · {WORD[s.outcome]}</p>
        {s.outcome !== "match" && <p className="mt-1 text-xs text-muted-foreground">{s.message}</p>}
      </li>)}</ul>
    </section>)}
  </div>;
}
