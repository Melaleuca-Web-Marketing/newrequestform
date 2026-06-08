import { NextResponse } from "next/server";
import type { PromotionKind } from "@prisma/client";
import prisma from "../../../../../../../lib/prisma";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import {
  createWorkItemRevision,
  normalizeRevisionReason,
} from "@/lib/workItemRevisions";

const PROMOTION_KINDS = new Set(["INCREMENTAL_PROMO"]);

function cleanText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string; uploadId: string }> }
) {
  try {
    const { id, uploadId } = await params;
    const workRequestId = Number(id);
    const itemId = Number(uploadId);

    if (!Number.isFinite(workRequestId) || !Number.isFinite(itemId)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    const body = await req.json();
    const fileName = cleanText(body?.fileName);
    const kind = cleanText(body?.kind);
    const changeReason = normalizeRevisionReason(body?.changeReason);

    if (!fileName) {
      return NextResponse.json({ error: "fileName is required" }, { status: 400 });
    }
    if (!PROMOTION_KINDS.has(kind)) {
      return NextResponse.json({ error: "Invalid kind" }, { status: 400 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.promotionUpload.findFirst({
        where: { id: itemId, workRequestId },
      });

      if (!existing) return null;

      const next = await tx.promotionUpload.update({
        where: { id: itemId },
        data: {
          fileName,
          kind: kind as PromotionKind,
        },
      });

      const revision = await createWorkItemRevision(
        {
          workRequestId,
          entityType: "upload-promo",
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
          entityType: "upload-promo",
          entityId: itemId,
          title: "Incremental promo upload updated",
          description: `${next.fileName} saved as version ${revision.version}`,
          metadata: {
            kind: next.kind,
            fileName: next.fileName,
            version: revision.version,
            changeReason,
          },
        },
        tx
      );

      return next;
    });

    if (!updated) {
      return NextResponse.json({ error: "Upload not found" }, { status: 404 });
    }

    return NextResponse.json({
      ...updated,
      uploadedAt: updated.uploadedAt.toISOString(),
    });
  } catch (error) {
    console.error("Update upload metadata error:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
