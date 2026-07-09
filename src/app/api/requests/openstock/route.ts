import prisma from "../../../../../lib/prisma";
import { NextResponse } from "next/server";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import { createWorkItemRevision } from "@/lib/workItemRevisions";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    console.log(body);

    // Create OpenStockCultureContext records for each selected culture
    const cultureContext = (body.data.cultures || []).map((culture: string) => {
      return {
        culture,
        productName: body.data.productName,
        shortDescription: body.data.shortDescription,
        longDescription:
          body.data[`longDescription${culture}`] || body.data.longDescription,
        savingsAmount: body.data[`savingsAmount${culture}`],
        onSaleDate: body.data[`onSaleDate${culture}`]
          ? new Date(body.data[`onSaleDate${culture}`])
          : null,
        offSaleDate: body.data[`offSaleDate${culture}`]
          ? new Date(body.data[`offSaleDate${culture}`])
          : null,
        unitOfMeasureTitle: body.data[`unitOfMeasureTitle${culture}`],
        unitOfMeasureValue: body.data[`unitOfMeasureValue${culture}`],
      };
    });

    // Create Recommended Product records for each listed recommended product
    const newOpenStockRecommended = (body.recommendedProducts || []).map(
      (product: string) => {
        return {
          recommendedSku: product,
        };
      }
    );

    // Create Accessory records for each listed accessory
    const newOpenStockAccessories = (body.accessories || []).map(
      (product: string) => {
        return {
          accessorySku: product,
        };
      }
    );

    const newOpenStock = await prisma.$transaction(async (tx) => {
      const created = await tx.openStock.create({
        data: {
          sku: body.data.skuNumber,
          stamp: body.data.stamp,
          offSaleMessage: body.data.offSaleMessage,
          isPdpRequested: Boolean(body.data.isPdpRequested),
          pdpWorkRequest: body.data.pdpWorkRequest || null,
          status: "NEW",
          notes: body.data.notes || "",
          categorySuggestions: Array.isArray(body.categorySuggestions)
            ? body.categorySuggestions.map((value: unknown) => String(value).trim()).filter(Boolean).join("\n") || null
            : null,
          dietaryNeedFacets: Array.isArray(body.dietaryNeedFacets)
            ? body.dietaryNeedFacets.map((value: unknown) => String(value).trim()).filter(Boolean).join("\n") || null
            : null,
          content: {
            create: cultureContext,
          },
          recommendedProducts: {
            create: newOpenStockRecommended,
          },
          accessories: {
            create: newOpenStockAccessories,
          },
          workRequestItem: {
            create: {
              workRequestId: body.workRequestNumber,
            },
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
          workRequestId: Number(body.workRequestNumber),
          entityType: "open-stock-sku",
          entityId: created.id,
          snapshot: created,
          changeReason: "Initial Open Stock SKU",
        },
        tx
      );

      await logWorkRequestActivity(
        {
          workRequestId: Number(body.workRequestNumber),
          action: "work-item.created",
          entityType: "open-stock-sku",
          entityId: created.id,
          title: "Open Stock SKU added",
          description: String(body.data.skuNumber),
          metadata: {
            sku: body.data.skuNumber,
            productName: body.data.productName,
            cultures: body.data.cultures || [],
            version: revision.version,
          },
        },
        tx
      );

      return created;
    });

    return NextResponse.json(
      { message: "OpenStock request created", openStock: newOpenStock },
      { status: 200 }
    );
  } catch (error) {
    console.log(error);
    return new Response(JSON.stringify({ message: error }), { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const data = await request.json();

    const update = await prisma.$transaction(async (tx) => {
      const existing = await tx.openStock.findUnique({
        where: {
          id: data.id,
        },
        include: {
          workRequestItem: true,
          content: true,
          accessories: true,
          recommendedProducts: true,
        },
      });

      if (!existing) return null;

      const updated = await tx.openStock.update({
        where: {
          id: data.id,
        },
        data: {
          status: data.status,
        },
        include: {
          workRequestItem: true,
        },
      });

      const revision = updated.workRequestItem
        ? await createWorkItemRevision(
            {
              workRequestId: updated.workRequestItem.workRequestId,
              entityType: "open-stock-sku",
              entityId: updated.id,
              snapshot: updated,
              changeReason: "Status changed",
            },
            tx
          )
        : null;

      if (updated.workRequestItem) {
        await logWorkRequestActivity(
          {
            workRequestId: updated.workRequestItem.workRequestId,
            action: "work-item.status-changed",
            entityType: "open-stock-sku",
            entityId: updated.id,
            title: "Open Stock status changed",
            description: `${updated.sku} moved to ${updated.status}`,
            metadata: {
              sku: updated.sku,
              status: updated.status,
              version: revision?.version,
            },
          },
          tx
        );
      }

      return updated;
    });

    if (!update) {
      return new NextResponse(JSON.stringify({ message: "Not found" }), {
        status: 404,
      });
    }

    return new NextResponse(JSON.stringify(update), { status: 200 });
  } catch (error) {
    return new NextResponse(JSON.stringify({ message: error }), {
      status: 500,
    });
  }
}
