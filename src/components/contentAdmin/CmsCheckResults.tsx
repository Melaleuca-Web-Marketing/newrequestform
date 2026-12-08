"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import CmsThumbnail from "./CmsThumbnail";
import CopyButton from "./CopyButton";
import { cmsCheckLabel, cmsFindingReview, reviewableCmsFinding, type CmsReviewAction } from "@/lib/contentAdmin/cmsCheck";
import { PAGE_ORDER, stepLabel, stepPage } from "@/lib/contentAdmin/stepLabels";
import type { ContentSku } from "@/lib/contentAdmin/types";

const TONE = { match: "text-emerald-800 dark:text-emerald-300", mismatch: "text-red-800 dark:text-red-300", missing: "text-amber-800 dark:text-amber-300", unchecked: "text-muted-foreground" } as const;
const WORD = { match: "Matches", mismatch: "Differs", missing: "Not built yet", unchecked: "Not checked" } as const;
const MARKET = { enUS: "United States", enCA: "Canada", esMX: "Mexico" } as const;

function RequestValues({ item, step }: { item: ContentSku; step: string }) {
  const rows = (item.packet?.sections ?? []).filter((section) => section.id !== "translation")
    .flatMap((section) => section.rows.filter((row) => row.step === step && row.value.trim() && !row.optional));
  const values = [...new Map(rows.map((row) => [JSON.stringify([row.field, row.value]), row])).values()];
  if (!values.length) return null;
  return <details className="mt-2 text-xs">
    <summary className="cursor-pointer text-primaryCol">Show values to enter in CMS</summary>
    <ul className="mt-2 divide-y rounded-md border">{values.map((row, index) => <li key={index} className="flex items-start justify-between gap-3 p-2">
      <div className="min-w-0 space-y-1"><p className="font-medium">{row.field}</p><p className="whitespace-pre-wrap break-words">{row.value}</p>{row.note && <p className="text-muted-foreground">{row.note}</p>}</div>
      <CopyButton text={row.value} what={row.field} />
    </li>)}</ul>
    <a className="mt-2 inline-block text-primaryCol underline" href={item.tracking.cmsUrl || "https://ctuscms.melaleuca.net/"} target="_blank" rel="noopener noreferrer">Open CMS to enter values</a>
  </details>;
}

function FindingReview({ item, step, disabled, onReview }: {
  item: ContentSku; step: string; disabled: boolean; onReview: (input: CmsReviewAction) => Promise<ContentSku | null>;
}) {
  const [decision, setDecision] = useState<"CONFIRMED" | "EXCEPTION" | null>(null);
  const [reason, setReason] = useState("");
  const result = item.cmsCheck?.steps[step];
  const evidence = result?.evidence;
  const review = cmsFindingReview(item.cmsCheck, step);
  if (!evidence || !reviewableCmsFinding(result)) return null;
  const locked = disabled || item.cmsCheckStale;
  async function save(value: CmsReviewAction["decision"]) {
    if (!evidence || locked) return;
    if (await onReview({ action: "cms-review", key: step, version: item.tracking.version, evidence, decision: value, reason: value === "REOPEN" ? "" : reason.trim() })) {
      setDecision(null);
      setReason("");
    }
  }
  const title = review?.decision === "EXCEPTION" ? "Exception accepted" : "Manually confirmed";
  return <div className="mt-2 space-y-2 text-xs">
    {review ? <div className="flex flex-wrap items-start justify-between gap-2 rounded-md bg-muted p-2">
      <div><p className="font-medium">{title}</p><p className="text-muted-foreground">{review.actorEmail} · {new Date(review.at).toLocaleString()}</p>{review.reason && <p className="mt-1 whitespace-pre-wrap break-words">{review.reason}</p>}</div>
      <Button type="button" size="sm" variant="outline" disabled={locked} onClick={() => void save("REOPEN")}>Reopen finding</Button>
    </div> : decision ? <form className="space-y-2 rounded-md border p-2" aria-label={`Review ${stepLabel(step)}`} onSubmit={(event) => { event.preventDefault(); void save(decision); }}>
      <label className="block space-y-1"><span>{decision === "EXCEPTION" ? "Reason for exception" : "Confirmation note (optional)"}</span>
        <Textarea rows={2} maxLength={1000} required={decision === "EXCEPTION"} value={reason} disabled={locked} onChange={(event) => setReason(event.target.value)} />
      </label>
      <div className="flex gap-2"><Button type="submit" size="sm" disabled={locked || (decision === "EXCEPTION" && !reason.trim())}>{decision === "EXCEPTION" ? "Save exception" : "Save confirmation"}</Button><Button type="button" size="sm" variant="ghost" disabled={disabled} onClick={() => { setDecision(null); setReason(""); }}>Cancel</Button></div>
    </form> : <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" variant="outline" disabled={locked} onClick={() => setDecision("CONFIRMED")}>Confirm manually</Button>
      <Button type="button" size="sm" variant="ghost" disabled={locked} onClick={() => setDecision("EXCEPTION")}>Accept exception</Button>
    </div>}
  </div>;
}

