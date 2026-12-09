"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AlertCircle, AlertTriangle, ChevronLeft, ChevronRight, Info, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { sanitizeRichTextHtml } from "@/lib/richText";
import { formatSprintMonth } from "@/lib/contentAdmin/sprints";
import { MARKET_INFO, SHORT_DESCRIPTION_GUIDELINE, isProvisionalKey, type ParseIssue, type SkuRequest } from "@/lib/import/skuModel";
import { isVipEntity } from "@/lib/import/skuModel";
import { isCouponEntity, isIncrementalEntity, type IncrementalCulture, type IncrementalMarket, type IncrementalRequest } from "@/lib/import/incrementalRequest";
import type { ImportRowSummary } from "@/lib/import/stage.server";
import StatusDot from "./StatusDot";
import OriginalActions, { type ArchiveInfo } from "./OriginalActions";

type RowDetail = {
  /** Whether the app kept a copy of the file, and where it is linked from outside the app. */
  hasOriginal: boolean;
  originalUrl: string;
  archive?: ArchiveInfo;
  id: number;
  status: string;
  updatedAt: string;
  parsed: SkuRequest | IncrementalRequest;
  issues: ParseIssue[];
  changes: string[];
};

function Group({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="space-y-3 border-b px-5 py-5 last:border-b-0">
      <div className="flex items-baseline justify-between gap-3"><h3 className="text-sm font-semibold">{title}</h3>{aside}</div>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 py-2 text-sm sm:grid-cols-[9.5rem_1fr] sm:gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

const INCREMENTAL_ROWS: { culture: IncrementalCulture; market: IncrementalMarket; label: string }[] = [
  { culture: "enUS", market: "US", label: "US English" },
  { culture: "esUS", market: "US", label: "US Spanish" },
  { culture: "enCA", market: "CA", label: "Canada English" },
  { culture: "frCA", market: "CA", label: "Canada French" },
  { culture: "esMX", market: "MX", label: "MX Spanish" },
  { culture: "enGB", market: "UK", label: "UK English" },
  { culture: "enIE", market: "EU", label: "IE English" },
  { culture: "nlNL", market: "EU", label: "NL Dutch" },
  { culture: "deDE", market: "EU", label: "AT/DE German" },
  { culture: "ltLT", market: "EU", label: "LT Lithuanian" },
  { culture: "plPL", market: "PL", label: "PL Polish" },
];
/** The markets each region's request can be offered in; a request lists only its own region's languages. */
const REGION_MARKETS: Record<"na" | "mx" | "eu", IncrementalMarket[]> = { na: ["US", "CA"], mx: ["MX"], eu: ["UK", "EU", "PL"] };
const CURRENCY_SYMBOL: Partial<Record<IncrementalMarket, string>> = { UK: "£", EU: "€" };
const money = (value: number | null | undefined, market: IncrementalMarket) =>
  value == null ? "—" : market === "PL" ? `${value.toFixed(2)} zł` : `${CURRENCY_SYMBOL[market] ?? "$"}${value.toFixed(2)}`;

/** What the review shows for an Incremental: the title customers see in each language, the savings, and the reference fields. */
type IncrementalCorrect = (changes: { markets?: ("US" | "CA")[]; titles?: Partial<Record<IncrementalCulture, string>> }) => Promise<boolean>;

function IncrementalBody({ request, row, sourceRow, canCorrect = false, busy = false, onCorrect }: {
  request: IncrementalRequest; row: ImportRowSummary; sourceRow: React.ReactNode; canCorrect?: boolean; busy?: boolean; onCorrect?: IncrementalCorrect;
}) {
  const [editing, setEditing] = useState<IncrementalCulture | null>(null);
  const [draft, setDraft] = useState("");
  const [marketDraft, setMarketDraft] = useState<("US" | "CA")[] | null>(null);
  const correction = request.correction;
  const list = (values: string[]) => (values.length ? values.join(", ") : "—");
  const mexico = request.markets.includes("MX");
  const europe = request.markets.some((m) => m === "UK" || m === "EU" || m === "PL");
  const region = mexico ? "mx" : europe ? "eu" : "na";
  const promotion = request.promotion;
  const coupon = request.coupon;
  return (
    <>
      {request.cancelled && (
        <p role="status" className="mx-5 mt-5 rounded-lg border border-slate-300 bg-slate-100 p-3 text-sm dark:border-slate-700 dark:bg-slate-900">
          <strong>Cancelled.</strong> This {coupon ? "coupon" : "incremental"} was struck through in the request, so there is nothing to build. It is kept here so the cancellation stays visible.
        </p>
      )}
      {promotion && promotion.specialRequests.length > 0 && (
        <div role="note" className="mx-5 mt-5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <p className="font-medium">Special requests on the form</p>
          {promotion.specialRequests.map((line, i) => <p key={i}>{line}</p>)}
        </div>
      )}
      <Group title="Titles" aside={<span className="text-xs text-muted-foreground">Shown to customers in the cart</span>}>
        <dl className="divide-y">
          {/* Each region lists its own languages; a market the request is not offered in is said so, not left blank. */}
          {INCREMENTAL_ROWS.filter(({ market }) => REGION_MARKETS[region].includes(market)).map(({ culture, market, label }) => (
            <Row key={culture} label={label}>
              {!request.markets.includes(market)
                ? <span className="text-muted-foreground">Not offered in {MARKET_INFO[market].label}</span>
                : editing === culture
                  ? <form className="flex flex-wrap items-center gap-2" onSubmit={async (e) => { e.preventDefault(); if (await onCorrect?.({ titles: { [culture]: draft } })) setEditing(null); }}>
                    <Input autoFocus aria-label={`${label} title`} className="h-8 min-w-64 flex-1" value={draft} maxLength={500} disabled={busy} onChange={(e) => setDraft(e.target.value)} />
                    <Button type="submit" size="sm" className="h-8" disabled={busy || draft.trim() === (request.titles[culture] ?? "")}>Save</Button>
                    <Button type="button" size="sm" variant="ghost" className="h-8" disabled={busy} onClick={() => setEditing(null)}>Cancel</Button>
                  </form>
                  : <span className="flex flex-wrap items-baseline gap-x-2">
                    <span>{request.titles[culture] || <span className="text-red-700 dark:text-red-300">Missing</span>}</span>
                    {canCorrect && <button type="button" className="text-xs text-primaryCol underline" onClick={() => { setDraft(request.titles[culture] ?? ""); setEditing(culture); }} aria-label={`Edit ${label} title`}>Edit</button>}
                    {correction?.titles && culture in correction.titles && <span className="basis-full text-xs text-muted-foreground">Corrected. The uploaded file said: {correction.titles[culture] ? `"${correction.titles[culture]}"` : "nothing"}</span>}
                  </span>}
            </Row>
          ))}
          {region === "na" && (canCorrect || correction?.markets) && (() => {
            const offered = marketDraft ?? request.markets.filter((m): m is "US" | "CA" => m === "US" || m === "CA");
            const changed = marketDraft !== null && marketDraft.join() !== request.markets.join();
            return <Row label="Offered in">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                {(["US", "CA"] as const).map((market) => <label key={market} className="inline-flex items-center gap-1.5">
                  <input type="checkbox" disabled={!canCorrect || busy} checked={offered.includes(market)} onChange={(e) => setMarketDraft((["US", "CA"] as const).filter((m) => (m === market ? e.target.checked : offered.includes(m))))} />
                  {MARKET_INFO[market].label}
                </label>)}
                {changed && <>
                  <Button type="button" size="sm" className="h-8" disabled={busy || !marketDraft?.length} onClick={async () => { if (marketDraft && (await onCorrect?.({ markets: marketDraft }))) setMarketDraft(null); }}>Save markets</Button>
                  <Button type="button" size="sm" variant="ghost" className="h-8" disabled={busy} onClick={() => setMarketDraft(null)}>Cancel</Button>
                </>}
              </div>
              {correction?.markets && <span className="mt-0.5 block text-xs text-muted-foreground">Corrected. The uploaded file offered {correction.markets.map((m) => MARKET_INFO[m].label).join(" and ")}.</span>}
              {canCorrect && !correction?.markets && <span className="mt-0.5 block text-xs text-muted-foreground">Untick a country this SKU is not sold in. A market added back needs its titles.</span>}
            </Row>;
          })()}
          {mexico && <Row label="English source"><span className="text-muted-foreground">{request.sourceTitle || "—"}</span><span className="mt-0.5 block text-xs text-muted-foreground">Not shown to customers; the text the Spanish title was written from.</span></Row>}
        </dl>
      </Group>
      <Group title={coupon ? "Pack Savings" : "Savings"} aside={<span className="text-xs text-muted-foreground">{coupon ? "Added to the CMS; the title also states it" : "Incrementals have no savings field; the amount is in the title"}</span>}>
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground"><tr><th className="py-1 text-left font-medium">Market</th>{request.prices && <th className="py-1 text-right font-medium">{coupon ? "Price" : "PC price"}</th>}<th className="py-1 text-right font-medium">{coupon ? "Pack Savings" : "PC savings column"}</th><th className="py-1 text-right font-medium">Stated in title</th></tr></thead>
          <tbody className="divide-y">
            {request.markets.map((m) => (
              <tr key={m}>
                <td className="py-2">{MARKET_INFO[m].label} <span className="text-xs text-muted-foreground">{MARKET_INFO[m].currency}</span></td>
                {request.prices && <td className="py-2 text-right tabular-nums">{money(request.prices[m], m)}</td>}
                <td className="py-2 text-right tabular-nums">{money(request.savings[m], m)}</td>
                <td className="py-2 text-right tabular-nums">{money(request.titleSavings[m], m)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Group>
      {coupon && (
        <Group title="Coupon" aside={<span className="text-xs text-muted-foreground">The code goes in the CMS Tips &amp; Tricks field</span>}>
          <dl className="divide-y">
            <Row label="Coupon code"><span className="font-mono text-base font-semibold tracking-wide">{coupon.code || <span className="text-red-700 dark:text-red-300">Missing</span>}</span>{coupon.code && <span className="ml-2 text-xs text-muted-foreground">{coupon.code.length} characters</span>}</Row>
            <Row label="Runs">{coupon.startDate ?? "—"} to {coupon.endDate ?? "—"}</Row>
            <Row label="Max redemptions">{coupon.maxRedemptions ?? "—"}</Row>
            {request.points != null && <Row label="Points">{request.points}</Row>}
          </dl>
        </Group>
      )}
      {promotion && (
        <Group title="Promotion">
          <dl className="divide-y">
            <Row label="Name">{promotion.name || "—"}</Row>
            <Row label="Runs">{promotion.startDate ?? "—"} to {promotion.endDate ?? "—"}</Row>
            <Row label="Type">{promotion.type || "—"}</Row>
            <Row label="Where">{promotion.location || "—"}{promotion.customerType ? ` · ${promotion.customerType}` : ""}</Row>
            <Row label="Contact">{promotion.contact || "—"}</Row>
            {request.productGroup && <Row label="Product group">{request.productGroup}</Row>}
            {request.points != null && <Row label="Points">{request.points}</Row>}
          </dl>
        </Group>
      )}
      <Group title="Details">
        <dl className="divide-y">
          <Row label="Sprint">{row.sprintMonth ? formatSprintMonth(row.sprintMonth) : "Unassigned"}</Row>
          <Row label="Product detail page">Hidden (the CMS Hidden toggle is on)</Row>
          <Row label="Configurable / F-SKU">{request.configurable || "—"}</Row>
          {!europe && <Row label="BOM">{request.bom || "—"}{request.quantity !== null && <span className="ml-2 text-xs text-muted-foreground">quantity {request.quantity}</span>}</Row>}
          {europe && request.quantity !== null && <Row label="Quantity">{request.quantity}</Row>}
          {!europe && <Row label="Accessories">{list(request.accessories)}</Row>}
          <Row label="Image SKUs">{list(request.imageSkus)}</Row>
          {!europe && <Row label="Disqualifying SKUs">{list(request.disqualifyingSkus)}</Row>}
          {sourceRow}
        </dl>
      </Group>
    </>
  );
}

export default function ImportRowDetail({ row, position, onClose, onStep, onAdvance, onStatusChanged }: {
  row: ImportRowSummary;
  position: { index: number; total: number } | null;
  onClose: () => void;
  onStep: (delta: number) => void;
  onAdvance: () => void;
  onStatusChanged: (change: Pick<ImportRowSummary, "id" | "status" | "updatedAt"> & Partial<Pick<ImportRowSummary, "label" | "errorCount" | "warningCount" | "issues">>) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [detail, setDetail] = useState<RowDetail | null>(null);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmErrors, setConfirmErrors] = useState(false);
  const [tab, setTab] = useState<"review" | "content">("review");
  const [variantId, setVariantId] = useState("");
  const [nameDraft, setNameDraft] = useState<string | null>(null);

  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    let cancelled = false;
    // A link that opens straight into a request can reach this fetch before the profile cookie is synced after load, so a
    // 403 gets one more try.
    const load = async () => {
      const first = await fetch(`/api/content-admin/imports/rows/${row.id}`);
      if (first.status !== 403) return first;
      await new Promise((resolve) => setTimeout(resolve, 1200));
      return fetch(`/api/content-admin/imports/rows/${row.id}`);
    };
    load()
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Unable to load this request.");
        if (!cancelled) setDetail(data);
      })
      .catch((e) => !cancelled && setLoadError(e instanceof Error ? e.message : "Unable to load this request."));
    return () => { cancelled = true; };
  }, [row.id]);

  // Left/right arrows move through the list while reviewing.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (busy || e.metaKey || e.ctrlKey || e.altKey || (e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable=true]"))) return;
      if (e.key === "ArrowRight") onStep(1);
      if (e.key === "ArrowLeft") onStep(-1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onStep]);

  async function setStatus(status: "STAGED" | "ACCEPTED" | "REJECTED", acknowledgeErrors = false) {
    if (!detail) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/content-admin/imports/rows/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, expectedUpdatedAt: detail.updatedAt, acknowledgeErrors }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save this review.");
      setDetail({ ...detail, status: data.row.status, updatedAt: data.row.updatedAt });
      onStatusChanged(data.row);
      setConfirmErrors(false);
      toast.success(`${isProvisionalKey(row.entityKey) ? row.label || "Request" : row.entityKey} ${status === "ACCEPTED" ? "accepted" : status === "REJECTED" ? "rejected" : "returned to review"}`);
      if (status !== "STAGED") onAdvance();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Unable to save this review.");
    } finally {
      setBusy(false);
    }
  }

  async function correctIncremental(changes: Parameters<IncrementalCorrect>[0]): Promise<boolean> {
    if (!detail || busy) return false;
    setBusy(true);
    try {
      const response = await fetch(`/api/content-admin/imports/rows/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "correct-incremental", expectedUpdatedAt: detail.updatedAt, ...changes }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save the correction.");
      setDetail({ ...detail, parsed: data.parsed, issues: data.issues, updatedAt: data.row.updatedAt });
      onStatusChanged({ ...data.row, issues: data.issues });
      toast.success("Correction saved.");
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Unable to save the correction.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveProductName(e: React.FormEvent, currentVariantId: string) {
    e.preventDefault();
    if (!detail || busy || nameDraft === null) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/content-admin/imports/rows/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "correct-product-name", expectedUpdatedAt: detail.updatedAt,
          variantId: currentVariantId, productName: nameDraft,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save the product name.");
      setDetail({ ...detail, parsed: data.parsed, issues: data.issues, updatedAt: data.row.updatedAt });
      onStatusChanged({ ...data.row, issues: data.issues });
      setNameDraft(null);
      toast.success("Product name corrected.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Unable to save the product name.");
    } finally {
      setBusy(false);
    }
  }

  // A Coupon is shown like an Incremental (a hidden SKU with a title per language), plus its code, dates and Pack Savings.
  const isIncremental = isIncrementalEntity(row.entityType) || isCouponEntity(row.entityType);
  // A VIP special is a hidden SKU: it has no short or long description, so the Content tab does not show them.
  const isVip = isVipEntity(row.entityType);
  const sourceRow = (
    <Row label="Source">
      <span className="text-muted-foreground">{row.sourceFolder ? `${row.sourceFolder} / ` : ""}{row.sourceFile}</span>
      {detail && (
        <div className="mt-2">
          <OriginalActions rowId={row.id} sourceFile={row.sourceFile} hasOriginal={detail.hasOriginal} url={detail.originalUrl} onLinkChanged={(originalUrl) => setDetail((d) => (d ? { ...d, originalUrl } : d))} archive={detail.archive} onArchiveChanged={(archive, originalUrl) => setDetail((d) => (d ? { ...d, archive, originalUrl: originalUrl ?? d.originalUrl } : d))} />
        </div>
      )}
    </Row>
  );
  const incremental = detail && isIncremental ? (detail.parsed as IncrementalRequest) : null;
  const p = detail && !isIncremental ? (detail.parsed as SkuRequest) : undefined;
  const marked = (field: string) => (p?.highlights[field] ? <span className="ml-1 text-amber-500" title="Highlighted in the source workbook" aria-label="highlighted in the source workbook">●</span> : null);
  const errors = detail?.issues.filter((i) => i.severity === "error") ?? [];
  const warnings = detail?.issues.filter((i) => i.severity === "warning") ?? [];
  const soft = detail?.issues.filter((i) => i.severity === "info") ?? [];
  const status = detail?.status ?? row.status;
  const changedAfterAccepted = row.current && row.version > 1 && row.previousStatus === "ACCEPTED";
  const variant = p?.variants.find((v) => v.id === variantId) ?? p?.variants[0];
  const longHtml = variant ? sanitizeRichTextHtml(variant.longDescriptionHtml) : "";
  const shortText = variant?.shortDescription ?? "";
  const noSku = isProvisionalKey(row.entityKey);
  const canCorrectName = row.current && row.entityType === "SKU" && (status === "ACCEPTED" || status === "STAGED");
  const canCorrectIncremental = row.current && (row.entityType === "INCREMENTAL" || row.entityType === "INCREMENTAL_MX") && (status === "ACCEPTED" || status === "STAGED") && !incremental?.cancelled;
  const heading = row.label || (noSku ? "Request with no SKU yet" : `SKU ${row.entityKey}`);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="import-row-title"
      onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }}
      onClick={(e) => { if (e.target === dialog.current && !busy) onClose(); }}
      className="m-0 ml-auto flex h-dvh max-h-dvh w-[min(720px,100vw)] max-w-none flex-col overflow-hidden rounded-none border-0 border-l bg-background p-0 text-foreground shadow-2xl backdrop:bg-black/40"
    >
      <header className="flex items-start gap-3 border-b px-5 py-4">
        <div className="min-w-0 flex-1">
          <h2 id="import-row-title" className="truncate text-lg font-semibold">{heading}</h2>
          <p className="mt-0.5 truncate text-sm text-muted-foreground">
            {noSku ? "No SKU yet" : `SKU ${row.entityKey}`}{row.version > 1 ? ` · Version ${row.version}` : ""} · {row.markets.join(" · ") || "No markets"} · Go live {row.launchDate ?? "not supplied"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {position && <span className="mr-1 text-xs tabular-nums text-muted-foreground" aria-live="polite">{position.index + 1} of {position.total}</span>}
          <Button type="button" variant="ghost" size="sm" aria-label="Previous request" title="Previous (left arrow)" disabled={busy || !position || position.index === 0} onClick={() => onStep(-1)}><ChevronLeft className="h-4 w-4" /></Button>
          <Button type="button" variant="ghost" size="sm" aria-label="Next request" title="Next (right arrow)" disabled={busy || !position || position.index >= position.total - 1} onClick={() => onStep(1)}><ChevronRight className="h-4 w-4" /></Button>
          <Button type="button" variant="ghost" size="sm" aria-label="Close review" title="Close (Esc)" onClick={onClose} disabled={busy}><X className="h-4 w-4" /></Button>
        </div>
      </header>

      <div className="flex min-h-[3.5rem] flex-wrap items-center justify-between gap-3 border-b bg-muted/30 px-5 py-2.5" aria-label="Review actions">
        <StatusDot status={status} />
        {!detail ? null : confirmErrors ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm">{errors.length} error{errors.length === 1 ? "" : "s"}. Accept anyway?</span>
            <Button size="sm" disabled={busy} onClick={() => setStatus("ACCEPTED", true)}>Accept</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirmErrors(false)}>Cancel</Button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            {status !== "STAGED" && <Button size="sm" variant="ghost" disabled={busy} onClick={() => setStatus("STAGED")}>Undo</Button>}
            <Button size="sm" variant="outline" disabled={busy || status === "REJECTED"} onClick={() => setStatus("REJECTED")}>Reject</Button>
            <Button size="sm" disabled={busy || status === "ACCEPTED" || !row.current} onClick={() => (errors.length ? setConfirmErrors(true) : setStatus("ACCEPTED"))}>Accept</Button>
          </div>
        )}
      </div>

      {!isIncremental && (
        <div className="flex gap-6 border-b px-5" role="tablist" aria-label="Sections">
          {([["review", "Review"], ["content", "Content"]] as const).map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => { setNameDraft(null); setTab(key); }} className={`-mb-px border-b-2 py-3 text-sm transition-colors ${tab === key ? "border-foreground font-medium" : "border-transparent text-muted-foreground hover:text-foreground"}`}>{label}</button>
          ))}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {loadError && <p role="alert" className="m-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{loadError}</p>}
        {!detail && !loadError && <p className="p-5 text-sm text-muted-foreground">Loading…</p>}

        {detail && (p || incremental) && tab === "review" && (
          <>
            {isVip && (
              <p role="status" className="mx-5 mt-5 rounded-lg border border-violet-200 bg-violet-50 p-3 text-sm text-violet-950 dark:border-violet-900 dark:bg-violet-950 dark:text-violet-100">
                <strong>EU VIP SKU.</strong> A hidden SKU with the VIP stamp. It is not shown on a product page, so it has no short or long description.
              </p>
            )}
            {p?.aiExtracted && (
              <p role="status" className="mx-5 mt-5 rounded-lg border border-violet-200 bg-violet-50 p-3 text-sm text-violet-950 dark:border-violet-900 dark:bg-violet-950 dark:text-violet-100">
                Extracted by an AI assistant{p.aiExtracted.sourceDocument ? <> from <strong>{p.aiExtracted.sourceDocument}</strong></> : ""}, not read by a template. Check each field against the original document before accepting.
              </p>
            )}
            {(changedAfterAccepted || !row.current) && (
              <div className="space-y-2 px-5 pt-5">
                {changedAfterAccepted && (
                  <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100">
                    Version {row.version - 1} was already accepted. This version changes <strong>{detail.changes.join(", ") || "no tracked fields"}</strong>.
                  </p>
                )}
                {!row.current && <p role="status" className="rounded-lg border bg-muted p-3 text-sm">A newer version exists in this sprint, so this one can only be rejected.</p>}
              </div>
            )}

            {detail.issues.length > 0 ? (
              <Group title="Issues" aside={<span className="text-xs text-muted-foreground">{errors.length} errors · {warnings.length} warnings</span>}>
                <ul className="space-y-2">
                  {[...errors.map((i) => ({ i, kind: "error" as const })), ...warnings.map((i) => ({ i, kind: "warning" as const }))].map(({ i, kind }, index) => (
                    <li key={`${i.field}-${index}`} className="flex items-start gap-3 text-sm">
                      {kind === "error" ? <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-label="Error" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-label="Warning" />}
                      <span>{i.message}<span className="ml-2 text-xs text-muted-foreground">{i.field}</span></span>
                    </li>
                  ))}
                  {!errors.length && !warnings.length && <li className="text-sm text-muted-foreground">No errors or warnings.</li>}
                </ul>
                {soft.length > 0 && (
                  <details className="group text-sm">
                    <summary className="flex cursor-pointer list-none items-center gap-2 text-muted-foreground hover:text-foreground"><Info className="h-4 w-4" />{soft.length} guideline note{soft.length === 1 ? "" : "s"} (not enforced)</summary>
                    <ul className="mt-2 space-y-1.5 border-l pl-4 text-muted-foreground">{soft.map((i, index) => <li key={`${i.field}-${index}`}>{i.message}</li>)}</ul>
                  </details>
                )}
              </Group>
            ) : (
              <Group title="Issues"><p className="text-sm text-muted-foreground">No issues found.</p></Group>
            )}

            {incremental && <IncrementalBody request={incremental} row={row} sourceRow={sourceRow} canCorrect={canCorrectIncremental} busy={busy} onCorrect={correctIncremental} />}
            {p && <>
            <Group title="Savings" aside={marked("savings") ? <span className="text-xs text-muted-foreground">Highlighted in source {marked("savings")}</span> : undefined}>
              {p.savings.length ? (
                <table className="w-full text-sm">
                  <thead className="text-xs text-muted-foreground"><tr><th className="py-1 text-left font-medium">Market</th><th className="py-1 text-right font-medium">{p.savingsLabels?.amount ?? "Savings"}</th>{p.savings.some((x) => x.reference != null) && <th className="py-1 text-right font-medium">{p.savingsLabels?.reference ?? "Reference"}</th>}</tr></thead>
                  <tbody className="divide-y">{p.savings.map((x) => (
                    <tr key={x.market}>
                      <td className="py-2">{MARKET_INFO[x.market].label} <span className="text-xs text-muted-foreground">{x.currency}</span></td>
                      <td className="py-2 text-right tabular-nums">{x.amount ?? (x.text ? <span title="Could not be read as an amount">{x.text}</span> : "—")}</td>
                      {p.savings.some((y) => y.reference != null) && <td className="py-2 text-right tabular-nums text-muted-foreground">{x.reference ?? "—"}</td>}
                    </tr>
                  ))}</tbody>
                </table>
              ) : <p className="text-sm text-red-700 dark:text-red-300">No savings amount was found.</p>}
            </Group>

            <Group title="Request">
              <dl className="divide-y">
                <Row label={<>Sprint</>}>{row.sprintMonth ? formatSprintMonth(row.sprintMonth) : "Unassigned"}{marked("sku")}</Row>
                <Row label="Launch">{p.launchText || p.launchDate || "—"}</Row>
                {p.offSaleDate && <Row label="Off sale">{p.offSaleDate}</Row>}
                {p.marketDates && new Set(Object.values(p.marketDates).map((d) => `${d?.onSale}|${d?.offSale}`)).size > 1 && (
                  <Row label="Dates by market">{Object.entries(p.marketDates).map(([m, d]) => <div key={m}>{MARKET_INFO[m as keyof typeof MARKET_INFO].label}: {d?.onSale ?? "—"} to {d?.offSale ?? "ongoing"}</div>)}</Row>
                )}
                <Row label="Image"><span className="whitespace-pre-wrap">{p.images.note || "—"}</span></Row>
                {p.images.labelNote && <Row label="Label"><span className="whitespace-pre-wrap">{p.images.labelNote}</span></Row>}
                {p.keywords && p.keywords.length > 0 && <Row label="Key words">{p.keywords.join(", ")}</Row>}
                <Row label={<>Categories{marked("category")}</>}>{p.categories.length ? p.categories.map((c) => <div key={c.group}><span className="font-medium">{c.group}</span>{c.path.length ? ` › ${c.path.join(" › ")}` : ""}</div>) : p.categoriesRaw || "—"}</Row>
                <Row label={<>Facets{marked("facets")}</>}>{p.facets.length ? p.facets.map((f) => <div key={f.name}><span className="font-medium">{f.name}</span>: {f.values.join(", ") || "—"}</div>) : "—"}</Row>
                <Row label={<>Recommended ({p.recommended.length}){marked("recommended")}</>}>{p.recommended.length ? p.recommended.join(", ") : <span className="text-red-700 dark:text-red-300">None supplied</span>}</Row>
                {p.accessories.length > 0 && <Row label="Accessories">{p.accessories.join(", ")}</Row>}
                <Row label={<>Stamps{marked("stamps")}</>}>{p.stamps.join(", ") || "—"}</Row>
                {p.assetUpdates.length > 0 && <Row label="Image updates">{p.assetUpdates.join(", ")}</Row>}
                <Row label={<>Off-sale{marked("offSale")}</>}>{p.offSale ? <><span className="font-medium">{p.offSale.kind}</span>{Object.entries(p.offSale.messages).map(([k, v]) => <div key={k} className="text-xs text-muted-foreground">{k}: {v}</div>)}</> : "—"}</Row>
                {p.comments.length > 0 && <Row label="Comments"><div className="space-y-2 text-xs text-muted-foreground">{p.comments.map((c, i) => <p key={i} className="whitespace-pre-wrap">{c}</p>)}</div></Row>}
                {sourceRow}
              </dl>
            </Group>
            </>}
          </>
        )}

        {detail && p && variant && tab === "content" && (
          <div className="space-y-5 p-5">
            {p.variants.length > 1 && (
              <div className="inline-flex flex-wrap rounded-lg bg-muted p-0.5" role="group" aria-label="Language">
                {p.variants.map((v) => (
                  <button key={v.id} type="button" aria-pressed={variant.id === v.id} disabled={busy} onClick={() => { setNameDraft(null); setVariantId(v.id); }} className={`h-8 rounded-md px-3 text-sm transition-colors ${variant.id === v.id ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>{v.label}</button>
                ))}
              </div>
            )}
            <dl className="divide-y">
              <Row label={<>Product name{marked(`productName.${variant.id}`)}</>}>
                {canCorrectName && nameDraft !== null ? (
                  <form className="space-y-2" onSubmit={(e) => saveProductName(e, variant.id)}>
                    <Input aria-label="Corrected product name" autoFocus maxLength={500} required disabled={busy} value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} />
                    {variant.cultures.length > 1 && <p className="text-xs text-muted-foreground">Applies to {variant.label}.</p>}
                    <div className="flex gap-2">
                      <Button type="submit" size="sm" disabled={busy || !nameDraft.trim() || nameDraft.trim() === variant.productName}>Save product name</Button>
                      <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setNameDraft(null)}>Cancel</Button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <span>{variant.productName || "—"}</span>
                    {canCorrectName && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setNameDraft(variant.productName)}>Edit product name</Button>}
                  </div>
                )}
                {variant.productNameCorrection && <p className="mt-1 text-xs text-muted-foreground">Original import name: {variant.productNameCorrection.original || "—"}</p>}
              </Row>
              {variant.miniTitle && <Row label="Mini title">{variant.miniTitle}</Row>}
              {variant.optionName && <Row label="Option name">{variant.optionName}</Row>}
              {variant.unit && <Row label={<>Size{marked(`unitOfMeasure.${variant.id}`)}</>}>{[variant.unit.value, variant.unit.title].filter(Boolean).join(" ") || "—"}</Row>}
              {!isVip && <Row label={<>Short description{marked(`shortDescription.${variant.id}`)}</>}>
                {shortText || "—"}
                {shortText && <span className={`mt-1 block text-xs ${shortText.length > SHORT_DESCRIPTION_GUIDELINE ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground"}`}>{shortText.length} characters{shortText.length > SHORT_DESCRIPTION_GUIDELINE ? ` · guideline ${SHORT_DESCRIPTION_GUIDELINE}` : ""}</span>}
              </Row>}
            </dl>
            {!isVip && <div>
              <h3 className="mb-2 text-sm font-semibold">Long description{marked(`longDescription.${variant.id}`)}</h3>
              {longHtml
                ? <div className="space-y-2 rounded-lg border bg-card p-4 text-sm [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1" dangerouslySetInnerHTML={{ __html: longHtml }} />
                : <p className="text-sm text-red-700 dark:text-red-300">Missing for this language.</p>}
            </div>}
          </div>
        )}
      </div>
    </dialog>
  );
}
