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
    const { data, recommendedProducts = [], accessories = [] } = body ?? {};

    if (!data?.skuNumber || !data?.productName || !Array.isArray(data?.cultures) || data.cultures.length === 0) {
      return NextResponse.json(
        { message: "skuNumber, productName, and at least one culture are required" },
        { status: 400 }
      );
    }

    const cultures: string[] = data.cultures;

    const cultureContexts = cultures.map((culture: string) => ({
      culture: culture as Culture,
      productName: data.productName as string,
      shortDescription:
        (data[`shortDescription${culture}`] as string | undefined) ||
        (data.shortDescriptionenUS as string | undefined) ||
        null,
      longDescription: (data.longDescription as string | undefined) || null,
      savingsAmount: parseFloat(data[`savingsAmount${culture}`] as string) || 0,
      onSaleDate: data[`onSaleDate${culture}`] ? new Date(data[`onSaleDate${culture}`] as string) : null,
      offSaleDate: data[`offSaleDate${culture}`] ? new Date(data[`offSaleDate${culture}`] as string) : null,
      unitOfMeasureValue: (data[`unitOfMeasureValue${culture}`] as string | undefined) || null,
      unitOfMeasureTitle: (data[`unitOfMeasureTitle${culture}`] as string | undefined) || null,
    }));

    const openStock = await prisma.$transaction(async (tx) => {
      const item = await tx.workRequestItem.create({ data: { workRequestId } });
      const created = await tx.openStock.create({
        data: {
          sku: data.skuNumber as string,
          stamp: (data.stamp as Stamp | undefined) || null,
          offSaleMessage: (data.offSaleMessage as OffSaleMessage | undefined) || null,
          isPdpRequested: Boolean(data.isPdpRequested),
          pdpWorkRequest: (data.pdpWorkRequest as string | undefined) || null,
          notes: (data.notes as string | undefined)?.trim() || null,
          imageSkusUS: (data.imageSkusUS as string | undefined)?.trim() || null,
          imageHeroPathUS: (data.imageHeroPathUS as string | undefined)?.trim() || null,
          imageGlamourPathsUS: (data.imageGlamourPathsUS as string | undefined)?.trim() || null,
          imageSkusCA: (data.imageSkusCA as string | undefined)?.trim() || null,
          imageHeroPathCA: (data.imageHeroPathCA as string | undefined)?.trim() || null,
          imageGlamourPathsCA: (data.imageGlamourPathsCA as string | undefined)?.trim() || null,
          labelInfoUS: (data.labelInfoUS as string | undefined)?.trim() || null,
          labelPackagingPathUS: (data.labelPackagingPathUS as string | undefined)?.trim() || null,
          labelPackagingPathCA: (data.labelPackagingPathCA as string | undefined)?.trim() || null,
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
          changeReason: "Initial Open Stock SKU",
        },
        tx
      );

      await logWorkRequestActivity(
        {
          workRequestId,
          action: "work-item.created",
          entityType: "open-stock-sku",
          entityId: created.id,
          title: "Open Stock SKU added",
          description: String(data.skuNumber),
          metadata: {
            sku: data.skuNumber,
            productName: data.productName,
            cultures,
            version: revision.version,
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
