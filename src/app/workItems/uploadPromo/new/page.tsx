"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { useMemo, useRef, useState, Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { ArrowLeft, ChevronRight, Upload, FileSpreadsheet, CheckCircle2, Info, FileDown } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

export default function UploadPromoPage() {
  return (
    <Suspense>
      <UploadPromoContent />
    </Suspense>
  );
}

function UploadPromoContent() {
  const sp = useSearchParams();
  const router = useRouter();

  const requestId = useMemo(() => {
    const raw = sp.get("requestId");
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) ? n : undefined;
  }, [sp]);

  const fileRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!requestId) {
      toast.error("Missing request ID — please navigate from a work request.");
      return;
    }

    const file = fileRef.current?.files?.[0];
    if (!file) {
      toast.error("Please choose an Excel file.");
      return;
    }

    const fd = new FormData();
    fd.append("kind", "INCREMENTAL_PROMO");
    fd.append("file", file);

    setSaving(true);
    try {
      const res = await fetch(`/api/workRequest/${requestId}/promotions`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Upload failed");

      setDone(true);
      toast.success("File uploaded successfully.");
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Upload failed.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="px-6 max-w-2xl mx-auto py-10">
      {/* Breadcrumb */}
      <div className="flex items-center gap-1.5 text-sm text-muted-foreground mb-6">
        <Link href="/" className="flex items-center gap-1 hover:text-foreground transition-colors">
          <ArrowLeft className="h-3.5 w-3.5" />
          Dashboard
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        {requestId && (
          <>
            <Link href={`/workRequest/${requestId}`} className="hover:text-foreground transition-colors">
              Request #{requestId}
            </Link>
            <ChevronRight className="h-3.5 w-3.5" />
          </>
        )}
        <span>Upload Incremental Promo</span>
      </div>

      {/* Header */}
      <div className="flex items-center gap-3 mb-8">
        <div className="rounded-xl bg-primaryCol p-3">
          <Upload className="h-6 w-6 text-white" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Upload Incremental Promo</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Attach a promotion file to this work request.
          </p>
        </div>
      </div>

      <form onSubmit={submit}>
        <Card className="px-6 py-5 flex flex-col gap-5">
          {/* Instructions */}
          <div className="flex gap-3 rounded-lg border border-blue-200 bg-blue-50 dark:bg-blue-950/30 dark:border-blue-800 px-4 py-3">
            <Info className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
            <div className="text-sm text-blue-900 dark:text-blue-200 space-y-2">
              <p className="font-medium">Template &amp; tips</p>
              <ul className="list-disc list-inside space-y-1 text-blue-900/80 dark:text-blue-300">
                <li>One row per SKU per culture (e.g., en-US, fr-CA).</li>
                <li>Include Savings Amount and applicable date fields.</li>
                <li>Quantity / Configurable / BOM fields are stored as-is.</li>
              </ul>
              <a
                href="/templates/sku_promo_template.xlsx"
                download
                className="inline-flex items-center gap-1.5 rounded-md border border-blue-300 dark:border-blue-700 bg-white dark:bg-blue-900 px-2.5 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-200 hover:bg-blue-50 dark:hover:bg-blue-800 transition-colors mt-1"
              >
                <FileDown className="h-3.5 w-3.5" />
                Download template (XLSX)
              </a>
            </div>
          </div>

          {/* File input */}
          <div className="flex items-center gap-4 rounded-lg border border-dashed p-5">
            <FileSpreadsheet className="h-8 w-8 text-muted-foreground shrink-0" />
            <div className="flex-1">
              <label className="block text-sm font-medium mb-1" htmlFor="promo-file">
                Excel file <span className="text-muted-foreground font-normal">(.xlsx or .xls)</span>
              </label>
              <input
                ref={fileRef}
                id="promo-file"
                type="file"
                accept=".xlsx,.xls"
                className="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-muted file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-muted/80 transition-colors"
              />
              <p className="mt-1.5 text-xs text-muted-foreground">
                Your file will be stored and attached to this request.
              </p>
            </div>
          </div>

          {done && (
            <div className="flex items-center gap-2 text-sm text-primaryCol font-medium">
              <CheckCircle2 className="h-4 w-4" />
              Uploaded successfully
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-3">
            <Button type="submit" className="bg-primaryCol text-white flex-1" disabled={saving || done}>
              {saving ? <><Spinner /> Uploading…</> : done ? "Uploaded" : "Upload File"}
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
