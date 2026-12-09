"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowUpRight, CheckCircle2, ClipboardCopy, HelpCircle, RefreshCw, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import OriginalActions from "./OriginalActions";
import BuildSheet, { Progress, Step, useAuthorInitials, type Region } from "./BuildSheet";
import IncrementalSheet from "./IncrementalSheet";
import OwnerPicker from "./OwnerPicker";
import { CONTENT_AUTHORS } from "@/lib/contentAdmin/authors";
import VipSheet from "./VipSheet";
import CouponSheet from "./CouponSheet";
import SkuPrecheckResults from "./SkuPrecheckResults";
import CmsCheckResults from "./CmsCheckResults";
import BuildView from "./BuildView";
import { AttentionSummary } from "./AttentionBadge";
import { attentionItems } from "@/lib/contentAdmin/attention";
import { canPrecheck, hasSkuConflict, precheckLabel } from "@/lib/contentAdmin/precheck";
import { canCmsCheck, cmsCheckLabel, type CmsReviewAction } from "@/lib/contentAdmin/cmsCheck";
import BuildDetailsFields from "./BuildDetailsFields";
import RequestSprintControl from "./RequestSprintControl";
import { formatSprintMonth } from "@/lib/contentAdmin/sprints";
import { useUserProfilePreferences } from "@/lib/useUserProfilePreferences";
import { descriptionSteps, type CheckoffAction } from "@/lib/contentAdmin/buildSheet";
import { stepLabel } from "@/lib/contentAdmin/stepLabels";
import {
  CMS_STATES, TRANSLATION_STATES, TESTING_STATES, incrementalRegion, isBuildComplete, stepProgress, validationLabel,
  type IncrementalRegion,
  type ContentSku, type TrackingForm,
} from "@/lib/contentAdmin/types";

const controlClass = "h-9 rounded-md border border-input bg-background px-3 text-sm";
type TrackingUpdate = TrackingForm | { action: "validate" | "precheck" | "cms-check"; version: number; fresh?: boolean } | CheckoffAction | CmsReviewAction;
const date = (value: string | null) => value ? new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "Not supplied";
type View = "all" | "validation" | "translation" | "testing" | "blocked" | "todo" | "cancelled" | "done";
type Scope = "all" | "mine" | "unassigned";
type Kind = ContentSku["kind"];

