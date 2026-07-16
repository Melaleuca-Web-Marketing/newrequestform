import { NextResponse } from "next/server";
import type { Culture, OffSaleMessage, Prisma, Stamp, SubmissionStatus } from "@prisma/client";
import prisma from "../../../../../../../lib/prisma";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import {
  createWorkItemRevision,
  normalizeRevisionReason,
} from "@/lib/workItemRevisions";

const STAMPS = new Set([
  "NONE",
  "NEW",
  "LIMITED_TIME",
  "SAVINGS_PACK",
  "WHILE_SUPPLIES_LAST",
  "SPECIAL_OFFER",
  "BLACK_WEEK",
  "LIMITED_SHELF_LIFE",
]);
const OFF_SALE_MESSAGES = new Set([
  "NOT_AVAILABLE",
  "LIMITED_TIME",
  "SOLD_OUT",
  "TEMPORARILY_UNAVAILABLE",
]);
const OPEN_STOCK_STATUSES = new Set([
  "DRAFT",
  "NEW",
  "IN_PROGRESS",
  "READY",
  "BLOCKED",
  "COMPLETE",
]);

function cleanText(value: unknown) {
  return typeof value === "string" ? value.trim() : undefined;
}

function cleanStringValue(value: unknown) {
  return typeof value === "string" ? value.trim() : undefined;
}

