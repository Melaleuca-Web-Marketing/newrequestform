"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { useMemo, useRef, useState, Suspense } from "react";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import RichTextEditor from "@/components/ui/rich-text-editor";
import {
  ArrowLeft,
  ChevronRight,
  FileUp,
  Mail,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { MarketLanguageSelector } from "@/components/communications/MarketLanguageSelector";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CUSTOM_EMAIL_SEND_FROM,
  EMAIL_SEND_FROM_OPTIONS,
} from "@/lib/emailRequestOptions";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";

type Asset = { imagePath: string; linkTo: string };

const SEND_LIST_OPTIONS: string[] = [];
const SEND_LIST_DATALIST_ID = "email-send-list-options";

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
  const sendListFileInputRef = useRef<HTMLInputElement>(null);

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
  const [sendBasedOnCustomerPreferences, setSendBasedOnCustomerPreferences] = useState(false);
  const [sendListFiles, setSendListFiles] = useState<File[]>([]);
  const [sendFrom, setSendFrom] = useState("");
  const [sendFromSelection, setSendFromSelection] = useState("");
  const [markets, setMarkets] = useState<string[]>([]);
  const [cultures, setCultures] = useState<string[]>([]);
  const [assets, setAssets] = useState<Asset[]>([{ imagePath: "", linkTo: "" }]);

  const selectedSendListSummary = useMemo(() => {
    if (sendListFiles.length === 0) return "No file selected";
    if (sendListFiles.length === 1) return sendListFiles[0].name;
    return `${sendListFiles.length} files selected`;
  }, [sendListFiles]);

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
      toast.error("Missing request ID - please navigate from a work request.");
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
      body.append("sendBasedOnCustomerPreferences", String(sendBasedOnCustomerPreferences));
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
    <main className="px-6 max-w-5xl mx-auto py-10">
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
        <Card>
          <CardContent>
            <MarketLanguageSelector
              markets={markets}
              cultures={cultures}
              onChange={({ markets: nextMarkets, cultures: nextCultures }) => {
                setMarkets(nextMarkets);
                setCultures(nextCultures);
              }}
            />
          </CardContent>
        </Card>

        {/* Core details */}
        <Card>
          <CardHeader className="border-b">
            <CardTitle>Email Details</CardTitle>
            <CardDescription>Campaign identity, sender, and audience setup.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6 pt-6">
            <FieldSet>
              <FieldLegend>Basics</FieldLegend>
              <FieldGroup className="grid gap-4 md:grid-cols-4">
                <Field className="md:col-span-2">
                  <FieldLabel htmlFor="email-name">
                    Name of Email <span className="text-destructive">*</span>
                  </FieldLabel>
                  <Input
                    id="email-name"
                    value={emailName}
                    onChange={(e) => setEmailName(e.target.value)}
                    placeholder="e.g., March SKU Request Announcement"
                  />
                </Field>
                <Field className="md:col-span-2">
                  <FieldLabel htmlFor="requestor-name">Requestor&apos;s Name</FieldLabel>
                  <Input
                    id="requestor-name"
                    value={requestorName}
                    onChange={(e) => setRequestorName(e.target.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="send-date">Send Date</FieldLabel>
                  <Input
                    id="send-date"
                    type="date"
                    value={sendDate}
                    onChange={(e) => setSendDate(e.target.value)}
                  />
                </Field>
                <Field className="md:col-span-3">
                  <label className="flex items-start gap-3 rounded-md border bg-muted/20 p-3">
                    <input
                      id="send-based-on-customer-preferences"
                      type="checkbox"
                      checked={sendBasedOnCustomerPreferences}
                      onChange={(event) => setSendBasedOnCustomerPreferences(event.target.checked)}
                      className="mt-1 size-4 accent-primary"
                    />
                    <span>
                      <span className="block text-sm font-medium">Send based on customer preferences</span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        Select this when the audience or send timing depends on customer opt-in, profile, or communication preferences.
                      </span>
                    </span>
                  </label>
                </Field>
              </FieldGroup>
            </FieldSet>

            <FieldSet>
              <FieldLegend>Audience</FieldLegend>
              <FieldGroup className="grid gap-4 md:grid-cols-3">
                <Field>
                  <FieldLabel htmlFor="dept-billed">Department Billed</FieldLabel>
                  <Input
                    id="dept-billed"
                    value={deptBilled}
                    onChange={(e) => setDeptBilled(e.target.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="send-from">Send From</FieldLabel>
                  <Select
                    value={sendFromSelection}
                    onValueChange={(value) => {
                      setSendFromSelection(value);
                      setSendFrom(value === CUSTOM_EMAIL_SEND_FROM ? "" : value);
                    }}
                  >
                    <SelectTrigger id="send-from">
                      <SelectValue placeholder="Select a sender..." />
                    </SelectTrigger>
                    <SelectContent>
                      {EMAIL_SEND_FROM_OPTIONS.map((option) => (
                        <SelectItem key={option} value={option}>
                          {option}
                        </SelectItem>
                      ))}
                      <SelectItem value={CUSTOM_EMAIL_SEND_FROM}>Custom sender...</SelectItem>
                    </SelectContent>
                  </Select>
                  {sendFromSelection === CUSTOM_EMAIL_SEND_FROM && (
                    <Input
                      value={sendFrom}
                      onChange={(e) => setSendFrom(e.target.value)}
                      placeholder="Enter a custom sender name"
                      className="mt-2"
                    />
                  )}
                </Field>
                <Field>
                  <FieldLabel htmlFor="send-list">Send List</FieldLabel>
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
                </Field>
                <Field className="md:col-span-3">
                  <FieldLabel htmlFor="send-list-files">Targeted Send List Upload</FieldLabel>
                  <input
                    ref={sendListFileInputRef}
                    id="send-list-files"
                    type="file"
                    multiple
                    accept=".csv,.xlsx,.xls,.doc,.docx,.pdf,.txt"
                    className="sr-only"
                    onChange={(event) => handleSendListFiles(event.currentTarget.files)}
                  />
                  <div className="flex flex-col gap-3 rounded-md border bg-muted/30 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-md border bg-background">
                        <FileUp className="size-4 text-muted-foreground" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{selectedSendListSummary}</p>
                        <FieldDescription className="text-xs">
                          CSV, Excel, Word, PDF, or text files.
                        </FieldDescription>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => sendListFileInputRef.current?.click()}
                    >
                      <Upload data-icon="inline-start" />
                      Choose Files
                    </Button>
                  </div>
                </Field>
              </FieldGroup>
            </FieldSet>
          </CardContent>
        </Card>

        {/* Content */}
        <Card>
          <CardHeader className="border-b">
            <CardTitle>Content</CardTitle>
            <CardDescription>Subject, inbox preview text, and email body.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5 pt-6">
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
              <FieldGroup className="grid gap-4">
                <Field>
                  <FieldLabel htmlFor="subject">
                    Subject Line <span className="text-destructive">*</span>
                  </FieldLabel>
                  <Input
                    id="subject"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Email subject line"
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="preheader">Pre-header</FieldLabel>
                  <Input
                    id="preheader"
                    value={preheader}
                    onChange={(e) => setPreheader(e.target.value)}
                    placeholder="Preview text shown in inbox"
                  />
                </Field>
              </FieldGroup>

              <div className="rounded-md border bg-muted/25 p-4">
                <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground">
                  <span>Inbox Preview</span>
                  <Mail className="size-4" />
                </div>
                <div className="flex items-start gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primaryCol text-sm font-semibold text-white">
                    {(sendFrom || requestorName || "M").trim().charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{sendFrom || "Display name"}</p>
                    <p className="truncate text-sm font-semibold">
                      {subject || "Email subject line"}
                    </p>
                    <p className="line-clamp-2 text-xs text-muted-foreground">
                      {preheader || "Preview text shown in inbox"}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <Field>
              <FieldLabel htmlFor="body-copy">Body Copy</FieldLabel>
              <RichTextEditor
                value={bodyCopy}
                onChange={setBodyCopy}
                placeholder="Main body text, links, images, and formatting"
                className="[&_.tiptap]:min-h-[220px]"
              />
            </Field>
          </CardContent>
        </Card>

        {/* Assets */}
        <Card>
          <CardHeader className="border-b">
            <CardTitle>Images &amp; Links</CardTitle>
            <CardDescription>Image paths and URLs for this email request.</CardDescription>
            <CardAction>
              <Button type="button" variant="outline" size="sm" onClick={addAsset}>
                <Plus data-icon="inline-start" />
                Add Row
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="pt-6">
            <div className="hidden grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)_2.5rem] gap-3 px-3 pb-2 text-xs font-medium uppercase text-muted-foreground md:grid">
              <span>#</span>
              <span>Image Path</span>
              <span>Link URL</span>
              <span className="sr-only">Remove</span>
            </div>
            <div className="flex flex-col gap-3">
              {assets.map((a, i) => (
                <div
                  key={i}
                  className="grid gap-3 rounded-md border bg-muted/20 p-3 md:grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)_2.5rem] md:items-center"
                >
                  <div className="flex size-8 items-center justify-center rounded-md bg-background text-sm font-medium text-muted-foreground">
                    {i + 1}
                  </div>
                  <Field>
                    <span className="text-sm font-medium md:hidden">Image Path</span>
                    <Input
                      aria-label={`Image path ${i + 1}`}
                      placeholder="Image path (e.g., /images/banner.jpg)"
                      value={a.imagePath}
                      onChange={(e) => setAssetField(i, "imagePath", e.target.value)}
                      className="text-sm"
                    />
                  </Field>
                  <Field>
                    <span className="text-sm font-medium md:hidden">Link URL</span>
                    <Input
                      aria-label={`Link URL ${i + 1}`}
                      placeholder="Link URL (e.g., https://...)"
                      value={a.linkTo}
                      onChange={(e) => setAssetField(i, "linkTo", e.target.value)}
                      className="text-sm"
                    />
                  </Field>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={assets.length === 1}
                    onClick={() => removeAsset(i)}
                    aria-label={`Remove image and link row ${i + 1}`}
                    className="justify-self-start md:justify-self-center"
                  >
                    <Trash2 />
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Actions */}
        <div className="sticky bottom-0 flex gap-3 border-t bg-background/95 py-4 backdrop-blur">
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
