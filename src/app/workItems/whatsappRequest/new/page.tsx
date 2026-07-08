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

const SEND_LIST_OPTIONS = ["All"];
const SEND_LIST_DATALIST_ID = "whatsapp-send-list-options";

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

export default function NewWhatsappRequestPage() {
  return (
    <Suspense>
      <NewWhatsappRequestContent />
    </Suspense>
  );
}

function NewWhatsappRequestContent() {
  const sp = useSearchParams();
  const router = useRouter();

  const requestId = useMemo(() => {
    const raw = sp.get("requestId");
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) ? n : undefined;
  }, [sp]);

  const [saving, setSaving] = useState(false);
  const [sendDate, setSendDate] = useState("");
  const [requestorName, setRequestorName] = useState("");
  const [messageTitle, setMessageTitle] = useState("");
  const [messageName, setMessageName] = useState("");
  const [country, setCountry] = useState("Mexico");
  const [language, setLanguage] = useState("Spanish");
  const [departmentBilled, setDepartmentBilled] = useState("Mexico");
  const [sendList, setSendList] = useState("All");
  const [attributes, setAttributes] = useState("");
  const [bodyCopy, setBodyCopy] = useState("");
  const [autoReplyMessage, setAutoReplyMessage] = useState("");
  const [imageHeadline, setImageHeadline] = useState("");
  const [imageInstructions, setImageInstructions] = useState("");
  const [imagePath, setImagePath] = useState("");
  const [cta, setCta] = useState("");
  const [linkTo, setLinkTo] = useState("");
  const [acceptedKeywords, setAcceptedKeywords] = useState("");
  const [internalNotes, setInternalNotes] = useState("");
  const [sendListFiles, setSendListFiles] = useState<File[]>([]);
  const [markets, setMarkets] = useState<string[]>(["MX"]);
  const [cultures, setCultures] = useState<string[]>(["es-MX"]);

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
    if (!messageName.trim()) {
      toast.error("Name of message is required.");
      return;
    }
    if (!bodyCopy.trim()) {
      toast.error("Body copy is required.");
      return;
    }

    setSaving(true);
    try {
      const body = new FormData();
      body.append("sendDate", sendDate || "");
      body.append("requestorName", requestorName || "");
      body.append("messageTitle", messageTitle || "");
      body.append("messageName", messageName.trim());
      body.append("country", country || "");
      body.append("language", language || "");
      body.append("departmentBilled", departmentBilled || "");
      body.append("sendList", sendList || "");
      body.append("attributes", attributes || "");
      body.append("bodyCopy", bodyCopy.trim());
      body.append("autoReplyMessage", autoReplyMessage || "");
      body.append("imageHeadline", imageHeadline || "");
      body.append("imageInstructions", imageInstructions || "");
      body.append("imagePath", imagePath || "");
      body.append("cta", cta || "");
      body.append("linkTo", linkTo || "");
      body.append("acceptedKeywords", acceptedKeywords || "");
      body.append("internalNotes", internalNotes || "");
      body.append("markets", JSON.stringify(markets));
      body.append("cultures", JSON.stringify(cultures));
      sendListFiles.forEach((file) => body.append("sendListFiles", file));

      const res = await fetch(`/api/workRequest/${requestId}/whatsappRequest`, {
        method: "POST",
        body,
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      router.push(`/workRequest/${requestId}`);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Failed to save MX WhatsApp request.");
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
        <span>Add MX WhatsApp Request Form</span>
      </div>

      <div className="mb-8 flex items-center gap-3">
        <div className="rounded-xl bg-primaryCol p-3">
          <MessageSquare className="h-6 w-6 text-white" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Add MX WhatsApp Request Form</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Fill in the WhatsApp message details for Mexico communications.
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
          <h2 className="mb-4 text-base font-semibold">Request Details</h2>
          <div className="grid gap-4 md:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium" htmlFor="send-date">
                Send Date
              </label>
              <Input
                id="send-date"
                type="date"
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
              <label className="mb-1.5 block text-sm font-medium" htmlFor="message-title">
                Message Title (Internal)
              </label>
              <Input
                id="message-title"
                value={messageTitle}
                onChange={(e) => setMessageTitle(e.target.value)}
                placeholder="e.g., July order reminder"
              />
            </div>
            <div className="md:col-span-2">
              <label className="mb-1.5 block text-sm font-medium" htmlFor="message-name">
                Name of Message <span className="text-destructive">*</span>
              </label>
              <Input
                id="message-name"
                value={messageName}
                onChange={(e) => setMessageName(e.target.value)}
                placeholder="e.g., MX_WhatsApp_OrderReminder_0730_2026"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium" htmlFor="country">
                Country
              </label>
              <Input id="country" value={country} onChange={(e) => setCountry(e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium" htmlFor="language">
                Language
              </label>
              <Input id="language" value={language} onChange={(e) => setLanguage(e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium" htmlFor="department-billed">
                Department Billed
              </label>
              <Input
                id="department-billed"
                value={departmentBilled}
                onChange={(e) => setDepartmentBilled(e.target.value)}
              />
            </div>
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
            <div className="md:col-span-3">
              <label className="mb-1.5 block text-sm font-medium" htmlFor="attributes">
                Attributes
              </label>
              <Input id="attributes" value={attributes} onChange={(e) => setAttributes(e.target.value)} />
            </div>
            <div className="md:col-span-4">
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
          <h2 className="mb-4 text-base font-semibold">Message Copy</h2>
          <div className="flex flex-col gap-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium" htmlFor="body-copy">
                Body Copy <span className="text-destructive">*</span>
              </label>
              <Textarea
                id="body-copy"
                className="min-h-32"
                value={bodyCopy}
                onChange={(e) => setBodyCopy(e.target.value)}
                placeholder="WhatsApp message body"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium" htmlFor="auto-reply-message">
                Auto-Reply Message
              </label>
              <Textarea
                id="auto-reply-message"
                className="min-h-20"
                value={autoReplyMessage}
                onChange={(e) => setAutoReplyMessage(e.target.value)}
                placeholder="Optional"
              />
            </div>
          </div>
        </Card>

        <Card className="px-6 py-5">
          <h2 className="mb-4 text-base font-semibold">Image Instructions</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium" htmlFor="image-headline">
                Image Headline
              </label>
              <Input
                id="image-headline"
                value={imageHeadline}
                onChange={(e) => setImageHeadline(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium" htmlFor="image-path">
                Image Path
              </label>
              <Input
                id="image-path"
                value={imagePath}
                onChange={(e) => setImagePath(e.target.value)}
                placeholder="Attached to ADO task or exact path"
              />
            </div>
            <div className="md:col-span-2">
              <label className="mb-1.5 block text-sm font-medium" htmlFor="image-instructions">
                Image Instructions
              </label>
              <Textarea
                id="image-instructions"
                className="min-h-24"
                value={imageInstructions}
                onChange={(e) => setImageInstructions(e.target.value)}
              />
            </div>
          </div>
        </Card>

        <Card className="px-6 py-5">
          <h2 className="mb-4 text-base font-semibold">CTA and Destination</h2>
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-sm font-medium" htmlFor="cta">
                CTA
              </label>
              <Input id="cta" value={cta} onChange={(e) => setCta(e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium" htmlFor="link-to">
                Link To
              </label>
              <Input id="link-to" value={linkTo} onChange={(e) => setLinkTo(e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium" htmlFor="accepted-keywords">
                Accepted Keywords
              </label>
              <Input
                id="accepted-keywords"
                value={acceptedKeywords}
                onChange={(e) => setAcceptedKeywords(e.target.value)}
                placeholder="e.g., order, info"
              />
            </div>
          </div>
        </Card>

        <Card className="px-6 py-5">
          <h2 className="mb-4 text-base font-semibold">Notes</h2>
          <Textarea
            className="min-h-24"
            value={internalNotes}
            onChange={(e) => setInternalNotes(e.target.value)}
            placeholder="Internal notes, products, promos, tags, or context"
          />
        </Card>

        <div className="flex gap-3">
          <Button
            className="flex-1 bg-primaryCol text-white"
            onClick={submit}
            disabled={saving}
          >
            {saving ? <><Spinner /> Saving...</> : "Submit MX WhatsApp Request"}
          </Button>
          <Button variant="outline" asChild>
            <Link href={requestId ? `/workRequest/${requestId}` : "/"}>Cancel</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
