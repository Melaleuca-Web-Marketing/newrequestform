"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { useMemo, useState, Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { ArrowLeft, ChevronRight, Copy, Ticket } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

type CultureRow = {
  cultureCode: string;
  label: string;
  name: string;
  shortDescription: string;
  savingsAmount: string;
};

const DEFAULT_CULTURES: CultureRow[] = [
  { cultureCode: "en-US", label: "English (US)",      name: "", shortDescription: "", savingsAmount: "" },
  { cultureCode: "es-US", label: "Spanish (US)",      name: "", shortDescription: "", savingsAmount: "" },
  { cultureCode: "en-CA", label: "English (Canada)",  name: "", shortDescription: "", savingsAmount: "" },
  { cultureCode: "fr-CA", label: "French (Canada)",   name: "", shortDescription: "", savingsAmount: "" },
  { cultureCode: "es-MX", label: "Spanish (Mexico)",  name: "", shortDescription: "", savingsAmount: "" },
];

function buildMarketsFromCultures(cultures: CultureRow[]) {
  const find = (codes: string[]) =>
    codes
      .map((c) => cultures.find((r) => r.cultureCode === c)?.savingsAmount?.trim())
      .find((v) => v);

  const us = find(["en-US", "es-US"]);
  const ca = find(["en-CA", "fr-CA"]);
  const mx = find(["es-MX"]);

  const markets: { market: string; savings: string; currency: string }[] = [];
  if (us) markets.push({ market: "US", savings: us, currency: "USD" });
  if (ca) markets.push({ market: "CA", savings: ca, currency: "CAD" });
  if (mx) markets.push({ market: "MX", savings: mx, currency: "MXN" });
  return markets;
}

export default function NewCouponPage() {
  return (
    <Suspense>
      <NewCouponContent />
    </Suspense>
  );
}

function NewCouponContent() {
  const sp = useSearchParams();
  const router = useRouter();

  const requestId = useMemo(() => {
    const raw = sp.get("requestId");
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) ? n : undefined;
  }, [sp]);

  const [couponCode, setCouponCode] = useState("");
  const [rows, setRows] = useState<CultureRow[]>(DEFAULT_CULTURES);
  const [saving, setSaving] = useState(false);

  function setRow(idx: number, patch: Partial<CultureRow>) {
    setRows((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], ...patch };
      return next;
    });
  }

  function copyEnglishUSToAll() {
    setRows((prev) => {
      const base = prev.find((r) => r.cultureCode === "en-US");
      if (!base) return prev;
      return prev.map((row) =>
        row.cultureCode === "en-US"
          ? row
          : {
              ...row,
              name: base.name,
              shortDescription: base.shortDescription,
              savingsAmount: base.savingsAmount,
            }
      );
    });
  }

  async function submit() {
    if (!requestId) {
      toast.error("Missing request ID — please navigate from a work request.");
      return;
    }
    if (!couponCode.trim()) {
      toast.error("Coupon Code is required.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        couponCode: couponCode.trim(),
        cultures: rows.map((r) => ({
          cultureCode: r.cultureCode,
          name: r.name || "",
          shortDescription: r.shortDescription || null,
        })),
        markets: buildMarketsFromCultures(rows),
      };

      const res = await fetch(`/api/workRequest/${requestId}/coupons`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      router.push(`/workRequest/${requestId}`);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Failed to save coupon.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="px-6 max-w-4xl mx-auto py-10">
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
        <span>Add Coupon</span>
      </div>

      {/* Header */}
      <div className="flex items-center gap-3 mb-8">
        <div className="rounded-xl bg-primaryCol p-3">
          <Ticket className="h-6 w-6 text-white" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Add Coupon / Promo</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Enter a coupon code and fill in the details for each culture.
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-5">
        {/* Coupon code */}
        <Card className="px-6 py-5">
          <h2 className="font-semibold text-base mb-4">Coupon Details</h2>
          <div className="max-w-xs">
            <label className="block text-sm font-medium mb-1.5" htmlFor="coupon-code">
              Coupon Code <span className="text-destructive">*</span>
            </label>
            <Input
              id="coupon-code"
              placeholder="e.g., SAVE5"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value)}
            />
            <p className="text-xs text-muted-foreground mt-2">
              Savings entered per culture below are used to derive per-market values (USD, CAD, MXN).
            </p>
          </div>
        </Card>

        {/* Culture rows */}
        <Card className="px-6 py-5">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="font-semibold text-base mb-1">Cultures</h2>
              <p className="text-sm text-muted-foreground">
                Provide Name, Short Description, and Savings for each culture.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={copyEnglishUSToAll}
              className="w-full sm:w-auto"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy English (US)
            </Button>
          </div>

          <div className="flex flex-col gap-3">
            {rows.map((row, idx) => (
              <div
                key={row.cultureCode}
                className="grid gap-3 rounded-md border bg-muted/20 p-4 md:grid-cols-[160px_minmax(0,1fr)_minmax(0,1fr)_130px] md:items-end"
              >
                <div className="md:pb-2">
                  <p className="text-sm font-semibold">{row.label}</p>
                  <p className="text-xs text-muted-foreground">{row.cultureCode}</p>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1" htmlFor={`name-${idx}`}>Name</label>
                  <Input
                    id={`name-${idx}`}
                    value={row.name}
                    onChange={(e) => setRow(idx, { name: e.target.value })}
                    placeholder="Display name"
                    className="h-8 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1" htmlFor={`short-${idx}`}>Short Description</label>
                  <Input
                    id={`short-${idx}`}
                    value={row.shortDescription}
                    onChange={(e) => setRow(idx, { shortDescription: e.target.value })}
                    placeholder="Short description"
                    className="h-8 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1" htmlFor={`savings-${idx}`}>
                    Savings <span className="text-muted-foreground font-normal">(0.00)</span>
                  </label>
                  <Input
                    id={`savings-${idx}`}
                    type="number"
                    step="0.01"
                    min="0"
                    value={row.savingsAmount}
                    onChange={(e) => setRow(idx, { savingsAmount: e.target.value })}
                    placeholder="0.00"
                    className="h-8 text-sm"
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Actions */}
        <div className="flex gap-3">
          <Button
            className="bg-primaryCol text-white flex-1"
            onClick={submit}
            disabled={saving}
          >
            {saving ? <><Spinner /> Saving…</> : "Save Coupon"}
          </Button>
          <Button variant="outline" asChild>
            <Link href={requestId ? `/workRequest/${requestId}` : "/"}>Cancel</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
