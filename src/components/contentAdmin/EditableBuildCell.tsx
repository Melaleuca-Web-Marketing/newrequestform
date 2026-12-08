"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DESCRIPTION_MODES, ISSUE_TYPES, type BuildDetails } from "@/lib/contentAdmin/buildSheet";
import { TrackingInput, type ContentSku, type TrackingForm } from "@/lib/contentAdmin/types";

export type CellField = keyof BuildDetails | "notes";
type Draft = Record<string, string | string[]>;
const choices: Partial<Record<CellField, [string, string][]>> = {
  issueStatus: [["UNCHECKED", "Not checked"], ["PASSED", "No issues · manual review passed"], ["CONFLICT", "Issue found"]],
  configurable: [["UNKNOWN", "Not checked"], ["YES", "Yes · Kit Details / FSKUs"], ["NO", "No"]],
  descriptionMode: Object.entries(DESCRIPTION_MODES),
};
const labels: Partial<Record<CellField, string>> = { issueStatus: "Manual validation result", issueTypes: "Manual issue types", configurable: "Configurable", fskus: "Kit Details FSKUs", descriptionMode: "Long-description approach", pdpStory: "Designed PDP user story", pdpDesignUrl: "PDP design link" };
export default function EditableBuildCell({ item, label, fields, children, disabled, onSave }: {
  item: ContentSku; label: string; fields: CellField[]; children: React.ReactNode; disabled: boolean;
  onSave: (item: ContentSku, form: TrackingForm) => Promise<ContentSku | null>;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  function edit() {
    setError("");
    setDraft(Object.fromEntries(fields.map((key) => [key, key === "notes" ? item.tracking.notes : item.build[key]])));
  }
  async function save() {
    if (!draft || saving || disabled) return;
    const build = { ...item.build };
    for (const key of fields) if (key !== "notes") Object.assign(build, { [key]: draft[key] });
    if (fields.includes("issueStatus") && build.issueStatus !== "CONFLICT") build.issueTypes = [];
    if (fields.includes("issueTypes") && build.issueTypes.length) build.issueStatus = "CONFLICT";
    const parsed = TrackingInput.safeParse({ ...item.tracking, build, ...(fields.includes("notes") ? { notes: draft.notes } : {}) });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message || "Check this value."); return; }
    setSaving(true); setError("");
    try {
      if (await onSave(item, parsed.data)) setDraft(null);
      else setError("Not saved. Review the message above and try again. Your edit is kept here.");
    } finally { setSaving(false); }
  }
  if (!draft) return <button type="button" disabled={disabled} className="min-h-8 w-full rounded px-1 text-left hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaryCol disabled:opacity-50" aria-label={`Edit ${label} for SKU ${item.sku}`} onClick={edit}>{children || <span className="text-muted-foreground">—</span>}</button>;
  return <form aria-label={`Edit ${label} for SKU ${item.sku}`} onSubmit={(e) => { e.preventDefault(); void save(); }} onKeyDown={(e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (!saving) setDraft(null); }
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void save(); }
  }} className="min-w-0 space-y-2 rounded-md border border-primaryCol bg-background p-2 text-left shadow-sm">
    <fieldset disabled={disabled || saving} className="min-w-0 space-y-2">{fields.map((key, index) => key === "issueTypes" ? <fieldset key={key} className="min-w-0 space-y-2 text-xs"><legend className="mb-1">Manual issue types</legend>{ISSUE_TYPES.map((type) => <label key={type} className="flex items-start gap-2"><input autoFocus={type === ISSUE_TYPES[0]} type="checkbox" checked={(draft[key] as string[]).includes(type)} onChange={(e) => setDraft({ ...draft, [key]: e.target.checked ? [...draft[key] as string[], type] : (draft[key] as string[]).filter((v) => v !== type) })} />{type}</label>)}</fieldset> : <label key={key} className="block space-y-1 text-xs">
      <span>{labels[key] ?? label}</span>
      {choices[key] ? <select autoFocus={index === 0} className="min-h-9 w-full rounded border bg-background px-1 text-xs" value={draft[key] as string} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}>{choices[key]!.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>
        : key === "notes" ? <Textarea autoFocus value={draft[key] as string} maxLength={10000} rows={4} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />
        : <Input autoFocus={index === 0} className="min-w-0 px-1 text-xs" type={key === "pdpDesignUrl" ? "url" : key.startsWith("translation") && key !== "translationJob" ? "date" : "text"} inputMode={key === "familyId" || key === "defaultCategory" ? "numeric" : undefined} placeholder={key === "stampOverride" ? item.source.stamp || "e.g. NEW!" : undefined} maxLength={key === "stampOverride" ? 100 : key === "familyId" || key === "defaultCategory" ? 50 : key === "pdpStory" || key === "adoStory" || key === "translationJob" ? 500 : 2000} value={draft[key] as string} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />}
    </label>)}</fieldset>
    {fields.includes("stampOverride") && <p className="text-xs text-muted-foreground">Enter the CMS stamp or clear the field to use the request.</p>}
    {error && <p role="alert" className="text-xs text-red-700 dark:text-red-300">{error}</p>}
    <div className="flex flex-wrap gap-1"><Button type="submit" size="sm" className="h-7 px-2 text-xs" disabled={disabled || saving}>{saving ? "Saving…" : "Save"}</Button><Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" disabled={saving} onClick={() => setDraft(null)}>Cancel</Button></div>
    <p className="text-xs text-muted-foreground">{fields.includes("notes") ? "Ctrl+Enter saves" : "Enter saves"} · Esc cancels</p>
  </form>;
}
