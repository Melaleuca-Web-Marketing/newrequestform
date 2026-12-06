"use client";

import Link from "next/link";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import ApiCheckBadge from "./ApiCheckBadge";
import CmsCheckBadge from "./CmsCheckBadge";
import CmsThumbnail from "./CmsThumbnail";
import EditableBuildCell from "./EditableBuildCell";
import { Progress, Step, useAuthorInitials } from "./BuildSheet";
import { COPY_LOCALES, COUPON_STEPS, INCREMENTAL_STEPS, type CheckoffAction } from "@/lib/contentAdmin/buildSheet";
import { INCREMENTAL_REGION_LABEL, incrementalRegion, stepProgress, type ContentSku, type TrackingForm } from "@/lib/contentAdmin/types";

type Props = {
  items: ContentSku[]; disabled: boolean; onEdit: (key: string) => void;
  onCheckoff: (item: ContentSku, action: CheckoffAction) => Promise<ContentSku | null>;
  onSave: (item: ContentSku, form: TrackingForm) => Promise<ContentSku | null>;
};
const th = "border-r border-cyan-500 px-3 py-4 text-center align-middle font-semibold whitespace-normal";
const td = "border-r border-b border-border px-3 py-3 align-top text-center";
const ALL_LANGUAGES = ["enUS", "esUS", "enCA", "frCA", "esMX"] as const;
const SAVINGS = [{ culture: "enUS", label: "US Pack Savings" }, { culture: "enCA", label: "CDN Pack Savings" }, { culture: "esMX", label: "MX Pack Savings" }] as const;

async function copyText(text: string, what: string) {
  try { await navigator.clipboard.writeText(text); toast.success(`${what} copied.`); }
  catch { toast.error("Copy was unavailable. Select the text to copy it."); }
}

/**
 * The build checklist for US/CA Coupons. A coupon is a hidden SKU (like an Incremental) with a title in each language, a Pack Savings
 * amount per market, and a coupon code that goes in the CMS's legacy "Tips & Tricks" field, which is shown here as "Coupon code".
 * Each step takes the author's initials; a coupon cancelled in the request stays visible with nothing to build.
 */
