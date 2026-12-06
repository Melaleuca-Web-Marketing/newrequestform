"use client";

import Link from "next/link";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import ApiCheckBadge from "./ApiCheckBadge";
import EditableBuildCell from "./EditableBuildCell";
import { Progress, Step, useAuthorInitials } from "./BuildSheet";
import { COPY_LOCALES, INCREMENTAL_STEPS, type CheckoffAction } from "@/lib/contentAdmin/buildSheet";
import { stepProgress, type ContentSku, type TrackingForm } from "@/lib/contentAdmin/types";

type Props = {
  items: ContentSku[]; disabled: boolean; onEdit: (key: string) => void;
  onCheckoff: (item: ContentSku, action: CheckoffAction) => Promise<ContentSku | null>;
  onSave: (item: ContentSku, form: TrackingForm) => Promise<ContentSku | null>;
};
const th = "border-r border-cyan-500 px-3 py-4 text-center align-middle font-semibold whitespace-normal";
const td = "border-r border-b border-border px-3 py-3 align-top text-center";
const LANGUAGES = ["enGB", "enIE", "nlNL", "deDE", "ltLT", "plPL"] as const;
/** One savings step per market, kept under the market's first culture. */
const SAVINGS = [
  { culture: "enGB", label: "UK savings", symbol: "£" },
  { culture: "enIE", label: "EU savings (IE · NL · DE · LT)", symbol: "€" },
  { culture: "plPL", label: "PL savings", symbol: "zł" },
] as const;

async function copyText(text: string, what: string) {
  try { await navigator.clipboard.writeText(text); toast.success(`${what} copied.`); }
  catch { toast.error("Copy was unavailable. Select the text to copy it."); }
}

/**
 * The build checklist for EU VIP SKUs. A VIP special is a hidden SKU, so like an Incremental it has no descriptions; like a
 * limited-time SKU it has a name and mini title in each language, savings per market, a stamp (VIP) and an image. Each step takes
 * the author's initials, and a revised request flags only the steps whose data changed.
 */
