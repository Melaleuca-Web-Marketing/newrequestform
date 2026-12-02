"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, Suspense } from "react";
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
  Copy,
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
const SMS_BITLY_LINK_ESTIMATE = 28;
const SEND_TIME_PRESETS = [
  { label: "9:00 AM", value: "09:00" },
  { label: "12:00 PM", value: "12:00" },
  { label: "3:00 PM", value: "15:00" },
  { label: "6:00 PM", value: "18:00" },
] as const;

const WORK_REQUEST_COUNTRY_MARKETS: Record<string, string[]> = {
  "United States": ["US"],
  Canada: ["CA"],
  Mexico: ["MX"],
  "United States \\ Canada": ["US", "CA"],
  "North America": ["US", "CA", "MX"],
  "All Countries": ["US", "CA", "MX"],
  "All Countries (Excluding China)": ["US", "CA", "MX"],
};

type SmsMarketMessage = {
  market: string;
  title: string;
  subtitle: string;
  bodyCopy: string;
  ctaLink: string;
  pushTitle: string;
  pushSubtitle: string;
  pushBodyCopy: string;
  pushCtaLink: string;
};

type DeliveryMethod = "SMS" | "PUSH" | "PUSH_SMS_FALLBACK" | "SMS_AND_PUSH";

function requiresSms(method: DeliveryMethod) {
  return method !== "PUSH";
}

function requiresPush(method: DeliveryMethod) {
  return method !== "SMS";
}

function estimatedSmsCharacters(body: string, link: string) {
  const hasHttpLink = /^https?:\/\//i.test(link.trim());
  return body.length + (hasHttpLink ? SMS_BITLY_LINK_ESTIMATE : 0);
}

