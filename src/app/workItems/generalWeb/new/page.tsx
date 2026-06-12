"use client";

import { Suspense, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  FileUp,
  Globe2,
  Image as ImageIcon,
  Info,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import RichTextEditor from "@/components/ui/rich-text-editor";
import { Textarea } from "@/components/ui/textarea";
import { Spinner } from "@/components/ui/spinner";

export default function GeneralWebRequestPage() {
  return (
    <Suspense>
      <GeneralWebRequestContent />
    </Suspense>
  );
}

function GeneralWebRequestContent() {
  const sp = useSearchParams();
  const fileRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [detailsHtml, setDetailsHtml] = useState("");
  const [imagePaths, setImagePaths] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  const requestId = useMemo(() => {
    const raw = sp.get("requestId");
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) ? n : undefined;
  }, [sp]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!requestId) {
      toast.error("Missing request ID. Please navigate from a work request.");
      return;
    }
    if (!title.trim()) {
      toast.error("Add a title for this request.");
      return;
    }

    const body = new FormData();
    body.append("title", title);
    body.append("detailsHtml", detailsHtml);
    body.append("imagePaths", imagePaths);

    Array.from(fileRef.current?.files ?? []).forEach((file) => {
      body.append("files", file);
    });

    setSaving(true);
    try {
      const response = await fetch(`/api/workRequest/${requestId}/generalWeb`, {
        method: "POST",
        body,
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(typeof result?.error === "string" ? result.error : "Unable to save request");
      }

      setDone(true);
      toast.success("General web request saved.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to save request.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <div className="mb-6 flex items-center gap-1.5 text-sm text-muted-foreground">
        <Link href="/" className="flex items-center gap-1 transition-colors hover:text-foreground">
          <ArrowLeft className="h-3.5 w-3.5" />
          Dashboard
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        {requestId && (
          <>
            <Link href={`/workRequest/${requestId}`} className="transition-colors hover:text-foreground">
              Request #{requestId}
            </Link>
            <ChevronRight className="h-3.5 w-3.5" />
          </>
        )}
        <span>General Web Request</span>
      </div>

      <div className="mb-8 flex items-center gap-3">
        <div className="rounded-xl bg-primaryCol p-3">
          <Globe2 className="h-6 w-6 text-white" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">General Web Request</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Capture web work that does not fit a specialized work item type.
          </p>
        </div>
      </div>

      <form onSubmit={submit}>
        <Card className="flex flex-col gap-6 px-6 py-5">
          <div className="flex gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900 dark:border-blue-800 dark:bg-blue-950/30 dark:text-blue-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
            <div className="space-y-1">
              <p className="font-medium">Use this for flexible web requests</p>
              <p className="text-blue-900/80 dark:text-blue-300">
                Add rich details, paste images into the editor, list image paths, and attach supporting documents.
                Later edits are saved as versions on this specific work item.
              </p>
            </div>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Request Title
            </span>
            <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Homepage banner update" />
          </label>

          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Details
            </span>
            <RichTextEditor value={detailsHtml} onChange={setDetailsHtml} placeholder="Describe what needs to be created, changed, or reviewed." />
          </div>

          <label className="block">
            <span className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <ImageIcon className="h-3.5 w-3.5" />
              Image Paths
            </span>
            <Textarea
              value={imagePaths}
              onChange={(event) => setImagePaths(event.target.value)}
              placeholder="One image path or URL per line"
              className="min-h-28 font-mono text-xs"
            />
          </label>

          <label className="block rounded-lg border border-dashed p-5">
            <span className="mb-2 flex items-center gap-2 text-sm font-medium">
              <FileUp className="h-4 w-4 text-muted-foreground" />
              Supporting documents
            </span>
            <input
              ref={fileRef}
              type="file"
              multiple
              className="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-muted file:px-3 file:py-1.5 file:text-sm file:font-medium transition-colors hover:file:bg-muted/80"
            />
            <span className="mt-2 block text-xs text-muted-foreground">
              Attach specs, screenshots, PDFs, Word docs, spreadsheets, slide decks, or other reference files.
            </span>
          </label>

          {done && (
            <div className="flex items-center gap-2 text-sm font-medium text-primaryCol">
              <CheckCircle2 className="h-4 w-4" />
              Saved successfully
            </div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row">
            <Button type="submit" className="bg-primaryCol text-white sm:flex-1" disabled={saving || done}>
              {saving ? (
                <>
                  <Spinner />
                  Saving...
                </>
              ) : done ? (
                "Saved"
              ) : (
                "Save General Web Request"
              )}
            </Button>
            <Button type="button" variant="outline" asChild>
              <Link href={requestId ? `/workRequest/${requestId}` : "/"}>
                {done ? "Back to Request" : "Cancel"}
              </Link>
            </Button>
          </div>
        </Card>
      </form>
    </main>
  );
}
