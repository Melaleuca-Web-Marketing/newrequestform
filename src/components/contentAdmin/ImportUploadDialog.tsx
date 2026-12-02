"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { FolderOpen, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { StageOutcome } from "@/lib/import/stage.server";
import AiPromptPanel from "./AiPromptPanel";

type Picked = { file: File; folder: string };

const controlClass = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";
const pickerClass = "inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm hover:bg-muted peer-focus-visible:ring-2 peer-focus-visible:ring-ring";

/** "SKUs/UK/a.xlsx" -> "UK"; a flat file list has no folder. */
function folderOf(file: File) {
  const parts = ((file as File & { webkitRelativePath?: string }).webkitRelativePath ?? "").split("/");
  return parts.length >= 2 ? parts[parts.length - 2] : "";
}

export default function ImportUploadDialog({ profiles, onClose, onUploaded }: {
  profiles: { id: string; label: string }[];
  onClose: () => void;
  onUploaded: (batchId: number) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [profile, setProfile] = useState(profiles[0]?.id ?? "");
  const [label, setLabel] = useState("");
  const [sprint, setSprint] = useState("");
  const [picked, setPicked] = useState<Picked[]>([]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<Extract<StageOutcome, { status: "failed" }>[]>([]);

  useEffect(() => { dialog.current?.showModal(); }, []);

  function pick(list: FileList | null) {
    const files = Array.from(list ?? []).filter((f) => /\.(xlsx|docx|json|txt)$/i.test(f.name) && !f.name.startsWith("~$"));
    setPicked(files.map((file) => ({ file, folder: folderOf(file) })));
    setFailed([]);
  }

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!picked.length) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.set("profile", profile);
      form.set("label", label);
      form.set("sprintMonth", sprint);
      for (const { file, folder } of picked) {
        form.append("file", file);
        form.append("folder", folder);
        form.append("lastModified", String(file.lastModified));
      }
      const response = await fetch("/api/content-admin/imports", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to import these files.");
      const outcomes = data.outcomes as StageOutcome[];
      const staged = outcomes.filter((o) => o.status === "staged").length;
      const unchanged = outcomes.filter((o) => o.status === "unchanged").length;
      const problems = outcomes.filter((o): o is Extract<StageOutcome, { status: "failed" }> => o.status === "failed");
      toast.success(`${staged} staged${unchanged ? ` · ${unchanged} already imported` : ""}${problems.length ? ` · ${problems.length} could not be read` : ""}`);
      await onUploaded(data.batchId);
      if (problems.length) {
        setFailed(problems);
        setPicked([]);
      } else onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to import these files.");
    } finally {
      setBusy(false);
    }
  }

  const folders = [...new Set(picked.map((p) => p.folder).filter(Boolean))];

  return (
    <dialog ref={dialog} aria-labelledby="import-upload-title" onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }} className="m-auto w-[min(520px,95vw)] rounded-xl border bg-background p-0 text-foreground shadow-xl backdrop:bg-black/40">
      <form onSubmit={upload}>
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h2 id="import-upload-title" className="text-lg font-semibold">Import files</h2>
          <Button type="button" variant="ghost" size="sm" aria-label="Close" onClick={onClose} disabled={busy}><X className="h-4 w-4" /></Button>
        </div>

        <div className="space-y-5 p-5">
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex"><input type="file" className="peer sr-only" accept=".xlsx,.docx,.json,.txt" multiple disabled={busy} onChange={(e) => pick(e.target.files)} />
                <span className={pickerClass}><Upload className="h-4 w-4" />Choose files</span></label>
              <label className="inline-flex"><input type="file" className="peer sr-only" disabled={busy} ref={(el) => { if (el) el.setAttribute("webkitdirectory", ""); }} onChange={(e) => pick(e.target.files)} />
                <span className={pickerClass}><FolderOpen className="h-4 w-4" />Choose a folder</span></label>
            </div>
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {picked.length
                ? `${picked.length} file${picked.length === 1 ? "" : "s"} selected${folders.length ? ` · ${folders.join(", ")}` : ""}`
                : "Excel workbooks, Word documents, or AI-extracted JSON; each file's format is detected automatically. Choosing a folder keeps its subfolders (UK, EU, All Markets...)."}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-sm font-medium">Batch name
              <Input aria-label="Batch name" placeholder="e.g. EU Black Week" maxLength={200} value={label} onChange={(e) => setLabel(e.target.value)} disabled={busy} />
            </label>
            <label className="space-y-1 text-sm font-medium">Sprint month
              <Input aria-label="Sprint month" type="month" value={sprint} onChange={(e) => setSprint(e.target.value)} disabled={busy} />
            </label>
            {profiles.length > 1 && (
              <label className="space-y-1 text-sm font-medium sm:col-span-2">Format
                <select aria-label="Format" className={controlClass} value={profile} onChange={(e) => setProfile(e.target.value)} disabled={busy}>{profiles.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
              </label>
            )}
          </div>
          <p className="-mt-2 text-xs text-muted-foreground">Leave the sprint blank to use the most common month before go-live. A SKU imported again in the same sprint becomes a new version.</p>

          <AiPromptPanel />

          {failed.length > 0 && (
            <div role="alert" className="space-y-1 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100">
              <p className="font-medium">{failed.length} file{failed.length === 1 ? "" : "s"} could not be read</p>
              <ul className="space-y-0.5 text-xs">{failed.map((o) => <li key={o.fileName}><span className="font-medium">{o.fileName}</span>: {o.error}</li>)}</ul>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t px-5 py-4">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>{failed.length ? "Close" : "Cancel"}</Button>
          <Button type="submit" disabled={busy || !picked.length}>{busy ? "Reading files…" : picked.length ? `Import ${picked.length} file${picked.length === 1 ? "" : "s"}` : "Import"}</Button>
        </div>
      </form>
    </dialog>
  );
}
