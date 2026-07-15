import { notFound } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Copy,
  History,
  Package,
  Sparkles,
  Tag,
} from "lucide-react";
import prisma from "../../../../../lib/prisma";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CULTURE_LABELS, type CultureCode } from "@/lib/cultures";
import { formatDate } from "@/lib/dateUtils";
import { sanitizeRichTextHtml } from "@/lib/richText";
import { cn } from "@/lib/utils";
import { formatPrice, toTitleCase } from "@/lib/textUtils";
import { summarizeProductFacetSelections } from "@/lib/openStock/categoryFacets";

type PageProps = {
  params: Promise<{ id: string }>;
};

export const dynamic = "force-dynamic";

export default async function OpenStockInfo({ params }: PageProps) {
  const { id } = await params;
  const openStockId = Number(id);

  if (!Number.isInteger(openStockId) || openStockId <= 0) {
    notFound();
  }

  const [skuData, revisions] = await Promise.all([
    prisma.openStock.findUnique({
      where: { id: openStockId },
      include: {
        recommendedProducts: true,
        accessories: true,
        content: { orderBy: { culture: "asc" } },
        OpenStockSKUHistory: { orderBy: { version: "desc" } },
        workRequestItem: {
          include: {
            workRequest: true,
          },
        },
      },
    }),
    prisma.workItemRevision.findMany({
      where: {
        entityType: "open-stock-sku",
        entityId: String(openStockId),
      },
      orderBy: { version: "desc" },
      take: 5,
    }),
  ]);

  if (!skuData) {
    notFound();
  }

  const productName = skuData.content[0]?.productName || "Untitled product";
  const request = skuData.workRequestItem?.workRequest ?? null;
  const requestHref = request ? `/workRequest/${request.id}` : "/";
  const currentVersion = revisions[0]?.version ?? skuData.OpenStockSKUHistory[0]?.version ?? 1;
  const latestRevision = revisions[0] ?? null;
  const marketCount = skuData.content.length;
  const relatedCount = skuData.recommendedProducts.length + skuData.accessories.length;

  return (
    <main className="min-h-[calc(100vh-57px)] bg-background">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <Link href="/" className="hover:text-foreground">Dashboard</Link>
              <span>/</span>
              <Link href={requestHref} className="hover:text-foreground">
                {request ? `Request #${request.id}` : "Work Request"}
              </Link>
              <span>/</span>
              <span>Open Stock SKU</span>
            </div>
            <div className="flex min-w-0 items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primaryCol/10 text-primaryCol">
                <Package className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-3xl font-bold leading-tight">{productName}</h1>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="rounded-full border bg-muted px-3 py-1 font-mono text-xs font-semibold">
                    SKU {skuData.sku}
                  </span>
                  <StatusBadge value={skuData.status} />
                  <span className="rounded-full border border-primaryCol/25 bg-primaryCol/10 px-3 py-1 text-xs font-semibold text-primaryCol">
                    Version {currentVersion} current
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 lg:justify-end">
            {request && (
              <Button asChild variant="outline" className="w-fit">
                <Link href={`/workItems/openStock/new?requestId=${request.id}&duplicateFrom=${skuData.id}`}>
                  <Copy className="h-4 w-4" />
                  Duplicate SKU
                </Link>
              </Button>
            )}
            <Button asChild variant="outline" className="w-fit">
              <Link href={requestHref}>
                <ArrowLeft className="h-4 w-4" />
                Return to Work Request
              </Link>
            </Button>
          </div>
        </div>

        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-5">
            <Card className="px-5 py-5">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <SummaryMetric label="Markets" value={String(marketCount)} icon={Tag} />
                <SummaryMetric label="Related SKUs" value={String(relatedCount)} icon={Sparkles} />
                <SummaryMetric label="Created" value={safeFormatDate(skuData.createdAt)} icon={CalendarDays} />
                <SummaryMetric label="Updated" value={safeFormatDate(skuData.updatedAt)} icon={Clock3} />
              </div>
            </Card>

            <Card className="px-5 py-5">
              <SectionTitle icon={Package} title="SKU Summary" />
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <DetailItem label="SKU Number" value={skuData.sku} mono />
                <DetailItem label="Product Title" value={productName} />
                <DetailItem label="Stamp" value={skuData.stamp ? toTitleCase(skuData.stamp) : "None"} />
                <DetailItem label="Off Sale Messaging" value={skuData.offSaleMessage ? toTitleCase(skuData.offSaleMessage) : "None"} />
                <DetailItem label="Detail Page Requested" value={skuData.isPdpRequested ? "Yes" : "No"} />
                <DetailItem label="Detail Page Work Request" value={skuData.pdpWorkRequest || "Not requested"} />
                <DetailItem label="Current Version" value={`Version ${currentVersion}`} />
              </div>
              {skuData.notes && (
                <div className="mt-5 border-t pt-4">
                  <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Notes
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed">{skuData.notes}</p>
                </div>
              )}
            </Card>

            <section className="space-y-3">
              <SectionTitle icon={Tag} title="Market Content" count={skuData.content.length} />
              <div className="grid gap-4 lg:grid-cols-2">
                {skuData.content.map((culture) => (
                  <MarketContentCard
                    key={culture.culture}
                    culture={formatCulture(culture.culture)}
                    productName={culture.productName}
                    shortDescription={culture.shortDescription}
                    longDescription={culture.longDescription}
                    savingsAmount={culture.savingsAmount?.toString() ?? null}
                    onSaleDate={culture.onSaleDate}
                    offSaleDate={culture.offSaleDate}
                    unitOfMeasureTitle={culture.unitOfMeasureTitle}
                    unitOfMeasureValue={culture.unitOfMeasureValue}
                  />
                ))}
              </div>
            </section>

            <Card className="px-5 py-5">
              <SectionTitle icon={Sparkles} title="Related Products" />
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <SkuList
                  title="Recommended Products"
                  items={skuData.recommendedProducts.map((item) => item.recommendedSku)}
                />
                <SkuList
                  title="Accessories"
                  items={skuData.accessories.map((item) => item.accessorySku)}
                />
              </div>
            </Card>

            <Card className="px-5 py-5">
              <SectionTitle icon={Tag} title="Categories & Facets" />
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <SkuList
                  title="Suggested Categories"
                  items={splitOpenStockList(skuData.categorySuggestions)}
                  mono={false}
                />
                <SkuList
                  title="Product Facets"
                  items={summarizeProductFacetSelections(skuData.dietaryNeedFacets)}
                  mono={false}
                />
              </div>
            </Card>
          </div>

          <aside className="space-y-5 xl:sticky xl:top-20 xl:self-start">
            <Card className="px-5 py-5">
              <SectionTitle icon={CheckCircle2} title="Request Context" />
              <div className="mt-4 space-y-4">
                <DetailItem label="Work Request" value={request ? `#${request.id}` : "Unavailable"} />
                <DetailItem label="Request Title" value={request?.title || "Untitled request"} />
                <DetailItem label="Requester" value={request?.requesterName || "Unknown"} />
                <DetailItem label="Due Date" value={request?.dueDate ? safeFormatDate(request.dueDate) : "No due date"} />
              </div>
            </Card>

            <Card className="px-5 py-5">
              <SectionTitle icon={History} title="Version Snapshot" />
              <div className="mt-4 rounded-lg border border-primaryCol/25 bg-primaryCol/5 px-4 py-3">
                <div className="text-sm font-semibold text-primaryCol">Version {currentVersion}</div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Current submitted content for this SKU.
                </p>
              </div>
              <div className="mt-4 space-y-3">
                {latestRevision ? (
                  revisions.map((revision) => (
                    <div key={revision.id} className="rounded-lg border px-3 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">Version {revision.version}</span>
                        {revision.version === currentVersion && (
                          <span className="rounded-full bg-primaryCol/10 px-2 py-0.5 text-xs font-semibold text-primaryCol">
                            Current
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        {safeFormatDate(revision.createdAt)}
                      </div>
                      {revision.changeReason && (
                        <p className="mt-2 text-sm leading-relaxed">{revision.changeReason}</p>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">No version records are available yet.</p>
                )}
              </div>
            </Card>
          </aside>
        </div>
      </div>
    </main>
  );
}

function splitOpenStockList(value?: string | null) {
  if (!value) return [];
  return value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
}

function SectionTitle({
  icon: Icon,
  title,
  count,
}: {
  icon: typeof Package;
  title: string;
  count?: number;
}) {
  return (
    <div className="flex items-center gap-2">
      <Icon className="h-5 w-5 text-primaryCol" />
      <h2 className="text-xl font-semibold">{title}</h2>
      {count !== undefined && (
        <span className="text-sm font-normal text-muted-foreground">({count})</span>
      )}
    </div>
  );
}

function SummaryMetric({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: typeof Package;
}) {
  return (
    <div className="rounded-lg border bg-muted/20 px-4 py-3">
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <div className="truncate text-lg font-semibold">{value}</div>
    </div>
  );
}

function DetailItem({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="min-w-0">
      <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={cn("mt-1 break-words text-sm font-medium", mono && "font-mono")}>{value}</div>
    </div>
  );
}

function MarketContentCard({
  culture,
  productName,
  shortDescription,
  longDescription,
  savingsAmount,
  onSaleDate,
  offSaleDate,
  unitOfMeasureTitle,
  unitOfMeasureValue,
}: {
  culture: string;
  productName: string;
  shortDescription: string | null;
  longDescription: string | null;
  savingsAmount: string | null;
  onSaleDate: Date | null;
  offSaleDate: Date | null;
  unitOfMeasureTitle: string | null;
  unitOfMeasureValue: string | null;
}) {
  const uom = [unitOfMeasureValue, unitOfMeasureTitle].filter(Boolean).join(" ");
  const sanitizedDescription = sanitizeRichTextHtml(longDescription);

  return (
    <Card className="overflow-hidden px-0 py-0">
      <div className="border-b bg-muted/20 px-5 py-4">
        <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Market</div>
        <h3 className="mt-1 text-lg font-semibold">{culture}</h3>
      </div>
      <div className="space-y-4 px-5 py-5">
        <DetailItem label="Product Title" value={productName} />
        <DetailItem label="Short Description" value={shortDescription || "Not provided"} />
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Text Long Description
          </div>
          {sanitizedDescription ? (
            <div
              className={cn(
                "mt-2 text-sm leading-relaxed",
                "[&_a]:font-medium [&_a]:text-primaryCol [&_a]:underline",
                "[&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground",
                "[&_img]:mt-3 [&_img]:h-auto [&_img]:max-h-80 [&_img]:max-w-full [&_img]:rounded-md [&_img]:border",
                "[&_li]:ml-4 [&_ol]:list-decimal [&_p]:mb-2 [&_ul]:list-disc"
              )}
              dangerouslySetInnerHTML={{ __html: sanitizedDescription }}
            />
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">Not provided</p>
          )}
        </div>
        <div className="grid gap-4 border-t pt-4 sm:grid-cols-2">
          <DetailItem
            label="Savings Amount"
            value={savingsAmount ? formatPrice(Number(savingsAmount)) : "None"}
          />
          <DetailItem label="Unit of Measure" value={uom || "Not provided"} />
          <DetailItem label="On Sale Start" value={onSaleDate ? safeFormatDate(onSaleDate) : "Not scheduled"} />
          <DetailItem label="On Sale End" value={offSaleDate ? safeFormatDate(offSaleDate) : "Ongoing"} />
        </div>
      </div>
    </Card>
  );
}

function SkuList({ title, items, mono = true }: { title: string; items: string[]; mono?: boolean }) {
  return (
    <div className="rounded-lg border bg-muted/10 px-4 py-4">
      <div className="text-sm font-semibold">{title}</div>
      {items.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {items.map((item) => (
            <span
              key={item}
              className={cn(
                "rounded-full border bg-background px-3 py-1 text-xs font-semibold",
                mono && "font-mono"
              )}
            >
              {item}
            </span>
          ))}
        </div>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">None added.</p>
      )}
    </div>
  );
}

function StatusBadge({ value }: { value: string }) {
  return (
    <span className="rounded-full border bg-background px-3 py-1 text-xs font-semibold">
      {toTitleCase(value)}
    </span>
  );
}

function safeFormatDate(value: Date | string | null | undefined) {
  if (!value) return "Not available";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  return formatDate(date.toISOString());
}

function formatCulture(value: string) {
  const normalized = value.replace(/^([a-z]{2})([A-Z]{2})$/, "$1-$2") as CultureCode;
  return CULTURE_LABELS[normalized] ?? value;
}
