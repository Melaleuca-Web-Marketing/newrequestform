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
  Ticket,
  Box,
  Mail,
  Percent,
  ArrowLeft,
  ChevronRight,
} from "lucide-react";
import Link from "next/link";
import { formatDate } from "@/lib/dateUtils";
import { OpenStockDTO } from "@/components/openStock/OpenStockTypes";
import { OpenStockTable } from "@/components/workRequests/OpenStockTable";
import { openStockColumns } from "@/components/workRequests/OpenStockColumns";

export default function WorkRequestPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();

  const [data, setData] = useState<WorkRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [skuData, setSKUData] = useState<OpenStockDTO[] | null>(null);

  const addItems = [
    {
      label: "Open Stock SKU Request",
      icon: <Box className="h-4 w-4" />,
      href: `/workItems/openStock/new?requestId=${id}`,
    },
    {
      label: "Coupon Request",
      icon: <Ticket className="h-4 w-4" />,
      href: `/workRequest/new/coupon`,
    },
    {
      label: "Email Request",
      icon: <Mail className="h-4 w-4" />,
      href: `/workRequest/new/email`,
    },
    {
      label: "Upload Incremental Promo",
      icon: <Percent className="h-4 w-4" />,
      href: `/workRequest/new/upload`,
    },
  ];

  useEffect(() => {
    if (!id) return;
    const fetchData = async () => {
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
    fetchData();
  }, [id]);

  function refetchSKUs() {
    if (!id) return;
    fetch(`/api/workRequest/${id}/openStock`)
      .then((r) => r.json())
      .then((d: OpenStockDTO[]) => setSKUData(d));
  }

  if (loading) return <p className="text-center mt-16 text-muted-foreground">Loading…</p>;
  if (error) return <p className="text-center mt-16 text-destructive">Error: {error}</p>;
  if (!data) return <p className="text-center mt-16 text-muted-foreground">No work request found.</p>;

  const hasSkus = skuData !== null && skuData.length > 0;

  return (
    <main className="px-6 max-w-4xl mx-auto pb-12">
      {/* ── Breadcrumb ── */}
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

      {/* ── Page header ── */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold leading-tight">
            {data.title ?? "Untitled Request"}
          </h1>
          {data.title && (
            <p className="text-muted-foreground text-sm mt-1">
              Request #{data.id}
            </p>
          )}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="mt-1">
              <Plus className="h-4 w-4" />
              Add…
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            {addItems.map((item) => (
              <DropdownMenuItem asChild key={item.label}>
                <Button
                  variant="ghost"
                  className="w-full justify-start gap-2"
                  onClick={() => router.push(item.href)}
                >
                  {item.icon}
                  {item.label}
                </Button>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex flex-col gap-5">
        {/* ── Request Details ── */}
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
              <DetailField label="ADO Work Request #" value={data.adoRequest} />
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
              <dd className="text-sm leading-relaxed whitespace-pre-wrap text-foreground">
                {data.notes}
              </dd>
            </div>
          )}
        </Card>

        {/* ── SKUs ── */}
        <Card className="px-6 py-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-base">
              SKUs in this Request
              {hasSkus && (
                <span className="ml-2 text-muted-foreground font-normal text-sm">
                  ({skuData!.length})
                </span>
              )}
            </h2>
            <Button
              size="sm"
              className="bg-primaryCol text-white"
              onClick={() =>
                router.push(`/workItems/openStock/new?requestId=${id}`)
              }
            >
              <Plus className="h-3.5 w-3.5" />
              Add SKU
            </Button>
          </div>

          {hasSkus ? (
            <OpenStockTable
              columns={openStockColumns}
              data={skuData!}
              refetch={refetchSKUs}
            />
          ) : (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <div className="bg-muted rounded-full p-4 mb-4">
                <Box className="h-8 w-8 text-muted-foreground" />
              </div>
              <p className="font-medium mb-1">No SKUs added yet</p>
              <p className="text-sm text-muted-foreground mb-5">
                Add an Open Stock SKU request to get started.
              </p>
              <Button
                className="bg-primaryCol text-white"
                onClick={() =>
                  router.push(`/workItems/openStock/new?requestId=${id}`)
                }
              >
                <Plus className="h-4 w-4" />
                Add Open Stock SKU
              </Button>
            </div>
          )}
        </Card>
      </div>
    </main>
  );
}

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
        {value ?? <span className="text-muted-foreground font-normal">—</span>}
      </dd>
    </div>
  );
}
