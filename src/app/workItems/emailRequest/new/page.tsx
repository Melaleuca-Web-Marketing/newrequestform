"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { useMemo, useState, Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Spinner } from "@/components/ui/spinner";
import { ArrowLeft, ChevronRight, Mail, Plus, X } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { ALL_MARKETS, MARKET_LABELS, CULTURE_LABELS, type CultureCode } from "@/lib/cultures";
import { cn } from "@/lib/utils";

const AVAILABLE_CULTURES: CultureCode[] = [
  "en-US", "es-US", "en-CA", "fr-CA", "es-MX",
];

type Asset = { imagePath: string; linkTo: string };

function CheckChip({
  label,
  checked,
  onToggle,
}: {
  label: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={cn(
        "rounded-full border px-3 py-1 text-sm font-medium transition-colors",
        checked
          ? "border-primaryCol bg-primaryCol text-white"
          : "border-border bg-background text-foreground hover:bg-muted"
      )}
    >
      {label}
    </button>
  );
}

export default function NewEmailRequestPage() {
  return (
    <Suspense>
      <NewEmailRequestContent />
    </Suspense>
  );
}

function NewEmailRequestContent() {
  const sp = useSearchParams();
  const router = useRouter();

  const requestId = useMemo(() => {
    const raw = sp.get("requestId");
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) ? n : undefined;
  }, [sp]);

  const [saving, setSaving] = useState(false);

  const [emailName, setEmailName] = useState("");
  const [sendDate, setSendDate] = useState("");
  const [subject, setSubject] = useState("");
  const [preheader, setPreheader] = useState("");
  const [bodyCopy, setBodyCopy] = useState("");
  const [deptBilled, setDeptBilled] = useState("");
  const [sendList, setSendList] = useState("");
  const [sendFrom, setSendFrom] = useState("");
  const [markets, setMarkets] = useState<string[]>([]);
  const [cultures, setCultures] = useState<string[]>([]);
  const [assets, setAssets] = useState<Asset[]>([{ imagePath: "", linkTo: "" }]);

  function toggleMarket(m: string) {
    setMarkets((prev) => prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]);
  }
  function toggleCulture(c: string) {
    setCultures((prev) => prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]);
  }
  function setAssetField(idx: number, field: keyof Asset, value: string) {
    setAssets((prev) => prev.map((a, i) => i === idx ? { ...a, [field]: value } : a));
  }
  function addAsset() { setAssets((prev) => [...prev, { imagePath: "", linkTo: "" }]); }
  function removeAsset(idx: number) {
    setAssets((prev) => prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev);
  }

  async function submit() {
    if (!requestId) {
      toast.error("Missing request ID — please navigate from a work request.");
      return;
    }
    if (!emailName.trim()) { toast.error("Email name is required."); return; }
    if (!subject.trim()) { toast.error("Subject line is required."); return; }

    setSaving(true);
    try {
      const res = await fetch(`/api/workRequest/${requestId}/emailRequest`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          emailName: emailName.trim(),
          subject: subject.trim(),
          sendDateYMD: sendDate || null,
          preheader: preheader || null,
          bodyCopy: bodyCopy || null,
          deptBilled: deptBilled || null,
          sendList: sendList || null,
          sendFrom: sendFrom || null,
          markets,
          cultures,
          assets: assets
            .filter((a) => a.imagePath.trim() || a.linkTo.trim())
            .map((a) => ({ imagePath: a.imagePath.trim() || null, linkTo: a.linkTo.trim() || null })),
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      router.push(`/workRequest/${requestId}`);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Failed to save email request.");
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
        <span>Add Email Campaign</span>
      </div>

      {/* Header */}
      <div className="flex items-center gap-3 mb-8">
        <div className="rounded-xl bg-primaryCol p-3">
          <Mail className="h-6 w-6 text-white" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Add Email Campaign</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Fill in the campaign details for the web marketing team.
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-5">
        {/* Markets & Languages */}
        <Card className="px-6 py-5">
          <h2 className="font-semibold text-base mb-4">Markets &amp; Languages</h2>
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <p className="text-sm font-medium mb-2">Countries</p>
              <div className="flex flex-wrap gap-2">
                {ALL_MARKETS.map((m) => (
                  <CheckChip
                    key={m}
                    label={MARKET_LABELS[m] ?? m}
                    checked={markets.includes(m)}
                    onToggle={() => toggleMarket(m)}
                  />
                ))}
              </div>
            </div>
            <div>
              <p className="text-sm font-medium mb-2">Languages</p>
              <div className="flex flex-wrap gap-2">
                {AVAILABLE_CULTURES.map((c) => (
                  <CheckChip
                    key={c}
                    label={CULTURE_LABELS[c] ?? c}
                    checked={cultures.includes(c)}
                    onToggle={() => toggleCulture(c)}
                  />
                ))}
              </div>
            </div>
          </div>
        </Card>

        {/* Core details */}
        <Card className="px-6 py-5">
          <h2 className="font-semibold text-base mb-4">Email Details</h2>
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <label className="block text-sm font-medium mb-1.5" htmlFor="send-date">Send Date</label>
              <Input id="send-date" type="date" value={sendDate} onChange={(e) => setSendDate(e.target.value)} />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium mb-1.5" htmlFor="email-name">
                Name of Email <span className="text-destructive">*</span>
              </label>
              <Input id="email-name" value={emailName} onChange={(e) => setEmailName(e.target.value)} placeholder="e.g., March Open Stock Announcement" />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3 mt-4">
            <div>
              <label className="block text-sm font-medium mb-1.5" htmlFor="dept-billed">Department Billed</label>
              <Input id="dept-billed" value={deptBilled} onChange={(e) => setDeptBilled(e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5" htmlFor="send-list">Send List</label>
              <Input id="send-list" value={sendList} onChange={(e) => setSendList(e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5" htmlFor="send-from">Send From</label>
              <Input id="send-from" value={sendFrom} onChange={(e) => setSendFrom(e.target.value)} placeholder="Display name" />
            </div>
          </div>
        </Card>

        {/* Content */}
        <Card className="px-6 py-5">
          <h2 className="font-semibold text-base mb-4">Content</h2>
          <div className="flex flex-col gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5" htmlFor="subject">
                Subject Line <span className="text-destructive">*</span>
              </label>
              <Input id="subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Email subject line" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5" htmlFor="preheader">Pre-header</label>
              <Input id="preheader" value={preheader} onChange={(e) => setPreheader(e.target.value)} placeholder="Preview text shown in inbox" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5" htmlFor="body-copy">Body Copy</label>
              <Textarea id="body-copy" rows={6} className="h-32" value={bodyCopy} onChange={(e) => setBodyCopy(e.target.value)} placeholder="Main body text" />
            </div>
          </div>
        </Card>

        {/* Assets */}
        <Card className="px-6 py-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-semibold text-base">Images &amp; Links</h2>
              <p className="text-sm text-muted-foreground mt-0.5">Image paths and URLs for this email campaign.</p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={addAsset}>
              <Plus className="h-3.5 w-3.5" />
              Add Row
            </Button>
          </div>
          <div className="flex flex-col gap-2">
            {assets.map((a, i) => (
              <div key={i} className="grid gap-2 md:grid-cols-[1fr_1fr_auto] items-center">
                <Input
                  placeholder="Image path (e.g., /images/banner.jpg)"
                  value={a.imagePath}
                  onChange={(e) => setAssetField(i, "imagePath", e.target.value)}
                  className="text-sm"
                />
                <Input
                  placeholder="Link URL (e.g., https://...)"
                  value={a.linkTo}
                  onChange={(e) => setAssetField(i, "linkTo", e.target.value)}
                  className="text-sm"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={assets.length === 1}
                  onClick={() => removeAsset(i)}
                  className="shrink-0"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        </Card>

        {/* Actions */}
        <div className="flex gap-3">
          <Button className="bg-primaryCol text-white flex-1" onClick={submit} disabled={saving}>
            {saving ? <><Spinner /> Saving…</> : "Submit Email Campaign"}
          </Button>
          <Button variant="outline" asChild>
            <Link href={requestId ? `/workRequest/${requestId}` : "/"}>Cancel</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
