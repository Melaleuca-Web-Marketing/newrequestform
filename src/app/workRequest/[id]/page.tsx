"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { WorkRequest } from "@prisma/client";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuItem,
  DropdownMenuContent,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import {
  Plus,
  ArrowLeft,
  ChevronRight,
  Package,
  Tag,
  TrendingUp,
  Mail,
  Upload,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/dateUtils";
import { OpenStockDTO } from "@/components/openStock/OpenStockTypes";
import { OpenStockTable } from "@/components/workRequests/OpenStockTable";
import { openStockColumns } from "@/components/workRequests/OpenStockColumns";

// ── Request type registry ─────────────────────────────────────────

type RequestType = {
  id: string;
  label: string;
  description: string;
  icon: LucideIcon;
  href: (requestId: string) => string;
  available: boolean;
};

const REQUEST_TYPES: RequestType[] = [
  {
    id: "open-stock-sku",
    label: "Open Stock SKU",
    description:
      "Add new SKUs to the product catalog across any market or culture.",
    icon: Package,
    href: (id) => `/workItems/openStock/new?requestId=${id}`,
    available: true,
  },
  {
    id: "coupon-promo",
    label: "Coupon / Promo",
    description:
      "Promotional pricing, coupon codes, or discount requests.",
    icon: Tag,
    href: () => `/workRequest/new/coupon`,
    available: false,
  },
  {
    id: "grow",
    label: "Grow Request",
    description:
      "Business Center content and Grow platform requests.",
    icon: TrendingUp,
    href: () => `/workRequest/new/grow`,
    available: false,
  },
  {
    id: "email",
    label: "Email Campaign",
    description:
      "Email campaign creation, templates, or send requests.",
    icon: Mail,
    href: () => `/workRequest/new/email`,
    available: false,
  },
  {
    id: "upload-promo",
    label: "Upload Incremental Promo",
    description:
      "Upload promotional pricing files to the product store.",
    icon: Upload,
    href: () => `/workRequest/new/upload`,
    available: false,
  },
];

// ── Page ──────────────────────────────────────────────────────────

export default function WorkRequestPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();

  const [data, setData] = useState<WorkRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [skuData, setSKUData] = useState<OpenStockDTO[] | null>(null);

  useEffect(() => {
    if (!id) return;
    const load = async () => {
      try {
        const [reqRes, skuRes] = await Promise.all([
          fetch(`/api/workRequest/${id}`),
          fetch(`/api/workRequest/${id}/openStock`),
        ]);
        if (!reqRes.ok) throw new Error("Failed to fetch request");
        setData(await reqRes.json());
        setSKUData(await skuRes.json());
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  function refetchSKUs() {
    if (!id) return;
    fetch(`/api/workRequest/${id}/openStock`)
      .then((r) => r.json())
      .then((d: OpenStockDTO[]) => setSKUData(d));
  }

  if (loading)
    return <p className="text-center mt-16 text-muted-foreground">Loading…</p>;
  if (error)
    return <p className="text-center mt-16 text-destructive">Error: {error}</p>;
  if (!data)
    return (
      <p className="text-center mt-16 text-muted-foreground">
        No work request found.
      </p>
    );

  const hasItems = skuData !== null && skuData.length > 0;

  return (
    <main className="px-6 max-w-4xl mx-auto pb-12">
      {/* Breadcrumb */}
      <div className="flex items-center gap-1.5 text-sm text-muted-foreground pt-5 mb-3">
        <Link
          href="/"
          className="flex items-center gap-1 hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Dashboard
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span>Request #{data.id}</span>
      </div>

      {/* Page title — no header-level Add button; section owns that */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold leading-tight">
          {data.title ?? "Untitled Request"}
        </h1>
        {data.title && (
          <p className="text-muted-foreground text-sm mt-1">
            Request #{data.id}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-5">
        {/* Request Details */}
        <Card className="px-6 py-5">
          <dl className="grid grid-cols-3 gap-x-8 gap-y-5">
            <DetailField label="Requester" value={data.requesterName} />
            <DetailField label="Email" value={data.requesterEmail} />
            <DetailField
              label="Due Date"
              value={formatDate(data.dueDate?.toString() || "") || null}
            />
            <DetailField
              label="Created"
              value={formatDate(data.createdAt?.toString() || "")}
            />
            {data.adoRequest && (
              <DetailField
                label="ADO Work Request #"
                value={data.adoRequest}
              />
            )}
            {data.userStory && (
              <DetailField label="User Story #" value={data.userStory} />
            )}
          </dl>
          {data.notes && (
            <div className="mt-5 pt-5 border-t">
              <dt className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">
                Notes
              </dt>
              <dd className="text-sm leading-relaxed whitespace-pre-wrap">
                {data.notes}
              </dd>
            </div>
          )}
        </Card>

        {/* Work Items */}
        <Card className="px-6 py-5">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-semibold text-base">Work Items</h2>
              {hasItems && (
                <p className="text-xs text-muted-foreground mt-0.5">
                  {skuData!.length} item{skuData!.length !== 1 ? "s" : ""}
                </p>
              )}
            </div>
            {/* Only show the Add dropdown once items exist */}
            {hasItems && (
              <AddItemDropdown requestId={id} onNavigate={router.push} />
            )}
          </div>

          {hasItems ? (
            <OpenStockTable
              columns={openStockColumns}
              data={skuData!}
              refetch={refetchSKUs}
            />
          ) : (
            <WorkItemPicker requestId={id} onNavigate={router.push} />
          )}
        </Card>
      </div>
    </main>
  );
}

// ── Work item type picker (empty state) ───────────────────────────

function WorkItemPicker({
  requestId,
  onNavigate,
}: {
  requestId: string;
  onNavigate: (href: string) => void;
}) {
  return (
    <div>
      <p className="text-sm text-muted-foreground mb-5">
        Select a work item type to add to this request.
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {REQUEST_TYPES.map((type) =>
          type.available ? (
            <button
              key={type.id}
              onClick={() => onNavigate(type.href(requestId))}
              className="group flex flex-col gap-3 p-4 rounded-lg border bg-card text-left hover:border-primaryCol hover:shadow-sm transition-all cursor-pointer"
            >
              <div className="bg-primaryCol/10 rounded-md p-2 w-fit group-hover:bg-primaryCol/15 transition-colors">
                <type.icon className="h-5 w-5 text-primaryCol" />
              </div>
              <div className="flex-1">
                <p className="font-semibold text-sm">{type.label}</p>
                <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                  {type.description}
                </p>
              </div>
              <div className="flex items-center gap-0.5 text-xs font-medium text-primaryCol">
                Get started
                <ChevronRight className="h-3.5 w-3.5" />
              </div>
            </button>
          ) : (
            <div
              key={type.id}
              className="flex flex-col gap-3 p-4 rounded-lg border border-dashed bg-muted/20 opacity-60 select-none"
            >
              <div className="flex items-start justify-between">
                <div className="bg-muted rounded-md p-2 w-fit">
                  <type.icon className="h-5 w-5 text-muted-foreground" />
                </div>
                <span className="text-[10px] font-semibold uppercase tracking-wide bg-muted text-muted-foreground px-1.5 py-0.5 rounded">
                  Coming soon
                </span>
              </div>
              <div className="flex-1">
                <p className="font-semibold text-sm">{type.label}</p>
                <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                  {type.description}
                </p>
              </div>
            </div>
          )
        )}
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
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" className="bg-primaryCol text-white">
          <Plus className="h-3.5 w-3.5" />
          Add item
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {REQUEST_TYPES.map((type) => (
          <DropdownMenuItem
            key={type.id}
            disabled={!type.available}
            asChild={type.available}
            className={cn(
              "flex items-center gap-2",
              !type.available && "opacity-50 cursor-not-allowed"
            )}
          >
            {type.available ? (
              <Button
                variant="ghost"
                className="w-full justify-start gap-2"
                onClick={() => onNavigate(type.href(requestId))}
              >
                <type.icon className="h-4 w-4 shrink-0" />
                <span>{type.label}</span>
              </Button>
            ) : (
              <span className="flex items-center gap-2 px-2 py-1.5 text-sm">
                <type.icon className="h-4 w-4 shrink-0" />
                <span className="flex-1">{type.label}</span>
                <span className="text-[10px] font-semibold uppercase tracking-wide bg-muted px-1 py-0.5 rounded">
                  Soon
                </span>
              </span>
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ── Shared field component ────────────────────────────────────────

function DetailField({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}) {
  return (
    <div>
      <dt className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-0.5">
        {label}
      </dt>
      <dd className="text-sm font-medium">
        {value ?? (
          <span className="text-muted-foreground font-normal">—</span>
        )}
      </dd>
    </div>
  );
}
