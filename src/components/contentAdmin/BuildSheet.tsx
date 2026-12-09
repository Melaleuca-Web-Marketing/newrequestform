"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { ChevronDown, ChevronRight, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import EditableBuildCell, { type CellField } from "./EditableBuildCell";
import { useUserProfilePreferences } from "@/lib/useUserProfilePreferences";
import { COPY_LOCALES, DESCRIPTION_MODES, MARKET_DESCRIPTION_STEPS, categoryWarning, descriptionSteps, type CheckoffAction } from "@/lib/contentAdmin/buildSheet";
import { stepLabel } from "@/lib/contentAdmin/stepLabels";
import { canCmsCheck, cmsCheckCounts, cmsFindingReview } from "@/lib/contentAdmin/cmsCheck";
import { categoryRows, type CategoryRow } from "@/lib/contentAdmin/categoryRows";
import { displayDay, earlyOpeningText, earlyOpenings, todayLocal, webStartAdvice } from "@/lib/contentAdmin/webStart";
import { requiredSteps, stepProgress, TRANSLATION_STATES, type ContentSku, type TrackingForm } from "@/lib/contentAdmin/types";
import { canPrecheck, hasSkuConflict, precheckLabel, skuIssueLabel, skuIssueTypes } from "@/lib/contentAdmin/precheck";
import { PrecheckNotes } from "./SkuPrecheckResults";
import CmsThumbnail from "./CmsThumbnail";
import CopyCell from "./CopyCell";
import { jobBadge, jobSummary } from "@/lib/contentAdmin/translation";
import AttentionBadge, { CmsLegend } from "./AttentionBadge";
import OwnerPicker from "./OwnerPicker";
import RequestLinks from "./RequestLinks";
import AdoStory from "./AdoStory";

export type Region = "NA" | "EU" | "MX" | "ALL";
type Props = {
  items: ContentSku[]; disabled: boolean; region: Region; onEdit: (key: string, tab?: "checks") => void;
  /** Check one SKU against the CMS from its row, without opening it. */
  onCmsCheck?: (item: ContentSku) => Promise<unknown>;
  onCheckoff: (item: ContentSku, action: CheckoffAction) => Promise<ContentSku | null>;
  onSave: (item: ContentSku, form: TrackingForm) => Promise<ContentSku | null>;
};
const th = "border-r border-cyan-500 px-3 py-2.5 text-center align-middle font-semibold whitespace-normal";
const td = "border-r border-b border-border px-3 py-3 align-top text-center";
/** `empty`: the cell says nothing for this row ("—"), so a column that is empty for every row can be hidden. `fit`: a narrower width when the rows give the column little to show. */
type Column = { id: string; label: string; width?: number; render: (item: ContentSku) => React.ReactNode; empty?: (item: ContentSku) => boolean; fit?: (items: ContentSku[]) => number | undefined };
const COMPACT_KEY = "_compact";
const SHOW_EMPTY_KEY = "_showEmpty";
const AWAITING_WIDTH = 170;
const LIVE_WIDTH = 96;
const EDGE_SHADOW = "shadow-[-6px_0_6px_-6px_rgba(0,0,0,0.35)]";
/** Advice from the API, not a check-off: the Web sales channel starts before the go-live date (or is already open), so changes would show to customers early. */
const earlyOpening = (item: ContentSku) => item.kind === "sku" && item.goLiveDate ? earlyOpenings(webStartAdvice(item.precheck, todayLocal()), item.goLiveDate) : [];
const earlyNote = (item: ContentSku) => { const e = earlyOpening(item); return { e, live: e.some((x) => x.live), text: item.goLiveDate ? e.map((x) => earlyOpeningText(x, item.goLiveDate!)).join("\n") : "" }; };
const liveState = (item: ContentSku) => <>
  {item.checkoffs.liveSku?.status === "DONE" ? <span className="font-medium text-emerald-700 dark:text-emerald-300">Live</span> : item.checkoffs.liveSku?.status === "NA" ? "N/A" : <span className="text-muted-foreground">Not live</span>}
  {(() => { const n = earlyNote(item); return n.e.length ? <span className={`mt-1 block rounded px-1 py-0.5 font-semibold ${n.live ? "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200" : "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200"}`} title={`${n.text}\nThe Web sales channel is open to customers before go-live, so CMS changes made for the launch would show early. Hold changes until just before go-live, or move the Web start to the go-live date.`}>{n.live ? "Live on web" : "Web opens early"}</span> : null; })()}
</>;
/** A run of related columns that can be collapsed to a single progress cell, so the sheet is not 4,800px of everything at once. */
type Group = { id: string; label: string; columns: Column[]; steps: string[]; summary?: (item: ContentSku) => React.ReactNode; defaultOpen: boolean };
const COLLAPSED_WIDTH = 130;
const STORAGE_KEY = "contentAdmin.sheetSections";
const DESCRIPTION_SHORT_LABELS: Record<string, string> = {
  "pdp.us": "US PDP", "tld.enCA": "en-CA TLD", "tld.frCA": "fr-CA TLD",
};
const CMS_MARKETS = [["enUS", "US"], ["enCA", "CA"], ["esMX", "MX"]] as const;
const CATEGORY_COLUMNS = { defaultCategory: "Default category", categoryList: "Category list", sortOrder: "Sort order" } as const;
type CategoryColumn = keyof typeof CATEGORY_COLUMNS;

