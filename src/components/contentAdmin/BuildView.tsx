"use client";

import { Step, useAuthorInitials } from "./BuildSheet";
import CopyButton from "./CopyButton";
import { trackedSteps, type ContentSku } from "@/lib/contentAdmin/types";
import type { CheckoffAction } from "@/lib/contentAdmin/buildSheet";
import type { PacketRow } from "@/lib/contentAdmin/buildPacket";

const rowText = (row: PacketRow) => `${row.field}: ${row.value}`;

/**
 * The SKU's build instructions in the order the CMS asks for them: the Product Family, then the SKU page (country-wide, then each
 * language), Facets & Refiners, media and the stamp. Every row is a CMS field with the value to enter and a copy button; the checklist
 * step it belongs to carries the author's initials and the CMS check's mark. Built from the request; the rules are in the build guide.
 */
export default function BuildView({ item, disabled, onCheckoff }: {
  item: ContentSku; disabled: boolean; onCheckoff: (item: ContentSku, action: CheckoffAction) => Promise<ContentSku | null>;
}) {
  const initials = useAuthorInitials();
  const packet = item.packet;
  if (!packet) return <p className="p-5 text-sm text-muted-foreground">{item.cancelled ? "This request was cancelled: nothing to build." : "Build instructions are available for imported requests."}</p>;
  const tracked = new Set(trackedSteps(item));
  return <div className="space-y-5 p-5">
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2"><span className="rounded bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-900 dark:bg-sky-950 dark:text-sky-200">{packet.typeLabel}</span>
        <a className="text-sm text-primaryCol underline" href="https://ctuscms.melaleuca.net/" target="_blank" rel="noreferrer">Open the CMS</a>
        <a className="text-sm text-primaryCol underline" href="https://ctuscms.melaleuca.net/productFamilies" target="_blank" rel="noreferrer">Open Product Families</a></div>
      <ul className="list-disc space-y-0.5 pl-5 text-sm text-muted-foreground">{packet.rules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
    </div>
    {packet.sections.map((section) => {
      const seen = new Set<string>();
      const copyAll = section.rows.filter((r) => r.value && !r.optional).map(rowText).join("\n");
      return <section key={section.id} aria-label={section.title} className="rounded-lg border">
        <header className="flex flex-wrap items-start justify-between gap-2 border-b bg-muted/30 px-4 py-2">
          <div><h3 className="font-semibold">{section.title}</h3><p className="text-xs text-muted-foreground">{section.where}</p></div>
          {copyAll && <CopyButton text={copyAll} what={`${section.title} values`} className="mt-0.5" />}
        </header>
        <ul className="divide-y">{section.rows.map((row, index) => {
          const showStep = row.step && tracked.has(row.step) && !seen.has(row.step);
          if (row.step) seen.add(row.step);
          return <li key={`${row.field}-${index}`} className="grid gap-x-3 gap-y-1 px-4 py-2 text-sm sm:grid-cols-[190px_1fr_auto]">
            <div className="font-medium">{row.field}{row.optional && <span className="ml-1 text-xs font-normal text-muted-foreground">(optional)</span>}</div>
            <div className="min-w-0 space-y-0.5">
              {!row.value ? <p className="text-muted-foreground">{row.confirm ? "Not in the request" : "—"}</p>
                : row.optional && row.value.length > 240
                  ? <details><summary className="cursor-pointer text-muted-foreground">Show the text ({row.value.length.toLocaleString()} characters)</summary><p className="mt-1 whitespace-pre-wrap break-words">{row.value}</p></details>
                  : <p className="whitespace-pre-wrap break-words">{row.value}</p>}
              {row.note && <p className="text-xs text-muted-foreground">{row.note}</p>}
              {row.confirm && <p className="text-xs font-medium text-amber-800 dark:text-amber-300">Confirm with the requester</p>}
            </div>
            <div className="flex items-start gap-1">
              {row.value && <CopyButton text={row.value} what={row.field} />}
              {showStep && <Step item={item} step={row.step!} label={row.field} disabled={disabled} initials={initials} onCheckoff={onCheckoff} />}
            </div>
          </li>;
        })}</ul>
      </section>;
    })}
  </div>;
}