function cleanNullableText(value: unknown) {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

type OpenStockWithDetails = Prisma.OpenStockGetPayload<{
  include: {
    content: true;
    accessories: true;
    recommendedProducts: true;
  };
}>;

function serializeOpenStock(item: OpenStockWithDetails) {
  if (!item) return item;
  return {
    ...item,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
    content: item.content.map((content) => ({
      ...content,
      onSaleDate: content.onSaleDate?.toISOString() ?? null,
      offSaleDate: content.offSaleDate?.toISOString() ?? null,
      savingsAmount: content.savingsAmount.toString(),
    })),
    history: [],
  };
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string; openStockId: string }> }
) {
  try {
    const { id, openStockId } = await params;
    const workRequestId = Number(id);
    const itemId = Number(openStockId);

    if (!Number.isFinite(workRequestId) || !Number.isFinite(itemId)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    const body = await req.json();
    const changeReason = normalizeRevisionReason(body?.changeReason);
    const requestedStatus =
      typeof body?.status === "string" && OPEN_STOCK_STATUSES.has(body.status)
        ? body.status
        : undefined;

    if (Array.isArray(body?.content)) {
      const hasProductName = body.content.some(
        (content: { productName?: unknown }) =>
          typeof content.productName === "string" && content.productName.trim()
      );
      if (!hasProductName) {
        return NextResponse.json(
          { error: "Product Name is required before saving an SKU Request draft" },
          { status: 400 }
        );
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.openStock.findFirst({
        where: {
          id: itemId,
          workRequestItem: { workRequestId },
        },
        include: {
          content: true,
          accessories: true,
          recommendedProducts: true,
        },
      });

      if (!existing) return null;

      const sku = cleanStringValue(body?.sku);
      const notes = cleanNullableText(body?.notes);
      const isPdpRequested =
        typeof body?.isPdpRequested === "boolean" ? body.isPdpRequested : undefined;
      const pdpWorkRequest = cleanNullableText(body?.pdpWorkRequest);
      const imageSkusUS = cleanNullableText(body?.imageSkusUS);
      const categorySuggestions = cleanNullableText(body?.categorySuggestions);
      const dietaryNeedFacets = cleanNullableText(body?.dietaryNeedFacets);
      const imageHeroPathUS = cleanNullableText(body?.imageHeroPathUS);
      const imageGlamourPathsUS = cleanNullableText(body?.imageGlamourPathsUS);
      const imageSkusCA = cleanNullableText(body?.imageSkusCA);
      const imageHeroPathCA = cleanNullableText(body?.imageHeroPathCA);
      const imageGlamourPathsCA = cleanNullableText(body?.imageGlamourPathsCA);
      const labelInfoUS = cleanNullableText(body?.labelInfoUS);
      const labelPackagingPathUS = cleanNullableText(body?.labelPackagingPathUS);
      const labelPackagingPathCA = cleanNullableText(body?.labelPackagingPathCA);
      const stamp = body?.stamp === null || STAMPS.has(body?.stamp) ? body.stamp : undefined;
      const offSaleMessage =
        body?.offSaleMessage === null || OFF_SALE_MESSAGES.has(body?.offSaleMessage)
          ? body.offSaleMessage
          : undefined;
      const status = requestedStatus;

      const next = await tx.openStock.update({
        where: { id: itemId },
        data: {
          ...(sku !== undefined ? { sku } : {}),
          ...(status !== undefined
            ? { status: status as SubmissionStatus, statusChangedAt: new Date() }
            : {}),
          ...(notes !== undefined ? { notes } : {}),
          ...(categorySuggestions !== undefined ? { categorySuggestions } : {}),
          ...(dietaryNeedFacets !== undefined ? { dietaryNeedFacets } : {}),
          ...(isPdpRequested !== undefined ? { isPdpRequested } : {}),
          ...(pdpWorkRequest !== undefined ? { pdpWorkRequest } : {}),
          ...(imageSkusUS !== undefined ? { imageSkusUS } : {}),
          ...(imageHeroPathUS !== undefined ? { imageHeroPathUS } : {}),
          ...(imageGlamourPathsUS !== undefined ? { imageGlamourPathsUS } : {}),
          ...(imageSkusCA !== undefined ? { imageSkusCA } : {}),
          ...(imageHeroPathCA !== undefined ? { imageHeroPathCA } : {}),
          ...(imageGlamourPathsCA !== undefined ? { imageGlamourPathsCA } : {}),
          ...(labelInfoUS !== undefined ? { labelInfoUS } : {}),
          ...(labelPackagingPathUS !== undefined ? { labelPackagingPathUS } : {}),
          ...(labelPackagingPathCA !== undefined ? { labelPackagingPathCA } : {}),
          ...(stamp !== undefined ? { stamp: stamp as Stamp | null } : {}),
          ...(offSaleMessage !== undefined
            ? { offSaleMessage: offSaleMessage as OffSaleMessage | null }
            : {}),
          ...(Array.isArray(body?.recommendedProducts)
            ? {
                recommendedProducts: {
                  deleteMany: {},
                  create: body.recommendedProducts
                    .map((value: unknown) => cleanText(value))
                    .filter(Boolean)
                    .map((recommendedSku: string) => ({ recommendedSku })),
                },
              }
            : {}),
          ...(Array.isArray(body?.accessories)
            ? {
                accessories: {
                  deleteMany: {},
                  create: body.accessories
                    .map((value: unknown) => cleanText(value))
                    .filter(Boolean)
                    .map((accessorySku: string) => ({ accessorySku })),
                },
              }
            : {}),
          ...(Array.isArray(body?.content)
            ? {
                content: {
                  deleteMany: {},
                  create: body.content.map(
                    (content: {
                      culture: Culture;
                      productName?: string;
                      shortDescription?: string | null;
                      longDescription?: string | null;
                      savingsAmount?: string | number | null;
                      onSaleDate?: string | null;
                      offSaleDate?: string | null;
                      unitOfMeasureTitle?: string | null;
                      unitOfMeasureValue?: string | null;
                    }) => ({
                      culture: content.culture,
                      productName: content.productName ?? existing.content[0]?.productName ?? "",
                      shortDescription: content.shortDescription ?? null,
                      longDescription: content.longDescription ?? null,
                      savingsAmount: Number(content.savingsAmount ?? 0),
                      onSaleDate: content.onSaleDate ? new Date(content.onSaleDate) : null,
                      offSaleDate: content.offSaleDate ? new Date(content.offSaleDate) : null,
                      unitOfMeasureTitle: content.unitOfMeasureTitle ?? null,
                      unitOfMeasureValue: content.unitOfMeasureValue ?? null,
                    })
                  ),
                },
              }
            : {}),
        },
        include: {
          content: true,
          accessories: true,
          recommendedProducts: true,
        },
      });

      const revision = await createWorkItemRevision(
        {
          workRequestId,
          entityType: "open-stock-sku",
          entityId: itemId,
          snapshot: next,
          changeReason,
        },
        tx
      );

      await logWorkRequestActivity(
        {
          workRequestId,
          action: "work-item.updated",
          entityType: "open-stock-sku",
          entityId: itemId,
          title: "SKU Request updated",
          description: `${next.sku} saved as version ${revision.version}`,
          metadata: {
            sku: next.sku,
            version: revision.version,
            changeReason,
          },
        },
        tx
      );

      return next;
    });

    if (!updated) {
      return NextResponse.json({ error: "SKU Request not found" }, { status: 404 });
    }

    return NextResponse.json(serializeOpenStock(updated));
  } catch (error) {
    console.error("Update SKU Request error:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