export default function CouponSheet({ items, disabled, onEdit, onCheckoff, onSave }: Props) {
  const initials = useAuthorInitials();
  const step = (item: ContentSku, key: string, label: string) => <Step item={item} step={key} label={label} disabled={disabled} initials={initials} onCheckoff={onCheckoff} />;
  const none = (why: string) => <span className="text-xs text-muted-foreground" title={why}>—</span>;
  const shown = ALL_LANGUAGES.filter((l) => items.some((i) => i.markets.includes(l)));
  const languages = shown.length ? shown : ALL_LANGUAGES.slice(0, 4);
  // Only the markets some coupon in view has Pack Savings for get a column, and region badges only help when the view mixes regions.
  const savingsShown = SAVINGS.filter((s) => items.some((i) => Object.hasOwn(i.source.savings, s.culture)));
  const savingsColumns = savingsShown.length ? savingsShown : SAVINGS.slice(0, 2);
  const mixed = new Set(items.map(incrementalRegion)).size > 1;
  const width = 110 + 330 + 150 + 220 + 120 + languages.length * 260 + savingsColumns.length * 150 + 220 + 130 + 130;
  return <div>
    <div className="border-b px-4 py-3 text-xs text-muted-foreground"><p>Coupons are hidden SKUs. Work down each row as you add the SKU in the CMS: enter the SKU, paste each title, set the Pack Savings, put the coupon code in the Tips &amp; Tricks field, turn the Hidden toggle on, then confirm it is live. Click a step to record your initials.</p></div>
    <div className="max-h-[65vh] overflow-auto" role="region" aria-label="Coupon build checklist" tabIndex={0}>
      <table className="table-fixed border-separate border-spacing-0 text-sm" style={{ width, minWidth: "100%" }}>
        <colgroup>
          <col style={{ width: 110 }} /><col style={{ width: 330 }} /><col style={{ width: 150 }} /><col style={{ width: 220 }} /><col style={{ width: 120 }} />
          {languages.map((l) => <col key={l} style={{ width: 260 }} />)}{savingsColumns.map((s) => <col key={s.culture} style={{ width: 150 }} />)}
          <col style={{ width: 220 }} /><col style={{ width: 130 }} /><col style={{ width: 130 }} />
          <col />
        </colgroup>
        <thead className="sticky top-0 z-30 bg-[#0f9fcb] text-white"><tr>
          <th className={`${th} sticky left-0 z-40 bg-[#0f9fcb]`}>SKU</th>
          <th className={`${th} sticky left-[110px] z-40 bg-[#0f9fcb] text-left shadow-[3px_0_0_0_#94a3b8]`}>Product Title</th>
          <th className={th}>Request</th><th className={th}>Notes</th><th className={th}>{INCREMENTAL_STEPS.incrementalSku}</th>
          {languages.map((l) => <th key={l} className={th}>{COPY_LOCALES[l]} title</th>)}
          {savingsColumns.map((s) => <th key={s.culture} className={th}>{s.label}</th>)}
          <th className={th}>{COUPON_STEPS.couponCode}<span className="block text-xs font-normal opacity-80">CMS: Tips &amp; Tricks</span></th>
          <th className={th}>{INCREMENTAL_STEPS.hidden}</th><th className={th}>Live</th>
          <th aria-hidden className="bg-[#0f9fcb]" />
        </tr></thead>
        <tbody>{items.map((item, index) => {
          const off = item.cancelled;
          const progress = stepProgress(item);
          const code = item.coupon?.code ?? "";
          return <tr key={item.key} className={`${index % 2 ? "bg-muted/20" : "bg-card"} ${off ? "opacity-60" : ""}`}>
            <td className={`${td} sticky left-0 z-20 bg-card font-semibold ${off ? "line-through" : ""}`}><span>{item.sku}</span>{item.cmsCheck?.images.length ? <div className="mt-2 flex justify-center"><CmsThumbnail images={item.cmsCheck.images} label={`SKU ${item.sku}`} /></div> : null}</td>
            <td className={`${td} sticky left-[110px] z-20 bg-card text-left shadow-[3px_0_0_0_#94a3b8]`}>
              <button type="button" className="text-left font-medium hover:underline disabled:opacity-50" disabled={disabled} onClick={() => onEdit(item.key)} aria-label={`Track SKU ${item.sku}`}>{item.name}</button>
              <span className="ml-2 rounded bg-emerald-100 px-1.5 py-0.5 text-xs font-medium text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">Coupon</span>
              {mixed && <span className="ml-1 rounded bg-sky-100 px-1.5 py-0.5 text-xs font-medium text-sky-900 dark:bg-sky-950 dark:text-sky-200">{INCREMENTAL_REGION_LABEL[incrementalRegion(item)]}</span>}
              {!off && <ApiCheckBadge item={item} />}{!off && <CmsCheckBadge item={item} />}{off && <span className="ml-1 rounded bg-slate-200 px-1.5 py-0.5 text-xs font-medium text-slate-800 dark:bg-slate-800 dark:text-slate-200">Cancelled</span>}
              {item.importInfo?.pendingVersion && <span className="ml-1 rounded bg-red-100 px-1.5 py-0.5 text-xs font-medium text-red-900 dark:bg-red-950 dark:text-red-200" title={`Changes: ${item.importInfo.pendingChanges.join(", ") || "none tracked"}`}>v{item.importInfo.pendingVersion} pending review</span>}
              {item.validation && item.validation.warningCount + item.validation.errorCount > 0 && !off && <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200" title="See the request for details">{item.validation.errorCount + item.validation.warningCount} to check</span>}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"><span>{item.tracking.owner || "Unassigned"} · {item.sprintMonth || "No sprint"}</span>{!off && <Progress done={progress.done} total={progress.total} />}</div>
            </td>
            <td className={td}><Link className="text-xs text-primaryCol underline" href={`/content-admin/imports?row=${item.importInfo?.rowId}`}>Imported request v{item.importInfo?.version}</Link></td>
            <td className={`${td} text-left`}>{off ? none("Cancelled") : <EditableBuildCell item={item} label="notes" fields={["notes"]} disabled={disabled} onSave={onSave}>{item.tracking.notes}</EditableBuildCell>}</td>
            <td className={td}>{off ? none("Cancelled") : step(item, "incrementalSku", INCREMENTAL_STEPS.incrementalSku)}</td>
            {languages.map((l) => <td key={l} className={`${td} text-left`}>
              {off || !item.markets.includes(l) ? none(off ? "Cancelled" : "Not offered in this market") : <div className="space-y-2">
                <div className="flex items-start justify-between gap-2"><span className="text-xs">{item.titles?.[l] || <span className="text-red-700 dark:text-red-300">Missing</span>}</span>{item.titles?.[l] && <button type="button" className="shrink-0 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`Copy ${COPY_LOCALES[l]} title for SKU ${item.sku}`} title="Copy title" onClick={() => copyText(item.titles![l], "Title")}><Copy className="h-3.5 w-3.5" /></button>}</div>
                {step(item, `copy.${l}`, `${COPY_LOCALES[l]} title`)}
              </div>}
            </td>)}
            {savingsColumns.map((s) => <td key={s.culture} className={td}>
              {off ? none("Cancelled") : Object.hasOwn(item.source.savings, s.culture)
                ? <div className="space-y-1"><div className="text-xs tabular-nums">${item.source.savings[s.culture]}</div>{step(item, `savings.${s.culture}`, s.label)}</div>
                : none("The request has no Pack Savings for this market")}
            </td>)}
            <td className={td}>{off ? none("Cancelled") : <div className="space-y-1">
              <div className="flex items-center justify-center gap-1">
                <span className="font-mono text-sm font-semibold tracking-wide">{code || <span className="text-red-700 dark:text-red-300">Missing</span>}</span>
                {code && <button type="button" className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`Copy coupon code for SKU ${item.sku}`} title="Copy code" onClick={() => copyText(code, "Coupon code")}><Copy className="h-3.5 w-3.5" /></button>}
              </div>
              {step(item, "couponCode", COUPON_STEPS.couponCode)}
            </div>}</td>
            <td className={td}>{off ? none("Cancelled") : step(item, "hidden", INCREMENTAL_STEPS.hidden)}</td>
            <td className={td}>{off ? none("Cancelled") : step(item, "liveSku", "Live")}</td>
            <td aria-hidden className="border-b border-border" />
          </tr>;
        })}</tbody>
      </table>
    </div>
  </div>;
}
