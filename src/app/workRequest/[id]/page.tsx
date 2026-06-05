"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { WorkRequest } from "@prisma/client";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuItem,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import {
  Plus,
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  CheckCircle2,
  CircleDot,
  Package,
  Tag,
  TrendingUp,
  Mail,
  Upload,
  Info,
  FileSpreadsheet,
  Download,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/dateUtils";
import { OpenStockDTO } from "@/components/openStock/OpenStockTypes";
import { OpenStockTable } from "@/components/workRequests/OpenStockTable";
import { openStockColumns } from "@/components/workRequests/OpenStockColumns";
import { MARKET_LABELS, CULTURE_LABELS, type CultureCode } from "@/lib/cultures";

// ── Request type registry ─────────────────────────────────────────

type RequestType = {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  plainDescription: string;
  icon: LucideIcon;
  href: (requestId: string) => string;
  available: boolean;
};

const REQUEST_TYPES: RequestType[] = [
  {
    id: "open-stock-sku",
    label: "Open Stock SKU",
    shortLabel: "Open Stock SKU",
    description: "Add new SKUs to the product catalog across any market or culture.",
    plainDescription:
      "Use this when you need to add a new product to the website — including its name, description, pricing, and any promotional details for each market.",
    icon: Package,
    href: (id) => `/workItems/openStock/new?requestId=${id}`,
    available: true,
  },
  {
    id: "coupon-promo",
    label: "Coupon / Promo",
    shortLabel: "Coupon / Promo",
    description: "Promotional pricing, coupon codes, or discount requests.",
    plainDescription:
      "Use this when you have a coupon code or promotional discount that needs to appear on the website across one or more markets.",
    icon: Tag,
    href: (id) => `/workItems/coupon/new?requestId=${id}`,
    available: true,
  },
  {
    id: "upload-promo",
    label: "Upload Incremental Promo",
    shortLabel: "Upload Promo",
    description: "Upload a promotional pricing file to the product store.",
    plainDescription:
      "Use this when you have an Excel spreadsheet with incremental promotional pricing for multiple SKUs across cultures.",
    icon: Upload,
    href: (id) => `/workItems/uploadPromo/new?requestId=${id}`,
    available: true,
  },
  {
    id: "email",
    label: "Email Campaign",
    shortLabel: "Email",
    description: "Email campaign creation, templates, or send requests.",
    plainDescription:
      "Use this when you need the team to create or send a marketing email — including subject line, body copy, send date, and assets.",
    icon: Mail,
    href: (id) => `/workItems/emailRequest/new?requestId=${id}`,
    available: true,
  },
  {
    id: "grow",
    label: "Grow Request",
    shortLabel: "Grow",
    description: "Business Center content and Grow platform requests.",
    plainDescription: "",
    icon: TrendingUp,
    href: () => `/workRequest/new/grow`,
    available: false,
  },
];

// ── Remote data types ─────────────────────────────────────────────

type CouponData = {
  id: number;
  couponCode: string;
  createdAt: string;
  cultures: { cultureCode: string; name: string; shortDescription?: string }[];
  markets: { market: string; savings?: string; currency?: string }[];
};

type PromoUpload = {
  id: number;
  kind: string;
  fileName: string;
  sizeBytes: number;
  uploadedAt: string;
};

type EmailRequestData = {
  id: number;
  emailName: string;
  sendDate?: string;
  subject: string;
  preheader?: string;
  bodyCopy?: string;
  deptBilled?: string;
  sendList?: string;
  sendFrom?: string;
  markets: { market: string }[];
  cultures: { cultureCode: string }[];
  assets: { id: number; imagePath?: string; linkTo?: string; orderIndex: number }[];
};

// ── Page ──────────────────────────────────────────────────────────

