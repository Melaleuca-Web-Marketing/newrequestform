"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { defaultSprintMonth, formatSprintMonth } from "@/lib/contentAdmin/sprints";

export type RequestSprintData = { id: number; dueDate: string | null; sprintMonth: string | null; updatedAt: string };

export default function RequestSprintControl({ request, disabled = false, onSaved }: {
  request: RequestSprintData; disabled?: boolean; onSaved?: (request: RequestSprintData) => void | Promise<void>;
}) {
  const [automatic, setAutomatic] = useState(request.sprintMonth === null);
  const [month, setMonth] = useState(request.sprintMonth ?? defaultSprintMonth(request.dueDate) ?? "");
  const [saving, setSaving] = useState(false);
  const next = automatic ? null : month;
  const resolved = automatic ? defaultSprintMonth(request.dueDate) : month || null;
  async function save(e: React.FormEvent) {
    e.preventDefault(); setSaving(true);
    try {
      const response = await fetch(`/api/content-admin/requests/${request.id}/sprint`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sprintMonth: next, expectedUpdatedAt: request.updatedAt }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to save request sprint.");
      await onSaved?.(result.request);
      toast.success(`Request sprint saved: ${formatSprintMonth(resolved)}.`);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Unable to save request sprint."); }
    finally { setSaving(false); }
  }
  return <form onSubmit={save} className="space-y-3 rounded-lg border bg-muted/20 p-3" aria-label={`Sprint assignment for request ${request.id}`}>
    <div><h3 className="text-sm font-semibold">Request sprint</h3><p className="mt-1 text-xs text-muted-foreground">Default for all SKUs on request #{request.id}. Individual SKU overrides stay in place.</p></div>
    <fieldset disabled={disabled || saving} className="space-y-3">
      <label className="flex items-start gap-2 text-xs"><input className="mt-0.5" type="checkbox" checked={automatic} onChange={(e) => setAutomatic(e.target.checked)} />Automatic: month before go-live</label>
      <label className="block space-y-1 text-xs">Request sprint month<Input type="month" required={!automatic} disabled={automatic || disabled || saving} value={automatic ? defaultSprintMonth(request.dueDate) ?? "" : month} onChange={(e) => setMonth(e.target.value)} /></label>
      <p className="text-xs text-muted-foreground">{formatSprintMonth(resolved)}{automatic && !resolved ? " · set a go-live date or choose a month manually" : ""}</p>
      <Button size="sm" type="submit" disabled={disabled || saving || next === request.sprintMonth || (!automatic && !month)}>{saving ? "Saving…" : "Save request sprint"}</Button>
    </fieldset>
  </form>;
}
