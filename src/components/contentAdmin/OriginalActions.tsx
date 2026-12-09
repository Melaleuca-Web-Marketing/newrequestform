"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Download, ExternalLink, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { openableOriginalLink } from "@/lib/import/originalLink";

/** Where the SharePoint copy of the file stands. "NOT_SENT": the archive is on but this file was never sent (imported before it was set up). */
export type ArchiveInfo =
  | { enabled: false }
  | { enabled: true; status: "NOT_SENT" }
  | { enabled: true; status: "PENDING" | "ARCHIVED" | "FAILED"; attempts: number; lastError: string; webUrl: string; archivedAt: string | null };

/** The file's own name: older imports stored a whole path as the name. */
export const fileNameOf = (sourceFile: string) => sourceFile.split(/[\\/]/).pop()?.trim() || "request";

/** Save the stored copy of a row's file. A failed request is reported in a toast, not saved as an error file. */
export async function downloadOriginal(rowId: number, sourceFile: string) {
  try {
    const response = await fetch(`/api/content-admin/imports/rows/${rowId}/original`);
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || "Unable to download the original.");
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(await response.blob());
    link.download = fileNameOf(sourceFile);
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  } catch (e) {
    toast.error(e instanceof Error ? e.message : "Unable to download the original.");
  }
}

/**
 * Get back to the document a request came from: download the copy the app kept, and/or open it where the team files it (a link to
 * SharePoint, OneDrive or a shared folder, which applies to every request in the same file).
 */
export default function OriginalActions({ rowId, sourceFile, hasOriginal, url, onLinkChanged, archive, onArchiveChanged }: {
  rowId: number; sourceFile: string; hasOriginal: boolean; url: string; onLinkChanged: (url: string) => void;
  archive?: ArchiveInfo; onArchiveChanged?: (archive: ArchiveInfo, originalUrl?: string) => void;
}) {
  const [sending, setSending] = useState(false);
  const [archiveError, setArchiveError] = useState("");
  const uploading = archive?.enabled && archive.status === "PENDING";
  const notify = useRef(onArchiveChanged);
  useEffect(() => { notify.current = onArchiveChanged; }, [onArchiveChanged]);

  // An upload runs in the background after the import; look again until it has finished.
  useEffect(() => {
    if (!uploading) return;
    const timer = setInterval(async () => {
      try {
        const response = await fetch(`/api/content-admin/imports/rows/${rowId}`);
        const data = await response.json();
        if (response.ok && data.archive) notify.current?.(data.archive, data.originalUrl);
      } catch { /* try again on the next tick */ }
    }, 5000);
    return () => clearInterval(timer);
  }, [uploading, rowId]);

  async function sendToSharePoint() {
    setSending(true);
    setArchiveError("");
    try {
      const response = await fetch(`/api/content-admin/imports/rows/${rowId}/archive`, { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to send the file to SharePoint.");
      onArchiveChanged?.(data.archive, data.archive.webUrl || undefined);
      if (data.archive.status === "ARCHIVED") toast.success("Saved to SharePoint.");
    } catch (e) {
      setArchiveError(e instanceof Error ? e.message : "Unable to send the file to SharePoint.");
    } finally {
      setSending(false);
    }
  }

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(url);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/content-admin/imports/rows/${rowId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ originalUrl: draft }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save the link.");
      onLinkChanged(data.originalUrl);
      setEditing(false);
      toast.success(data.originalUrl ? "Link to the original saved." : "Link to the original removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save the link.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {hasOriginal
          ? <Button type="button" size="sm" variant="outline" onClick={() => void downloadOriginal(rowId, sourceFile)}><Download className="mr-2 h-4 w-4" />Download original</Button>
          : <span className="text-xs text-muted-foreground">No copy of this file was kept.</span>}
        {url && <Button asChild size="sm" variant="outline"><a href={openableOriginalLink(url)} target="_blank" rel="noopener noreferrer"><ExternalLink className="mr-2 h-4 w-4" />Open original</a></Button>}
        <Button type="button" size="sm" variant="ghost" onClick={() => { setDraft(url); setError(""); setEditing((v) => !v); }}><Link2 className="mr-2 h-4 w-4" />{url ? "Change link" : "Add link to original"}</Button>
      </div>
      {archive?.enabled && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" role="status">
          {archive.status === "ARCHIVED" && <span className="text-muted-foreground">Saved to SharePoint{archive.archivedAt ? ` on ${new Date(archive.archivedAt).toLocaleDateString()}` : ""}.</span>}
          {archive.status === "PENDING" && <span className="text-muted-foreground">Saving a copy to SharePoint…</span>}
          {archive.status === "FAILED" && <span className="text-red-700 dark:text-red-300">SharePoint copy failed: {archive.lastError || "the upload did not finish."}</span>}
          {archive.status === "NOT_SENT" && <span className="text-muted-foreground">Not saved to SharePoint yet.</span>}
          {hasOriginal && (archive.status === "FAILED" || archive.status === "NOT_SENT") && (
            <Button type="button" size="sm" variant="outline" className="h-7" disabled={sending} onClick={() => void sendToSharePoint()}>{sending ? "Sending…" : archive.status === "FAILED" ? "Retry upload" : "Save to SharePoint"}</Button>
          )}
          {archiveError && <span role="alert" className="text-red-700 dark:text-red-300">{archiveError}</span>}
        </div>
      )}
      {editing && (
        <form onSubmit={save} className="space-y-2" aria-label="Link to the original request">
          <Input type="url" autoFocus aria-label="Link to the original request" placeholder="https://… (SharePoint, OneDrive or a shared folder)" value={draft} maxLength={2000} disabled={busy} onChange={(e) => setDraft(e.target.value)} />
          <p className="text-xs text-muted-foreground">This link applies to every request in this file. Leave it empty to remove it.</p>
          {error && <p role="alert" className="text-xs text-red-700 dark:text-red-300">{error}</p>}
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={busy}>{busy ? "Saving…" : "Save link"}</Button>
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setEditing(false)}>Cancel</Button>
          </div>
        </form>
      )}
    </div>
  );
}
