"use client";

import { Suspense, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  FileUp,
  Info,
  LayoutTemplate,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import RichTextEditor from "@/components/ui/rich-text-editor";
import { Textarea } from "@/components/ui/textarea";
import { Spinner } from "@/components/ui/spinner";

const REQUEST_TYPES = [
  "New detail page",
  "Update existing detail page",
  "Culture adaptation",
  "Bundle detail page",
  "Other",
];

const MARKET_OPTIONS = ["United States", "Canada", "Mexico"];
const CULTURE_OPTIONS = ["enUS", "enCA", "frCA", "esMX"];

export default function PdpRequestPage() {
  return (
    <Suspense>
      <PdpRequestContent />
    </Suspense>
  );
}

function PdpRequestContent() {
  const sp = useSearchParams();
  const fileRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [form, setForm] = useState({
    title: "",
    sku: "",
    productName: "",
    requestType: REQUEST_TYPES[0],
    markets: ["United States"],
    cultures: ["enUS"],
    existingPdpUrl: "",
    referenceUrl: "",
    supportingLink: "",
    useSameAsUs: false,
    pageSectionsHtml: "",
    notes: "",
  });

  const requestId = useMemo(() => {
    const raw = sp.get("requestId");
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) ? n : undefined;
  }, [sp]);

  function setField<K extends keyof typeof form>(field: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function toggleList(field: "markets" | "cultures", value: string) {
    setForm((current) => {
      const values = current[field];
      return {
        ...current,
        [field]: values.includes(value)
          ? values.filter((item) => item !== value)
          : [...values, value],
      };
    });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!requestId) {
      toast.error("Missing request ID. Please navigate from a work request.");
      return;
    }
    if (!form.title.trim()) {
      toast.error("Add a title for this detail page request.");
      return;
    }

    const body = new FormData();
    body.append("title", form.title);
    body.append("sku", form.sku);
    body.append("productName", form.productName);
    body.append("requestType", form.requestType);
    body.append("markets", JSON.stringify(form.markets));
    body.append("cultures", JSON.stringify(form.cultures));
    body.append("existingPdpUrl", form.existingPdpUrl);
    body.append("referenceUrl", form.referenceUrl);
    body.append("designLink", form.supportingLink);
    body.append("useSameAsUs", String(form.useSameAsUs));
    body.append("pageSectionsHtml", form.pageSectionsHtml);
    body.append("notes", form.notes);
    Array.from(fileRef.current?.files ?? []).forEach((file) => body.append("files", file));

    setSaving(true);
    try {
      const response = await fetch(`/api/workRequest/${requestId}/pdpRequest`, {
        method: "POST",
        body,
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(typeof result?.error === "string" ? result.error : "Unable to save detail page request");
      }

      setDone(true);
      toast.success("Detail page request saved.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to save detail page request.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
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
        <span>Detail Page Request</span>
      </div>

      <div className="mb-8 flex items-center gap-3">
        <div className="rounded-xl bg-primaryCol p-3">
          <LayoutTemplate className="h-6 w-6 text-white" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Detail Page Request</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Request an enhanced About This Product section with supporting documents and reference materials.
          </p>
        </div>
      </div>

      <form onSubmit={submit}>
        <Card className="flex flex-col gap-6 px-6 py-5">
          <div className="flex gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900 dark:border-blue-800 dark:bg-blue-950/30 dark:text-blue-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
            <div className="space-y-1">
              <p className="font-medium">Use this for enhanced detail page content</p>
              <p className="text-blue-900/80 dark:text-blue-300">
                Attach the brand brief, PowerPoint sketch, PDF, image files, Word documents, screenshots, or product
                references that explain the desired page direction.
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="block md:col-span-2">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Request Title
              </span>
              <Input
                value={form.title}
                onChange={(event) => setField("title", event.target.value)}
                placeholder="Canada VigorFT detail page"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                SKU
              </span>
              <Input value={form.sku} onChange={(event) => setField("sku", event.target.value)} placeholder="60229" />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Product Name
              </span>
              <Input
                value={form.productName}
                onChange={(event) => setField("productName", event.target.value)}
                placeholder="Vitality for Life VigorFT"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Request Type
              </span>
              <select
                value={form.requestType}
                onChange={(event) => setField("requestType", event.target.value)}
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
              >
                {REQUEST_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 self-end rounded-md border px-3 py-2 text-sm">
              <input
                type="checkbox"
                checked={form.useSameAsUs}
                onChange={(event) => setField("useSameAsUs", event.target.checked)}
              />
              Same general layout as the US detail page
            </label>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <CheckboxGroup
              label="Markets"
              values={MARKET_OPTIONS}
              selected={form.markets}
              onToggle={(value) => toggleList("markets", value)}
            />
            <CheckboxGroup
              label="Cultures / Languages"
              values={CULTURE_OPTIONS}
              selected={form.cultures}
              onToggle={(value) => toggleList("cultures", value)}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Existing Detail Page URL
              </span>
              <Input
                value={form.existingPdpUrl}
                onChange={(event) => setField("existingPdpUrl", event.target.value)}
                placeholder="https://www.melaleuca.com/productstore/..."
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Reference URL
              </span>
              <Input
                value={form.referenceUrl}
                onChange={(event) => setField("referenceUrl", event.target.value)}
                placeholder="Comparable product page or reference"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Supporting Link
              </span>
              <Input
                value={form.supportingLink}
                onChange={(event) => setField("supportingLink", event.target.value)}
                placeholder="SharePoint, Teams, or approval link"
              />
            </label>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Detail Page Brief
            </span>
            <RichTextEditor
              value={form.pageSectionsHtml}
              onChange={(value) => setField("pageSectionsHtml", value)}
              placeholder="Describe what the detail page should communicate, key claims, product benefits, audience notes, and any approval context."
            />
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Internal Notes
            </span>
            <Textarea
              value={form.notes}
              onChange={(event) => setField("notes", event.target.value)}
              placeholder="Anything else the design or content team should know."
              className="min-h-20"
            />
          </label>

          <label className="block rounded-lg border border-dashed p-5">
            <span className="mb-2 flex items-center gap-2 text-sm font-medium">
              <FileUp className="h-4 w-4 text-muted-foreground" />
              Supporting documents and images
            </span>
            <input
              ref={fileRef}
              type="file"
              multiple
              className="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-muted file:px-3 file:py-1.5 file:text-sm file:font-medium transition-colors hover:file:bg-muted/80"
            />
            <span className="mt-2 block text-xs text-muted-foreground">
              Attach PowerPoint files, PDFs, Word documents, screenshots, image files, copy docs, or other references.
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
                "Save Detail Page Request"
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

function CheckboxGroup({
  label,
  values,
  selected,
  onToggle,
  columns = false,
}: {
  label: string;
  values: string[];
  selected: string[];
  onToggle: (value: string) => void;
  columns?: boolean;
}) {
  return (
    <fieldset className="rounded-lg border p-4">
      <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </legend>
      <div className={columns ? "grid gap-2 sm:grid-cols-2" : "grid gap-2"}>
        {values.map((value) => (
          <label key={value} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={selected.includes(value)}
              onChange={() => onToggle(value)}
            />
            {value}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
