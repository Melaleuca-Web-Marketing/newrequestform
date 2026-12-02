"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import EditableBuildCell, { type CellField } from "./EditableBuildCell";
import { useUserProfilePreferences } from "@/lib/useUserProfilePreferences";
import { COPY_LOCALES, categoryWarning, type CheckoffAction } from "@/lib/contentAdmin/buildSheet";
import type { ContentSku, TrackingForm } from "@/lib/contentAdmin/types";
import { hasSkuConflict, precheckLabel, skuIssueLabel, skuIssueTypes } from "@/lib/contentAdmin/precheck";
import { PrecheckNotes } from "./SkuPrecheckResults";

type Props = {
  items: ContentSku[]; disabled: boolean; onEdit: (key: string) => void;
  onCheckoff: (item: ContentSku, action: CheckoffAction) => Promise<ContentSku | null>;
  onSave: (item: ContentSku, form: TrackingForm) => Promise<ContentSku | null>;
};
const th = "border-r border-cyan-500 px-3 py-4 text-center align-middle font-semibold whitespace-normal";
const td = "border-r border-b border-border px-3 py-3 align-top text-center";
type Column = { id: string; label: string; width?: number; render: (item: ContentSku) => React.ReactNode };

export function Step({ item, step, label, disabled, initials, onCheckoff }: {
  item: ContentSku; step: string; label: string; disabled: boolean; initials: string; onCheckoff: Props["onCheckoff"];
}) {
  const [open, setOpen] = useState(false);
  const checked = item.checkoffs[step];
  const stale = Boolean(checked && checked.sourceUpdatedAt !== item.sourceUpdatedAt);
  const description = checked ? `${checked.status === "DONE" ? "Completed" : "Not applicable"} by ${checked.initials} (${checked.actorEmail}) on ${new Date(checked.at).toLocaleString()}${stale ? ". Source content changed; review this step." : ""}` : "Not checked off";
  const [status, setStatus] = useState<CheckoffAction["status"]>("DONE");
  const [error, setError] = useState("");
  async function change(e: React.FormEvent) {
    e.preventDefault(); setError("");
    if (await onCheckoff(item, { action: "checkoff", version: item.tracking.version, key: step, status, initials, sourceUpdatedAt: item.sourceUpdatedAt })) setOpen(false);
    else setError("Not saved. Your selection is kept here.");
  }
  if (open) return <form onSubmit={change} aria-label={"Update " + label + " for SKU " + item.sku} className="space-y-2 rounded border border-primaryCol bg-background p-2 text-left text-xs" onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); if (!disabled) setOpen(false); } }}>
    <label className="block space-y-1"><span>{label}</span><select autoFocus className="min-h-8 w-full rounded border bg-background" disabled={disabled} value={status} onChange={(e) => setStatus(e.target.value as CheckoffAction["status"])}><option value="DONE">Complete</option><option value="NA">Not applicable</option><option value="TODO">Pending / clear</option></select></label>
    <p className="text-muted-foreground">Recording as {initials}</p>
    <div className="flex flex-wrap gap-1"><Button type="submit" size="sm" className="h-7 px-2 text-xs" disabled={disabled}>Save</Button><Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" disabled={disabled} onClick={() => setOpen(false)}>Cancel</Button></div>
    {error && <p role="alert" className="text-red-700">{error}</p>}
  </form>;
  return <button type="button" disabled={disabled} title={description} aria-label={"Update " + label + " for SKU " + item.sku} onClick={() => { setStatus(checked ? checked.status : "DONE"); setError(""); setOpen(true); }}
    className={"min-h-8 min-w-16 rounded border px-2 text-xs transition-colors disabled:opacity-50 " + (stale ? "border-amber-400 bg-amber-50 text-amber-900" : checked?.status === "DONE" ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : "border-transparent hover:border-input hover:bg-muted")}>
    {checked ? checked.status === "NA" ? "N/A · " + checked.initials : checked.initials : <span className="text-muted-foreground">Pending</span>}{stale && <span className="block">Recheck</span>}
  </button>;
}

/** The initials recorded on a checkoff: the initials of the author's name, or the start of their email. */
export function useAuthorInitials() {
  const { profile } = useUserProfilePreferences();
  const parts = profile.name.trim().split(/\s+/).filter(Boolean);
  return (parts.length ? parts.map((p) => p[0]).join("") : profile.email.split("@")[0].slice(0, 2)).toUpperCase().slice(0, 16) || "CA";
}