function SmsPreview({
  title,
  subtitle,
  bodyCopy,
  ctaLink,
  label,
  emptyText,
}: {
  title: string;
  subtitle: string;
  bodyCopy: string;
  ctaLink: string;
  label: string;
  emptyText: string;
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
          {bodyCopy || emptyText}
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
  const [sendTime, setSendTime] = useState("");
  const [requestorName, setRequestorName] = useState("");
  const [sendList, setSendList] = useState("");
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>("SMS_AND_PUSH");
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [bodyCopy, setBodyCopy] = useState("");
  const [ctaLink, setCtaLink] = useState("");
  const [pushTitle, setPushTitle] = useState("");
  const [pushSubtitle, setPushSubtitle] = useState("");
  const [pushBodyCopy, setPushBodyCopy] = useState("");
  const [pushCtaLink, setPushCtaLink] = useState("");
  const [sendListFiles, setSendListFiles] = useState<File[]>([]);
  const [markets, setMarkets] = useState<string[]>([]);
  const [cultures, setCultures] = useState<string[]>([]);
  const [useMarketSpecificContent, setUseMarketSpecificContent] = useState(false);
  const [marketMessages, setMarketMessages] = useState<SmsMarketMessage[]>([]);

  useEffect(() => {
    if (!requestId) return;

    let cancelled = false;

    fetch(`/api/workRequest/${requestId}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((request) => {
        if (cancelled || !request) return;

        if (request.requesterName) {
          setRequestorName(String(request.requesterName));
        }

        if (request.dueDate) {
          setSendDate(String(request.dueDate).slice(0, 10));
        }

        if (!request.country) return;

        const country = String(request.country).trim();
        const marketsFromRequest =
          WORK_REQUEST_COUNTRY_MARKETS[country] ??
          country
            .split(/\\|\/|,|;/)
            .map((part: string) => WORK_REQUEST_COUNTRY_MARKETS[part.trim()] ?? [])
            .flat();
        const nextMarkets = Array.from(new Set(marketsFromRequest));

        if (!nextMarkets.length) return;

        setMarkets(nextMarkets);
        setCultures(
          nextMarkets.flatMap((market) =>
            market === "US"
              ? ["en-US", "es-US"]
              : market === "CA"
                ? ["en-CA", "fr-CA"]
                : market === "MX"
                  ? ["es-MX"]
                  : []
          )
        );
      })
      .catch(() => {
        // Market selection remains available if the request cannot be loaded.
      });

    return () => {
      cancelled = true;
    };
  }, [requestId]);

  const needsSms = requiresSms(deliveryMethod);
  const needsPush = requiresPush(deliveryMethod);
  const deliveryDescription =
    deliveryMethod === "SMS"
      ? "This campaign will be sent by SMS."
      : deliveryMethod === "PUSH"
      ? "This campaign will be sent by push notification."
      : deliveryMethod === "PUSH_SMS_FALLBACK"
      ? "Push with SMS fallback sends SMS only to customers who are not opted into push but are opted into SMS."
      : "This campaign will send separate SMS and push messages.";
  const estimatedCharacters = estimatedSmsCharacters(bodyCopy, ctaLink);
  const charactersRemaining = SMS_BODY_LIMIT - estimatedCharacters;
  const pushCharactersRemaining = SMS_BODY_LIMIT - pushBodyCopy.length;
  const selectedSendListSummary = useMemo(() => {
    if (sendListFiles.length === 0) return "No file selected";
    if (sendListFiles.length === 1) return sendListFiles[0].name;
    return `${sendListFiles.length} files selected`;
  }, [sendListFiles]);

  function handleSendListFiles(files: FileList | null) {
    setSendListFiles(Array.from(files ?? []));
  }

  function applySendTimePreset(time: string) {
    if (!sendDate) {
      toast.info("Select a send date first.");
      return;
    }
    setSendTime(time);
  }

  function syncMarketMessages(nextMarkets: string[]) {
    setMarketMessages((current) =>
      nextMarkets.map((market) => {
        const existing = current.find((message) => message.market === market);
        return existing ?? {
          market,
          title: "",
          subtitle: "",
          bodyCopy: "",
          ctaLink: "",
          pushTitle: "",
          pushSubtitle: "",
          pushBodyCopy: "",
          pushCtaLink: "",
        };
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

  function copySmsBodyToPush() {
    setPushBodyCopy(bodyCopy);
  }

  function copyMarketSmsBodyToPush(market: string) {
    const message = marketMessages.find((item) => item.market === market);
    setMarketMessageField(market, "pushBodyCopy", message?.bodyCopy ?? "");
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
    if (!sendDate) {
      toast.error("Review and confirm the send date from the Work Request.");
      return;
    }
    if (!sendTime) {
      toast.error("Send time is required. Choose a time for this campaign.");
      return;
    }

    const needsSms = requiresSms(deliveryMethod);
    const needsPush = requiresPush(deliveryMethod);
    let submitTitle = title;
    let submitSubtitle = subtitle;
    let submitBodyCopy = bodyCopy;
    let submitCtaLink = ctaLink;
    let submitPushTitle = pushTitle;
    let submitPushSubtitle = pushSubtitle;
    let submitPushBodyCopy = pushBodyCopy;
    let submitPushCtaLink = pushCtaLink;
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
          pushTitle: message?.pushTitle.trim() ?? "",
          pushSubtitle: message?.pushSubtitle.trim() ?? "",
          pushBodyCopy: message?.pushBodyCopy.trim() ?? "",
          pushCtaLink: message?.pushCtaLink.trim() ?? "",
        };
      });

      const missingMarket = messageVariants.find(
        (message) => (needsSms && !message.bodyCopy) || (needsPush && !message.pushBodyCopy)
      );
      if (missingMarket) {
        toast.error(`${marketLabel(missingMarket.market)} needs complete ${needsSms && needsPush ? "SMS and push" : needsSms ? "SMS" : "push"} copy.`);
        return;
      }

      const overLimitMarket = messageVariants.find(
        (message) =>
          (needsSms && estimatedSmsCharacters(message.bodyCopy, message.ctaLink) > SMS_BODY_LIMIT) ||
          (needsPush && message.pushBodyCopy.length > SMS_BODY_LIMIT)
      );
      if (overLimitMarket) {
        toast.error(`${marketLabel(overLimitMarket.market)} message copy must be ${SMS_BODY_LIMIT} characters or fewer.`);
        return;
      }

      const primaryMessage = messageVariants[0];
      submitTitle = primaryMessage.title;
      submitSubtitle = primaryMessage.subtitle;
      submitBodyCopy = primaryMessage.bodyCopy;
      submitCtaLink = primaryMessage.ctaLink;
        submitPushTitle = primaryMessage.pushTitle;
        submitPushSubtitle = primaryMessage.pushSubtitle;
        submitPushBodyCopy = primaryMessage.pushBodyCopy;
        submitPushCtaLink = primaryMessage.pushCtaLink;
    } else {
      if (needsSms && !bodyCopy.trim()) {
        toast.error("SMS body copy is required.");
        return;
      }
      if (needsPush && !pushBodyCopy.trim()) {
        toast.error("Push body copy is required.");
        return;
      }
      if ((needsSms && estimatedCharacters > SMS_BODY_LIMIT) || (needsPush && pushBodyCopy.length > SMS_BODY_LIMIT)) {
        toast.error(`Message copy must be ${SMS_BODY_LIMIT} characters or fewer.`);
        return;
      }
    }

    setSaving(true);
    try {
      const body = new FormData();
      body.append("campaignName", campaignName.trim());
      body.append("deliveryMethod", deliveryMethod);
      body.append("sendDate", `${sendDate}T${sendTime}`);
      body.append("requestorName", requestorName || "");
      body.append("sendList", sendList || "");
      body.append("title", submitTitle || "");
      body.append("subtitle", submitSubtitle || "");
      body.append("bodyCopy", submitBodyCopy.trim());
      body.append("ctaLink", submitCtaLink || "");
      body.append("pushTitle", submitPushTitle || "");
      body.append("pushSubtitle", submitPushSubtitle || "");
      body.append("pushBodyCopy", submitPushBodyCopy.trim());
      body.append("pushCtaLink", submitPushCtaLink || "");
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
      toast.error((e as Error)?.message || "Failed to save SMS / Push Campaign.");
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
        <span>Add SMS / Push Campaign</span>
      </div>

      <div className="mb-8 flex items-center gap-3">
        <div className="rounded-xl bg-primaryCol p-3">
          <MessageSquare className="h-6 w-6 text-white" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Add SMS / Push Campaign</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Fill in the SMS and push campaign details for the web marketing team.
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-5">
        <Card>
          <CardContent>
            <MarketLanguageSelector
              markets={markets}
              cultures={cultures}
              compact
              description="Markets are preselected from the Work Request. Confirm or adjust them, then choose the language versions needed for this campaign."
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
            <CardTitle>Campaign Details</CardTitle>
            <CardDescription>Choose the delivery channel and define the campaign setup.</CardDescription>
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
                <Field className="md:col-span-2">
                  <FieldLabel htmlFor="requestor-name">Requester</FieldLabel>
                  <Input
                    id="requestor-name"
                    value={requestorName}
                    onChange={(e) => setRequestorName(e.target.value)}
                    placeholder="Requester name"
                  />
                </Field>
                <Field className="md:col-span-2">
                  <FieldLabel htmlFor="delivery-method">Delivery Method</FieldLabel>
                  <select
                    id="delivery-method"
                    value={deliveryMethod}
                    onChange={(e) => setDeliveryMethod(e.target.value as DeliveryMethod)}
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="SMS">SMS only</option>
                    <option value="PUSH">Push only</option>
                    <option value="PUSH_SMS_FALLBACK">Push with SMS fallback</option>
                    <option value="SMS_AND_PUSH">SMS and push</option>
                  </select>
                  <FieldDescription>{deliveryDescription}</FieldDescription>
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

            <FieldSet>
              <FieldLegend>Schedule</FieldLegend>
              <FieldGroup className="grid gap-4 md:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="send-date">Send Date</FieldLabel>
                  <Input
                    id="send-date"
                    type="date"
                    value={sendDate}
                    onChange={(e) => setSendDate(e.target.value)}
                  />
                  <FieldDescription>Prepopulated from the Work Request. Review this date before submitting.</FieldDescription>
                </Field>
                <Field>
                  <FieldLabel htmlFor="send-time">Send Time <span className="text-destructive">*</span></FieldLabel>
                  <Input
                    id="send-time"
                    type="time"
                    value={sendTime}
                    onChange={(e) => setSendTime(e.target.value)}
                  />
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="text-xs text-muted-foreground">Common times:</span>
                    {SEND_TIME_PRESETS.map((preset) => (
                      <Button
                        key={preset.value}
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={!sendDate}
                        onClick={() => applySendTimePreset(preset.value)}
                      >
                        {preset.label}
                      </Button>
                    ))}
                  </div>
                </Field>
              </FieldGroup>
            </FieldSet>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b">
            <CardTitle>Message Content</CardTitle>
            <CardDescription>Compose the selected SMS and push messages. Copy can differ by channel and market.</CardDescription>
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
                    { market, title: "", subtitle: "", bodyCopy: "", ctaLink: "", pushTitle: "", pushSubtitle: "", pushBodyCopy: "", pushCtaLink: "" };
                  const marketEstimatedCharacters = estimatedSmsCharacters(message.bodyCopy, message.ctaLink);
                  const marketCharactersRemaining = SMS_BODY_LIMIT - marketEstimatedCharacters;
                  const marketPushCharactersRemaining = SMS_BODY_LIMIT - message.pushBodyCopy.length;

                  return (
                    <div key={market} className="overflow-hidden rounded-lg border bg-muted/15">
                      <div className="flex flex-col gap-1 border-b bg-muted/30 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <h3 className="text-base font-semibold">{marketLabel(market)}</h3>
                          <p className="text-xs text-muted-foreground">Market-specific content for {market}</p>
                        </div>
                        <span className="text-xs text-muted-foreground">Edit copy and previews below</span>
                      </div>
                      <div className={cn("grid gap-4 p-4", needsSms && needsPush && "lg:grid-cols-2")}>
                        {needsSms && (
                          <div className="flex flex-col gap-4 rounded-md border bg-background p-4">
                            <div>
                              <p className="text-sm font-semibold">SMS message</p>
                              <p className="mt-1 text-xs text-muted-foreground">Text message content and optional link.</p>
                            </div>
                            <FieldGroup className="grid gap-4">
                              <FieldGroup className="grid gap-4 md:grid-cols-2">
                                <Field>
                                  <FieldLabel htmlFor={`title-${market}`}>Title</FieldLabel>
                                  <Input id={`title-${market}`} value={message.title} onChange={(e) => setMarketMessageField(market, "title", e.target.value)} placeholder="Optional title" />
                                </Field>
                                <Field>
                                  <FieldLabel htmlFor={`subtitle-${market}`}>Subtitle</FieldLabel>
                                  <Input id={`subtitle-${market}`} value={message.subtitle} onChange={(e) => setMarketMessageField(market, "subtitle", e.target.value)} placeholder="Optional subtitle" />
                                </Field>
                              </FieldGroup>
                              <Field>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <FieldLabel htmlFor={`body-copy-${market}`}>Body Copy <span className="text-destructive">*</span></FieldLabel>
                                  <div className="flex items-center gap-2">
                                    {needsPush && <Button type="button" variant="outline" size="sm" onClick={() => copyMarketSmsBodyToPush(market)}><Copy data-icon="inline-start" />Copy to Push</Button>}
                                    <span className={cn("text-xs font-medium", marketCharactersRemaining < 0 ? "text-destructive" : "text-muted-foreground")}>{marketEstimatedCharacters}/{SMS_BODY_LIMIT}</span>
                                  </div>
                                </div>
                                <Textarea id={`body-copy-${market}`} className="min-h-32 resize-y" maxLength={SMS_BODY_LIMIT + 40} value={message.bodyCopy} onChange={(e) => setMarketMessageField(market, "bodyCopy", e.target.value)} placeholder="SMS message body" />
                                <FieldDescription className={cn(marketCharactersRemaining < 0 ? "text-destructive" : "text-muted-foreground")}>
                                  {marketCharactersRemaining >= 0 ? `${marketCharactersRemaining} characters remaining${/^https?:\/\//i.test(message.ctaLink.trim()) ? ` · includes ${SMS_BITLY_LINK_ESTIMATE}-character Bitly estimate` : ""}.` : `${Math.abs(marketCharactersRemaining)} characters over the 160-character SMS estimate.`}
                                </FieldDescription>
                              </Field>
                              <Field>
                                <FieldLabel htmlFor={`cta-link-${market}`}>Link or action</FieldLabel>
                                <Input id={`cta-link-${market}`} value={message.ctaLink} onChange={(e) => setMarketMessageField(market, "ctaLink", e.target.value)} placeholder="Destination URL or open behavior" />
                              </Field>
                              <SmsPreview title={message.title} subtitle={message.subtitle} bodyCopy={message.bodyCopy} ctaLink={message.ctaLink} label={`${marketLabel(market)} SMS Preview`} emptyText="SMS message body" />
                            </FieldGroup>
                          </div>
                        )}
                        {needsPush && (
                          <div className="flex flex-col gap-4 rounded-md border bg-background p-4">
                            <div>
                              <p className="text-sm font-semibold">Push message</p>
                              <p className="mt-1 text-xs text-muted-foreground">Push notification content and destination.</p>
                            </div>
                            <FieldGroup className="grid gap-4">
                              <FieldGroup className="grid gap-4 md:grid-cols-2">
                                <Field>
                                  <FieldLabel htmlFor={`push-title-${market}`}>Title</FieldLabel>
                                  <Input id={`push-title-${market}`} value={message.pushTitle} onChange={(e) => setMarketMessageField(market, "pushTitle", e.target.value)} placeholder="Push title" />
                                </Field>
                                <Field>
                                  <FieldLabel htmlFor={`push-subtitle-${market}`}>Subtitle</FieldLabel>
                                  <Input id={`push-subtitle-${market}`} value={message.pushSubtitle} onChange={(e) => setMarketMessageField(market, "pushSubtitle", e.target.value)} placeholder="Optional subtitle" />
                                </Field>
                              </FieldGroup>
                              <Field>
                                <div className="flex items-center justify-between gap-2">
                                  <FieldLabel htmlFor={`push-body-copy-${market}`}>Body Copy <span className="text-destructive">*</span></FieldLabel>
                                  <span className={cn("text-xs font-medium", marketPushCharactersRemaining < 0 ? "text-destructive" : "text-muted-foreground")}>{message.pushBodyCopy.length}/{SMS_BODY_LIMIT}</span>
                                </div>
                                <Textarea id={`push-body-copy-${market}`} className="min-h-32 resize-y" maxLength={SMS_BODY_LIMIT + 40} value={message.pushBodyCopy} onChange={(e) => setMarketMessageField(market, "pushBodyCopy", e.target.value)} placeholder="Push message body" />
                              </Field>
                              <Field>
                                <FieldLabel htmlFor={`push-cta-link-${market}`}>Deep Link / Open Behavior</FieldLabel>
                                <Input id={`push-cta-link-${market}`} value={message.pushCtaLink} onChange={(e) => setMarketMessageField(market, "pushCtaLink", e.target.value)} placeholder="Destination URL or open behavior" />
                              </Field>
                              <SmsPreview title={message.pushTitle} subtitle={message.pushSubtitle} bodyCopy={message.pushBodyCopy} ctaLink={message.pushCtaLink} label={`${marketLabel(market)} Push Preview`} emptyText="Push message body" />
                            </FieldGroup>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {needsSms && <div className="rounded-lg border bg-muted/10 p-4">
                  <FieldGroup className="grid gap-4">
                  <div>
                    <p className="text-base font-semibold">SMS message</p>
                    <p className="mt-1 text-xs text-muted-foreground">Text message content and optional link.</p>
                  </div>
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
                      <div className="flex min-w-0 items-center gap-3">
                        <FieldLabel htmlFor="body-copy">
                          Body Copy <span className="text-destructive">*</span>
                        </FieldLabel>
                        {needsSms && needsPush && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={copySmsBodyToPush}
                          >
                            <Copy data-icon="inline-start" />
                            Copy to Push
                          </Button>
                        )}
                      </div>
                      <span
                        className={cn(
                          "text-xs font-medium",
                          charactersRemaining < 0 ? "text-destructive" : "text-muted-foreground"
                        )}
                      >
                        {estimatedCharacters}/{SMS_BODY_LIMIT}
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
                        ? `${charactersRemaining} characters remaining${/^https?:\/\//i.test(ctaLink.trim()) ? ` · includes ${SMS_BITLY_LINK_ESTIMATE}-character Bitly estimate` : ""}.`
                        : `${Math.abs(charactersRemaining)} characters over the 160-character SMS estimate.`}
                    </FieldDescription>
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="cta-link">Link or action</FieldLabel>
                    <Input
                      id="cta-link"
                      value={ctaLink}
                      onChange={(e) => setCtaLink(e.target.value)}
                      placeholder="Destination URL or open behavior"
                    />
                  </Field>
                  <SmsPreview title={title} subtitle={subtitle} bodyCopy={bodyCopy} ctaLink={ctaLink} label="SMS Preview" emptyText="SMS message body" />
                  </FieldGroup>
                </div>}

                {needsPush && <div className="rounded-lg border bg-muted/10 p-4">
                  <FieldGroup className="grid gap-4">
                  <div>
                    <p className="text-base font-semibold">Push message</p>
                    <p className="mt-1 text-xs text-muted-foreground">Push notification content and destination.</p>
                  </div>
                  <FieldGroup className="grid gap-4 md:grid-cols-2">
                    <Field>
                      <FieldLabel htmlFor="push-title">Title</FieldLabel>
                      <Input id="push-title" value={pushTitle} onChange={(e) => setPushTitle(e.target.value)} placeholder="Push title" />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="push-subtitle">Subtitle</FieldLabel>
                      <Input id="push-subtitle" value={pushSubtitle} onChange={(e) => setPushSubtitle(e.target.value)} placeholder="Optional subtitle" />
                    </Field>
                  </FieldGroup>
                  <Field>
                    <div className="flex items-center justify-between gap-3"><FieldLabel htmlFor="push-body-copy">Body Copy <span className="text-destructive">*</span></FieldLabel><span className={cn("text-xs font-medium", pushCharactersRemaining < 0 ? "text-destructive" : "text-muted-foreground")}>{pushBodyCopy.length}/{SMS_BODY_LIMIT}</span></div>
                    <Textarea id="push-body-copy" className="min-h-40 resize-y" maxLength={SMS_BODY_LIMIT + 40} value={pushBodyCopy} onChange={(e) => setPushBodyCopy(e.target.value)} placeholder="Push message body" />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="push-cta-link">Deep Link / Open Behavior</FieldLabel>
                    <Input id="push-cta-link" value={pushCtaLink} onChange={(e) => setPushCtaLink(e.target.value)} placeholder="Destination URL or open behavior" />
                  </Field>
                  <SmsPreview title={pushTitle} subtitle={pushSubtitle} bodyCopy={pushBodyCopy} ctaLink={pushCtaLink} label="Push Preview" emptyText="Push message body" />
                  </FieldGroup>
                </div>}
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
            {saving ? <><Spinner /> Saving...</> : "Submit SMS / Push Campaign"}
          </Button>
          <Button variant="outline" asChild>
            <Link href={requestId ? `/workRequest/${requestId}` : "/"}>Cancel</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