export default function WorkRequestPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();

  const [data, setData] = useState<WorkRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [skuData, setSkuData] = useState<OpenStockDTO[] | null>(null);
  const [coupons, setCoupons] = useState<CouponData[]>([]);
  const [promoUploads, setPromoUploads] = useState<PromoUpload[]>([]);
  const [emailRequest, setEmailRequest] = useState<EmailRequestData | null>(null);

  const refetchWorkItems = useCallback(() => {
    if (!id) return;
    Promise.all([
      fetch(`/api/workRequest/${id}/openStock`).then((r) => r.json()),
      fetch(`/api/workRequest/${id}/coupons`).then((r) => r.json()),
      fetch(`/api/workRequest/${id}/promotions`).then((r) => r.json()),
      fetch(`/api/workRequest/${id}/emailRequest`).then((r) => r.json()),
    ]).then(([skus, coups, promos, email]) => {
      setSkuData(skus ?? []);
      setCoupons(Array.isArray(coups) ? coups : []);
      setPromoUploads(Array.isArray(promos) ? promos : []);
      setEmailRequest(email ?? null);
    });
  }, [id]);

  useEffect(() => {
    if (!id) return;
    const load = async () => {
      try {
        const [reqRes, skuRes, couponRes, promoRes, emailRes] = await Promise.all([
          fetch(`/api/workRequest/${id}`),
          fetch(`/api/workRequest/${id}/openStock`),
          fetch(`/api/workRequest/${id}/coupons`),
          fetch(`/api/workRequest/${id}/promotions`),
          fetch(`/api/workRequest/${id}/emailRequest`),
        ]);
        if (!reqRes.ok) throw new Error("Failed to fetch request");
        const [req, skus, coups, promos, email] = await Promise.all([
          reqRes.json(),
          skuRes.json(),
          couponRes.json(),
          promoRes.json(),
          emailRes.json(),
        ]);
        setData(req);
        setSkuData(skus ?? []);
        setCoupons(Array.isArray(coups) ? coups : []);
        setPromoUploads(Array.isArray(promos) ? promos : []);
        setEmailRequest(email ?? null);
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  if (loading)
    return <p className="text-center mt-16 text-muted-foreground">Loading…</p>;
  if (error)
    return <p className="text-center mt-16 text-destructive">Error: {error}</p>;
  if (!data)
    return <p className="text-center mt-16 text-muted-foreground">No work request found.</p>;

  const hasItems =
    (skuData?.length ?? 0) > 0 ||
    coupons.length > 0 ||
    promoUploads.length > 0 ||
    emailRequest !== null;

  return (
    <main className="px-6 max-w-4xl mx-auto pb-12">
      {/* Breadcrumb */}
      <div className="flex items-center gap-1.5 text-sm text-muted-foreground pt-5 mb-3">
        <Link href="/" className="flex items-center gap-1 hover:text-foreground transition-colors">
          <ArrowLeft className="h-3.5 w-3.5" />
          Dashboard
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span>Request #{data.id}</span>
      </div>

      {/* Page title */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold leading-tight">{data.title ?? "Untitled Request"}</h1>
        {data.title && <p className="text-muted-foreground text-sm mt-1">Request #{data.id}</p>}
      </div>

      <div className="flex flex-col gap-4">
        {/* ── Step 1: Request Details ── */}
        <Card className={cn("px-6 py-5", !hasItems && "border-primaryCol/30")}>
          <div className="flex items-center gap-2 mb-4">
            <CheckCircle2 className="h-4 w-4 text-primaryCol shrink-0" />
            <span className="text-xs font-semibold text-primaryCol uppercase tracking-wide">
              Step 1 — Request created
            </span>
          </div>
          <dl className="grid grid-cols-3 gap-x-8 gap-y-5">
            <DetailField label="Requester" value={data.requesterName} />
            <DetailField label="Email" value={data.requesterEmail} />
            <DetailField label="Due Date" value={formatDate(data.dueDate?.toString() || "") || null} />
            <DetailField label="Created" value={formatDate(data.createdAt?.toString() || "")} />
            {data.adoRequest && <DetailField label="ADO Work Request #" value={data.adoRequest} />}
            {data.userStory && <DetailField label="User Story #" value={data.userStory} />}
          </dl>
          {data.notes && (
            <div className="mt-5 pt-5 border-t">
              <dt className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">Notes</dt>
              <dd className="text-sm leading-relaxed whitespace-pre-wrap">{data.notes}</dd>
            </div>
          )}
        </Card>

        {/* ── Connector strip (empty state only) ── */}
        {!hasItems && (
          <div className="flex items-center gap-3 px-2">
            <div className="h-px flex-1 bg-border" />
            <div className="flex items-center gap-2 text-sm font-medium text-primaryCol">
              <ArrowRight className="h-4 w-4" />
              <span>Now add your first work item</span>
            </div>
            <div className="h-px flex-1 bg-border" />
          </div>
        )}

        {/* ── Step 2: Work Items ── */}
        <Card className={cn("px-6 py-5", !hasItems && "border-primaryCol ring-1 ring-primaryCol/20")}>
          <div className="flex items-center justify-between mb-5">
            <div>
              <div className="flex items-center gap-2 mb-1">
                {hasItems
                  ? <CheckCircle2 className="h-4 w-4 text-primaryCol shrink-0" />
                  : <CircleDot className="h-4 w-4 text-primaryCol shrink-0" />}
                <span className="text-xs font-semibold text-primaryCol uppercase tracking-wide">
                  {hasItems ? "Step 2 — Work items added" : "Step 2 — Add work items"}
                </span>
              </div>
              <h2 className="font-semibold text-base">Work Items</h2>
            </div>
            {hasItems && <AddItemDropdown requestId={id} onNavigate={router.push} />}
          </div>

          {hasItems ? (
            <div className="flex flex-col gap-6">
              {(skuData?.length ?? 0) > 0 && (
                <WorkItemSection label="Open Stock SKUs" icon={Package} count={skuData!.length}>
                  <OpenStockTable columns={openStockColumns} data={skuData!} refetch={refetchWorkItems} />
                </WorkItemSection>
              )}
              {coupons.length > 0 && (
                <WorkItemSection label="Coupons / Promos" icon={Tag} count={coupons.length}>
                  <CouponsTable coupons={coupons} />
                </WorkItemSection>
              )}
              {promoUploads.length > 0 && (
                <WorkItemSection label="Incremental Promo Uploads" icon={Upload} count={promoUploads.length}>
                  <PromoUploadsTable uploads={promoUploads} requestId={id} />
                </WorkItemSection>
              )}
              {emailRequest && (
                <WorkItemSection label="Email Campaign" icon={Mail}>
                  <EmailRequestCard email={emailRequest} />
                </WorkItemSection>
              )}
            </div>
          ) : (
            <WorkItemPicker requestId={id} onNavigate={router.push} />
          )}
        </Card>
      </div>
    </main>
  );
}

// ── Work item section wrapper ─────────────────────────────────────

function WorkItemSection({
  label,
  icon: Icon,
  count,
  children,
}: {
  label: string;
  icon: LucideIcon;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-3">
        <Icon className="h-4 w-4 text-muted-foreground" />
        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
          {label}
          {count !== undefined && (
            <span className="ml-2 font-normal normal-case text-muted-foreground/70">({count})</span>
          )}
        </h3>
      </div>
      {children}
    </div>
  );
}

// ── Coupons table ─────────────────────────────────────────────────

function CouponsTable({ coupons }: { coupons: CouponData[] }) {
  return (
    <div className="overflow-hidden rounded-md border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50">
          <tr>
            <th className="p-3 text-left font-medium text-muted-foreground">Coupon Code</th>
            <th className="p-3 text-left font-medium text-muted-foreground">Cultures</th>
            <th className="p-3 text-left font-medium text-muted-foreground">Markets</th>
            <th className="p-3 text-left font-medium text-muted-foreground">Created</th>
          </tr>
        </thead>
        <tbody>
          {coupons.map((c) => (
            <tr key={c.id} className="border-t">
              <td className="p-3 font-mono font-medium">{c.couponCode}</td>
              <td className="p-3">
                <div className="flex flex-wrap gap-1">
                  {c.cultures.map((cu) => (
                    <span key={cu.cultureCode} className="rounded-full bg-muted px-2 py-0.5 text-xs">
                      {cu.cultureCode}
                    </span>
                  ))}
                </div>
              </td>
              <td className="p-3">
                <div className="flex flex-wrap gap-1">
                  {c.markets.map((m) => (
                    <span key={m.market} className="rounded-full bg-muted px-2 py-0.5 text-xs">
                      {MARKET_LABELS[m.market] ?? m.market}
                      {m.savings && <span className="ml-1 text-muted-foreground">{m.currency}{m.savings}</span>}
                    </span>
                  ))}
                </div>
              </td>
              <td className="p-3 text-muted-foreground text-xs">{formatDate(c.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Promo uploads table ───────────────────────────────────────────

function PromoUploadsTable({ uploads, requestId }: { uploads: PromoUpload[]; requestId: string }) {
  function formatBytes(n: number) {
    if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
    if (n >= 1024) return `${(n / 1024).toFixed(0)} KB`;
    return `${n} B`;
  }

  return (
    <div className="overflow-hidden rounded-md border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50">
          <tr>
            <th className="p-3 text-left font-medium text-muted-foreground">File</th>
            <th className="p-3 text-left font-medium text-muted-foreground">Size</th>
            <th className="p-3 text-left font-medium text-muted-foreground">Uploaded</th>
            <th className="p-3 text-left font-medium text-muted-foreground">Download</th>
          </tr>
        </thead>
        <tbody>
          {uploads.map((u) => (
            <tr key={u.id} className="border-t">
              <td className="p-3">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span className="font-medium">{u.fileName}</span>
                </div>
              </td>
              <td className="p-3 text-muted-foreground text-xs">{formatBytes(u.sizeBytes)}</td>
              <td className="p-3 text-muted-foreground text-xs">{formatDate(u.uploadedAt)}</td>
              <td className="p-3">
                <a
                  href={`/api/workRequest/${requestId}/promotions/${u.id}/download`}
                  className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium hover:bg-muted transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Email request display ─────────────────────────────────────────

function EmailRequestCard({ email }: { email: EmailRequestData }) {
  return (
    <div className="rounded-lg border bg-muted/20 p-4 space-y-4">
      <dl className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-3">
        <DetailField label="Email Name" value={email.emailName} />
        <DetailField label="Subject Line" value={email.subject} />
        {email.sendDate && <DetailField label="Send Date" value={formatDate(email.sendDate)} />}
        {email.deptBilled && <DetailField label="Department Billed" value={email.deptBilled} />}
        {email.sendList && <DetailField label="Send List" value={email.sendList} />}
        {email.sendFrom && <DetailField label="Send From" value={email.sendFrom} />}
      </dl>

      {(email.markets.length > 0 || email.cultures.length > 0) && (
        <div className="grid grid-cols-2 gap-4 pt-3 border-t">
          {email.markets.length > 0 && (
            <div>
              <dt className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">Countries</dt>
              <div className="flex flex-wrap gap-1">
                {email.markets.map((m) => (
                  <span key={m.market} className="rounded-full bg-muted px-2 py-0.5 text-xs">{MARKET_LABELS[m.market] ?? m.market}</span>
                ))}
              </div>
            </div>
          )}
          {email.cultures.length > 0 && (
            <div>
              <dt className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">Languages</dt>
              <div className="flex flex-wrap gap-1">
                {email.cultures.map((c) => (
                  <span key={c.cultureCode} className="rounded-full bg-muted px-2 py-0.5 text-xs">
                    {CULTURE_LABELS[c.cultureCode as CultureCode] ?? c.cultureCode}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {email.preheader && (
        <div className="pt-3 border-t">
          <dt className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Pre-header</dt>
          <dd className="text-sm">{email.preheader}</dd>
        </div>
      )}

      {email.bodyCopy && (
        <div className="pt-3 border-t">
          <dt className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Body Copy</dt>
          <dd className="text-sm whitespace-pre-wrap leading-relaxed">{email.bodyCopy}</dd>
        </div>
      )}

      {email.assets.length > 0 && (
        <div className="pt-3 border-t">
          <dt className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Assets</dt>
          <div className="overflow-hidden rounded-md border">
            <table className="w-full text-xs">
              <thead className="bg-muted/50">
                <tr>
                  <th className="p-2 text-left font-medium text-muted-foreground">Image Path</th>
                  <th className="p-2 text-left font-medium text-muted-foreground">Link To</th>
                </tr>
              </thead>
              <tbody>
                {email.assets.map((a) => (
                  <tr key={a.id} className="border-t">
                    <td className="p-2 font-mono">{a.imagePath || "—"}</td>
                    <td className="p-2">
                      {a.linkTo
                        ? <a href={a.linkTo} className="text-primaryCol hover:underline break-all">{a.linkTo}</a>
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Work item type picker (wizard empty state) ────────────────────

function WorkItemPicker({
  requestId,
  onNavigate,
}: {
  requestId: string;
  onNavigate: (href: string) => void;
}) {
  const available = REQUEST_TYPES.filter((t) => t.available);

  return (
    <div>
      <div className="flex gap-3 bg-muted/40 border rounded-lg px-4 py-4 mb-6">
        <Info className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
        <div className="text-sm leading-relaxed text-muted-foreground">
          <span className="font-semibold text-foreground text-base">What is a work item?</span>
          <br />
          A work item tells the web marketing team exactly what you need — whether that&apos;s adding
          a product to the website, running a promotion, or creating an email. One request can have
          multiple work items.
        </div>
      </div>

      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">
        Select a type to get started
      </p>
      <div className="flex flex-col gap-3">
        {available.map((type) => (
          <button
            key={type.id}
            onClick={() => onNavigate(type.href(requestId))}
            className="group flex items-center gap-5 w-full rounded-xl border-2 border-primaryCol bg-primaryCol/5 p-5 text-left hover:bg-primaryCol/10 hover:shadow-md transition-all cursor-pointer"
          >
            <div className="shrink-0 rounded-xl bg-primaryCol p-3 group-hover:scale-105 transition-transform">
              <type.icon className="h-7 w-7 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-base mb-1">{type.label}</p>
              <p className="text-sm text-muted-foreground leading-relaxed">{type.plainDescription}</p>
            </div>
            <div className="shrink-0 flex items-center gap-1.5 rounded-lg bg-primaryCol px-4 py-2 text-sm font-semibold text-white group-hover:bg-primaryCol/90 transition-colors">
              Get started
              <ArrowRight className="h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

// ── Add item dropdown (populated state) ───────────────────────────

function AddItemDropdown({
  requestId,
  onNavigate,
}: {
  requestId: string;
  onNavigate: (href: string) => void;
}) {
  const available = REQUEST_TYPES.filter((t) => t.available);
  const comingSoon = REQUEST_TYPES.filter((t) => !t.available);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" className="bg-primaryCol text-white">
          <Plus className="h-3.5 w-3.5" />
          Add item
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="text-xs text-muted-foreground font-normal">Available</DropdownMenuLabel>
        {available.map((type) => (
          <DropdownMenuItem key={type.id} asChild>
            <button
              className="flex w-full items-center gap-2 cursor-pointer"
              onClick={() => onNavigate(type.href(requestId))}
            >
              <type.icon className="h-4 w-4 shrink-0" />
              <span>{type.label}</span>
            </button>
          </DropdownMenuItem>
        ))}
        {comingSoon.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs text-muted-foreground font-normal">Coming soon</DropdownMenuLabel>
            {comingSoon.map((type) => (
              <DropdownMenuItem key={type.id} disabled className="flex items-center gap-2">
                <type.icon className="h-4 w-4 shrink-0" />
                <span className="flex-1">{type.label}</span>
                <span className="text-[10px] font-semibold uppercase tracking-wide bg-muted px-1 py-0.5 rounded">
                  Soon
                </span>
              </DropdownMenuItem>
            ))}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ── Shared field component ────────────────────────────────────────

function DetailField({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-0.5">{label}</dt>
      <dd className="text-sm font-medium">
        {value ?? <span className="text-muted-foreground font-normal">—</span>}
      </dd>
    </div>
  );
}