function SkuFacets({ item }: { item: ContentSku }) {
  const saved = item.cmsCheck?.skuFacets;
  if (item.kind !== "sku" && !Object.values(saved?.markets ?? {}).some((facets) => facets?.length)) return null;
  return <section aria-label="Saved SKU facets and refiners" className="space-y-2">
    <h4 className="text-sm font-semibold">Saved SKU facets and refiners</h4>
    {!saved ? <p className="text-xs text-muted-foreground">Run Verify against CMS to load the SKU assignments.</p>
      : saved.message ? <p className="text-xs text-muted-foreground">{saved.message}</p>
      : <div className="grid gap-2 sm:grid-cols-2">{(Object.keys(MARKET) as (keyof typeof MARKET)[]).map((market) => {
        const facets = saved.markets[market];
        if (facets === undefined) return null;
        return <section key={market} aria-label={MARKET[market]} className="rounded-lg border p-3 text-xs">
          <h5 className="mb-2 font-semibold">{MARKET[market]}</h5>
          {facets === null ? <p className="text-muted-foreground">The CMS returned no facet data for this market.</p>
            : !facets.length ? <p className="text-muted-foreground">No facets are assigned.</p>
            : <ul className="space-y-2">{facets.map((facet, index) => <li key={`${facet.id ?? facet.name}-${index}`}>
              <p className="break-words font-medium">{facet.name || "Unnamed facet"}{facet.id !== null && <span className="ml-1 font-normal text-muted-foreground">#{facet.id}</span>}</p>
              {facet.refiners.length ? <ul className="ml-3 mt-0.5 list-disc pl-2">{facet.refiners.map((refiner, refinerIndex) => <li key={`${refiner.id ?? refiner.name}-${refinerIndex}`} className="break-words">
                {refiner.name || "Unnamed refiner"}{refiner.id !== null && <span className="ml-1 text-muted-foreground">#{refiner.id}</span>}
              </li>)}</ul> : <p className="ml-3 text-muted-foreground">No refiners assigned.</p>}
            </li>)}</ul>}
        </section>;
      })}</div>}
  </section>;
}

/** The CMS check on one row, grouped by the CMS page each step is entered on and named the way the checklist names it. */
export default function CmsCheckResults({ item, disabled, onReview }: { item: ContentSku; disabled: boolean; onReview: (input: CmsReviewAction) => Promise<ContentSku | null> }) {
  const steps = Object.entries(item.cmsCheck?.steps ?? {});
  const groups = PAGE_ORDER.map((page) => [page, steps.filter(([key]) => stepPage(key) === page)] as const).filter(([, list]) => list.length);
  return <div className="space-y-3">
    {!!item.cmsCheck?.images.length && <CmsThumbnail images={item.cmsCheck.images} size={140} label={`SKU ${item.sku}`} />}
    <p className="text-sm font-medium">{cmsCheckLabel(item)}</p>
    {item.cmsCheck && <p className="text-xs text-muted-foreground">Checked {new Date(item.cmsCheck.checkedAt).toLocaleString()} by {item.cmsCheck.actorEmail}</p>}
    {item.cmsCheckStale && <p className="text-sm text-amber-800 dark:text-amber-300">Expected CMS values changed. Check again.</p>}
    {!item.cmsCheckStale && steps.some(([, step]) => (step.outcome === "mismatch" || step.outcome === "missing") && !step.evidence) && <p className="text-xs text-muted-foreground">Run Verify against CMS to enable review actions on these findings.</p>}
    <details className="text-xs text-muted-foreground">
      <summary className="cursor-pointer">What this checks</summary>
      <p className="mt-1">Copy, savings, stamp, facets, images and the Hidden setting, read from the CMS and compared with the build values. It does not check dates, the BOM, categories or the coupon code. Reads are cached for a few minutes; the button reads fresh.</p>
    </details>
    <SkuFacets item={item} />
    {groups.map(([page, list]) => <section key={page} aria-label={page} className="space-y-1">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{page}</h4>
      <ul className="space-y-1">{list.map(([step, s]) => <li key={step} className="rounded-lg border p-2 text-sm">
        <p className={TONE[s.outcome]}><span className="font-medium">{stepLabel(step)}</span> · {WORD[s.outcome]}</p>
        {s.outcome !== "match" && <p className="mt-1 text-xs text-muted-foreground">{s.message}</p>}
        {(s.outcome === "missing" || s.outcome === "mismatch") && <RequestValues item={item} step={step} />}
        <FindingReview key={s.evidence ?? step} item={item} step={step} disabled={disabled} onReview={onReview} />
      </li>)}</ul>
    </section>)}
  </div>;
}
