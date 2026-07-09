import prisma from "../../../../../../lib/prisma";
import { NextResponse } from "next/server";
import type { Culture, Stamp, OffSaleMessage } from "@prisma/client";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import { createWorkItemRevision } from "@/lib/workItemRevisions";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const openStockItems = await prisma.openStock.findMany({
      where: { workRequestItem: { workRequestId: Number(id) } },
      include: {
        recommendedProducts: true,
        accessories: true,
        content: true,
      },
    });

    const revisionVersions = openStockItems.length
      ? await prisma.workItemRevision.groupBy({
          by: ["entityId"],
          where: {
            workRequestId: Number(id),
            entityType: "open-stock-sku",
            entityId: { in: openStockItems.map((item) => String(item.id)) },
          },
          _max: { version: true },
        })
      : [];
    const versionByEntityId = new Map(
      revisionVersions.map((revision) => [
        revision.entityId,
        revision._max.version ?? 1,
      ])
    );

    const data = openStockItems.map((s) => ({
      ...s,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
      content: s.content.map((c) => ({
        ...c,
        onSaleDate: c.onSaleDate?.toISOString() ?? null,
        offSaleDate: c.offSaleDate?.toISOString() ?? null,
        savingsAmount: c.savingsAmount.toString(),
      })),
      currentVersion: versionByEntityId.get(String(s.id)) ?? 1,
    }));

    if (!openStockItems) {
      return new Response(JSON.stringify({ message: "Not Found" }), {
        status: 404,
      });
    }
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    return new Response(JSON.stringify({ message: error }), { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const workRequestId = Number(id);

    if (!Number.isFinite(workRequestId) || workRequestId <= 0) {
      return NextResponse.json({ message: "Invalid id" }, { status: 400 });
    }

    const body = await request.json();
    const {
      data,
      recommendedProducts = [],
      accessories = [],
      categorySuggestions = [],
      dietaryNeedFacets = [],
      mode,
    } = body ?? {};
    const formData = data ?? {};
    const isDraft = mode === "draft";

    if (
      !isDraft &&
      (!formData?.skuNumber ||
        !formData?.productName ||
        !Array.isArray(formData?.cultures) ||
        formData.cultures.length === 0)
    ) {
      return NextResponse.json(
        { message: "skuNumber, productName, and at least one culture are required" },
        { status: 400 }
      );
    }

    const cultures: string[] = Array.isArray(formData?.cultures) ? formData.cultures : [];

    const cultureContexts = cultures.map((culture: string) => ({
      culture: culture as Culture,
      productName: (formData.productName as string | undefined) || "",
      shortDescription:
        (formData[`shortDescription${culture}`] as string | undefined) ||
        (formData.shortDescriptionenUS as string | undefined) ||
        null,
      longDescription:
        (formData[`longDescription${culture}`] as string | undefined) ||
        (formData.longDescription as string | undefined) ||
        null,
      savingsAmount: parseFloat(formData[`savingsAmount${culture}`] as string) || 0,
      onSaleDate: formData[`onSaleDate${culture}`] ? new Date(formData[`onSaleDate${culture}`] as string) : null,
      offSaleDate: formData[`offSaleDate${culture}`] ? new Date(formData[`offSaleDate${culture}`] as string) : null,
      unitOfMeasureValue: (formData[`unitOfMeasureValue${culture}`] as string | undefined) || null,
      unitOfMeasureTitle: (formData[`unitOfMeasureTitle${culture}`] as string | undefined) || null,
    }));

    const openStock = await prisma.$transaction(async (tx) => {
      const item = await tx.workRequestItem.create({ data: { workRequestId } });
      const created = await tx.openStock.create({
        data: {
          sku: (formData.skuNumber as string | undefined)?.trim() || "",
          ...(isDraft ? { status: "DRAFT" } : {}),
          stamp: (formData.stamp as Stamp | undefined) || null,
          offSaleMessage: (formData.offSaleMessage as OffSaleMessage | undefined) || null,
          isPdpRequested: Boolean(formData.isPdpRequested),
          pdpWorkRequest: (formData.pdpWorkRequest as string | undefined) || null,
          notes: (formData.notes as string | undefined)?.trim() || null,
          categorySuggestions: Array.isArray(categorySuggestions)
            ? categorySuggestions.map((value: unknown) => String(value).trim()).filter(Boolean).join("\n") || null
            : null,
          dietaryNeedFacets: Array.isArray(dietaryNeedFacets)
            ? dietaryNeedFacets.map((value: unknown) => String(value).trim()).filter(Boolean).join("\n") || null
            : null,
          imageSkusUS: (formData.imageSkusUS as string | undefined)?.trim() || null,
          imageHeroPathUS: (formData.imageHeroPathUS as string | undefined)?.trim() || null,
          imageGlamourPathsUS: (formData.imageGlamourPathsUS as string | undefined)?.trim() || null,
          imageSkusCA: (formData.imageSkusCA as string | undefined)?.trim() || null,
          imageHeroPathCA: (formData.imageHeroPathCA as string | undefined)?.trim() || null,
          imageGlamourPathsCA: (formData.imageGlamourPathsCA as string | undefined)?.trim() || null,
          labelInfoUS: (formData.labelInfoUS as string | undefined)?.trim() || null,
          labelPackagingPathUS: (formData.labelPackagingPathUS as string | undefined)?.trim() || null,
          labelPackagingPathCA: (formData.labelPackagingPathCA as string | undefined)?.trim() || null,
          workRequestItemId: item.id,
          content: { create: cultureContexts },
          recommendedProducts: {
            create: (recommendedProducts as string[])
              .map((s) => s.trim())
              .filter(Boolean)
              .map((s) => ({ recommendedSku: s })),
          },
          accessories: {
            create: (accessories as string[])
              .map((s) => s.trim())
              .filter(Boolean)
              .map((s) => ({ accessorySku: s })),
          },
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
          entityId: created.id,
          snapshot: created,
          changeReason: isDraft ? "Initial Open Stock SKU draft" : "Initial Open Stock SKU",
        },
        tx
      );

      await logWorkRequestActivity(
        {
          workRequestId,
          action: "work-item.created",
          entityType: "open-stock-sku",
          entityId: created.id,
          title: isDraft ? "Open Stock SKU draft saved" : "Open Stock SKU added",
          description: isDraft
            ? "Draft saved"
            : String(formData.skuNumber),
          metadata: {
            sku: formData.skuNumber,
            productName: formData.productName,
            cultures,
            version: revision.version,
            draft: isDraft,
          },
        },
        tx
      );

      return created;
    });

    return NextResponse.json(openStock, { status: 201 });
  } catch (error) {
    console.error("Failed to create OpenStock SKU", error);
    return NextResponse.json({ message: "Server error" }, { status: 500 });
  }
}
