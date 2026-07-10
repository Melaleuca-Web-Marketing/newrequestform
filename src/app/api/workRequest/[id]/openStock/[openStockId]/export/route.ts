import { NextResponse } from "next/server";
import prisma from "../../../../../../../../lib/prisma";
import {
  buildOpenStockExcelExport,
  openStockExportFileName,
} from "@/lib/openStock/export";
import { buildOpenStockPdfExport } from "@/lib/openStock/pdfExport";
import { canAccessWorkRequestId } from "@/lib/workRequestAccess.server";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; openStockId: string }> }
) {
  try {
    const { id, openStockId } = await params;
    const workRequestId = Number(id);
    const itemId = Number(openStockId);
    const format = new URL(request.url).searchParams.get("format") === "xlsx" ? "xlsx" : "pdf";

    if (!Number.isFinite(workRequestId) || !Number.isFinite(itemId)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    if (!(await canAccessWorkRequestId(workRequestId))) {
      return NextResponse.json({ error: "Open Stock item not found" }, { status: 404 });
    }

    const item = await prisma.openStock.findFirst({
      where: {
        id: itemId,
        workRequestItem: { workRequestId },
      },
      include: {
        content: { orderBy: { culture: "asc" } },
        accessories: true,
        recommendedProducts: true,
        workRequestItem: {
          include: {
            workRequest: true,
          },
        },
      },
    });

    if (!item) {
      return NextResponse.json({ error: "Open Stock item not found" }, { status: 404 });
    }

    const latestRevision = await prisma.workItemRevision.aggregate({
      where: {
        workRequestId,
        entityType: "open-stock-sku",
        entityId: String(itemId),
      },
      _max: { version: true },
    });
    const currentVersion = latestRevision._max.version ?? 1;
    const fileName = openStockExportFileName(item, format);
    const buffer =
      format === "xlsx"
        ? await buildOpenStockExcelExport({ item, currentVersion })
        : buildOpenStockPdfExport({ item, currentVersion });

    return new Response(buffer, {
      headers: {
        "Content-Type":
          format === "xlsx"
            ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            : "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Open Stock export error:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
