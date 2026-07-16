"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Database, FileUp, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type UploadResult = {
  fileName: string;
  delimiter: string;
  rowsRead: number;
  imported: number;
  created: number;
  updated: number;
  skipped: number;
  duplicateSkus: number;
  errors: string[];
};

export default function CatalogUploadPage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [catalogCount, setCatalogCount] = useState<number | null>(null);
  const [result, setResult] = useState<UploadResult | null>(null);

  const loadCatalogCount = useCallback(async (cancelled?: () => boolean) => {
    const data = await fetch("/api/catalog/upload")
      .then((response) => (response.ok ? response.json() : null))
      .catch(() => null);
    if (!cancelled?.() && typeof data?.count === "number") {
      setCatalogCount(data.count);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadCatalogCount(() => cancelled);

    return () => {
      cancelled = true;
    };
  }, [loadCatalogCount]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const file = fileRef.current?.files?.[0];

    if (!file) {
      toast.error("Choose a catalog CSV or TSV file.");
      return;
    }

    const form = new FormData();
    form.append("file", file);

    setUploading(true);
    setResult(null);

    try {
      const response = await fetch("/api/catalog/upload", {
        method: "POST",
        body: form,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(typeof data?.error === "string" ? data.error : "Upload failed.");
      }

      setResult(data as UploadResult);
      void loadCatalogCount();
      toast.success(`Imported ${(data as UploadResult).imported.toLocaleString()} catalog rows.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex items-start gap-3">
        <div className="rounded-lg bg-primaryCol p-2.5 text-white">
          <Database className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Catalog Index Upload</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Upload the SKU catalog source used by SKU Request Form recommended products,
            accessories, preview images, and related SKU QA checks.
          </p>
        </div>
      </div>

      <Card className="px-6 py-5">
        <form onSubmit={submit} className="space-y-5">
          <div className="rounded-md border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
            Expected columns: <span className="font-medium text-foreground">SKU</span>,{" "}
            <span className="font-medium text-foreground">ProductName</span>, and{" "}
            <span className="font-medium text-foreground">HeroImagePath</span>. The importer
            accepts comma-separated CSV or tab-delimited exports. Existing SKUs are updated.
          </div>

          <div className="flex items-center gap-4 rounded-lg border border-dashed p-5">
            <FileUp className="h-8 w-8 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <label htmlFor="catalog-file" className="block text-sm font-medium">
                Catalog file
              </label>
              <input
                ref={fileRef}
                id="catalog-file"
                type="file"
                accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
                className="mt-2 block w-full text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-muted file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-muted/80"
              />
              <p className="mt-2 text-xs text-muted-foreground">
                Current catalog rows: {catalogCount === null ? "loading..." : catalogCount.toLocaleString()}
              </p>
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={uploading} className="gap-2 bg-primaryCol text-white">
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {uploading ? "Importing..." : "Import Catalog"}
            </Button>
          </div>
        </form>
      </Card>

      {result && (
        <Card className="mt-5 px-6 py-5">
          <div className="mb-4 flex items-center gap-2 text-sm font-medium text-primaryCol">
            <CheckCircle2 className="h-4 w-4" />
            Catalog import complete
          </div>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <SummaryItem label="File" value={result.fileName} />
            <SummaryItem label="Delimiter" value={result.delimiter === "tab" ? "Tab-delimited" : result.delimiter} />
            <SummaryItem label="Rows read" value={result.rowsRead.toLocaleString()} />
            <SummaryItem label="Rows imported" value={result.imported.toLocaleString()} />
            <SummaryItem label="Created" value={result.created.toLocaleString()} />
            <SummaryItem label="Updated" value={result.updated.toLocaleString()} />
            <SummaryItem label="Skipped" value={result.skipped.toLocaleString()} />
            <SummaryItem label="Duplicate SKUs in file" value={result.duplicateSkus.toLocaleString()} />
          </dl>
          {result.errors.length > 0 && (
            <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <p className="font-medium">Rows needing review</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {result.errors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}
    </main>
  );
}

function SummaryItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border px-3 py-2">
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-1 break-words font-medium">{value}</dd>
    </div>
  );
}