export default function VipSheet({ items, disabled, onEdit, onCheckoff, onSave }: Props) {
  const initials = useAuthorInitials();
  const step = (item: ContentSku, key: string, label: string) => <Step item={item} step={key} label={label} disabled={disabled} initials={initials} onCheckoff={onCheckoff} />;
  const none = (why: string) => <span className="text-xs text-muted-foreground" title={why}>—</span>;
  // Only the languages and markets some row in view has get a column.
  const languages = LANGUAGES.filter((l) => items.some((i) => i.markets.includes(l)));
  const shownLanguages = languages.length ? languages : LANGUAGES;
  const savings = SAVINGS.filter((s) => items.some((i) => Object.hasOwn(i.source.savings, s.culture)));
  const width = 110 + 330 + 150 + 220 + 120 + shownLanguages.length * 280 + savings.length * 170 + 130 + 220 + 130 + 130;
  return <div>
    <div className="border-b px-4 py-3 text-xs text-muted-foreground"><p>VIP specials are hidden SKUs. Work down each row as you add the SKU in the CMS: enter the SKU, paste each name and mini title, set the savings, add the VIP stamp and image, turn the Hidden toggle on, then confirm it is live. Click a step to record your initials.</p></div>
    <div className="max-h-[65vh] overflow-auto" role="region" aria-label="VIP SKU build checklist" tabIndex={0}>
      <table className="table-fixed border-separate border-spacing-0 text-sm" style={{ width, minWidth: "100%" }}>
        <colgroup>
          <col style={{ width: 110 }} /><col style={{ width: 330 }} /><col style={{ width: 150 }} /><col style={{ width: 220 }} /><col style={{ width: 120 }} />
          {shownLanguages.map((l) => <col key={l} style={{ width: 280 }} />)}{savings.map((s) => <col key={s.culture} style={{ width: 170 }} />)}
          <col style={{ width: 130 }} /><col style={{ width: 220 }} /><col style={{ width: 130 }} /><col style={{ width: 130 }} />
          <col />
        </colgroup>
        <thead className="sticky top-0 z-30 bg-[#0f9fcb] text-white"><tr>
          <th className={`${th} sticky left-0 z-40 bg-[#0f9fcb]`}>SKU</th>
          <th className={`${th} sticky left-[110px] z-40 bg-[#0f9fcb] text-left shadow-[3px_0_0_0_#94a3b8]`}>Product Name</th>
          <th className={th}>Request</th><th className={th}>Notes</th><th className={th}>{INCREMENTAL_STEPS.incrementalSku}</th>
          {shownLanguages.map((l) => <th key={l} className={th}>{COPY_LOCALES[l]} name &amp; mini title</th>)}
          {savings.map((s) => <th key={s.culture} className={th}>{s.label}</th>)}
          <th className={th}>Stamp</th><th className={th}>Image</th><th className={th}>{INCREMENTAL_STEPS.hidden}</th><th className={th}>Live</th>
          <th aria-hidden className="bg-[#0f9fcb]" />
        </tr></thead>
        <tbody>{items.map((item, index) => {
          const progress = stepProgress(item);
          return <tr key={item.key} className={index % 2 ? "bg-muted/20" : "bg-card"}>
            <td className={`${td} sticky left-0 z-20 bg-card font-semibold`}>{item.sku}</td>
            <td className={`${td} sticky left-[110px] z-20 bg-card text-left shadow-[3px_0_0_0_#94a3b8]`}>
              <button type="button" className="text-left font-medium hover:underline disabled:opacity-50" disabled={disabled} onClick={() => onEdit(item.key)} aria-label={`Track SKU ${item.sku}`}>{item.name}</button>
              <span className="ml-2 rounded bg-violet-100 px-1.5 py-0.5 text-xs font-medium text-violet-900 dark:bg-violet-950 dark:text-violet-200">EU VIP</span><ApiCheckBadge item={item} />
              {item.importInfo?.pendingVersion && <span className="ml-1 rounded bg-red-100 px-1.5 py-0.5 text-xs font-medium text-red-900 dark:bg-red-950 dark:text-red-200" title={`Changes: ${item.importInfo.pendingChanges.join(", ") || "none tracked"}`}>v{item.importInfo.pendingVersion} pending review</span>}
              {item.validation && item.validation.warningCount + item.validation.errorCount > 0 && <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200" title="See the request for details">{item.validation.errorCount + item.validation.warningCount} to check</span>}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"><span>{item.tracking.owner || "Unassigned"} · {item.sprintMonth || "No sprint"}</span><Progress done={progress.done} total={progress.total} /></div>
            </td>
            <td className={td}><Link className="text-xs text-primaryCol underline" href={`/content-admin/imports?row=${item.importInfo?.rowId}`}>Imported request v{item.importInfo?.version}</Link></td>
            <td className={`${td} text-left`}><EditableBuildCell item={item} label="notes" fields={["notes"]} disabled={disabled} onSave={onSave}>{item.tracking.notes}</EditableBuildCell></td>
            <td className={td}>{step(item, "incrementalSku", INCREMENTAL_STEPS.incrementalSku)}</td>
            {shownLanguages.map((l) => <td key={l} className={`${td} text-left`}>
              {!item.markets.includes(l) ? none("Not offered in this market") : <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs">{item.titles?.[l] || <span className="text-red-700 dark:text-red-300">Missing</span>}</span>
                  {item.titles?.[l] && <button type="button" className="shrink-0 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`Copy ${COPY_LOCALES[l]} name for SKU ${item.sku}`} title="Copy name" onClick={() => copyText(item.titles![l], "Name")}><Copy className="h-3.5 w-3.5" /></button>}
                </div>
                <div className="flex items-start justify-between gap-2 text-xs text-muted-foreground">
                  <span>{item.miniTitles?.[l] || "No mini title"}</span>
                  {item.miniTitles?.[l] && <button type="button" className="shrink-0 rounded p-1 hover:bg-muted hover:text-foreground" aria-label={`Copy ${COPY_LOCALES[l]} mini title for SKU ${item.sku}`} title="Copy mini title" onClick={() => copyText(item.miniTitles![l], "Mini title")}><Copy className="h-3.5 w-3.5" /></button>}
                </div>
                {step(item, `copy.${l}`, `${COPY_LOCALES[l]} name and mini title`)}
              </div>}
            </td>)}
            {savings.map((s) => <td key={s.culture} className={td}>
              {Object.hasOwn(item.source.savings, s.culture)
                ? <div className="space-y-1"><div className="text-xs tabular-nums">{s.culture === "plPL" ? `${item.source.savings[s.culture]} ${s.symbol}` : `${s.symbol}${item.source.savings[s.culture]}`}</div>{step(item, `savings.${s.culture}`, s.label)}</div>
                : none("The request has no savings for this market")}
            </td>)}
            <td className={td}><div className="space-y-1"><div className="text-xs">{item.source.stamp || "No stamp"}</div>{step(item, "stamp", "VIP stamp")}</div></td>
            <td className={`${td} text-left`}><div className="space-y-1"><div className="text-xs">{item.imageNote || "Not supplied"}</div>{step(item, "productImage", "Product image")}</div></td>
            <td className={td}>{step(item, "hidden", INCREMENTAL_STEPS.hidden)}</td>
            <td className={td}>{step(item, "liveSku", "Live")}</td>
            <td aria-hidden className="border-b border-border" />
          </tr>;
        })}</tbody>
      </table>
    </div>
  </div>;
}
