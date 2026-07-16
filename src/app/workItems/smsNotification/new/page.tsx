"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { useMemo, useRef, useState, Suspense } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Spinner } from "@/components/ui/spinner";
import {
  ArrowLeft,
  ChevronRight,
  FileUp,
  Link as LinkIcon,
  MessageSquare,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { MarketLanguageSelector } from "@/components/communications/MarketLanguageSelector";
import { cn } from "@/lib/utils";
import { MARKET_LABELS } from "@/lib/cultures";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";

const SEND_LIST_OPTIONS: string[] = [];
const SEND_LIST_DATALIST_ID = "sms-send-list-options";
const SMS_BODY_LIMIT = 160;

type SmsMarketMessage = {
  market: string;
  title: string;
  subtitle: string;
  bodyCopy: string;
  ctaLink: string;
};

function SmsPreview({
  title,
  subtitle,
  bodyCopy,
  ctaLink,
  label,
}: {
  title: string;
  subtitle: string;
  bodyCopy: string;
  ctaLink: string;
  label: string;
}) {
  return (
    <div className="rounded-md border bg-muted/25 p-4 lg:self-start">
      <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground">
        <span>{label}</span>
        <MessageSquare className="size-4" />
      </div>
      <div className="rounded-2xl rounded-tl-md bg-background p-3 shadow-xs">
        {title && <p className="text-sm font-semibold">{title}</p>}
        {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        <p className="mt-2 whitespace-pre-wrap text-sm">
          {bodyCopy || "SMS message body"}
        </p>
        {ctaLink && (
          <p className="mt-3 flex items-center gap-1.5 truncate text-xs text-primaryCol">
            <LinkIcon className="size-3.5 shrink-0" />
            <span className="truncate">{ctaLink}</span>
          </p>
        )}
      </div>
    </div>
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
  const sendListFileInputRef = useRef<HTMLInputElement>(null);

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
  const [useMarketSpecificContent, setUseMarketSpecificContent] = useState(false);
  const [marketMessages, setMarketMessages] = useState<SmsMarketMessage[]>([]);

  const charactersRemaining = SMS_BODY_LIMIT - bodyCopy.length;
  const selectedSendListSummary = useMemo(() => {
    if (sendListFiles.length === 0) return "No file selected";
    if (sendListFiles.length === 1) return sendListFiles[0].name;
    return `${sendListFiles.length} files selected`;
  }, [sendListFiles]);

  function handleSendListFiles(files: FileList | null) {
    setSendListFiles(Array.from(files ?? []));
  }

  function syncMarketMessages(nextMarkets: string[]) {
    setMarketMessages((current) =>
      nextMarkets.map((market) => {
        const existing = current.find((message) => message.market === market);
        return existing ?? { market, title: "", subtitle: "", bodyCopy: "", ctaLink: "" };
      })
    );
  }

  function setMarketMessageField(
    market: string,
    field: keyof Omit<SmsMarketMessage, "market">,
    value: string
  ) {
    setMarketMessages((current) =>
      current.map((message) =>
        message.market === market ? { ...message, [field]: value } : message
      )
    );
  }

  function marketLabel(market: string) {
    return MARKET_LABELS[market] ?? market;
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

    let submitTitle = title;
    let submitSubtitle = subtitle;
    let submitBodyCopy = bodyCopy;
    let submitCtaLink = ctaLink;
    let messageVariants: SmsMarketMessage[] = [];

    if (useMarketSpecificContent) {
      if (markets.length === 0) {
        toast.error("Select at least one market before adding market-specific SMS content.");
        return;
      }

      messageVariants = markets.map((market) => {
        const message = marketMessages.find((item) => item.market === market);
        return {
          market,
          title: message?.title.trim() ?? "",
          subtitle: message?.subtitle.trim() ?? "",
          bodyCopy: message?.bodyCopy.trim() ?? "",
          ctaLink: message?.ctaLink.trim() ?? "",
        };
      });

      const missingMarket = messageVariants.find((message) => !message.bodyCopy);
      if (missingMarket) {
        toast.error(`${marketLabel(missingMarket.market)} body copy is required.`);
        return;
      }

      const overLimitMarket = messageVariants.find((message) => message.bodyCopy.length > SMS_BODY_LIMIT);
      if (overLimitMarket) {
        toast.error(`${marketLabel(overLimitMarket.market)} body copy must be ${SMS_BODY_LIMIT} characters or fewer.`);
        return;
      }

      const primaryMessage = messageVariants[0];
      submitTitle = primaryMessage.title;
      submitSubtitle = primaryMessage.subtitle;
      submitBodyCopy = primaryMessage.bodyCopy;
      submitCtaLink = primaryMessage.ctaLink;
    } else {
      if (!bodyCopy.trim()) {
        toast.error("Body copy is required.");
        return;
      }
      if (bodyCopy.length > SMS_BODY_LIMIT) {
        toast.error(`Body copy must be ${SMS_BODY_LIMIT} characters or fewer.`);
        return;
      }
    }

    setSaving(true);
    try {
      const body = new FormData();
      body.append("campaignName", campaignName.trim());
      body.append("sendDate", sendDate || "");
      body.append("requestorName", requestorName || "");
      body.append("sendList", sendList || "");
      body.append("smsNeeded", smsNeeded || "");
      body.append("title", submitTitle || "");
      body.append("subtitle", submitSubtitle || "");
      body.append("bodyCopy", submitBodyCopy.trim());
      body.append("ctaLink", submitCtaLink || "");
      body.append("markets", JSON.stringify(markets));
      body.append("cultures", JSON.stringify(cultures));
      body.append("messageVariants", JSON.stringify(messageVariants));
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
    <main className="mx-auto max-w-5xl px-6 py-10">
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
        <Card>
          <CardContent>
            <MarketLanguageSelector
              markets={markets}
              cultures={cultures}
              onChange={({ markets: nextMarkets, cultures: nextCultures }) => {
                setMarkets(nextMarkets);
                setCultures(nextCultures);
                syncMarketMessages(nextMarkets);
                if (nextMarkets.length === 0) {
                  setUseMarketSpecificContent(false);
                }
              }}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b">
            <CardTitle>SMS Details</CardTitle>
            <CardDescription>Campaign identity, timing, and audience setup.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6 pt-6">
            <FieldSet>
              <FieldLegend>Basics</FieldLegend>
              <FieldGroup className="grid gap-4 md:grid-cols-4">
                <Field className="md:col-span-2">
                  <FieldLabel htmlFor="campaign-name">
                    Name of Campaign <span className="text-destructive">*</span>
                  </FieldLabel>
                  <Input
                    id="campaign-name"
                    value={campaignName}
                    onChange={(e) => setCampaignName(e.target.value)}
                    placeholder="Campaign name"
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="send-date">Send Date / Time</FieldLabel>
                  <Input
                    id="send-date"
                    type="datetime-local"
                    value={sendDate}
                    onChange={(e) => setSendDate(e.target.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="requestor-name">Requestor&apos;s Name</FieldLabel>
                  <Input
                    id="requestor-name"
                    value={requestorName}
                    onChange={(e) => setRequestorName(e.target.value)}
                  />
                </Field>
              </FieldGroup>
            </FieldSet>

            <FieldSet>
              <FieldLegend>Audience</FieldLegend>
              <FieldGroup className="grid gap-4 md:grid-cols-2">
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
                <Field>
                  <FieldLabel htmlFor="sms-needed">SMS Needed</FieldLabel>
                  <Input
                    id="sms-needed"
                    value={smsNeeded}
                    onChange={(e) => setSmsNeeded(e.target.value)}
                    placeholder="Describe SMS and push need"
                  />
                  <FieldDescription>
                    Use this to clarify whether the message should send as SMS, push, or push with SMS fallback for customers who are opted into SMS but not push.
                  </FieldDescription>
                </Field>
                <Field className="md:col-span-2">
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

        <Card>
          <CardHeader className="border-b">
            <CardTitle>Message Content</CardTitle>
            <CardDescription>Compose the customer-facing SMS and destination behavior.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5 pt-6">
            <div className="flex flex-col gap-3 rounded-md border bg-muted/25 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <FieldLabel htmlFor="market-specific-content">Market-specific message content</FieldLabel>
                <FieldDescription>
                  Turn this on when selected markets need different copy, titles, or links.
                </FieldDescription>
              </div>
              <Switch
                id="market-specific-content"
                checked={useMarketSpecificContent}
                disabled={markets.length === 0}
                onCheckedChange={(checked) => setUseMarketSpecificContent(Boolean(checked))}
              />
            </div>
            {markets.length === 0 && (
              <FieldDescription>
                Select one or more markets above to enable market-specific SMS content.
              </FieldDescription>
            )}

            {useMarketSpecificContent ? (
              <div className="flex flex-col gap-4">
                {markets.map((market) => {
                  const message =
                    marketMessages.find((item) => item.market === market) ??
                    { market, title: "", subtitle: "", bodyCopy: "", ctaLink: "" };
                  const marketCharactersRemaining = SMS_BODY_LIMIT - message.bodyCopy.length;

                  return (
                    <div key={market} className="rounded-md border bg-muted/20">
                      <div className="border-b px-4 py-3">
                        <h3 className="text-sm font-semibold">{marketLabel(market)}</h3>
                        <p className="text-xs text-muted-foreground">{market} message content</p>
                      </div>
                      <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
                        <FieldGroup className="grid gap-4">
                          <FieldGroup className="grid gap-4 md:grid-cols-2">
                            <Field>
                              <FieldLabel htmlFor={`title-${market}`}>Title</FieldLabel>
                              <Input
                                id={`title-${market}`}
                                value={message.title}
                                onChange={(e) => setMarketMessageField(market, "title", e.target.value)}
                                placeholder="Optional title"
                              />
                            </Field>
                            <Field>
                              <FieldLabel htmlFor={`subtitle-${market}`}>Subtitle</FieldLabel>
                              <Input
                                id={`subtitle-${market}`}
                                value={message.subtitle}
                                onChange={(e) => setMarketMessageField(market, "subtitle", e.target.value)}
                                placeholder="Optional subtitle"
                              />
                            </Field>
                          </FieldGroup>

                          <Field>
                            <div className="flex items-center justify-between gap-3">
                              <FieldLabel htmlFor={`body-copy-${market}`}>
                                Body Copy <span className="text-destructive">*</span>
                              </FieldLabel>
                              <span
                                className={cn(
                                  "text-xs font-medium",
                                  marketCharactersRemaining < 0 ? "text-destructive" : "text-muted-foreground"
                                )}
                              >
                                {message.bodyCopy.length}/{SMS_BODY_LIMIT}
                              </span>
                            </div>
                            <Textarea
                              id={`body-copy-${market}`}
                              className="min-h-32 resize-y"
                              maxLength={SMS_BODY_LIMIT + 40}
                              value={message.bodyCopy}
                              onChange={(e) => setMarketMessageField(market, "bodyCopy", e.target.value)}
                              placeholder="SMS message body"
                            />
                            <FieldDescription
                              className={cn(
                                marketCharactersRemaining < 0 ? "text-destructive" : "text-muted-foreground"
                              )}
                            >
                              {marketCharactersRemaining >= 0
                                ? `${marketCharactersRemaining} characters remaining.`
                                : `${Math.abs(marketCharactersRemaining)} characters over the 160-character SMS limit.`}
                            </FieldDescription>
                          </Field>

                          <Field>
                            <FieldLabel htmlFor={`cta-link-${market}`}>CTA / Link / Open Behavior</FieldLabel>
                            <Input
                              id={`cta-link-${market}`}
                              value={message.ctaLink}
                              onChange={(e) => setMarketMessageField(market, "ctaLink", e.target.value)}
                              placeholder="Destination URL or open behavior"
                            />
                          </Field>
                        </FieldGroup>

                        <SmsPreview
                          title={message.title}
                          subtitle={message.subtitle}
                          bodyCopy={message.bodyCopy}
                          ctaLink={message.ctaLink}
                          label={`${marketLabel(market)} Preview`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
                <FieldGroup className="grid gap-4">
                  <FieldGroup className="grid gap-4 md:grid-cols-2">
                    <Field>
                      <FieldLabel htmlFor="title">Title</FieldLabel>
                      <Input
                        id="title"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Optional title"
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="subtitle">Subtitle</FieldLabel>
                      <Input
                        id="subtitle"
                        value={subtitle}
                        onChange={(e) => setSubtitle(e.target.value)}
                        placeholder="Optional subtitle"
                      />
                    </Field>
                  </FieldGroup>

                  <Field>
                    <div className="flex items-center justify-between gap-3">
                      <FieldLabel htmlFor="body-copy">
                        Body Copy <span className="text-destructive">*</span>
                      </FieldLabel>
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
                      className="min-h-40 resize-y"
                      maxLength={SMS_BODY_LIMIT + 40}
                      value={bodyCopy}
                      onChange={(e) => setBodyCopy(e.target.value)}
                      placeholder="SMS message body"
                    />
                    <FieldDescription
                      className={cn(
                        charactersRemaining < 0 ? "text-destructive" : "text-muted-foreground"
                      )}
                    >
                      {charactersRemaining >= 0
                        ? `${charactersRemaining} characters remaining.`
                        : `${Math.abs(charactersRemaining)} characters over the 160-character SMS limit.`}
                    </FieldDescription>
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="cta-link">CTA / Link / Open Behavior</FieldLabel>
                    <Input
                      id="cta-link"
                      value={ctaLink}
                      onChange={(e) => setCtaLink(e.target.value)}
                      placeholder="Destination URL or open behavior"
                    />
                  </Field>
                </FieldGroup>

                <SmsPreview
                  title={title}
                  subtitle={subtitle}
                  bodyCopy={bodyCopy}
                  ctaLink={ctaLink}
                  label="SMS Preview"
                />
              </div>
            )}
          </CardContent>
        </Card>

        <div className="sticky bottom-0 flex gap-3 border-t bg-background/95 py-4 backdrop-blur">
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
