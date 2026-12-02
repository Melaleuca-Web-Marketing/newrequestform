"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowUpRight, CheckCircle2, ClipboardCopy, RefreshCw, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import BuildSheet from "./BuildSheet";
import IncrementalSheet from "./IncrementalSheet";
import SkuPrecheckResults from "./SkuPrecheckResults";
import { hasSkuConflict, precheckLabel } from "@/lib/contentAdmin/precheck";
import BuildDetailsFields from "./BuildDetailsFields";
import RequestSprintControl from "./RequestSprintControl";
import { formatSprintMonth } from "@/lib/contentAdmin/sprints";
import type { CheckoffAction } from "@/lib/contentAdmin/buildSheet";
import {
  CMS_STATES, TRANSLATION_STATES, TESTING_STATES, isBuildComplete, validationLabel,
  type ContentSku, type TrackingForm,
} from "@/lib/contentAdmin/types";

const controlClass = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";
const date = (value: string | null) => value ? new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "Not supplied";
type View = "all" | "validation" | "translation" | "testing" | "blocked" | "todo" | "cancelled";
type Kind = ContentSku["kind"];

function Pill({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "green" | "amber" | "red" }) {
  const colors = { neutral: "bg-muted text-muted-foreground", green: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200", amber: "bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200", red: "bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200" };
  return <span className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${colors[tone]}`}>{children}</span>;
}

export default function ContentDashboard({ initialItems }: { initialItems: ContentSku[] }) {
  const [items, setItems] = useState(initialItems);
  const [month, setMonth] = useState("");
  const [search, setSearch] = useState("");
  const [owner, setOwner] = useState("");
  const [drafts, setDrafts] = useState(false);
  const [view, setView] = useState<View>("all");
  // Full SKUs and Incrementals have different checklists, so the sheet shows one kind at a time.
  const [kind, setKind] = useState<Kind>(() => (initialItems.some((i) => i.kind === "sku") || !initialItems.some((i) => i.kind === "incremental") ? "sku" : "incremental"));
  const [layout, setLayout] = useState<"sheet" | "summary">("sheet");
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [batchRunning, setBatchRunning] = useState(false);
  const [error, setError] = useState("");
  const selectedItem = items.find((i) => i.key === selected);
  const owners = [...new Set(items.map((i) => i.tracking.owner).filter(Boolean))].sort();
  const scoped = items.filter((item) =>
    (drafts || item.submissionStatus !== "DRAFT") &&
    (!month || (month === "unassigned" ? !item.sprintMonth : item.sprintMonth === month)) &&
    (!owner || (owner === "unassigned" ? !item.tracking.owner : item.tracking.owner === owner)) &&
    `${item.sku} ${item.name} ${item.requestTitle} ${item.requestId} ${item.requester}`.toLowerCase().includes(search.toLowerCase()));
  const base = scoped.filter((item) => item.kind === kind);
  const incrementals = kind === "incremental";
  const filtered = base.filter((item) => {
    if (view === "todo") return !item.cancelled && !isBuildComplete(item);
    if (view === "cancelled") return item.cancelled;
    if (view === "blocked") return Boolean(hasSkuConflict(item) || item.tracking.blocker || item.tracking.testingStatus === "FAILED");
    if (view === "validation") return !item.validation || item.validationStale || item.validation.errorCount > 0 || item.validation.warningCount > 0 || !item.precheck || item.precheckStale || item.precheck.status !== "PASSED";
    if (view === "translation") return !["RECEIVED", "NOT_REQUIRED"].includes(item.tracking.translationStatus);
    if (view === "testing") return item.tracking.testingStatus !== "PASSED";
    return true;
  }).sort((a, b) => (a.goLiveDate ?? "9999").localeCompare(b.goLiveDate ?? "9999") || a.sku.localeCompare(b.sku));
  function chooseKind(next: Kind) { setKind(next); setView("all"); }
  const replace = (item: ContentSku) => setItems((previous) => previous.map((i) => i.key === item.key ? item : i));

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

  async function update(item: ContentSku, payload: TrackingForm | { action: "validate" | "precheck"; version: number } | CheckoffAction, quiet = false) {
    setBusy(item.key);
    try {
      const response = await fetch(`/api/content-admin/${item.origin === "import" ? "build" : "skus"}/${item.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update tracking.");
      replace(data.item);
      if (!quiet) toast.success("action" in payload ? payload.action === "checkoff" ? "Build checkoff saved." : payload.action === "precheck" ? precheckLabel(data.item) : "Content checks completed." : "Tracking saved.");
      return data.item as ContentSku;
    } catch (e) { if (!quiet) toast.error(e instanceof Error ? e.message : "Unable to update tracking."); return null; }
    finally { setBusy(null); }
  }

  async function validateView(action: "validate" | "precheck" = "validate") {
    setBatchRunning(true);
    let checked = 0;
    try {
      // Imported requests were checked when they were imported, so only form SKUs are run here.
      const targets = filtered.filter((i) => i.origin === "form");
      for (const item of targets) {
        if (await update(item, { action, version: item.tracking.version }, true)) checked++;
      }
      if (checked === targets.length) toast.success(`Results saved for ${checked} SKU requests. Review conflicts and incomplete checks in the table.`);
      else toast.error(`${checked} of ${targets.length} checked. Refresh and retry the remaining SKUs; their data may have changed.`);
    } finally { setBatchRunning(false); }
  }

  return <main className="mx-auto max-w-[1900px] space-y-6 p-4 md:p-8">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Content Admin</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Plan the monthly SKU sprint, review incoming content, and track each build through translation and testing.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm"><Link href="/content-admin/imports">Import requests</Link></Button>
        <Button asChild variant="outline" size="sm"><Link href="/brand-dictionary">Brand dictionary</Link></Button>
        <Button asChild variant="outline" size="sm"><Link href="/admin/catalog-upload">Catalog tools</Link></Button>
        <Button variant="outline" size="sm" onClick={refresh} disabled={busy !== null || batchRunning}><RefreshCw className={`mr-2 h-4 w-4 ${busy === "refresh" ? "animate-spin" : ""}`} />Refresh</Button>
      </div>
    </header>
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    <section aria-label="Sprint filters" className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4">
      <label className="space-y-1 text-xs font-medium">Monthly sprint
        <select aria-label="Monthly sprint" className={`${controlClass} min-w-40`} value={month} onChange={(e) => setMonth(e.target.value)}>
          <option value="">All sprints</option><option value="unassigned">Unassigned sprint</option>
          {[...new Set(items.map((i) => i.sprintMonth).filter((m): m is string => Boolean(m)))].sort().map((m) => <option key={m} value={m}>{formatSprintMonth(m)}</option>)}
        </select>
      </label>
      <label className="space-y-1 text-xs font-medium">Content author
        <select aria-label="Content author" className={`${controlClass} min-w-40`} value={owner} onChange={(e) => setOwner(e.target.value)}>
          <option value="">All authors</option><option value="unassigned">Unassigned author</option>
          {owners.map((o) => <option key={o}>{o}</option>)}
        </select>
      </label>
      <label className="min-w-60 flex-1 space-y-1 text-xs font-medium">Find a SKU or request
        <div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Find a SKU or request" placeholder="SKU, product, request, or requester" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
      </label>
      <label className="flex h-9 items-center gap-2 text-sm"><input type="checkbox" checked={drafts} onChange={(e) => setDrafts(e.target.checked)} />Include request drafts</label>
    </section>
    <section aria-label="Sprint overview" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {(incrementals ? [
        ["Incrementals to build", base.filter((i) => !i.cancelled).length, "Matching sprint and author filters, not cancelled"],
        ["Needs an author", base.filter((i) => !i.cancelled && !i.tracking.owner).length, "Ready for assignment"],
        ["Cancelled", base.filter((i) => i.cancelled).length, "Removed from this month, kept for visibility"],
        ["Build complete", base.filter(isBuildComplete).length, "Every step initialled"],
      ] : [
        ["SKUs in view", base.length, "Matching sprint and author filters"],
        ["Needs an author", base.filter((i) => !i.tracking.owner).length, "Ready for assignment"],
        ["Blocked", base.filter((i) => hasSkuConflict(i) || i.tracking.blocker || i.tracking.testingStatus === "FAILED").length, "SKU conflict, blocker, or failed test"],
        ["Build complete", base.filter(isBuildComplete).length, "Content checked, translated, built, and tested"],
      ]).map(([label, count, detail]) => <div key={label} className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">{label}</p><p className="my-2 text-3xl font-semibold tabular-nums">{count}</p><p className="text-xs text-muted-foreground">{detail}</p></div>)}
    </section>
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
        <div><h2 className="font-semibold">{incrementals ? "Incrementals work queue" : "SKU work queue"}</h2><p className="mt-1 text-xs text-muted-foreground">{filtered.length} shown · {incrementals ? "Hidden promo SKUs shown in the cart. They inherit the sprint of the file they came in." : "SKUs inherit the request sprint, which defaults to the month before go-live."}</p></div>
        <div className="flex gap-1" role="group" aria-label="Kind of SKU">
          {([["sku", "SKUs"], ["incremental", "Incrementals"]] as const).map(([key, label]) => <Button key={key} size="sm" variant={kind === key ? "secondary" : "ghost"} aria-pressed={kind === key} onClick={() => chooseKind(key)}>{label} <span className="ml-1 tabular-nums text-muted-foreground">{scoped.filter((i) => i.kind === key).length}</span></Button>)}
        </div>
        {!incrementals && <>
          <Button variant="outline" size="sm" disabled={busy !== null || batchRunning || !filtered.length} onClick={() => validateView()}><CheckCircle2 className="mr-2 h-4 w-4" />{batchRunning ? "Checking SKUs…" : "Validate this view"}</Button>
          <Button variant="outline" size="sm" disabled={busy !== null || batchRunning || !filtered.length} onClick={() => validateView("precheck")}>{batchRunning ? "Checking SKUs…" : "Precheck SKUs in this view"}</Button>
          <div className="flex gap-1" aria-label="Dashboard layout"><Button size="sm" variant={layout === "sheet" ? "secondary" : "ghost"} aria-pressed={layout === "sheet"} onClick={() => setLayout("sheet")}>Build sheet</Button><Button size="sm" variant={layout === "summary" ? "secondary" : "ghost"} aria-pressed={layout === "summary"} onClick={() => setLayout("summary")}>Queue summary</Button></div>
        </>}
        <div className="flex flex-wrap gap-1" aria-label="Queue view">
          {(incrementals
            ? ([["all", "All"], ["todo", "To build"], ["blocked", "Blocked"], ["cancelled", "Cancelled"]] as const)
            : ([["all", "All SKUs"], ["validation", "Content review"], ["translation", "Translations"], ["testing", "Testing"], ["blocked", "Blocked"]] as const)
          ).map(([key, label]) => <Button key={key} size="sm" variant={view === key ? "secondary" : "ghost"} aria-pressed={view === key} onClick={() => setView(key)}>{label}</Button>)}
        </div>
      </div>
      {incrementals ? <IncrementalSheet items={filtered} disabled={busy !== null || batchRunning} onEdit={setSelected} onCheckoff={update} onSave={update} /> : layout === "sheet" ? <BuildSheet items={filtered} disabled={busy !== null || batchRunning} onEdit={setSelected} onCheckoff={update} onSave={update} /> : <div className="overflow-x-auto">
        <table className="w-full min-w-[1080px] text-left text-sm">
          <thead className="bg-muted/40 text-xs text-muted-foreground"><tr>{["SKU / request", "Sprint / author", "Go live", "Content checks", "CMS build", "Translation", "Testing", ""].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
          <tbody className="divide-y">{filtered.map((item) => <tr key={item.key} className="align-top hover:bg-muted/20">
            <td className="max-w-80 px-4 py-4"><p className="font-semibold">{item.sku} <span className="ml-1 font-normal text-muted-foreground">{item.name}</span></p>{item.origin === "import" ? <Link className="mt-1 inline-block text-xs text-primaryCol hover:underline" href={`/content-admin/imports?row=${item.importInfo?.rowId}`}>Imported · {item.requestTitle}</Link> : <Link className="mt-1 inline-block text-xs text-primaryCol hover:underline" href={`/workRequest/${item.requestId}`}>#{item.requestId} · {item.requestTitle}</Link>}<p className="mt-1 text-xs text-muted-foreground">{item.markets.join(" · ")}{item.submissionStatus === "DRAFT" ? " · Request draft" : ""}</p>{item.tracking.blocker && <p className="mt-2 text-xs text-red-700 dark:text-red-300">Blocked: {item.tracking.blocker}</p>}</td>
            <td className="whitespace-nowrap px-4 py-4"><p>{item.sprintMonth ?? "Unassigned sprint"}</p><p className="text-[11px] text-muted-foreground">{item.tracking.sprintOverride ? "SKU override" : "Inherited"}</p><p className="mt-1 text-xs text-muted-foreground">{item.tracking.owner || "Unassigned author"}</p></td>
            <td className="whitespace-nowrap px-4 py-4 text-xs">{date(item.goLiveDate)}</td>
            <td className="px-4 py-4"><p className="mb-2 text-xs">{precheckLabel(item)}</p><Pill tone={item.validationStale ? "amber" : item.validation?.errorCount ? "red" : item.validation?.warningCount ? "amber" : "neutral"}>{validationLabel(item)}</Pill></td>
            <td className="px-4 py-4"><Pill tone={item.tracking.cmsStatus === "READY" ? "green" : "neutral"}>{CMS_STATES[item.tracking.cmsStatus]}</Pill></td>
            <td className="px-4 py-4"><Pill>{TRANSLATION_STATES[item.tracking.translationStatus]}</Pill></td>
            <td className="px-4 py-4"><Pill tone={item.tracking.testingStatus === "PASSED" ? "green" : item.tracking.testingStatus === "FAILED" ? "red" : "neutral"}>{TESTING_STATES[item.tracking.testingStatus]}</Pill></td>
            <td className="px-4 py-4"><Button variant="outline" size="sm" disabled={batchRunning} onClick={() => setSelected(item.key)} aria-label={`Track SKU ${item.sku}`}>Track <ArrowUpRight className="ml-1 h-3 w-3" /></Button></td>
          </tr>)}</tbody>
        </table>
      </div>}
      {!filtered.length && <div className="space-y-2 p-12 text-center"><h3 className="font-medium">{incrementals ? "No Incrementals match this view" : "No SKUs match this view"}</h3><p className="text-sm text-muted-foreground">Adjust the sprint or author filters.{!drafts && " To plan requests before they are received, turn on Include request drafts."}</p></div>}
    </section>
    <p className="text-xs text-muted-foreground">CMS, translation, and testing statuses are recorded by content authors. Direct connections and automatic publishing are not enabled. Content validation does not test the external CMS or live website.</p>
    {selectedItem && <TrackingEditor key={selectedItem.key} item={selectedItem} busy={busy !== null} onClose={() => setSelected(null)} onUpdate={update} onRequestSaved={refresh} />}
  </main>;
}

function TrackingEditor({ item, busy, onClose, onUpdate, onRequestSaved }: {
  item: ContentSku; busy: boolean; onClose: () => void;
  onUpdate: (item: ContentSku, payload: TrackingForm | { action: "validate" | "precheck"; version: number }) => Promise<ContentSku | null>;
  onRequestSaved: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState(item.tracking);
  const [discardPending, setDiscardPending] = useState(false);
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
  async function validate(action: "validate" | "precheck" = "validate") {
    const result = await onUpdate(item, { action, version: item.tracking.version });
    if (result) setForm(result.tracking);
  }
  async function copy() {
    try { await navigator.clipboard.writeText(item.contentBundle); toast.success("SKU content copied."); }
    catch { toast.error("Copy was unavailable. Select the content bundle below to copy it."); }
  }
  return <dialog ref={dialog} aria-labelledby="tracking-title" onCancel={(e) => { e.preventDefault(); close(); }} className="m-auto max-h-[90vh] w-[min(960px,95vw)] overflow-auto rounded-xl border bg-background p-0 text-foreground shadow-xl backdrop:bg-black/40">
    <div className="flex items-start justify-between gap-4 border-b p-5"><div><h2 id="tracking-title" className="text-xl font-semibold">{item.kind === "incremental" ? "Incremental " : ""}SKU {item.sku} · {item.name}{item.cancelled ? " (cancelled)" : ""}</h2><p className="mt-1 text-xs text-muted-foreground">{item.origin === "import" ? `Imported from ${item.requestTitle} (version ${item.importInfo?.version})` : `Request #${item.requestId}`} · {item.requester} · Go live {date(item.goLiveDate)}</p></div><Button type="button" variant="ghost" size="sm" aria-label="Close tracking" onClick={close} disabled={busy}><X className="h-4 w-4" /></Button></div>
    {discardPending && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted p-4 text-sm"><p>Discard unsaved tracking changes?</p><div className="flex gap-2"><Button type="button" size="sm" variant="outline" onClick={() => setDiscardPending(false)}>Keep editing</Button><Button type="button" size="sm" onClick={onClose}>Discard changes</Button></div></div>}
    {item.origin === "form" && <div className="px-5 pt-5"><RequestSprintControl key={`${item.requestId}-${item.requestUpdatedAt}`} disabled={busy || dirty} request={{ id: item.requestId, dueDate: item.goLiveDate, sprintMonth: item.requestSprintOverride, updatedAt: item.requestUpdatedAt }} onSaved={onRequestSaved} />{dirty && <p className="mt-2 text-xs text-muted-foreground">Save or discard SKU edits before changing the request sprint.</p>}</div>}
    {item.importInfo?.pendingVersion && <div role="alert" className="mx-5 mt-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100">Version {item.importInfo.pendingVersion} of this request is waiting for review{item.importInfo.pendingChanges.length ? <> and changes <strong>{item.importInfo.pendingChanges.join(", ")}</strong></> : ""}. This build row still reflects version {item.importInfo.version}.</div>}
    {item.importInfo?.aiExtracted && <p role="status" className="mx-5 mt-5 rounded-lg border border-violet-200 bg-violet-50 p-3 text-sm text-violet-950 dark:border-violet-900 dark:bg-violet-950 dark:text-violet-100">This request was extracted by an AI assistant. Keep checking it against the original document.</p>}
    <form onSubmit={save} className="space-y-5 p-5">
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!form.sprintOverride} onChange={(e) => setForm((previous) => ({ ...previous, sprintOverride: !e.target.checked, sprintMonth: e.target.checked ? null : item.sprintMonth }))} />Use request sprint</label><p className="text-xs text-muted-foreground">{formatSprintMonth(item.requestSprintMonth)} · inherited unless overridden below</p><label className="block space-y-1 text-sm">SKU sprint override<Input type="month" disabled={!form.sprintOverride} value={form.sprintOverride ? form.sprintMonth ?? "" : item.requestSprintMonth ?? ""} onChange={(e) => field("sprintMonth", e.target.value || null)} /></label>{form.sprintOverride && <p className="text-xs text-muted-foreground">This SKU keeps its own assignment. Clear the month to leave only this SKU unassigned.</p>}</div>
        <label className="space-y-1 text-sm">Content author<Input value={form.owner} maxLength={150} placeholder="Assign an author" onChange={(e) => field("owner", e.target.value)} /></label>
        <label className="space-y-1 text-sm">CMS build status<select className={controlClass} value={form.cmsStatus} onChange={(e) => field("cmsStatus", e.target.value as TrackingForm["cmsStatus"])}>{Object.entries(CMS_STATES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="space-y-1 text-sm">CMS record link<Input type="url" maxLength={2000} placeholder="https://…" value={form.cmsUrl} onChange={(e) => field("cmsUrl", e.target.value)} /></label>
        {item.kind === "sku" && <>
          <label className="space-y-1 text-sm">Translation status<select className={controlClass} value={form.translationStatus} onChange={(e) => field("translationStatus", e.target.value as TrackingForm["translationStatus"])}>{Object.entries(TRANSLATION_STATES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="space-y-1 text-sm">Translation job link<Input type="url" maxLength={2000} placeholder="https://…" value={form.translationUrl} onChange={(e) => field("translationUrl", e.target.value)} /></label>
          <label className="space-y-1 text-sm">Testing status<select className={controlClass} value={form.testingStatus} onChange={(e) => field("testingStatus", e.target.value as TrackingForm["testingStatus"])}>{Object.entries(TESTING_STATES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="space-y-1 text-sm">Test page or evidence link<Input type="url" maxLength={2000} placeholder="https://…" value={form.testUrl} onChange={(e) => field("testUrl", e.target.value)} /></label>
        </>}
        <label className="space-y-1 text-sm sm:col-span-2">Blocker<Textarea value={form.blocker} maxLength={2000} placeholder="What needs to be resolved?" onChange={(e) => field("blocker", e.target.value)} /></label>
        <label className="space-y-1 text-sm sm:col-span-2">Author notes<Textarea value={form.notes} maxLength={10000} placeholder="Build notes, translation details, or testing results" onChange={(e) => field("notes", e.target.value)} /></label>
      </fieldset>
      {item.kind === "sku" && <BuildDetailsFields item={item} value={form.build ?? item.build} disabled={busy} onChange={(build) => field("build", build)} />}
      <div className="flex flex-wrap items-center justify-between gap-3">{item.origin === "import" ? <Link href={`/content-admin/imports?row=${item.importInfo?.rowId}`} className="text-sm text-primaryCol underline">View the full parsed request</Link> : <Link href={`/workItems/openStock/${item.id}`} className="text-sm text-primaryCol underline">View source SKU request</Link>}<Button disabled={busy || !dirty} type="submit">{busy ? "Working…" : "Save tracking"}</Button></div>
    </form>
    {item.origin === "form" && <section className="space-y-3 border-t p-5" aria-label="SKU API precheck"><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-semibold">SKU API precheck</h3><Button type="button" variant="outline" size="sm" onClick={() => validate("precheck")} disabled={busy || dirty}>{busy ? "Working…" : "Precheck SKU"}</Button></div><SkuPrecheckResults item={item} />{dirty && <p className="text-xs text-muted-foreground">Save tracking changes before running checks.</p>}</section>}
    <section className="space-y-3 border-t p-5" aria-label="Content validation">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">Content validation</h3><p className="mt-1 text-xs text-muted-foreground">Checks submitted copy, dates, units, paths, and required fields. Run the API precheck above for SKU setup, and spelling checks from the source form.</p></div>{item.origin === "form" && <Button variant="outline" size="sm" type="button" onClick={() => validate()} disabled={busy || dirty}><CheckCircle2 className="mr-2 h-4 w-4" />{busy ? "Working…" : "Run content checks"}</Button>}</div>
      {dirty && <p className="text-xs text-muted-foreground">Save tracking changes before running checks.</p>}
      <p className="text-sm">{validationLabel(item)}{item.validation && <span className="ml-2 text-xs text-muted-foreground">Checked {new Date(item.validation.ranAt).toLocaleString()}</span>}</p>
      {item.validationStale && <p className="text-sm text-amber-800 dark:text-amber-300">The SKU content changed after these checks. Run them again.</p>}
      <ul className="max-h-72 space-y-2 overflow-auto">{item.validation?.findings.filter((f) => f.outcome !== "pass").map((f, index) => <li key={`${f.checkId}-${index}`} className="rounded-lg border p-3 text-sm"><Pill tone={f.severity === "error" ? "red" : f.severity === "warning" ? "amber" : "neutral"}>{f.severity}</Pill><p className="mt-1">{f.message}</p>{f.detail && <p className="mt-1 text-xs text-muted-foreground">{f.detail}</p>}</li>)}</ul>
    </section>
    <section className="space-y-3 border-t p-5" aria-label="Authoring tools"><div className="flex items-center justify-between"><h3 className="font-semibold">Content handoff</h3><Button type="button" variant="outline" size="sm" onClick={copy}><ClipboardCopy className="mr-2 h-4 w-4" />Copy SKU content</Button></div><p className="text-xs text-muted-foreground">Copy source content for CMS entry or translation preparation. Nothing is sent to an external system.</p>
      <div className="flex flex-wrap gap-3 text-sm">{[["Open CMS record", item.tracking.cmsUrl], ["Open translation job", item.tracking.translationUrl], ["Open test evidence", item.tracking.testUrl]].filter(([, url]) => /^https?:\/\//i.test(url)).map(([label, url]) => <a key={label} className="text-primaryCol underline" href={url} target="_blank" rel="noopener noreferrer">{label}</a>)}</div>
      <details><summary className="cursor-pointer text-sm">View content bundle</summary><pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-muted p-3 text-xs">{item.contentBundle}</pre></details></section>
  </dialog>;
}
