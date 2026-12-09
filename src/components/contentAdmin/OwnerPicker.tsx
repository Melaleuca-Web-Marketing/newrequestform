"use client";

import { useState } from "react";
import { ChevronDown, UserPlus } from "lucide-react";
import { ownerInitials, ownerOptions } from "@/lib/contentAdmin/authors";
import { TrackingInput, type ContentSku, type TrackingForm } from "@/lib/contentAdmin/types";

/**
 * Who is building a SKU, as a pill that stands out in the row. Clicking it opens the list of content authors; choosing one saves
 * straight away. An unassigned SKU shows an amber "Assign author" pill so it is easy to spot.
 */
export default function OwnerPicker({ item, disabled, onSave }: {
  item: ContentSku; disabled: boolean; onSave: (item: ContentSku, form: TrackingForm) => Promise<ContentSku | null>;
}) {
  const [saving, setSaving] = useState(false);
  const owner = item.tracking.owner;

  async function choose(value: string) {
    if (saving || value === owner) return;
    const parsed = TrackingInput.safeParse({ ...item.tracking, build: item.build, owner: value });
    if (!parsed.success) return;
    setSaving(true);
    try {
      await onSave(item, parsed.data);
    } finally {
      setSaving(false);
    }
  }

  const tone = owner
    ? "border-primaryCol/40 bg-primaryCol/10 text-foreground hover:bg-primaryCol/20"
    : "border-dashed border-amber-500 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:bg-amber-950 dark:text-amber-200";
  return <label className={`relative inline-flex max-w-full items-center gap-1.5 rounded-full border py-0.5 pl-1 pr-2 text-xs font-medium transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-primaryCol ${tone} ${disabled || saving ? "opacity-60" : "cursor-pointer"}`}>
    {owner
      ? <span aria-hidden className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primaryCol text-[10px] font-semibold text-white">{ownerInitials(owner)}</span>
      : <UserPlus aria-hidden className="ml-0.5 h-4 w-4 shrink-0" />}
    <span className="truncate">{saving ? "Saving…" : owner || "Assign author"}</span>
    <ChevronDown aria-hidden className="h-3.5 w-3.5 shrink-0 opacity-70" />
    <select
      aria-label={`Content author for SKU ${item.sku}`}
      className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
      value={owner}
      disabled={disabled || saving}
      onChange={(e) => void choose(e.target.value)}
    >
      <option value="">Unassigned</option>
      {ownerOptions(owner).map((author) => <option key={author} value={author}>{author}</option>)}
    </select>
  </label>;
}
