"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { useMemo, useState, Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import RichTextEditor from "@/components/ui/rich-text-editor";
import { ArrowLeft, ChevronRight, Mail, Plus, Upload, X } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { ALL_MARKETS, MARKET_LABELS, CULTURE_LABELS, type CultureCode } from "@/lib/cultures";
import { FlagLabel } from "@/components/ui/flag-label";
import { getMarketFlag, type FlagInfo } from "@/lib/flags";
import { cn } from "@/lib/utils";

const AVAILABLE_CULTURES: CultureCode[] = [
  "en-US", "es-US", "en-CA", "fr-CA", "es-MX",
];

type Asset = { imagePath: string; linkTo: string };

const SEND_LIST_OPTIONS: string[] = [];
const SEND_LIST_DATALIST_ID = "email-send-list-options";

function CheckChip({
  label,
  flag,
  checked,
  onToggle,
}: {
  label: string;
  flag?: FlagInfo | null;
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
      <FlagLabel flag={flag}>{label}</FlagLabel>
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
  const [requestorName, setRequestorName] = useState("");
  const [subject, setSubject] = useState("");
  const [preheader, setPreheader] = useState("");
  const [bodyCopy, setBodyCopy] = useState("");
  const [deptBilled, setDeptBilled] = useState("");
  const [sendList, setSendList] = useState("");
  const [sendListFiles, setSendListFiles] = useState<File[]>([]);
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
  function handleSendListFiles(files: FileList | null) {
    setSendListFiles(Array.from(files ?? []));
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
      const body = new FormData();
      body.append("emailName", emailName.trim());
      body.append("subject", subject.trim());
      body.append("sendDateYMD", sendDate || "");
      body.append("requestorName", requestorName || "");
      body.append("preheader", preheader || "");
      body.append("bodyCopy", bodyCopy || "");
      body.append("deptBilled", deptBilled || "");
      body.append("sendList", sendList || "");
      body.append("sendFrom", sendFrom || "");
      body.append("markets", JSON.stringify(markets));
      body.append("cultures", JSON.stringify(cultures));
      body.append(
        "assets",
        JSON.stringify(
          assets
            .filter((a) => a.imagePath.trim() || a.linkTo.trim())
            .map((a) => ({
              imagePath: a.imagePath.trim() || null,
              linkTo: a.linkTo.trim() || null,
            }))
        )
      );
      sendListFiles.forEach((file) => body.append("sendListFiles", file));

      const res = await fetch(`/api/workRequest/${requestId}/emailRequest`, {
        method: "POST",
        body,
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
        <span>Add Email Request Form</span>
      </div>

      {/* Header */}
      <div className="flex items-center gap-3 mb-8">
        <div className="rounded-xl bg-primaryCol p-3">
          <Mail className="h-6 w-6 text-white" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Add Email Request Form</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Fill in the email request details for the web marketing team.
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
                    flag={getMarketFlag(m)}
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
          <div className="grid gap-4 md:grid-cols-4">
            <div>
              <label className="block text-sm font-medium mb-1.5" htmlFor="send-date">Send Date</label>
              <Input id="send-date" type="date" value={sendDate} onChange={(e) => setSendDate(e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5" htmlFor="requestor-name">Requestor&apos;s Name</label>
              <Input id="requestor-name" value={requestorName} onChange={(e) => setRequestorName(e.target.value)} />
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
              <Input
                id="send-list"
                list={SEND_LIST_DATALIST_ID}
                value={sendList}
                onChange={(e) => setSendList(e.target.value)}
                placeholder="Search or enter a send list"
              />
              <datalist id={SEND_LIST_DATALIST_ID}>
                {SEND_LIST_OPTIONS.map((option) => (
                  <option key={option} value={option} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5" htmlFor="send-from">Send From</label>
              <Input id="send-from" value={sendFrom} onChange={(e) => setSendFrom(e.target.value)} placeholder="Display name" />
            </div>
            <div className="md:col-span-3">
              <label className="block text-sm font-medium mb-1.5" htmlFor="send-list-files">
                Targeted Send List Upload
              </label>
              <input
                id="send-list-files"
                type="file"
                multiple
                accept=".csv,.xlsx,.xls,.doc,.docx,.pdf,.txt"
                className="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-muted file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-muted/80 transition-colors"
                onChange={(event) => handleSendListFiles(event.currentTarget.files)}
              />
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                <Upload className="h-3.5 w-3.5" />
                Optional. Upload a document or spreadsheet when this should go to a targeted/custom list.
                {sendListFiles.length > 0 && ` ${sendListFiles.length} file${sendListFiles.length === 1 ? "" : "s"} selected.`}
              </p>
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
              <RichTextEditor
                value={bodyCopy}
                onChange={setBodyCopy}
                placeholder="Main body text, links, images, and formatting"
              />
            </div>
          </div>
        </Card>

        {/* Assets */}
        <Card className="px-6 py-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-semibold text-base">Images &amp; Links</h2>
              <p className="text-sm text-muted-foreground mt-0.5">Image paths and URLs for this email request.</p>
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
            {saving ? <><Spinner /> Saving...</> : "Submit Email Request Form"}
          </Button>
          <Button variant="outline" asChild>
            <Link href={requestId ? `/workRequest/${requestId}` : "/"}>Cancel</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
