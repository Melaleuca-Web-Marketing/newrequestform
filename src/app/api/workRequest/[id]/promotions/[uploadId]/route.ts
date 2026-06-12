import { NextResponse } from "next/server";
import type { PromotionKind } from "@prisma/client";
import prisma from "../../../../../../../lib/prisma";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import {
  createWorkItemRevision,
  normalizeRevisionReason,
} from "@/lib/workItemRevisions";
import {
  buildPromoWorkbookSnapshot,
  storePromoWorkbookFile,
} from "@/lib/promoWorkbookFiles";

const PROMOTION_KINDS = new Set(["INCREMENTAL_PROMO", "COUPON_PROMO"]);

function getWorkbookRevisionEntityType(kind: string) {
  return kind === "COUPON_PROMO" ? "coupon-promo-workbook" : "upload-promo";
}

function getWorkbookUpdatedTitle(kind: string, fileReplaced: boolean) {
  if (kind === "COUPON_PROMO") {
    return fileReplaced ? "Coupon / Promo workbook replaced" : "Coupon / Promo workbook updated";
  }

  return fileReplaced ? "Incremental promo workbook replaced" : "Incremental promo upload updated";
}

function cleanText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

async function readUpdateRequest(req: Request) {
  const contentType = req.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    const fileValue = form.get("file");

    return {
      fileName: cleanText(form.get("fileName")),
      kind: cleanText(form.get("kind")),
      changeReason: normalizeRevisionReason(form.get("changeReason")),
      file: fileValue instanceof File ? fileValue : null,
    };
  }

  const body = await req.json();
  return {
    fileName: cleanText(body?.fileName),
    kind: cleanText(body?.kind),
    changeReason: normalizeRevisionReason(body?.changeReason),
    file: null,
  };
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

    const update = await readUpdateRequest(req);

    if (!update.fileName && !update.file) {
      return NextResponse.json({ error: "fileName is required" }, { status: 400 });
    }
    if (!PROMOTION_KINDS.has(update.kind)) {
      return NextResponse.json({ error: "Invalid kind" }, { status: 400 });
    }

    const storedFile = update.file
      ? await storePromoWorkbookFile({
          workRequestId,
          kind: update.kind as PromotionKind,
          file: update.file,
        })
      : null;

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.promotionUpload.findFirst({
        where: { id: itemId, workRequestId },
      });

      if (!existing) return null;
      if (update.kind !== existing.kind) {
        throw new Error("Upload type cannot be changed.");
      }

      const next = await tx.promotionUpload.update({
        where: { id: itemId },
        data: {
          fileName: storedFile?.fileName ?? update.fileName,
          kind: update.kind as PromotionKind,
          ...(storedFile
            ? {
                mimeType: storedFile.mimeType,
                sizeBytes: storedFile.sizeBytes,
                storagePath: storedFile.storagePath,
                uploadedAt: new Date(),
              }
            : {}),
        },
      });

      const revision = await createWorkItemRevision(
        {
          workRequestId,
          entityType: getWorkbookRevisionEntityType(next.kind),
          entityId: itemId,
          snapshot: buildPromoWorkbookSnapshot(next),
          changeReason: update.changeReason,
        },
        tx
      );

      await logWorkRequestActivity(
        {
          workRequestId,
          action: "work-item.updated",
          entityType: getWorkbookRevisionEntityType(next.kind),
          entityId: itemId,
          title: getWorkbookUpdatedTitle(next.kind, Boolean(storedFile)),
          description: `${next.fileName} saved as version ${revision.version}`,
          metadata: {
            kind: next.kind,
            fileName: next.fileName,
            sizeBytes: next.sizeBytes,
            version: revision.version,
            changeReason: update.changeReason,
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
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Server error" },
      { status: 500 }
    );
  }
}
