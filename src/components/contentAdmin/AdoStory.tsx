"use client";

import { useState } from "react";
import { Copy, ExternalLink, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adoWorkItemUrl, parseAdoStory } from "@/lib/contentAdmin/ado";
import { TrackingInput, type ContentSku, type TrackingForm } from "@/lib/contentAdmin/types";

/**
 * The Azure DevOps story a SKU belongs to: "ADO 371509" opens the work item in a new tab, with a copy button and a pencil to change it.
 * An empty one is a dashed "Add ADO #" chip. A person can paste the story number or its link.
 */
export default function AdoStory({ item, disabled, onSave }: {
  item: ContentSku; disabled: boolean; onSave: (item: ContentSku, form: TrackingForm) => Promise<ContentSku | null>;
}) {
  const story = (item.build.adoStory || item.source.adoStory || "").trim();
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const url = adoWorkItemUrl(story);
  const quiet = "inline-flex h-6 items-center rounded px-1 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50";

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (draft === null || saving) return;
    const value = draft.trim();
    const number = value ? parseAdoStory(value) : "";
    if (number === null) { setError("Enter the story number or its Azure DevOps link."); return; }
    const parsed = TrackingInput.safeParse({ ...item.tracking, build: { ...item.build, adoStory: number } });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message || "Check this value."); return; }
    setSaving(true);
    setError("");
    try {
      if (await onSave(item, parsed.data)) setDraft(null);
      else setError("Not saved. Try again.");
    } finally {
      setSaving(false);
    }
  }

  async function copy() {
    try { await navigator.clipboard.writeText(story); toast.success("ADO story number copied."); } catch { toast.error("Copy was unavailable."); }
  }

  if (draft !== null) {
    return <form onSubmit={save} aria-label={`Edit ADO story for SKU ${item.sku}`} className="space-y-1.5" onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); if (!saving) setDraft(null); } }}>
      <Input autoFocus aria-label="ADO story number or link" className="h-7 px-2 text-xs" placeholder="Story number or link" value={draft} disabled={saving} onChange={(e) => setDraft(e.target.value)} />
      {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
      <div className="flex gap-1">
        <Button type="submit" size="sm" className="h-7 px-2 text-xs" disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
        <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" disabled={saving} onClick={() => setDraft(null)}>Cancel</Button>
      </div>
    </form>;
  }
  if (!story) {
    return <button type="button" disabled={disabled} onClick={() => { setError(""); setDraft(""); }} aria-label={`Add the ADO story for SKU ${item.sku}`}
      className="inline-flex h-6 items-center gap-1 rounded-full border border-dashed px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"><Plus aria-hidden className="h-3 w-3" />Add ADO #</button>;
  }
  return <div className="flex flex-wrap items-center gap-1">
    <span className="text-muted-foreground">ADO</span>
    {url
      ? <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 font-medium text-primaryCol underline-offset-2 hover:underline" title="Open the story in Azure DevOps" aria-label={`Open ADO story ${story} in a new tab`}>{story}<ExternalLink aria-hidden className="h-3 w-3" /></a>
      : <span className="font-medium" title="Not a work item number, so there is no link">{story}</span>}
    <button type="button" onClick={() => void copy()} className={quiet} title="Copy the story number" aria-label={`Copy ADO story number ${story}`}><Copy aria-hidden className="h-3 w-3" /></button>
    <button type="button" disabled={disabled} onClick={() => { setError(""); setDraft(story); }} className={quiet} title="Change the story" aria-label={`Edit the ADO story for SKU ${item.sku}`}><Pencil aria-hidden className="h-3 w-3" /></button>
  </div>;
}