function CmsCategoryValues({ item, column }: { item: ContentSku; column: CategoryColumn }) {
  const result = item.cmsCheck?.familyCategories;
  if (!result) return null;
  const { rows, notes } = categoryRows(result);
  const marketsWhere = (row: CategoryRow, test: (m: { sortOrder: number | null; isDefault: boolean }) => boolean) =>
    CMS_MARKETS.filter(([key]) => { const m = row.markets[key]; return m && test(m); }).map(([, label]) => label);
  const shown = column === "defaultCategory" ? rows.filter((row) => marketsWhere(row, (m) => m.isDefault).length) : rows;
  const readMarkets = CMS_MARKETS.filter(([key]) => result[key]?.categories).map(([, label]) => label);
  return <ul className={column === "categoryList" ? "flex flex-wrap gap-x-2.5 gap-y-1 text-left" : "space-y-0.5 text-left"} aria-label={`CMS ${CATEGORY_COLUMNS[column]}`}>
    {shown.map((row) => {
      if (column === "defaultCategory") return <li key={row.id} className="break-words"><span className="font-medium">{marketsWhere(row, (m) => m.isDefault).join(" · ")} · </span>{row.id}{row.name ? ` ${row.name}` : ""}</li>;
      if (column === "sortOrder") {
        return <li key={row.id} className="break-words"><span className="tabular-nums">{row.id}</span>: {CMS_MARKETS.filter(([key]) => row.markets[key]).map(([key, label]) => `${label} ${row.markets[key]!.sortOrder ?? "—"}`).join(" · ")}</li>;
      }
      const where = marketsWhere(row, () => true);
      const isDefault = marketsWhere(row, (m) => m.isDefault).length > 0;
      // Only the id shows, so every category fits; the name and where it is assigned are on hover.
      const hover = [`${row.id}${row.name ? ` ${row.name}` : ""}`, isDefault ? "default category" : "", where.length < readMarkets.length ? `${where.join(" · ")} only` : ""].filter(Boolean).join(" · ");
      return <li key={row.id} title={hover} aria-label={hover} className="cursor-help whitespace-nowrap">
        {isDefault && <span aria-hidden className="mr-0.5 text-amber-600">★</span>}
        <span className="font-medium tabular-nums">{row.id}</span>
        {where.length < readMarkets.length && <span aria-hidden className="ml-0.5 text-[10px] text-muted-foreground">{where.join("·")}</span>}
      </li>;
    })}
    {!shown.length && !notes.length && <li className="text-muted-foreground">{column === "defaultCategory" ? "No default" : "None"}</li>}
    {notes.map((note) => <li key={note} className="text-muted-foreground">{note}</li>)}
  </ul>;
}

// Which sections an author left open is remembered in the browser. It is read as an external store so the first render
// matches the server's (everything at its default) and the remembered layout applies right after.
let remembered = "{}";
const watchers = new Set<() => void>();
const readSections = () => { try { return localStorage.getItem(STORAGE_KEY) ?? remembered; } catch { return remembered; } };
const subscribeSections = (notify: () => void) => { watchers.add(notify); window.addEventListener("storage", notify); return () => { watchers.delete(notify); window.removeEventListener("storage", notify); }; };
function writeSections(next: Record<string, boolean>) {
  remembered = JSON.stringify(next);
  try { localStorage.setItem(STORAGE_KEY, remembered); } catch { /* remembered for this visit only */ }
  watchers.forEach((notify) => notify());
}