export default function BuildSheet({ items, disabled, onEdit, onCheckoff, onSave }: Props) {
  const [region, setRegion] = useState<"NA" | "EU" | "MX" | "ALL">("NA");
  const initials = useAuthorInitials();
  const step = (item: ContentSku, key: string, label: string) => <Step item={item} step={key} label={label} disabled={disabled} initials={initials} onCheckoff={onCheckoff} />;
  const cellFields: Record<string, CellField[]> = {
    "SKU validation issue": ["issueStatus"], "issue type": ["issueTypes"], "ADO user story": ["adoStory"], notes: ["notes"],
    "family ID": ["familyId"], "configurable options": ["configurable", "fskus"], "default category": ["defaultCategory"],
    "category list": ["categoryList"], "long description approach": ["descriptionMode", "pdpStory"], "translation request": ["translationJob"],
    "Translation Submission Date": ["translationSubmitted"], "Translation Deadline": ["translationDeadline"], "Translation Received": ["translationReceived"], "Sitecore URL path": ["urlPath"],
  };
  const editValue = (item: ContentSku, value: React.ReactNode, label: string) => <EditableBuildCell item={item} label={label} fields={cellFields[label]} disabled={disabled} onSave={onSave}>{value}</EditableBuildCell>;
  const copy = (locale: keyof typeof COPY_LOCALES): Column => ({ id: `copy.${locale}`, label: COPY_LOCALES[locale], render: (i) => i.origin === "import" && !i.markets.includes(locale) ? <span className="text-xs text-muted-foreground" title="This request has no copy in this language">—</span> : step(i, `copy.${locale}`, COPY_LOCALES[locale]) });
  const saving = (locales: string[], label: string, currency: string): Column => ({ id: `savings.${locales.join(".")}`, label, width: locales.length > 1 ? 210 : 140, render: (i) => { const shown = i.origin === "import" ? locales.filter((l) => Object.hasOwn(i.source.savings, l)) : locales; if (!shown.length) return <span className="text-xs text-muted-foreground" title="This request has no savings here">—</span>; return <div className="space-y-1">{shown.map((locale) => <div key={locale} className="flex flex-wrap items-center justify-between gap-1"><span className="whitespace-nowrap text-xs tabular-nums">{locales.length > 1 ? `${locale}: ` : ""}{Object.hasOwn(i.source.savings, locale) ? `${currency} ${i.source.savings[locale]}` : "Not supplied"}</span>{step(i, `savings.${locale}`, `${locale} savings`)}</div>)}</div>; } });
  const columns: Column[] = [
    { id: "issue", label: "Issue: Y/N", render: (i) => editValue(i, <span className={hasSkuConflict(i) ? "font-semibold text-red-700 dark:text-red-300" : ""}>{skuIssueLabel(i)}</span>, "SKU validation issue") },
    { id: "issueType", label: "Issue Type", width: 180, render: (i) => editValue(i, <div>{skuIssueTypes(i).join(", ") || (i.build.issueStatus === "PASSED" ? "Test Passed · manual" : "")}<p className="mt-1 text-xs text-muted-foreground">{precheckLabel(i)}</p></div>, "issue type") },
    { id: "request", label: "Request #", width: 150, render: (i) => <>{editValue(i, i.build.adoStory || i.source.adoStory || "ADO story not supplied", "ADO user story")}{i.origin === "import" ? <Link className="text-[11px] text-primaryCol underline" href={`/content-admin/imports?row=${i.importInfo?.rowId}`}>Imported request v{i.importInfo?.version}</Link> : <Link className="text-[11px] text-primaryCol underline" href={`/workRequest/${i.requestId}`}>App request #{i.requestId}</Link>}</> },
    { id: "notes", label: "Notes", width: 300, render: (i) => editValue(i, <div>{i.tracking.notes}<PrecheckNotes item={i} /></div>, "notes") },
  ];
  if (region === "NA" || region === "ALL") columns.push(copy("enUS"), copy("esUS"), saving(["enUS"], "US Savings", "USD"), copy("enCA"), copy("frCA"), saving(["enCA"], "CDN Savings", "CAD"));
  if (region === "MX" || region === "ALL") columns.push(copy("esMX"), saving(["esMX"], "MX Savings", "MXN"));
  if (region === "EU" || region === "ALL") columns.push(copy("enGB"), saving(["enGB"], "UK Savings", "GBP"), copy("enIE"), copy("nlNL"), copy("deDE"), copy("ltLT"), saving(["enIE", "nlNL", "deDE", "ltLT"], "IE / NL / DE / LT Savings", "EUR"), copy("plPL"), saving(["plPL"], "PL Savings", "PLN"));
  const simple = (id: string, label: string, value?: (item: ContentSku) => React.ReactNode, width?: number): Column => ({ id, label, width, render: (i) => <div className="space-y-1">{value && <div className="text-xs">{value(i)}</div>}{step(i, id, label)}</div> });
  const stampLabel = (raw: string) => ({ LIMITED_TIME: "LTO", NEW: "New", BLACK_WEEK: "Black Week", NONE: "None" }[raw] ?? raw.replace(/_/g, " ")) || "No stamp requested";
  columns.push(
    simple("stamp", "Stamp", (i) => stampLabel(i.source.stamp)),
    simple("productImage", "Product Image"), simple("familyImage", "Family Image"),
    { id: "familyId", label: "Family ID", render: (i) => editValue(i, i.build.familyId, "family ID") },
    simple("facets", "Facets / Refiners"),
    simple("configurable", "Configurable", (i) => editValue(i, i.build.configurable === "YES" ? i.build.fskus || "Yes · FSKUs pending" : i.build.configurable === "NO" ? "No" : "Unknown", "configurable options"), 180),
    simple("defaultCategory", "Default Category", (i) => editValue(i, i.build.defaultCategory, "default category")),
    simple("categoryList", "Category List", (i) => <>{editValue(i, i.build.categoryList, "category list")}{categoryWarning(i.build) && <span className="text-amber-800 dark:text-amber-300">Default missing</span>}</>, 190),
    simple("sortOrder", "Sort Order", () => <span className="text-muted-foreground">LTO → New → Standard</span>, 155),
    simple("longDescription", "Long Description", (i) => {
      const pdp = i.build.descriptionMode === "PDP" || (i.build.descriptionMode === "REQUEST" && i.source.isPdpRequested);
      return editValue(i, pdp ? `PDP${i.build.pdpStory || i.source.pdpStory ? ` · ${i.build.pdpStory || i.source.pdpStory}` : " · story pending"}` : "Text / HTML", "long description approach");
    }, 210),
    simple("ingredientLabel", "Ingredient Label"),
    simple("liveSku", "Live SKU", (i) => i.checkoffs.liveSku?.status === "DONE" ? "Yes" : i.checkoffs.liveSku?.status === "NA" ? "N/A" : "Not confirmed"),
    { id: "translationJob", label: "Translation Request #", width: 230, render: (i) => editValue(i, i.build.translationJob, "translation request") },
    ...([ ["translationSubmitted", "Translation Submission Date"], ["translationDeadline", "Translation Deadline"], ["translationReceived", "Translation Received"] ] as const).map(([key, label]): Column => ({ id: key, label, width: 160, render: (i) => editValue(i, i.build[key], label) })),
    { id: "url", label: "URL / Sitecore Path", width: 320, render: (i) => editValue(i, i.build.urlPath, "Sitecore URL path") },
  );
  return <div>
    <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 text-xs text-muted-foreground"><p>Click a cell to edit, then Save or Cancel. Click Product Name for the full editor. Checkoffs record your initials and time; savings and stamps follow the request.</p><label className="flex items-center gap-2">Language columns<select aria-label="Build sheet language columns" className="rounded border bg-background px-2 py-1 text-foreground" value={region} onChange={(e) => setRegion(e.target.value as typeof region)}><option value="NA">US / Canada</option><option value="EU">Europe</option><option value="MX">Mexico</option><option value="ALL">All languages</option></select></label></div>
    <div className="max-h-[65vh] overflow-auto" role="region" aria-label="SKU build spreadsheet" tabIndex={0}>
      <table className="table-fixed border-separate border-spacing-0 text-sm" style={{ width: 440 + columns.reduce((total, c) => total + (c.width ?? 130), 0) }}>
        <colgroup><col style={{ width: 110 }} /><col style={{ width: 330 }} />{columns.map((c) => <col key={c.id} style={{ width: c.width ?? 130 }} />)}</colgroup>
        <thead className="sticky top-0 z-30 bg-[#0f9fcb] text-white"><tr><th className={`${th} sticky left-0 z-40 bg-[#0f9fcb]`}>Open Stock SKU</th><th className={`${th} sticky left-[110px] z-40 bg-[#0f9fcb] text-left shadow-[3px_0_0_0_#94a3b8]`}>Product Name</th>{columns.map((c) => <th key={c.id} className={th}>{c.label}</th>)}</tr></thead>
        <tbody>{items.map((item, index) => <tr key={item.key} className={index % 2 ? "bg-muted/20" : "bg-card"}>
          <td className={`${td} sticky left-0 z-20 bg-card font-semibold`}><span>{item.sku}</span></td>
          <td className={`${td} sticky left-[110px] z-20 bg-card text-left shadow-[3px_0_0_0_#94a3b8]`}><button type="button" className="text-left font-medium hover:underline disabled:opacity-50" disabled={disabled} onClick={() => onEdit(item.key)} aria-label={`Track SKU ${item.sku}`}>{item.name}</button>{item.origin === "import" && <span className="ml-2 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-medium text-sky-900 dark:bg-sky-950 dark:text-sky-200">Import</span>}{item.importInfo?.aiExtracted && <span className="ml-1 rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-medium text-violet-900 dark:bg-violet-950 dark:text-violet-200">AI</span>}{item.importInfo?.pendingVersion && <span className="ml-1 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-medium text-red-900 dark:bg-red-950 dark:text-red-200" title={`Changes: ${item.importInfo.pendingChanges.join(", ") || "none tracked"}`}>v{item.importInfo.pendingVersion} pending review</span>}<p className="mt-2 text-[11px] text-muted-foreground">{item.tracking.owner || "Unassigned"} · {item.sprintMonth || "No sprint"}{item.tracking.sprintOverride ? " (SKU override)" : " (inherited)"}{item.submissionStatus === "DRAFT" ? " · Request draft" : ""}</p></td>
          {columns.map((c) => <td key={c.id} className={td}>{c.render(item)}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </div>;
}
