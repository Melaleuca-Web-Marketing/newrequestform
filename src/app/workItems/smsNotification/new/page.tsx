"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { useMemo, useState, Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Spinner } from "@/components/ui/spinner";
import { ArrowLeft, ChevronRight, MessageSquare, Upload } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ALL_MARKETS,
  CULTURE_LABELS,
  MARKET_LABELS,
  type CultureCode,
} from "@/lib/cultures";
import { FlagLabel } from "@/components/ui/flag-label";
import { getMarketFlag, type FlagInfo } from "@/lib/flags";
import { cn } from "@/lib/utils";

const AVAILABLE_CULTURES: CultureCode[] = [
  "en-US",
  "es-US",
  "en-CA",
  "fr-CA",
  "es-MX",
];

const SEND_LIST_OPTIONS: string[] = [];
const SEND_LIST_DATALIST_ID = "sms-send-list-options";
const SMS_BODY_LIMIT = 160;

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

export default function NewSmsNotificationPage() {
  return (
    <Suspense>
      <NewSmsNotificationContent />
    </Suspense>
  );
}

function NewSmsNotificationContent() {
  const sp = useSearchParams();
  const router = useRouter();

  const requestId = useMemo(() => {
    const raw = sp.get("requestId");
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) ? n : undefined;
  }, [sp]);

  const [saving, setSaving] = useState(false);
  const [campaignName, setCampaignName] = useState("");
  const [sendDate, setSendDate] = useState("");
  const [requestorName, setRequestorName] = useState("");
  const [sendList, setSendList] = useState("");
  const [smsNeeded, setSmsNeeded] = useState("");
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [bodyCopy, setBodyCopy] = useState("");
  const [ctaLink, setCtaLink] = useState("");
  const [sendListFiles, setSendListFiles] = useState<File[]>([]);
  const [markets, setMarkets] = useState<string[]>([]);
  const [cultures, setCultures] = useState<string[]>([]);

  const charactersRemaining = SMS_BODY_LIMIT - bodyCopy.length;

  function toggleMarket(m: string) {
    setMarkets((prev) =>
      prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]
    );
  }

  function toggleCulture(c: string) {
    setCultures((prev) =>
      prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]
    );
  }

  function handleSendListFiles(files: FileList | null) {
    setSendListFiles(Array.from(files ?? []));
  }

  async function submit() {
    if (!requestId) {
      toast.error("Missing request ID - please navigate from a work request.");
      return;
    }
    if (!campaignName.trim()) {
      toast.error("Campaign name is required.");
      return;
    }
    if (!bodyCopy.trim()) {
      toast.error("Body copy is required.");
      return;
    }
    if (bodyCopy.length > SMS_BODY_LIMIT) {
      toast.error(`Body copy must be ${SMS_BODY_LIMIT} characters or fewer.`);
      return;
    }

    setSaving(true);
    try {
      const body = new FormData();
      body.append("campaignName", campaignName.trim());
      body.append("sendDate", sendDate || "");
      body.append("requestorName", requestorName || "");
      body.append("sendList", sendList || "");
      body.append("smsNeeded", smsNeeded || "");
      body.append("title", title || "");
      body.append("subtitle", subtitle || "");
      body.append("bodyCopy", bodyCopy.trim());
      body.append("ctaLink", ctaLink || "");
      body.append("markets", JSON.stringify(markets));
      body.append("cultures", JSON.stringify(cultures));
      sendListFiles.forEach((file) => body.append("sendListFiles", file));

      const res = await fetch(`/api/workRequest/${requestId}/smsNotification`, {
        method: "POST",
        body,
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      router.push(`/workRequest/${requestId}`);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Failed to save SMS notification.");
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
        <span>Add SMS Notification</span>
      </div>

      <div className="mb-8 flex items-center gap-3">
        <div className="rounded-xl bg-primaryCol p-3">
          <MessageSquare className="h-6 w-6 text-white" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Add SMS Notification</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Fill in the SMS request details for the web marketing team.
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-5">
        <Card className="px-6 py-5">
          <h2 className="mb-4 text-base font-semibold">Markets &amp; Languages</h2>
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <p className="mb-2 text-sm font-medium">Countries</p>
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
              <p className="mb-2 text-sm font-medium">Languages</p>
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

        <Card className="px-6 py-5">
          <h2 className="mb-4 text-base font-semibold">SMS Details</h2>
          <div className="grid gap-4 md:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium" htmlFor="send-date">
                Send Date / Time
              </label>
              <Input
                id="send-date"
                type="datetime-local"
                value={sendDate}
                onChange={(e) => setSendDate(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium" htmlFor="requestor-name">
                Requestor&apos;s Name
              </label>
              <Input
                id="requestor-name"
                value={requestorName}
                onChange={(e) => setRequestorName(e.target.value)}
              />
            </div>
            <div className="md:col-span-2">
              <label className="mb-1.5 block text-sm font-medium" htmlFor="campaign-name">
                Name of Campaign <span className="text-destructive">*</span>
              </label>
              <Input
                id="campaign-name"
                value={campaignName}
                onChange={(e) => setCampaignName(e.target.value)}
                placeholder="e.g., First Order Incentive 9/16/26"
              />
            </div>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium" htmlFor="send-list">
                Send List
              </label>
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
              <label className="mb-1.5 block text-sm font-medium" htmlFor="sms-needed">
                SMS Needed
              </label>
              <Input
                id="sms-needed"
                value={smsNeeded}
                onChange={(e) => setSmsNeeded(e.target.value)}
                placeholder="e.g., Yes, SMS only - no push"
              />
            </div>
            <div className="md:col-span-2">
              <label className="mb-1.5 block text-sm font-medium" htmlFor="send-list-files">
                Targeted Send List Upload
              </label>
              <input
                id="send-list-files"
                type="file"
                multiple
                accept=".csv,.xlsx,.xls,.doc,.docx,.pdf,.txt"
                className="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-muted file:px-3 file:py-1.5 file:text-sm file:font-medium transition-colors hover:file:bg-muted/80"
                onChange={(event) => handleSendListFiles(event.currentTarget.files)}
              />
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                <Upload className="h-3.5 w-3.5" />
                Optional. Upload a document or spreadsheet when this should go to a targeted/custom list.
                {sendListFiles.length > 0 &&
                  ` ${sendListFiles.length} file${sendListFiles.length === 1 ? "" : "s"} selected.`}
              </p>
            </div>
          </div>
        </Card>

        <Card className="px-6 py-5">
          <h2 className="mb-4 text-base font-semibold">Message Content</h2>
          <div className="flex flex-col gap-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-medium" htmlFor="title">
                  Title
                </label>
                <Input
                  id="title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium" htmlFor="subtitle">
                  Subtitle
                </label>
                <Input
                  id="subtitle"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="Optional"
                />
              </div>
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-3">
                <label className="block text-sm font-medium" htmlFor="body-copy">
                  Body Copy <span className="text-destructive">*</span>
                </label>
                <span
                  className={cn(
                    "text-xs font-medium",
                    charactersRemaining < 0 ? "text-destructive" : "text-muted-foreground"
                  )}
                >
                  {bodyCopy.length}/{SMS_BODY_LIMIT}
                </span>
              </div>
              <Textarea
                id="body-copy"
                className="min-h-28"
                maxLength={SMS_BODY_LIMIT + 40}
                value={bodyCopy}
                onChange={(e) => setBodyCopy(e.target.value)}
                placeholder="SMS message body"
              />
              <p
                className={cn(
                  "mt-1.5 text-xs",
                  charactersRemaining < 0 ? "text-destructive" : "text-muted-foreground"
                )}
              >
                {charactersRemaining >= 0
                  ? `${charactersRemaining} characters remaining.`
                  : `${Math.abs(charactersRemaining)} characters over the 160-character SMS limit.`}
              </p>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium" htmlFor="cta-link">
                CTA / Link / Open Behavior
              </label>
              <Input
                id="cta-link"
                value={ctaLink}
                onChange={(e) => setCtaLink(e.target.value)}
                placeholder="e.g., bitly to https://www.melaleuca.com/"
              />
            </div>
          </div>
        </Card>

        <div className="flex gap-3">
          <Button
            className="flex-1 bg-primaryCol text-white"
            onClick={submit}
            disabled={saving}
          >
            {saving ? <><Spinner /> Saving...</> : "Submit SMS Notification"}
          </Button>
          <Button variant="outline" asChild>
            <Link href={requestId ? `/workRequest/${requestId}` : "/"}>Cancel</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
