"use client";

import { useSearchParams } from "next/navigation";
import { useMemo, useRef, useState, Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { ArrowLeft, CheckCircle2, ChevronRight, FileSpreadsheet, Info, Ticket } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

export default function NewCouponPage() {
  return (
    <Suspense>
      <NewCouponContent />
    </Suspense>
  );
}

function NewCouponContent() {
  const sp = useSearchParams();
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
      toast.error("Missing request ID - please navigate from a work request.");
      return;
    }

    const file = fileRef.current?.files?.[0];
    if (!file) {
      toast.error("Please choose an Excel workbook.");
      return;
    }

    const fd = new FormData();
    fd.append("kind", "COUPON_PROMO");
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
      toast.success("Coupon / Promo workbook uploaded.");
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Upload failed.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="px-6 max-w-2xl mx-auto py-10">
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
        <span>Upload Coupon / Promo Workbook</span>
      </div>

      <div className="flex items-center gap-3 mb-8">
        <div className="rounded-xl bg-primaryCol p-3">
          <Ticket className="h-6 w-6 text-white" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Upload Coupon / Promo Workbook</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Store the spreadsheet provided by the promo team with this work request.
          </p>
        </div>
      </div>

      <form onSubmit={submit}>
        <Card className="px-6 py-5 flex flex-col gap-5">
          <div className="flex gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 dark:border-blue-800 dark:bg-blue-950/30">
            <Info className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
            <div className="text-sm text-blue-900 dark:text-blue-200 space-y-2">
              <p className="font-medium">Upload the source workbook</p>
              <p className="text-blue-900/80 dark:text-blue-300">
                The app stores the workbook exactly as provided. It will not parse coupon codes,
                cultures, markets, or savings into dashboard rows.
              </p>
              <p className="text-blue-900/80 dark:text-blue-300">
                If the promo team sends an updated workbook later, replace the file from the work
                request screen to save a new version.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-lg border border-dashed p-5">
            <FileSpreadsheet className="h-8 w-8 text-muted-foreground shrink-0" />
            <div className="flex-1">
              <label className="block text-sm font-medium mb-1" htmlFor="coupon-promo-file">
                Coupon / Promo workbook{" "}
                <span className="text-muted-foreground font-normal">(.xlsx, .xls, or .xlsm)</span>
              </label>
              <input
                ref={fileRef}
                id="coupon-promo-file"
                type="file"
                accept=".xlsx,.xls,.xlsm"
                className="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-muted file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-muted/80 transition-colors"
              />
              <p className="mt-1.5 text-xs text-muted-foreground">
                Your file will be stored as Version 1 of this Coupon / Promo work item.
              </p>
            </div>
          </div>

          {done && (
            <div className="flex items-center gap-2 text-sm text-primaryCol font-medium">
              <CheckCircle2 className="h-4 w-4" />
              Workbook uploaded successfully
            </div>
          )}

          <div className="flex gap-3">
            <Button type="submit" className="bg-primaryCol text-white flex-1" disabled={saving || done}>
              {saving ? <><Spinner /> Uploading...</> : done ? "Uploaded" : "Upload Workbook"}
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