function Pill({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "green" | "amber" | "red" }) {
  const colors = { neutral: "bg-muted text-muted-foreground", green: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200", amber: "bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200", red: "bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200" };
  return <span className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${colors[tone]}`}>{children}</span>;
}

/** A small button that opens a panel under it, closed by Escape or by choosing something. */
function Popover({ label, icon, children }: { label: string; icon?: React.ReactNode; children: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  return <div ref={box} className="relative">
    <Button type="button" variant="outline" size="sm" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((v) => !v)}>{icon}{label}</Button>
    {open && <div className="absolute right-0 z-50 mt-1 w-72 rounded-md border bg-popover p-2 text-sm text-popover-foreground shadow-md">{children(() => setOpen(false))}</div>}
  </div>;
}

export default function ContentDashboard({ initialItems }: { initialItems: ContentSku[] }) {
  const [items, setItems] = useState(initialItems);
  const [month, setMonth] = useState("");
  const [search, setSearch] = useState("");
  const [owner, setOwner] = useState("");
  const [scope, setScope] = useState<Scope>("all");
  const [market, setMarket] = useState<"all" | IncrementalRegion>("all");
  const [region, setRegion] = useState<Region>("NA");
  const [sort, setSort] = useState<"golive" | "left">("golive");
  const [drafts, setDrafts] = useState(false);
  const [view, setView] = useState<View>("all");
  // Full SKUs and Incrementals have different checklists, so the sheet shows one kind at a time.
  const [kind, setKind] = useState<Kind>(() => (initialItems.some((i) => i.kind === "sku") || !initialItems.some((i) => i.kind === "incremental") ? "sku" : "incremental"));
  const [layout, setLayout] = useState<"sheet" | "summary">("sheet");
  const [selected, setSelected] = useState<{ key: string; tab?: "checks" } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [batchRunning, setBatchRunning] = useState(false);
  const [error, setError] = useState("");
  const { profile } = useUserProfilePreferences();
  const meName = profile.name.trim().toLowerCase();
  const meLocal = profile.email.split("@")[0].toLowerCase();
  // An author is a free-text name on the SKU ("Jeff"), so "mine" means it matches the person's name or email.
  const isMine = (author: string) => {
    const x = author.trim().toLowerCase();
    return x.length > 1 && (x === meLocal || meName.includes(x) || (meLocal.length > 1 && x.includes(meLocal)));
  };
  const selectedItem = items.find((i) => i.key === selected?.key);
  const openSku = (key: string, tab?: "checks") => setSelected({ key, tab });
  const owners = [...new Set([...CONTENT_AUTHORS, ...items.map((i) => i.tracking.owner).filter(Boolean)])].sort();
  const scoped = items.filter((item) =>
    (drafts || item.submissionStatus !== "DRAFT") &&
    (!month || (month === "unassigned" ? !item.sprintMonth : item.sprintMonth === month)) &&
    (!owner || (owner === "unassigned" ? !item.tracking.owner : item.tracking.owner === owner)) &&
    (scope === "all" || (scope === "mine" ? isMine(item.tracking.owner) : !item.tracking.owner)) &&
    // US/Canada, Mexico and Europe Incrementals sit side by side in a sprint; the market filter only applies to them.
    (!(item.kind === "incremental" || item.kind === "coupon") || market === "all" || incrementalRegion(item) === market) &&
    `${item.sku} ${item.name} ${item.requestTitle} ${item.requestId} ${item.requester}`.toLowerCase().includes(search.toLowerCase()));
  const base = scoped.filter((item) => item.kind === kind);
  const incrementals = kind === "incremental";
  const vip = kind === "vip";
  const coupons = kind === "coupon";
  // Incrementals, VIP specials and Coupons are tracked by their own short checklist, not the full SKU sheet.
  const checklist = incrementals || vip || coupons;
  const isBlocked = (i: ContentSku) => Boolean(hasSkuConflict(i) || i.tracking.blocker || i.tracking.testingStatus === "FAILED");
  const left = (i: ContentSku) => { const p = stepProgress(i); return p.total - p.done; };
  const filtered = base.filter((item) => {
    if (view === "todo") return !item.cancelled && !isBuildComplete(item);
    if (view === "cancelled") return item.cancelled;
    if (view === "done") return isBuildComplete(item);
    if (view === "blocked") return isBlocked(item);
    if (view === "validation") return !item.validation || item.validationStale || item.validation.errorCount > 0 || item.validation.warningCount > 0 || !item.precheck || item.precheckStale || item.precheck.status !== "PASSED";
    if (view === "translation") return !["RECEIVED", "NOT_REQUIRED"].includes(item.tracking.translationStatus);
    if (view === "testing") return item.tracking.testingStatus !== "PASSED";
    return true;
  }).sort((a, b) => (sort === "left" ? left(b) - left(a) : 0) || (a.goLiveDate ?? "9999").localeCompare(b.goLiveDate ?? "9999") || a.sku.localeCompare(b.sku));
  function chooseKind(next: Kind) { setKind(next); setView("all"); }
  const replace = (item: ContentSku) => setItems((previous) => previous.map((i) => i.key === item.key ? item : i));
  // The headline counts are shortcuts: each one applies the filter that produced it.
  const chips: { label: string; count: number; active: boolean; apply: () => void }[] = [
    checklist
      ? { label: "to build", count: base.filter((i) => !i.cancelled).length, active: view === "todo", apply: () => setView("todo") }
      : { label: "in view", count: base.length, active: view === "all" && scope !== "unassigned", apply: () => { setView("all"); if (scope === "unassigned") setScope("all"); } },
    { label: "need an author", count: base.filter((i) => !i.cancelled && !i.tracking.owner).length, active: scope === "unassigned", apply: () => setScope(scope === "unassigned" ? "all" : "unassigned") },
    incrementals || coupons
      ? { label: "cancelled", count: base.filter((i) => i.cancelled).length, active: view === "cancelled", apply: () => setView("cancelled") }
      : { label: "blocked", count: base.filter(isBlocked).length, active: view === "blocked", apply: () => setView("blocked") },
    { label: "complete", count: base.filter(isBuildComplete).length, active: view === "done", apply: () => setView("done") },
  ];

  async function refresh() {
    setBusy("refresh"); setError("");
    try {
      const response = await fetch("/api/content-admin/skus");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load SKU requests.");
      setItems(data.items);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to refresh."); }
    finally { setBusy(null); }
  }

  const unreachable = useRef("");
  async function update(item: ContentSku, payload: TrackingUpdate, quiet = false) {
    setBusy(item.key);
    try {
      const response = await fetch(`/api/content-admin/${item.origin === "import" ? "build" : "skus"}/${item.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw Object.assign(new Error(data.error || "Unable to update tracking."), { unreachable: data.unreachable === true });
      replace(data.item);
      if (!quiet) toast.success("action" in payload ? payload.action === "checkoff" ? "Build checkoff saved." : payload.action === "precheck" ? precheckLabel(data.item) : payload.action === "cms-check" ? cmsCheckLabel(data.item) : payload.action === "cms-review" ? "CMS finding review saved." : "Content checks completed." : "Tracking saved.");
      return data.item as ContentSku;
    } catch (e) {
      if (e instanceof Error && "unreachable" in e && e.unreachable === true) unreachable.current = e.message;
      if (!quiet) toast.error(e instanceof Error ? e.message : "Unable to update tracking.");
      return null;
    } finally { setBusy(null); }
  }

  /**
   * Run a check on every row in view that it applies to. Content validation is for request-form SKUs (imported requests were checked
   * when they were imported). The SKU API precheck applies to any row in a market the API covers, from either source, except
   * cancelled ones.
   */
  async function validateView(action: "validate" | "precheck" | "cms-check" = "validate") {
    setBatchRunning(true);
    let checked = 0;
    unreachable.current = "";
    try {
      const applies = (i: ContentSku) => (action === "precheck" ? canPrecheck(i) && !i.cancelled : action === "cms-check" ? canCmsCheck(i) : i.origin === "form");
      const targets = filtered.filter(applies);
      const skipped = filtered.length - targets.length;
      for (const item of targets) {
        if (await update(item, { action, version: item.tracking.version }, true)) checked++;
        // With no route to the CMS every remaining SKU would fail the same way, so say so once and stop.
        else if (unreachable.current) { toast.error(unreachable.current); return; }
      }
      const note = skipped && action !== "validate" ? ` ${skipped} in markets the API does not cover (or cancelled) ${skipped === 1 ? "was" : "were"} skipped.` : "";
      if (checked === targets.length) toast.success(`${action === "precheck" ? "SKU API results" : action === "cms-check" ? "CMS results" : "Results"} saved for ${checked} ${checked === 1 ? "request" : "requests"}. Review conflicts and incomplete checks in the table.${note}`);
      else toast.error(`${checked} of ${targets.length} checked. Refresh and retry the remaining SKUs; their data may have changed.`);
    } finally { setBatchRunning(false); }
  }

  const working = busy !== null || batchRunning;
  return <main className="w-full space-y-4 p-4 md:px-6 md:py-6">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">Content Admin</h1>
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm"><Link href="/content-admin/imports">Import requests</Link></Button>
        <Button asChild variant="outline" size="sm"><Link href="/brand-dictionary">Brand dictionary</Link></Button>
        <Button asChild variant="outline" size="sm"><Link href="/admin/catalog-upload">Catalog tools</Link></Button>
        <Button variant="outline" size="sm" onClick={refresh} disabled={working}><RefreshCw className={`mr-2 h-4 w-4 ${busy === "refresh" ? "animate-spin" : ""}`} />Refresh</Button>
      </div>
    </header>
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    <section aria-label="Filters" className="flex flex-wrap items-center gap-2">
      <select aria-label="Monthly sprint" className={`${controlClass} min-w-36`} value={month} onChange={(e) => setMonth(e.target.value)}>
        <option value="">All sprints</option><option value="unassigned">Unassigned sprint</option>
        {[...new Set(items.map((i) => i.sprintMonth).filter((m): m is string => Boolean(m)))].sort().map((m) => <option key={m} value={m}>{formatSprintMonth(m)}</option>)}
      </select>
      <div className="inline-flex rounded-lg bg-muted p-0.5" role="group" aria-label="Whose work">
        {([["all", "Everyone"], ["mine", "Mine"], ["unassigned", "Unassigned"]] as const).map(([key, label]) => <button key={key} type="button" aria-pressed={scope === key} onClick={() => setScope(key)} className={`h-8 rounded-md px-3 text-sm transition-colors ${scope === key ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>{label}</button>)}
      </div>
      <select aria-label="Content author" className={`${controlClass} min-w-36`} value={owner} onChange={(e) => setOwner(e.target.value)}>
        <option value="">Any author</option><option value="unassigned">Unassigned author</option>
        {owners.map((o) => <option key={o}>{o}</option>)}
      </select>
      {(incrementals || coupons) && new Set(items.filter((i) => i.kind === kind).map(incrementalRegion)).size > 1 && <select aria-label="Market" className={`${controlClass} min-w-36`} value={market} onChange={(e) => setMarket(e.target.value as typeof market)}>
        <option value="all">All markets</option>
        {([["na", "US / Canada"], ["mx", "Mexico"], ["eu", "Europe"]] as const).filter(([key]) => items.some((i) => i.kind === kind && incrementalRegion(i) === key)).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>}
      {!checklist && layout === "sheet" && <select aria-label="Language columns" className={`${controlClass} min-w-36`} value={region} onChange={(e) => setRegion(e.target.value as Region)}>
        <option value="NA">US / Canada</option><option value="EU">Europe</option><option value="MX">Mexico</option><option value="ALL">All languages</option>
      </select>}
      <div className="relative min-w-52 flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Find a SKU or request" placeholder="Find a SKU, product, or request" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
      <label className="flex h-9 items-center gap-2 text-sm text-muted-foreground"><input type="checkbox" checked={drafts} onChange={(e) => setDrafts(e.target.checked)} />Drafts</label>
    </section>
    <section className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b p-3">
        <div className="flex gap-1" role="group" aria-label="Kind of SKU">
          {([["sku", "SKUs"], ["incremental", "Incrementals"], ["vip", "VIP SKUs"], ["coupon", "Coupons"]] as const).filter(([key]) => (key !== "vip" && key !== "coupon") || kind === key || items.some((i) => i.kind === key)).map(([key, label]) => <Button key={key} size="sm" variant={kind === key ? "secondary" : "ghost"} aria-pressed={kind === key} onClick={() => chooseKind(key)}>{label} <span className="ml-1 tabular-nums text-muted-foreground">{scoped.filter((i) => i.kind === key).length}</span></Button>)}
        </div>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Queue view">
          {(incrementals || coupons
            ? ([["all", "All"], ["todo", "To build"], ["blocked", "Blocked"], ["cancelled", "Cancelled"]] as const)
            : vip
            ? ([["all", "All"], ["todo", "To build"], ["blocked", "Blocked"]] as const)
            : ([["all", "All SKUs"], ["validation", "Content review"], ["translation", "Translations"], ["testing", "Testing"], ["blocked", "Blocked"]] as const)
          ).map(([key, label]) => <Button key={key} size="sm" variant={view === key ? "secondary" : "ghost"} aria-pressed={view === key} onClick={() => setView(key)}>{label}</Button>)}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <select aria-label="Sort" className={`${controlClass} h-8 text-xs`} value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="golive">Sort: go-live date</option><option value="left">Sort: most steps left</option>
          </select>
          <Popover label="Run checks" icon={<CheckCircle2 className="mr-2 h-4 w-4" />}>{(close) => {
            const forms = filtered.filter((i) => i.origin === "form").length;
            const api = filtered.filter((i) => canPrecheck(i) && !i.cancelled).length;
            const cms = filtered.filter(canCmsCheck).length;
            return <div className="space-y-1">
              <p className="px-2 py-1 text-xs text-muted-foreground">Precheck asks the product system whether each SKU is set up (web availability, price and points) for its go-live date. It covers US, Canada and Mexico: {api} of the {filtered.length} shown.</p>
              <Button variant="ghost" size="sm" className="w-full justify-start" disabled={working || !api} onClick={() => { close(); void validateView("precheck"); }}>Precheck SKUs ({api})</Button>
              <p className="px-2 pt-2 text-xs text-muted-foreground">Verify reads each SKU and its family from the CMS and compares copy, savings, stamp, facets, images and Hidden with the request (US, Canada and Mexico imports): {cms} shown. Reads are cached for a few minutes.</p>
              <Button variant="ghost" size="sm" className="w-full justify-start" disabled={working || !cms} onClick={() => { close(); void validateView("cms-check"); }}>Verify against CMS ({cms})</Button>
              {!checklist && <>
                <p className="px-2 pt-2 text-xs text-muted-foreground">Content checks run on request-form SKUs ({forms} shown). Imported requests were checked when they were imported.</p>
                <Button variant="ghost" size="sm" className="w-full justify-start" disabled={working || !forms} onClick={() => { close(); void validateView(); }}>Validate content ({forms})</Button>
              </>}
            </div>;
          }}</Popover>
          {!checklist && <div className="flex gap-1" role="group" aria-label="Dashboard layout"><Button size="sm" variant={layout === "sheet" ? "secondary" : "ghost"} aria-pressed={layout === "sheet"} onClick={() => setLayout("sheet")}>Sheet</Button><Button size="sm" variant={layout === "summary" ? "secondary" : "ghost"} aria-pressed={layout === "summary"} onClick={() => setLayout("summary")}>List</Button></div>}
          <Popover label="Help" icon={<HelpCircle className="mr-2 h-4 w-4" />}>{() => <div className="space-y-2 p-1 text-xs text-muted-foreground">
            <p>Click a step to record your initials and the time. Click a cell to edit it, then save. Click a product name for the full tracker.</p>
            <p>{coupons ? "US/CA coupons: hidden SKUs with a Pack Savings amount and a coupon code (CMS Tips & Tricks field). They take the sprint of their start date." : vip ? "EU VIP specials: hidden SKUs with the VIP stamp, a name and mini title per language, and savings per market. They take the sprint of the file they came in." : incrementals ? "Hidden promo SKUs shown in the cart. They take the sprint of the file they came in." : "SKUs take their request's sprint, which defaults to the month before go-live. Savings follow the request. Imported SKUs can override their stamp."}</p>
            <p>Statuses are recorded by content authors. Nothing is sent to the CMS or the live website, and content checks do not test them.</p>
          </div>}</Popover>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2" aria-label="Sprint overview">
        <span className="text-xs font-medium text-muted-foreground">Filter</span>
        {chips.map((chip) => <button key={chip.label} type="button" aria-pressed={chip.active} onClick={chip.apply} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors ${chip.active ? "border-foreground bg-muted" : "hover:bg-muted/60"}`}><span className="font-semibold tabular-nums">{chip.count}</span><span className="text-muted-foreground">{chip.label}</span></button>)}
        <span className="ml-auto text-xs text-muted-foreground">{filtered.length} shown</span>
      </div>
      <div className="overflow-hidden rounded-b-xl">
      {incrementals ? <IncrementalSheet items={filtered} disabled={working} onEdit={openSku} onCheckoff={update} onSave={update} /> : vip ? <VipSheet items={filtered} disabled={working} onEdit={openSku} onCheckoff={update} onSave={update} /> : coupons ? <CouponSheet items={filtered} disabled={working} onEdit={openSku} onCheckoff={update} onSave={update} /> : layout === "sheet" ? <BuildSheet items={filtered} disabled={working} region={region} onEdit={openSku} onCmsCheck={(item) => update(item, { action: "cms-check", version: item.tracking.version, fresh: true })} onCheckoff={update} onSave={update} /> : <div className="overflow-x-auto">
        <table className="w-full min-w-[1080px] text-left text-sm">
          <thead className="bg-muted/40 text-xs text-muted-foreground"><tr>{["SKU / request", "Sprint / author", "Go live", "Progress", "Content checks", "CMS build", "Translation", "Testing", ""].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
          <tbody className="divide-y">{filtered.map((item) => <tr key={item.key} className="align-top hover:bg-muted/20">
            <td className="max-w-80 px-4 py-4"><p className="font-semibold">{item.sku} <span className="ml-1 font-normal text-muted-foreground">{item.name}</span></p>{item.origin === "import" ? <Link className="mt-1 inline-block text-xs text-primaryCol hover:underline" href={`/content-admin/imports?row=${item.importInfo?.rowId}`}>Imported · {item.requestTitle}</Link> : <Link className="mt-1 inline-block text-xs text-primaryCol hover:underline" href={`/workRequest/${item.requestId}`}>#{item.requestId} · {item.requestTitle}</Link>}<p className="mt-1 text-xs text-muted-foreground">{item.markets.join(" · ")}{item.submissionStatus === "DRAFT" ? " · Request draft" : ""}</p>{item.tracking.blocker && <p className="mt-2 text-xs text-red-700 dark:text-red-300">Blocked: {item.tracking.blocker}</p>}</td>
            <td className="whitespace-nowrap px-4 py-4"><p>{item.sprintMonth ?? "Unassigned sprint"}</p><p className="text-xs text-muted-foreground">{item.tracking.sprintOverride ? "SKU override" : "Inherited"}</p><div className="mt-1"><OwnerPicker item={item} disabled={working} onSave={update} /></div></td>
            <td className="whitespace-nowrap px-4 py-4 text-xs">{date(item.goLiveDate)}</td>
            <td className="whitespace-nowrap px-4 py-4"><Progress done={stepProgress(item).done} total={stepProgress(item).total} /></td>
            <td className="px-4 py-4"><p className="mb-2 text-xs">{precheckLabel(item)}</p><Pill tone={item.validationStale ? "amber" : item.validation?.errorCount ? "red" : item.validation?.warningCount ? "amber" : "neutral"}>{validationLabel(item)}</Pill></td>
            <td className="px-4 py-4"><Pill tone={item.tracking.cmsStatus === "READY" ? "green" : "neutral"}>{CMS_STATES[item.tracking.cmsStatus]}</Pill></td>
            <td className="px-4 py-4"><Pill>{TRANSLATION_STATES[item.tracking.translationStatus]}</Pill></td>
            <td className="px-4 py-4"><Pill tone={item.tracking.testingStatus === "PASSED" ? "green" : item.tracking.testingStatus === "FAILED" ? "red" : "neutral"}>{TESTING_STATES[item.tracking.testingStatus]}</Pill></td>
            <td className="px-4 py-4"><Button variant="outline" size="sm" disabled={batchRunning} onClick={() => openSku(item.key)} aria-label={`Track SKU ${item.sku}`}>Track <ArrowUpRight className="ml-1 h-3 w-3" /></Button></td>
          </tr>)}</tbody>
        </table>
      </div>}
      </div>
      {!filtered.length && <div className="space-y-2 p-12 text-center"><h3 className="font-medium">{coupons ? "No Coupons match this view" : vip ? "No VIP SKUs match this view" : incrementals ? "No Incrementals match this view" : "No SKUs match this view"}</h3><p className="text-sm text-muted-foreground">Adjust the sprint, author or view filters.{!drafts && " To plan requests before they are received, turn on Drafts."}</p></div>}
    </section>
    {selectedItem && <TrackingEditor key={selectedItem.key} item={selectedItem} initialTab={selected?.tab} busy={busy !== null} onClose={() => setSelected(null)} onUpdate={update} onRequestSaved={refresh} />}
  </main>;
}

function TrackingEditor({ item, initialTab, busy, onClose, onUpdate, onRequestSaved }: {
  item: ContentSku; initialTab?: "checks"; busy: boolean; onClose: () => void;
  onUpdate: (item: ContentSku, payload: TrackingUpdate) => Promise<ContentSku | null>;
  onRequestSaved: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState(item.tracking);
  const [discardPending, setDiscardPending] = useState(false);
  const [tab, setTab] = useState<"build" | "tracking" | "checks" | "handoff">(initialTab ?? (item.packet ? "build" : "tracking"));
  const initials = useAuthorInitials();
  const dirty = JSON.stringify(form) !== JSON.stringify(item.tracking);
  useEffect(() => { dialog.current?.showModal(); }, []);
  function close() {
    if (busy) return;
    if (dirty) setDiscardPending(true);
    else onClose();
  }
  const field = <K extends keyof TrackingForm>(key: K, value: TrackingForm[K]) => setForm((f) => ({ ...f, [key]: value }));
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const result = await onUpdate(item, form);
    if (result) setForm(result.tracking);
  }
  async function validate(action: "validate" | "precheck" | "cms-check" = "validate") {
    // A person pressing the button has usually just changed something in the CMS, so this reads fresh rather than from the cache.
    const result = await onUpdate(item, { action, version: item.tracking.version, ...(action === "cms-check" ? { fresh: true } : {}) });
    if (result) setForm(result.tracking);
  }
  async function copy() {
    try { await navigator.clipboard.writeText(item.contentBundle); toast.success("SKU content copied."); }
    catch { toast.error("Copy was unavailable. Select the content bundle below to copy it."); }
  }
  async function saveStep(i: ContentSku, action: CheckoffAction | CmsReviewAction) {
    const result = await onUpdate(i, action);
    if (result) setForm(result.tracking);
    return result;
  }
  return <dialog ref={dialog} aria-labelledby="tracking-title" onCancel={(e) => { e.preventDefault(); close(); }} className="m-auto max-h-[90vh] w-[min(960px,95vw)] overflow-auto rounded-xl border bg-background p-0 text-foreground shadow-xl backdrop:bg-black/40">
    <div className="flex items-start justify-between gap-4 border-b p-5"><div><h2 id="tracking-title" className="text-xl font-semibold">{item.kind === "incremental" ? "Incremental " : item.kind === "vip" ? "EU VIP " : item.kind === "coupon" ? "Coupon " : ""}SKU {item.sku} · {item.name}{item.cancelled ? " (cancelled)" : ""}</h2><p className="mt-1 text-xs text-muted-foreground">{item.origin === "import" ? `Imported from ${item.requestTitle} (version ${item.importInfo?.version})` : `Request #${item.requestId}`} · {item.requester} · Go live {date(item.goLiveDate)}</p></div><Button type="button" variant="ghost" size="sm" aria-label="Close tracking" onClick={close} disabled={busy}><X className="h-4 w-4" /></Button></div>
    {discardPending && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted p-4 text-sm"><p>Discard unsaved tracking changes?</p><div className="flex gap-2"><Button type="button" size="sm" variant="outline" onClick={() => setDiscardPending(false)}>Keep editing</Button><Button type="button" size="sm" onClick={onClose}>Discard changes</Button></div></div>}
    {item.origin === "form" && <div className="px-5 pt-5"><RequestSprintControl key={`${item.requestId}-${item.requestUpdatedAt}`} disabled={busy || dirty} request={{ id: item.requestId, dueDate: item.goLiveDate, sprintMonth: item.requestSprintOverride, updatedAt: item.requestUpdatedAt }} onSaved={onRequestSaved} />{dirty && <p className="mt-2 text-xs text-muted-foreground">Save or discard SKU edits before changing the request sprint.</p>}</div>}
    {item.importInfo?.pendingVersion && <div role="alert" className="mx-5 mt-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100">Version {item.importInfo.pendingVersion} of this request is waiting for review{item.importInfo.pendingChanges.length ? <> and changes <strong>{item.importInfo.pendingChanges.join(", ")}</strong></> : ""}. This build row still reflects version {item.importInfo.version}.</div>}
    {item.importInfo?.aiExtracted && <p role="status" className="mx-5 mt-5 rounded-lg border border-violet-200 bg-violet-50 p-3 text-sm text-violet-950 dark:border-violet-900 dark:bg-violet-950 dark:text-violet-100">This request was extracted by an AI assistant. Keep checking it against the original document.</p>}
    <div className="px-5 pt-4"><AttentionSummary items={attentionItems(item)} /></div>
    <div role="tablist" aria-label="SKU detail" className="flex flex-wrap gap-1 border-b px-5 pt-3">
      {(item.packet ? ["build", "tracking", "checks", "handoff"] as const : ["tracking", "checks", "handoff"] as const).map((id) => <button key={id} type="button" role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls={`panel-${id}`} onClick={() => setTab(id)}
        className={`-mb-px rounded-t-md border border-b-0 px-3 py-1.5 text-sm ${tab === id ? "border-border bg-background font-semibold" : "border-transparent text-muted-foreground hover:text-foreground"}`}>{{ build: "Build in CMS", tracking: "Tracking", checks: "Checks", handoff: "Handoff" }[id]}</button>)}
    </div>
    {item.packet && <div role="tabpanel" id="panel-build" aria-labelledby="tab-build" hidden={tab !== "build"}><BuildView item={item} disabled={busy || dirty} onCheckoff={(i, action) => onUpdate(i, action)} /></div>}
    <div role="tabpanel" id="panel-tracking" aria-labelledby="tab-tracking" hidden={tab !== "tracking"}>
    <form onSubmit={save} className="space-y-5 p-5">
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-sm">Content author<Input value={form.owner} maxLength={150} placeholder="Assign an author" onChange={(e) => field("owner", e.target.value)} /></label>
        <label className="space-y-1 text-sm">CMS build status<select className={controlClass} value={form.cmsStatus} onChange={(e) => field("cmsStatus", e.target.value as TrackingForm["cmsStatus"])}>{Object.entries(CMS_STATES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="space-y-1 text-sm sm:col-span-2">Blocker<Textarea value={form.blocker} maxLength={2000} placeholder="What needs to be resolved?" onChange={(e) => field("blocker", e.target.value)} /></label>
        <label className="space-y-1 text-sm sm:col-span-2">Author notes<Textarea value={form.notes} maxLength={10000} placeholder="Build notes, translation details, or testing results" onChange={(e) => field("notes", e.target.value)} /></label>
      </fieldset>
      <details className="rounded-lg border p-4">
        <summary className="cursor-pointer text-sm font-medium">Sprint, links, translation and testing</summary>
        <fieldset disabled={busy} className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="space-y-2"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!form.sprintOverride} onChange={(e) => setForm((previous) => ({ ...previous, sprintOverride: !e.target.checked, sprintMonth: e.target.checked ? null : item.sprintMonth }))} />Use request sprint</label><p className="text-xs text-muted-foreground">{formatSprintMonth(item.requestSprintMonth)} · inherited unless overridden below</p><label className="block space-y-1 text-sm">SKU sprint override<Input type="month" disabled={!form.sprintOverride} value={form.sprintOverride ? form.sprintMonth ?? "" : item.requestSprintMonth ?? ""} onChange={(e) => field("sprintMonth", e.target.value || null)} /></label>{form.sprintOverride && <p className="text-xs text-muted-foreground">This SKU keeps its own assignment. Clear the month to leave only this SKU unassigned.</p>}</div>
        <label className="space-y-1 text-sm">CMS record link<Input type="url" maxLength={2000} placeholder="https://…" value={form.cmsUrl} onChange={(e) => field("cmsUrl", e.target.value)} /></label>
        {item.kind === "sku" && <>
          <label className="space-y-1 text-sm">Translation status<select className={controlClass} value={form.translationStatus} onChange={(e) => field("translationStatus", e.target.value as TrackingForm["translationStatus"])}>{Object.entries(TRANSLATION_STATES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="space-y-1 text-sm">Translation job link<Input type="url" maxLength={2000} placeholder="https://…" value={form.translationUrl} onChange={(e) => field("translationUrl", e.target.value)} /></label>
          <label className="space-y-1 text-sm">Testing status<select className={controlClass} value={form.testingStatus} onChange={(e) => field("testingStatus", e.target.value as TrackingForm["testingStatus"])}>{Object.entries(TESTING_STATES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="space-y-1 text-sm">Test page or evidence link<Input type="url" maxLength={2000} placeholder="https://…" value={form.testUrl} onChange={(e) => field("testUrl", e.target.value)} /></label>
        </>}
        </fieldset>
      </details>
      {item.kind === "sku" && <details className="rounded-lg border p-4"><summary className="cursor-pointer text-sm font-medium">Build details: stamp, issues, family, categories, PDP, translation job</summary><div className="mt-4"><BuildDetailsFields item={item} value={form.build ?? item.build} disabled={busy} onChange={(build) => field("build", build)} /></div></details>}
      <div className="flex flex-wrap items-center justify-between gap-3">{item.origin === "import" ? <div className="space-y-2"><Link href={`/content-admin/imports?row=${item.importInfo?.rowId}`} className="text-sm text-primaryCol underline">View the full parsed request</Link>{item.importInfo && <OriginalActions rowId={item.importInfo.rowId} sourceFile={item.requestTitle} hasOriginal url={item.importInfo.originalUrl} onLinkChanged={() => void onRequestSaved()} />}</div> : <Link href={`/workItems/openStock/${item.id}`} className="text-sm text-primaryCol underline">View source SKU request</Link>}<Button disabled={busy || !dirty} type="submit">{busy ? "Working…" : "Save tracking"}</Button></div>
    </form>
    {item.kind === "sku" && (item.build.descriptionMode === "US_PDP_CA_TLD" || item.build.pdpDesignUrl) && <section className="space-y-3 border-t p-5" aria-label="PDP and text long descriptions">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">PDP and text long descriptions</h3>{item.build.pdpDesignUrl && <a className="text-sm text-primaryCol underline" href={item.build.pdpDesignUrl} target="_blank" rel="noopener noreferrer">Open PDP design</a>}</div>
      <ul className="grid gap-2 sm:grid-cols-3">{descriptionSteps(item.build.descriptionMode, item.markets).map((key) => <li key={key} className="rounded-md border p-3 text-sm"><div className="mb-1 font-medium">{stepLabel(key)}</div><Step item={item} step={key} label={stepLabel(key)} disabled={busy || dirty} initials={initials} onCheckoff={saveStep} /></li>)}</ul>
    </section>}
    </div>
    <div role="tabpanel" id="panel-checks" aria-labelledby="tab-checks" hidden={tab !== "checks"}>
    {canCmsCheck(item) && <section className="space-y-3 border-t p-5" aria-label="CMS check"><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-semibold">Check against the CMS</h3><Button type="button" variant="outline" size="sm" onClick={() => validate("cms-check")} disabled={busy || dirty}>{busy ? "Working…" : "Verify against CMS"}</Button></div><CmsCheckResults item={item} disabled={busy || dirty} onReview={(action) => saveStep(item, action)} />{dirty && <p className="text-xs text-muted-foreground">Save tracking changes before running checks or reviewing findings.</p>}</section>}
    {(item.origin === "form" || (canPrecheck(item) && !item.cancelled)) && <section className="space-y-3 border-t p-5" aria-label="SKU API precheck"><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-semibold">SKU API precheck</h3><Button type="button" variant="outline" size="sm" onClick={() => validate("precheck")} disabled={busy || dirty}>{busy ? "Working…" : "Precheck SKU"}</Button></div><SkuPrecheckResults item={item} />{dirty && <p className="text-xs text-muted-foreground">Save tracking changes before running checks.</p>}</section>}
    <section className="space-y-3 border-t p-5" aria-label="Content validation">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">Content validation</h3><p className="mt-1 text-xs text-muted-foreground">Checks submitted copy, dates, units, paths, and required fields. Run the API precheck above for SKU setup, and spelling checks from the source form.</p></div>{item.origin === "form" && <Button variant="outline" size="sm" type="button" onClick={() => validate()} disabled={busy || dirty}><CheckCircle2 className="mr-2 h-4 w-4" />{busy ? "Working…" : "Run content checks"}</Button>}</div>
      {dirty && <p className="text-xs text-muted-foreground">Save tracking changes before running checks.</p>}
      <p className="text-sm">{validationLabel(item)}{item.validation && <span className="ml-2 text-xs text-muted-foreground">Checked {new Date(item.validation.ranAt).toLocaleString()}</span>}</p>
      {item.validationStale && <p className="text-sm text-amber-800 dark:text-amber-300">The SKU content changed after these checks. Run them again.</p>}
      <ul className="max-h-72 space-y-2 overflow-auto">{item.validation?.findings.filter((f) => f.outcome !== "pass").map((f, index) => <li key={`${f.checkId}-${index}`} className="rounded-lg border p-3 text-sm"><Pill tone={f.severity === "error" ? "red" : f.severity === "warning" ? "amber" : "neutral"}>{f.severity}</Pill><p className="mt-1">{f.message}</p>{f.detail && <p className="mt-1 text-xs text-muted-foreground">{f.detail}</p>}</li>)}</ul>
    </section>
    </div>
    <div role="tabpanel" id="panel-handoff" aria-labelledby="tab-handoff" hidden={tab !== "handoff"}>
    <section className="space-y-3 border-t p-5" aria-label="Authoring tools"><div className="flex items-center justify-between"><h3 className="font-semibold">Content handoff</h3><Button type="button" variant="outline" size="sm" onClick={copy}><ClipboardCopy className="mr-2 h-4 w-4" />Copy SKU content</Button></div><p className="text-xs text-muted-foreground">Copy source content for CMS entry or translation preparation. Nothing is sent to an external system.</p>
      <div className="flex flex-wrap gap-3 text-sm">{[["Open PDP design", item.build.pdpDesignUrl], ["Open CMS record", item.tracking.cmsUrl], ["Open translation job", item.tracking.translationUrl], ["Open test evidence", item.tracking.testUrl]].filter(([, url]) => /^https?:\/\//i.test(url)).map(([label, url]) => <a key={label} className="text-primaryCol underline" href={url} target="_blank" rel="noopener noreferrer">{label}</a>)}</div>
      <details><summary className="cursor-pointer text-sm">View content bundle</summary><pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-muted p-3 text-xs">{item.contentBundle}</pre></details></section>
    </div>
  </dialog>;
}