export function Step({ item, step, label, disabled, initials, onCheckoff }: {
  item: ContentSku; step: string; label: string; disabled: boolean; initials: string; onCheckoff: Props["onCheckoff"];
}) {
  const [open, setOpen] = useState(false);
  const checked = item.checkoffs[step];
  const stale = Boolean(checked && checked.sourceUpdatedAt !== item.sourceUpdatedAt);
  const description = checked?.auto ? `Verified against the CMS on ${new Date(checked.at).toLocaleString()} (check run by ${checked.actorEmail}). Click to change it${stale ? ". The request changed; run the CMS check again." : ""}`
    : checked ? `${checked.status === "DONE" ? "Completed" : "Not applicable"} by ${checked.initials} (${checked.actorEmail}) on ${new Date(checked.at).toLocaleString()}${stale ? ". Source content changed; review this step." : ""}` : "Not checked off";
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
  const cms = !item.cmsCheckStale ? item.cmsCheck?.steps[step] : undefined;
  const review = cms && cmsFindingReview(item.cmsCheck, step);
  return <span className="inline-flex items-center gap-1"><button type="button" disabled={disabled} title={description} aria-label={"Update " + label + " for SKU " + item.sku} onClick={() => { setStatus(checked ? checked.status : "DONE"); setError(""); setOpen(true); }}
    className={"min-h-8 min-w-12 rounded border px-2 text-xs transition-colors disabled:opacity-50 " + (stale ? "border-amber-400 bg-amber-50 text-amber-900" : checked?.auto ? "border-sky-200 bg-sky-50 text-sky-800 dark:bg-sky-950 dark:text-sky-200" : checked?.status === "DONE" ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : "border-transparent hover:border-input hover:bg-muted")}>
    {stale ? null : checked ? <>{checked.auto ? "CMS" : checked.status === "NA" ? "N/A" : <span aria-hidden className="font-semibold">✓</span>}<span className="sr-only"> {checked.initials}</span></> : <span className={cms?.outcome === "missing" ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground"}>{cms?.outcome === "missing" ? "Not built" : "To do"}</span>}{stale && <span className="block">Recheck<span className="sr-only"> {checked?.initials}</span></span>}
  </button>{review ? <span className="text-xs font-medium text-muted-foreground" title={`${review.decision === "EXCEPTION" ? "Exception accepted" : "Manually confirmed"} by ${review.actorEmail}. ${review.reason}`}>Reviewed</span> : cms && !(cms.outcome === "missing" && !checked) && !(cms.outcome === "match" && checked?.auto) && <CmsMark result={cms} />}</span>;
}

const CMS_MARKS = {
  match: ["✓", "text-emerald-700 dark:text-emerald-300", "CMS matches"],
  mismatch: ["⚠", "text-red-700 dark:text-red-300", "CMS differs"],
  missing: ["…", "text-amber-700 dark:text-amber-300", "Not in the CMS yet"],
  unchecked: ["?", "text-muted-foreground", "Not checked"],
} as const;

function CmsMark({ result }: { result: { outcome: "match" | "mismatch" | "missing" | "unchecked"; message: string } }) {
  const [symbol, tone, word] = CMS_MARKS[result.outcome];
  return <span className={"cursor-help text-xs font-semibold " + tone} title={word + ": " + result.message} aria-label={word + ": " + result.message}>{symbol}</span>;
}

/** The initials recorded on a checkoff: the initials of the author's name, or the start of their email. */
export function useAuthorInitials() {
  const { profile } = useUserProfilePreferences();
  const parts = profile.name.trim().split(/\s+/).filter(Boolean);
  return (parts.length ? parts.map((p) => p[0]).join("") : profile.email.split("@")[0].slice(0, 2)).toUpperCase().slice(0, 16) || "CA";
}

/** "3/6" with a small bar; green once every step is done. */
export function Progress({ done, total, className = "", bar = true, labeled = false }: { done: number; total: number; className?: string; bar?: boolean; labeled?: boolean }) {
  if (!total) return <span className="text-muted-foreground">—</span>;
  const complete = done === total;
  if (labeled) return <span className={`inline-flex items-center gap-2 text-xs tabular-nums ${className}`} title={`${done} of ${total} steps checked off`}>
    <span className="h-2 w-24 overflow-hidden rounded-full bg-muted" aria-hidden><span className={`block h-full ${complete ? "bg-emerald-500" : done ? "bg-primaryCol" : "bg-muted-foreground/30"}`} style={{ width: `${(done / total) * 100}%` }} /></span>
    <span className={complete ? "font-medium text-emerald-700 dark:text-emerald-300" : "text-foreground"}>{done} of {total} steps</span>
  </span>;
  return <span className={`inline-flex items-center gap-2 text-xs tabular-nums ${complete ? "font-medium text-emerald-700 dark:text-emerald-300" : ""} ${className}`} title={`${done} of ${total} steps checked off`}>
    {bar && <span className="h-1.5 w-12 overflow-hidden rounded-full bg-muted" aria-hidden><span className={`block h-full ${complete ? "bg-emerald-500" : "bg-primaryCol"}`} style={{ width: `${(done / total) * 100}%` }} /></span>}{done}/{total}
  </span>;
}

export default function BuildSheet({ items, disabled, region, onEdit, onCmsCheck, onCheckoff, onSave }: Props) {
  const [checking, setChecking] = useState<string | null>(null);
  async function checkCms(item: ContentSku) {
    if (!onCmsCheck || checking) return;
    setChecking(item.key);
    try { await onCmsCheck(item); } finally { setChecking(null); }
  }
  const stored = useSyncExternalStore(subscribeSections, readSections, () => "{}");
  const open = useMemo<Record<string, boolean>>(() => { try { return JSON.parse(stored); } catch { return {}; } }, [stored]);
  const initials = useAuthorInitials();
  const mixed = new Set(items.map((i) => i.origin)).size > 1;
  const step = (item: ContentSku, key: string, label: string) => <Step item={item} step={key} label={label} disabled={disabled} initials={initials} onCheckoff={onCheckoff} />;
  const cellFields: Record<string, CellField[]> = {
    "SKU validation issue": ["issueStatus"], "issue type": ["issueTypes"], "ADO user story": ["adoStory"], notes: ["notes"],
    "stamp override": ["stampOverride"], "family ID": ["familyId"], "configurable options": ["configurable", "fskus"], "default category": ["defaultCategory"],
    "category list": ["categoryList"], "long description approach": ["descriptionMode", "pdpStory", "pdpDesignUrl"], "translation request": ["translationJob"],
    "Translation Submission Date": ["translationSubmitted"], "Translation Deadline": ["translationDeadline"], "Translation Received": ["translationReceived"], "Sitecore URL path": ["urlPath"],
  };
  const editValue = (item: ContentSku, value: React.ReactNode, label: string) => <EditableBuildCell item={item} label={label} fields={cellFields[label]} disabled={disabled} onSave={onSave}>{value}</EditableBuildCell>;
  const compact = open[COMPACT_KEY] ?? true;
  const showEmpty = open[SHOW_EMPTY_KEY] ?? false;
  const copy = (locale: keyof typeof COPY_LOCALES): Column => ({ id: `copy.${locale}`, label: COPY_LOCALES[locale], width: 280,
    empty: (i) => i.origin === "import" && !requiredSteps(i).includes(`copy.${locale}`),
    // A language that only comes from the translation has no copy to show yet, so its column is narrow until the translation arrives.
    fit: (all) => all.every((i) => !i.copy?.[locale]) ? AWAITING_WIDTH : undefined,
    render: (i) => i.origin === "import" && !requiredSteps(i).includes(`copy.${locale}`) ? <span className="text-xs text-muted-foreground" title="This SKU is not built in this language">—</span> : <div className="space-y-2">{i.copy?.[locale] ? <CopyCell block={i.copy[locale]} us={locale === "enCA" ? i.copy.enUS : undefined} what={`${COPY_LOCALES[locale]} (SKU ${i.sku})`} compact={compact} /> : i.origin === "import" && <p className="text-left text-xs text-muted-foreground" title="Comes from the translation of the English copy.">Awaiting translation</p>}{step(i, `copy.${locale}`, COPY_LOCALES[locale])}</div> });
  const saving = (locales: string[], label: string, currency: string): Column => ({ id: `savings.${locales.join(".")}`, label, width: locales.length > 1 ? 210 : 140,
    empty: (i) => i.origin === "import" && !locales.some((l) => Object.hasOwn(i.source.savings, l)),
    render: (i) => { const shown = i.origin === "import" ? locales.filter((l) => Object.hasOwn(i.source.savings, l)) : locales; if (!shown.length) return <span className="text-xs text-muted-foreground" title="This request has no savings here">—</span>; return <div className="space-y-1">{shown.map((locale) => <div key={locale} className="flex flex-wrap items-center justify-between gap-1"><span className="whitespace-nowrap text-xs tabular-nums">{locales.length > 1 ? `${locale}: ` : ""}{Object.hasOwn(i.source.savings, locale) ? `${currency} ${i.source.savings[locale]}` : "Not supplied"}</span>{step(i, `savings.${locale}`, `${locale} savings`)}</div>)}</div>; } });
  const simple = (id: string, label: string, value?: (item: ContentSku) => React.ReactNode, width?: number): Column => ({ id, label, width, render: (i) => <div className="space-y-1">{value && <div className="text-xs">{value(i)}</div>}{step(i, id, label)}</div> });
  const stampLabel = (raw: string) => ({ LIMITED_TIME: "LTO", NEW: "New", BLACK_WEEK: "Black Week", NONE: "None" }[raw] ?? raw.replace(/_/g, " ")) || "No stamp requested";
  // An imported request has no API precheck or manual issue review yet, so those cells say nothing rather than "Not checked" on every row.
  const unreviewed = (i: ContentSku) => i.origin === "import" && !i.precheck && i.build.issueStatus === "UNCHECKED";
  const muted = (text: string) => <span className="text-muted-foreground">{text}</span>;

  const copyColumns: Column[] = [];
  const copySteps: string[] = [];
  const add = (columns: Column[], ...keys: string[]) => { copyColumns.push(...columns); copySteps.push(...keys); };
  if (region === "NA" || region === "ALL") add([copy("enUS"), copy("esUS"), saving(["enUS"], "US Savings", "USD"), copy("enCA"), copy("frCA"), saving(["enCA"], "CDN Savings", "CAD")], "copy.enUS", "copy.esUS", "savings.enUS", "copy.enCA", "copy.frCA", "savings.enCA");
  if (region === "MX" || region === "ALL") add([copy("esMX"), saving(["esMX"], "MX Savings", "MXN")], "copy.esMX", "savings.esMX");
  if (region === "EU" || region === "ALL") add([copy("enGB"), saving(["enGB"], "UK Savings", "GBP"), copy("enIE"), copy("nlNL"), copy("deDE"), copy("ltLT"), saving(["enIE", "nlNL", "deDE", "ltLT"], "IE / NL / DE / LT Savings", "EUR"), copy("plPL"), saving(["plPL"], "PL Savings", "PLN")], "copy.enGB", "savings.enGB", "copy.enIE", "copy.nlNL", "copy.deDE", "copy.ltLT", "savings.enIE", "savings.nlNL", "savings.deDE", "savings.ltLT", "copy.plPL", "savings.plPL");

  const groups: Group[] = [
    {
      id: "review", label: "Review", defaultOpen: false, steps: [],
      summary: (i) => hasSkuConflict(i) ? <span className="text-xs font-semibold text-red-700 dark:text-red-300" title={skuIssueTypes(i).join(", ")}>Issue{skuIssueTypes(i).length ? ` · ${skuIssueTypes(i).join(", ")}` : ""}</span> : unreviewed(i) ? muted("—") : <span className="text-xs">{skuIssueLabel(i)}</span>,
      columns: [
        { id: "issue", label: "Issue: Y/N", render: (i) => editValue(i, unreviewed(i) ? muted("—") : <span className={hasSkuConflict(i) ? "font-semibold text-red-700 dark:text-red-300" : ""}>{skuIssueLabel(i)}</span>, "SKU validation issue") },
        { id: "issueType", label: "Issue Type", width: 180, render: (i) => editValue(i, <div>{skuIssueTypes(i).join(", ") || (i.build.issueStatus === "PASSED" ? "Test Passed · manual" : "")}{!unreviewed(i) && <p className="mt-1 text-xs text-muted-foreground">{precheckLabel(i)}</p>}</div>, "issue type") },
        { id: "request", label: "Request #", width: 190, render: (i) => <div className="space-y-2 text-left text-xs"><AdoStory item={i} disabled={disabled} onSave={onSave} /><RequestLinks item={i} /></div> },
        { id: "notes", label: "Notes", width: 280, render: (i) => <div className="text-left text-xs">{editValue(i, i.tracking.notes ? <span className="whitespace-pre-wrap text-sm">{i.tracking.notes}</span> : muted("Add note"), "notes")}<PrecheckNotes item={i} /></div> },
      ],
    },
    { id: "copy", label: "Copy & savings", defaultOpen: true, steps: copySteps, columns: copyColumns },
    {
      id: "setup", label: "Setup", defaultOpen: false, steps: ["stamp", "facets", "configurable", "defaultCategory", "categoryList", "sortOrder"],
      columns: [
        simple("stamp", "Stamp", (i) => i.origin === "import"
          ? editValue(i, i.build.stampOverride ? <>{i.build.stampOverride} <span className="text-muted-foreground">(override)</span></> : stampLabel(i.source.stamp), "stamp override")
          : stampLabel(i.source.stamp)),
        { id: "cmsHidden", label: "Hidden", width: 115, render: (i) => {
          const values = i.cmsCheck?.skuHidden;
          if (!values) return canCmsCheck(i) ? <button type="button" disabled={disabled} onClick={() => onEdit(i.key, "checks")} className="text-xs text-primaryCol underline" aria-label={`Check CMS Hidden toggle for SKU ${i.sku}`}>Check CMS</button> : muted("—");
          return <ul className="space-y-0.5 text-left text-xs" aria-label="CMS Hidden toggle">{CMS_MARKETS.map(([key, market]) => {
            const hidden = values[key];
            return hidden === undefined ? null : <li key={key}><span className="font-medium">{market} · </span>{hidden === null ? muted("Unavailable") : hidden ? "On" : "Off"}</li>;
          })}</ul>;
        } },
        { id: "familyId", label: "Family ID", render: (i) => editValue(i, i.build.familyId, "family ID") },
        simple("facets", "Facets / Refiners", (i) => canCmsCheck(i) && <button type="button" disabled={disabled} onClick={() => onEdit(i.key, "checks")} className="text-primaryCol underline disabled:opacity-50" aria-label={`View saved facets and refiners for SKU ${i.sku}`}>CMS assignments</button>),
        simple("configurable", "Configurable", (i) => editValue(i, i.build.configurable === "YES" ? i.build.fskus || "Yes · FSKUs pending" : i.build.configurable === "NO" ? "No" : "Unknown", "configurable options"), 180),
        simple("defaultCategory", "Default Category", (i) => <>
          <CmsCategoryValues item={i} column="defaultCategory" />
          {!i.cmsCheck?.familyCategories && canCmsCheck(i) && <button type="button" disabled={disabled} onClick={() => onEdit(i.key, "checks")} className="text-primaryCol underline">Check CMS categories</button>}
          {editValue(i, i.cmsCheck?.familyCategories ? <span className="text-muted-foreground">Tracking · {i.build.defaultCategory || "—"}</span> : i.build.defaultCategory, "default category")}
        </>, 175),
        simple("categoryList", "Category List", (i) => <>
          <CmsCategoryValues item={i} column="categoryList" />
          {editValue(i, i.cmsCheck?.familyCategories ? <span className="text-muted-foreground">Tracking · {i.build.categoryList || "—"}</span> : i.build.categoryList, "category list")}
          {categoryWarning(i.build) && <span className="text-amber-800 dark:text-amber-300">Default missing from tracking</span>}
        </>, 205),
        simple("sortOrder", "Sort Order", (i) => i.cmsCheck?.familyCategories ? <CmsCategoryValues item={i} column="sortOrder" /> : <span className="text-muted-foreground">LTO → New → Standard</span>, 155),
      ],
    },
    {
      id: "content", label: "Images & description", defaultOpen: false, steps: ["productImage", "familyImage", "longDescription", ...Object.keys(MARKET_DESCRIPTION_STEPS), "ingredientLabel"],
      columns: [
        simple("productImage", "Product Image"), simple("familyImage", "Family Image"),
        { id: "longDescription", label: "Long Description / PDP", width: 250, render: (i) => {
          const mode = i.build.descriptionMode === "REQUEST" ? (i.source.isPdpRequested ? "PDP" : "TEXT") : i.build.descriptionMode;
          const story = i.build.pdpStory || i.source.pdpStory;
          const approach = `${DESCRIPTION_MODES[mode]}${mode !== "TEXT" && story ? ` · ${story}` : ""}`;
          const steps = descriptionSteps(i.build.descriptionMode, i.markets);
          const split = mode === "US_PDP_CA_TLD";
          return <div className="space-y-1 text-xs">
            <div className="flex flex-wrap items-center gap-x-2">
              <div className="min-w-0 flex-1 has-[form]:basis-full">{editValue(i, <span className="block truncate" title={approach}>{approach}</span>, "long description approach")}</div>
              {i.build.pdpDesignUrl && <a className="shrink-0 text-primaryCol underline" href={i.build.pdpDesignUrl} target="_blank" rel="noopener noreferrer">Open PDP design</a>}
            </div>
            <div className={split ? "grid grid-cols-3 gap-1" : "flex"}>
              {steps.map((key) => <div key={key} className={split ? `min-w-0 has-[form]:col-span-full ${key === "longDescription" ? "col-span-full" : ""}` : ""}>
                {split && <div className="whitespace-nowrap text-muted-foreground" title={stepLabel(key)}>{DESCRIPTION_SHORT_LABELS[key] ?? stepLabel(key)}</div>}
                {step(i, key, stepLabel(key))}
              </div>)}
            </div>
          </div>;
        } },
        simple("ingredientLabel", "Ingredient Label"),
      ],
    },
    {
      id: "translation", label: "Translation", defaultOpen: false, steps: [],
      summary: (i) => <span className="text-xs">{TRANSLATION_STATES[i.tracking.translationStatus]}{!!i.translation?.length && <span className="block text-muted-foreground" title={i.translation.map((j) => `${j.locale}: ${jobSummary(j)}`).join("\n")}>{i.translation.map((j) => `${j.locale} ${jobBadge(j)}`).join(" · ")}</span>}</span>,
      columns: [
        { id: "translationJob", label: "Translation Request #", width: 230, render: (i) => editValue(i, i.build.translationJob, "translation request") },
        ...([["translationSubmitted", "Translation Submission Date"], ["translationDeadline", "Translation Deadline"], ["translationReceived", "Translation Received"]] as const).map(([key, label]): Column => ({ id: key, label, width: 160, render: (i) => editValue(i, i.build[key], label) })),
      ],
    },
    {
      id: "finish", label: "Go live", defaultOpen: false, steps: ["liveSku"],
      columns: [
        simple("liveSku", "Live SKU", (i) => <>{i.checkoffs.liveSku?.status === "DONE" ? "Yes" : i.checkoffs.liveSku?.status === "NA" ? "N/A" : "Not confirmed"}{(() => { const n = earlyNote(i); return n.e.length ? <span className={`mt-1 block font-semibold ${n.live ? "text-red-700 dark:text-red-300" : "text-amber-800 dark:text-amber-300"}`}>{n.live ? "⚠ Already live: hold changes" : "⚠ Web opens before go-live: hold changes"}</span> : null; })()}</>),
        { id: "webStart", label: "Web channel starts (advisory)", width: 210, render: (i) => {
          if (i.kind !== "sku") return <span className="text-xs text-muted-foreground" title="Incrementals, coupons and VIP SKUs are hidden promotions, so the Web channel start does not apply">—</span>;
          const advice = webStartAdvice(i.precheck, todayLocal());
          if (!advice) return canPrecheck(i) ? <span className="text-xs text-muted-foreground">{i.precheck ? "Run the SKU precheck again to read the Web start dates." : "Run the SKU precheck to read the Web start dates."}</span> : <span className="text-xs text-muted-foreground" title="The SKU API does not cover this market">—</span>;
          return <ul className="space-y-0.5 text-left text-xs" aria-label="Web sales channel start by market" title={i.precheckStale ? "The request changed since this precheck; run it again to refresh." : `Read from the SKU API on ${new Date(i.precheck!.checkedAt).toLocaleString()}. Advisory only: confirm Live SKU yourself.`}>
            {advice.map((m) => <li key={m.market}><span className="font-medium">{m.market} · </span>{
              m.state === "live" ? <span className="font-semibold text-red-700 dark:text-red-300">Live{m.start ? ` since ${displayDay(m.start)}` : ""}</span>
              : m.state === "scheduled" ? <>Starts {displayDay(m.start!)}</>
              : m.state === "expired" ? <span className="text-muted-foreground">Ended</span>
              : m.state === "unavailable" ? <span className="text-amber-800 dark:text-amber-300">{m.start ? `${displayDay(m.start)} · ` : ""}marked unavailable</span>
              : <span className="text-amber-800 dark:text-amber-300">No Web row</span>}</li>)}
            {earlyOpenings(advice, i.goLiveDate).filter((e) => !e.live).map((e) => <li key={`early-${e.market}`} className="font-semibold text-amber-800 dark:text-amber-300" title="Customers can reach the SKU from the Web start date, so launch changes would show early.">⚠ {e.market}: {e.daysEarly} {e.daysEarly === 1 ? "day" : "days"} before go-live</li>)}
            {i.precheckStale && <li className="text-amber-800 dark:text-amber-300">Out of date: recheck</li>}
          </ul>;
        } },
        { id: "url", label: "URL / Sitecore Path", width: 320, render: (i) => editValue(i, i.build.urlPath, "Sitecore URL path") },
      ],
    },
  ];

  const setSections = writeSections;
  const preferences = { [COMPACT_KEY]: compact, [SHOW_EMPTY_KEY]: showEmpty };
  const columnsOf = (g: Group) => showEmpty || !items.length ? g.columns : g.columns.filter((c) => !(c.empty && items.every(c.empty)));
  const hiddenCount = groups.reduce((total, g) => total + g.columns.length - columnsOf(g).length, 0);
  const isOpen = (g: Group) => (open[g.id] ?? g.defaultOpen) && columnsOf(g).length > 0;
  const toggle = (g: Group) => setSections({ ...open, [g.id]: !isOpen(g) });
  const shown = groups.filter((g) => g.columns.length);
  const widthOf = (c: Column) => c.fit?.(items) ?? c.width ?? 130;
  const widths = shown.flatMap((g) => (isOpen(g) ? columnsOf(g).map(widthOf) : [COLLAPSED_WIDTH]));
  const left = 110 + 300;
  /** Steps done across every SKU in view, so a section header says how far along the whole sheet is. */
  const groupTotal = (g: Group) => {
    if (!g.steps.length || !items.length) return null;
    const all = items.map((item) => stepProgress(item, g.steps));
    const done = all.reduce((sum, p) => sum + p.done, 0), total = all.reduce((sum, p) => sum + p.total, 0);
    // Rounded down, so a section only reads 100% when every step is done.
    const percent = done === total ? 100 : Math.floor((done / total) * 100);
    return total ? <span className="ml-2 text-xs font-normal tabular-nums text-white/85" title={`${done} of ${total} steps checked off across the SKUs in view`}>{percent}%</span> : null;
  };

  return <div>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-4 py-2 text-xs text-muted-foreground">
      <span>Sections</span>
      <button type="button" className="hover:text-foreground hover:underline" onClick={() => setSections({ ...preferences, ...Object.fromEntries(shown.map((g) => [g.id, true])) })}>Expand all</button>
      <button type="button" className="hover:text-foreground hover:underline" onClick={() => setSections({ ...preferences, ...Object.fromEntries(shown.map((g) => [g.id, false])) })}>Collapse all</button>
      <span aria-hidden>·</span>
      <button type="button" aria-pressed={compact} className={`hover:text-foreground hover:underline ${compact ? "font-semibold text-foreground" : ""}`} title="Shorter rows: copy shows one line per field." onClick={() => setSections({ ...open, [COMPACT_KEY]: !compact })}>Compact rows</button>
      {(hiddenCount > 0 || showEmpty) && <button type="button" aria-pressed={showEmpty} className="hover:text-foreground hover:underline" title="Columns with no content for any SKU in view (for example savings a request does not have)." onClick={() => setSections({ ...open, [SHOW_EMPTY_KEY]: !showEmpty })}>{showEmpty ? "Hide empty columns" : `${hiddenCount} empty ${hiddenCount === 1 ? "column" : "columns"} hidden · Show`}</button>}
      <div className="w-full" title="Closed sections show how many of their steps are done."><CmsLegend items={items} /></div>
    </div>
    <div className="max-h-[70vh] overflow-auto" role="region" aria-label="SKU build spreadsheet" tabIndex={0}>
      <table className="table-fixed border-separate border-spacing-0 text-sm" style={{ width: left + LIVE_WIDTH + widths.reduce((total, w) => total + w, 0), minWidth: "100%" }}>
        <colgroup><col style={{ width: 110 }} /><col style={{ width: 300 }} />{widths.map((w, i) => <col key={i} style={{ width: w }} />)}<col style={{ width: LIVE_WIDTH }} /></colgroup>
        <thead className="bg-[#0f9fcb] text-white">
          <tr className="h-11">
            <th rowSpan={2} className={`${th} sticky left-0 top-0 z-40 bg-[#0f9fcb]`}>Open Stock SKU</th>
            <th rowSpan={2} className={`${th} sticky left-[110px] top-0 z-40 bg-[#0f9fcb] text-left shadow-[3px_0_0_0_#94a3b8]`}>Product Name</th>
            {shown.map((g) => <th key={g.id} colSpan={isOpen(g) ? columnsOf(g).length : 1} rowSpan={isOpen(g) ? 1 : 2} className={`${th} sticky top-0 z-30 bg-[#0f9fcb] text-left`}>
              <button type="button" aria-expanded={isOpen(g)} onClick={() => toggle(g)} className="inline-flex items-center gap-1 font-semibold hover:underline">{isOpen(g) ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}{g.label}</button>{groupTotal(g)}
            </th>)}
            <th rowSpan={2} className={`${th} sticky right-0 top-0 z-40 bg-[#0f9fcb] ${EDGE_SHADOW}`}>Live</th>
          </tr>
          <tr>{shown.filter(isOpen).flatMap((g) => columnsOf(g).map((c) => <th key={c.id} className={`${th} sticky top-11 z-30 bg-[#0f9fcb]`}>{c.label}</th>))}</tr>
        </thead>
        <tbody>{items.map((item, index) => {
          const progress = stepProgress(item);
          return <tr key={item.key} className={index % 2 ? "bg-muted/20" : "bg-card"}>
            <td className={`${td} sticky left-0 z-20 bg-card`}><span className="text-xs font-medium tabular-nums text-muted-foreground">{item.sku}</span>{item.cmsCheck?.images.length ? <div className="mt-2 flex justify-center"><CmsThumbnail images={item.cmsCheck.images} label={`SKU ${item.sku}`} size={64} quietPager /></div> : null}</td>
            <td className={`${td} sticky left-[110px] z-20 bg-card text-left shadow-[3px_0_0_0_#94a3b8]`}>
              <button type="button" className="text-left text-sm font-semibold hover:underline disabled:opacity-50" disabled={disabled} onClick={() => onEdit(item.key)} aria-label={`Track SKU ${item.sku}`}>{item.name}</button>
              {mixed && item.origin === "import" && <span className="ml-2 rounded bg-sky-100 px-1.5 py-0.5 text-xs font-medium text-sky-900 dark:bg-sky-950 dark:text-sky-200">Import</span>}
              {item.importInfo?.aiExtracted && <span className="ml-1 rounded bg-violet-100 px-1.5 py-0.5 text-xs font-medium text-violet-900 dark:bg-violet-950 dark:text-violet-200">AI</span>}
              {item.importInfo?.pendingVersion && <span className="ml-1 rounded bg-red-100 px-1.5 py-0.5 text-xs font-medium text-red-900 dark:bg-red-950 dark:text-red-200" title={`Changes: ${item.importInfo.pendingChanges.join(", ") || "none tracked"}`}>v{item.importInfo.pendingVersion} pending review</span>}
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                <Progress done={progress.done} total={progress.total} labeled />
                <AttentionBadge item={item} onOpen={() => onEdit(item.key)} className="" />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <OwnerPicker item={item} disabled={disabled} onSave={onSave} />
                {onCmsCheck && canCmsCheck(item) && (() => {
                  const running = checking === item.key;
                  const when = item.cmsCheck ? `Last checked ${new Date(item.cmsCheck.checkedAt).toLocaleString()}${item.cmsCheckStale ? ", before the request changed" : ""}.` : "Not checked yet.";
                  const counts = cmsCheckCounts(item);
                  const dot = !item.cmsCheck ? "bg-slate-300" : item.cmsCheckStale ? "bg-amber-500" : counts.differ ? "bg-red-600" : counts.pending || counts.unchecked ? "bg-amber-500" : "bg-emerald-500";
                  const state = !item.cmsCheck ? "never checked" : item.cmsCheckStale ? "request changed since the last check" : counts.differ ? "differs from the request" : counts.pending || counts.unchecked ? "not fully built or checked" : "matches the request";
                  return <button type="button" disabled={disabled || checking !== null} onClick={() => void checkCms(item)} title={`Compare this SKU with the CMS now. ${when} Last result: ${state}.`} aria-label={`Check SKU ${item.sku} against the CMS`}
                    className="inline-flex h-6 items-center gap-1.5 rounded-full px-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-60">
                    <RefreshCw aria-hidden className={`h-3 w-3 ${running ? "animate-spin" : ""}`} />{running ? "Checking…" : item.cmsCheckStale ? "Recheck CMS" : "Check CMS"}
                    {!running && <span aria-hidden className={`h-2 w-2 rounded-full ${dot}`} />}
                  </button>;
                })()}
              </div>
              {(item.tracking.sprintOverride || item.submissionStatus === "DRAFT") && <div className="mt-1.5 text-xs text-muted-foreground">{[item.tracking.sprintOverride ? `Sprint ${item.sprintMonth || "override"}` : "", item.submissionStatus === "DRAFT" ? "Draft" : ""].filter(Boolean).join(" · ")}</div>}
            </td>
            {shown.map((g) => isOpen(g)
              ? columnsOf(g).map((c) => <td key={c.id} className={td}>{c.render(item)}</td>)
              : <td key={g.id} className={td}>{g.steps.length ? <Progress bar={false} done={stepProgress(item, g.steps).done} total={stepProgress(item, g.steps).total} /> : g.summary?.(item) ?? muted("—")}</td>)}
            <td className={`${td} sticky right-0 z-20 text-xs ${index % 2 ? "bg-muted" : "bg-card"} ${EDGE_SHADOW}`}>{liveState(item)}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>
  </div>;
}
