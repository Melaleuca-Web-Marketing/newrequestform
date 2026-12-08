"use client";

import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertCircle, AlertTriangle, Check, CheckCircle2, RefreshCw, Search, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatSprintMonth } from "@/lib/contentAdmin/sprints";
import { MARKET_INFO, MARKET_ORDER, isProvisionalKey } from "@/lib/import/skuModel";
import { isCouponEntity, isIncrementalEntity } from "@/lib/import/incrementalRequest";
import { isVipEntity } from "@/lib/import/skuModel";
import type { ImportBatchSummary, ImportRowSummary } from "@/lib/import/stage.server";
import ImportRowDetail from "./ImportRowDetail";
import ImportUploadDialog from "./ImportUploadDialog";
import StatusDot from "./StatusDot";

const money = (value: string | number | null | undefined) => (value === null || value === undefined ? "—" : String(value));
const day = (value: string | null) => (value ? new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "—");

type StatusFilter = "all" | "STAGED" | "ACCEPTED" | "REJECTED";
const changedAfterAccepted = (r: ImportRowSummary) => r.current && r.version > 1 && r.previousStatus === "ACCEPTED";

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors ${active ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>
      {children}
    </button>
  );
}

export default function ImportReview({ initialBatches, initialBatchId, initialRows, initialSelected, profiles }: { initialBatches: ImportBatchSummary[]; initialBatchId: number | null; initialRows: ImportRowSummary[]; initialSelected: number | null; profiles: { id: string; label: string }[] }) {
  const [batches, setBatches] = useState(initialBatches);
  const [batchId, setBatchId] = useState<number | null>(initialBatchId ?? initialBatches[0]?.id ?? null);
  const [rows, setRows] = useState<ImportRowSummary[]>(initialRows);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<number | null>(initialSelected);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState<StatusFilter>("all");
  const [errorsOnly, setErrorsOnly] = useState(false);
  const [changedOnly, setChangedOnly] = useState(false);
  const [older, setOlder] = useState(false);
  const [search, setSearch] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);

  const loadBatches = useCallback(async () => {
    const response = await fetch("/api/content-admin/imports");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load imports.");
    setBatches(data.batches);
  }, []);

  const loadRows = useCallback(async (id: number) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/content-admin/imports/${id}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load this import.");
      setRows(data.rows);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load this import.");
    } finally {
      setLoading(false);
    }
  }, []);

  // The first batch arrives with the page; later selections are user actions and fetch their rows.
  function chooseBatch(id: number | null) {
    setBatchId(id);
    setSelected(null);
    if (id) void loadRows(id);
    else setRows([]);
  }

  const batch = batches.find((b) => b.id === batchId);
  const latest = rows.filter((r) => r.current);
  const counts = {
    all: latest.length,
    STAGED: latest.filter((r) => r.status === "STAGED").length,
    ACCEPTED: latest.filter((r) => r.status === "ACCEPTED").length,
    REJECTED: latest.filter((r) => r.status === "REJECTED").length,
    errors: latest.filter((r) => r.errorCount > 0).length,
    changed: latest.filter(changedAfterAccepted).length,
  };
  // A changed resubmission of an accepted request always gets an individual review, never a bulk accept.
  const cleanCount = latest.filter((r) => r.status === "STAGED" && r.errorCount === 0 && !changedAfterAccepted(r)).length;

  // One savings column per market that appears in this batch, so EU, US/CA and Mexico requests share the same table.
  const savingColumns = useMemo(() => MARKET_ORDER.filter((m) => rows.some((r) => r.markets.includes(m))), [rows]);

  const visible = useMemo(
    () =>
      rows
        .filter((r) => (older || r.current) && (status === "all" || r.status === status) && (!errorsOnly || r.errorCount > 0) && (!changedOnly || changedAfterAccepted(r)))
        .filter((r) => `${r.entityKey} ${r.label} ${r.sourceFile} ${r.sourceFolder}`.toLowerCase().includes(search.toLowerCase()))
        // Numeric SKUs in order, requests with no SKU yet last.
        .sort((a, b) => Number(isProvisionalKey(a.entityKey)) - Number(isProvisionalKey(b.entityKey)) || (isProvisionalKey(a.entityKey) ? 0 : Number(a.entityKey) - Number(b.entityKey)) || a.entityKey.localeCompare(b.entityKey) || a.version - b.version),
    [rows, older, status, errorsOnly, changedOnly, search]
  );

  async function acceptClean() {
    if (!batchId) return;
    setBulkBusy(true);
    try {
      const response = await fetch(`/api/content-admin/imports/${batchId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "acceptClean" }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to accept requests.");
      toast.success(`${data.accepted} accepted${data.skippedChanged ? ` · ${data.skippedChanged} changed request${data.skippedChanged === 1 ? "" : "s"} left for review` : ""}`);
      await Promise.all([loadRows(batchId), loadBatches()]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Unable to accept requests.");
    } finally {
      setBulkBusy(false);
    }
  }

  function onStatusChanged(change: Pick<ImportRowSummary, "id" | "status" | "updatedAt"> & Partial<Pick<ImportRowSummary, "label" | "errorCount" | "warningCount" | "issues">>) {
    setRows((previous) => previous.map((r) => (r.id === change.id ? { ...r, ...change } : r)));
    void loadBatches();
  }

  async function onUploaded(newBatchId: number) {
    await loadBatches();
    if (newBatchId === batchId) await loadRows(newBatchId);
    else chooseBatch(newBatchId);
  }

  const selectedIndex = visible.findIndex((r) => r.id === selected);
  const selectedRow = rows.find((r) => r.id === selected);
  const step = (delta: number) => {
    const next = visible[selectedIndex + delta];
    if (next) setSelected(next.id);
  };
  // After a decision, move on to the next request that still needs one.
  const advance = () => {
    const next = visible.slice(selectedIndex + 1).find((r) => r.status === "STAGED") ?? visible.find((r) => r.status === "STAGED" && r.id !== selected);
    if (next) setSelected(next.id);
  };

  return (
    <main className="mx-auto max-w-[1600px] space-y-5 p-4 md:p-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Import requests</h1>
          {batches.length > 0 && (
            <div className="flex items-center gap-1">
              <select
                aria-label="Import batch"
                className="h-8 max-w-[min(34rem,80vw)] rounded-md border-0 bg-transparent py-0 pl-0 pr-6 text-sm text-muted-foreground hover:text-foreground focus:ring-2 focus:ring-ring"
                value={batchId ?? ""}
                onChange={(e) => chooseBatch(e.target.value ? Number(e.target.value) : null)}
              >
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label || "Untitled batch"} · {b.rowCount} file{b.rowCount === 1 ? "" : "s"}{b.sprintMonth ? ` · ${formatSprintMonth(b.sprintMonth)}` : ""} · {new Date(b.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                  </option>
                ))}
              </select>
              <Button variant="ghost" size="sm" aria-label="Refresh" title="Refresh" disabled={!batchId || loading} onClick={() => batchId && Promise.all([loadRows(batchId), loadBatches()])}>
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              </Button>
            </div>
          )}
        </div>
        <Button onClick={() => setUploading(true)}><Upload className="mr-2 h-4 w-4" />Import files</Button>
      </header>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      {!batches.length ? (
        <section className="rounded-xl border border-dashed p-16 text-center">
          <h2 className="text-lg font-medium">Import your first requests</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">Upload the workbooks teams send you. Each one is read and checked so you can review it before anything is used.</p>
          <Button className="mt-5" onClick={() => setUploading(true)}><Upload className="mr-2 h-4 w-4" />Import files</Button>
        </section>
      ) : (
        <section className="overflow-hidden rounded-xl border bg-card">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b p-3">
            <div className="inline-flex rounded-lg bg-muted p-0.5" role="group" aria-label="Status">
              {([["all", "All"], ["STAGED", "Needs review"], ["ACCEPTED", "Accepted"], ["REJECTED", "Rejected"]] as const).map(([key, label]) => (
                <button key={key} type="button" aria-pressed={status === key} onClick={() => setStatus(key)} className={`h-8 rounded-md px-3 text-sm transition-colors ${status === key ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
                  {label} <span className="ml-1 tabular-nums text-muted-foreground">{counts[key]}</span>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Chip active={errorsOnly} onClick={() => setErrorsOnly((v) => !v)}><AlertCircle className="h-3.5 w-3.5" />Errors <span className="tabular-nums">{counts.errors}</span></Chip>
              <Chip active={changedOnly} onClick={() => setChangedOnly((v) => !v)}><AlertTriangle className="h-3.5 w-3.5" />Changed <span className="tabular-nums">{counts.changed}</span></Chip>
              <label className="ml-1 flex items-center gap-2 text-sm text-muted-foreground"><input type="checkbox" checked={older} onChange={(e) => setOlder(e.target.checked)} />Older versions</label>
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input aria-label="Find a SKU or file" placeholder="Find a SKU or file" className="h-9 w-56 pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              {cleanCount > 0 && (
                <Button size="sm" disabled={bulkBusy} onClick={acceptClean} title="Accepts the latest version of every request with no errors. Changed resubmissions are reviewed one at a time.">
                  <CheckCircle2 className="mr-2 h-4 w-4" />{bulkBusy ? "Accepting…" : `Accept ${cleanCount} without errors`}
                </Button>
              )}
            </div>
          </div>

          <div className="max-h-[calc(100dvh-14rem)] overflow-auto">
            <table className="w-full min-w-[1000px] text-left text-sm">
              <thead className="sticky top-0 z-10 bg-card text-xs text-muted-foreground shadow-[0_1px_0_0_rgba(128,128,128,0.25)]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Request</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Markets</th>
                  <th className="px-4 py-2.5 font-medium">Go live</th>
                  {savingColumns.map((m) => <th key={m} className="px-4 py-2.5 text-right font-medium" title={`${MARKET_INFO[m].label} (${MARKET_INFO[m].currency})`}>{m}</th>)}
                  <th className="px-4 py-2.5 font-medium">Checks</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {visible.map((row) => (
                  <tr
                    key={row.id}
                    tabIndex={0}
                    aria-label={`Review ${isProvisionalKey(row.entityKey) ? "request with no SKU yet" : `SKU ${row.entityKey}`} ${row.label}`}
                    onClick={() => setSelected(row.id)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelected(row.id); } }}
                    className={`cursor-pointer align-top transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none ${row.current ? "" : "opacity-55"}`}
                  >
                    <td className="max-w-md px-4 py-3">
                      <p className="truncate"><span className="font-semibold tabular-nums">{isProvisionalKey(row.entityKey) ? "No SKU yet" : row.entityKey}</span><span className="ml-2">{row.label}</span>{isCouponEntity(row.entityType) && <span className="ml-2 rounded bg-emerald-100 px-1.5 py-0.5 text-xs font-medium text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200" title={`Coupon code ${String(row.summary.code ?? "")}`}>Coupon{row.summary.code ? ` · ${String(row.summary.code)}` : ""}</span>}{isVipEntity(row.entityType) && <span className="ml-2 rounded bg-violet-100 px-1.5 py-0.5 text-xs font-medium text-violet-900 dark:bg-violet-950 dark:text-violet-200">EU VIP</span>}{isIncrementalEntity(row.entityType) && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">Incremental</span>}{row.summary.status === "Cancelled" && <span className="ml-1 rounded bg-slate-200 px-1.5 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">Cancelled</span>}</p>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground" title={row.sourceFile}>{row.sourceFolder ? `${row.sourceFolder} · ` : ""}{row.sourceFile}</p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusDot status={row.status} />
                      {(row.version > 1 || !row.current) && (
                        <p className={`mt-0.5 text-xs ${changedAfterAccepted(row) ? "font-medium text-red-700 dark:text-red-300" : "text-muted-foreground"}`}>
                          {!row.current ? "Superseded" : changedAfterAccepted(row) ? "Changed after accepted" : `Version ${row.version}`}
                          {row.current && row.changes.length > 0 ? ` · ${row.changes.join(", ")}` : ""}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{row.markets.join(" · ") || "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{day(row.launchDate)}</td>
                    {savingColumns.map((m) => <td key={m} className="px-4 py-3 text-right tabular-nums">{money(row.summary[`savings.${m}`])}</td>)}
                    <td className="whitespace-nowrap px-4 py-3">
                      {row.errorCount > 0 || row.warningCount > 0 ? (
                        <span className="inline-flex items-center gap-3">
                          {row.errorCount > 0 && <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-300"><AlertCircle className="h-4 w-4" aria-hidden />{row.errorCount}<span className="sr-only"> errors</span></span>}
                          {row.warningCount > 0 && <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300"><AlertTriangle className="h-4 w-4" aria-hidden />{row.warningCount}<span className="sr-only"> warnings</span></span>}
                        </span>
                      ) : (
                        <span className="inline-flex items-center text-emerald-700 dark:text-emerald-400"><Check className="h-4 w-4" aria-hidden /><span className="sr-only">No issues</span></span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!visible.length && !loading && (
              <div className="p-14 text-center">
                <h3 className="font-medium">{rows.length ? "Nothing matches these filters" : "This batch has no requests"}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{rows.length ? "Clear a filter to see more." : "Files that could not be read are shown when you import."}</p>
              </div>
            )}
          </div>
          {batch && <p className="border-t px-4 py-2 text-xs text-muted-foreground">{visible.length} of {rows.length} shown · uploaded by {batch.uploadedBy || "unknown"}</p>}
        </section>
      )}

      {selectedRow && (
        <ImportRowDetail
          key={selectedRow.id}
          row={selectedRow}
          position={selectedIndex >= 0 ? { index: selectedIndex, total: visible.length } : null}
          onClose={() => setSelected(null)}
          onStep={step}
          onAdvance={advance}
          onStatusChanged={onStatusChanged}
        />
      )}
      {uploading && <ImportUploadDialog profiles={profiles} onClose={() => setUploading(false)} onUploaded={onUploaded} />}
    </main>
  );
}
