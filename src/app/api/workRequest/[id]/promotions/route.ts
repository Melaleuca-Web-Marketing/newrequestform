export const runtime = "nodejs";

import { NextResponse } from "next/server";
import prisma from "../../../../../../lib/prisma";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import { createWorkItemRevision } from "@/lib/workItemRevisions";
import {
  buildPromoWorkbookSnapshot,
  storePromoWorkbookFile,
} from "@/lib/promoWorkbookFiles";

const PROMOTION_KINDS = new Set(["INCREMENTAL_PROMO", "COUPON_PROMO"]);

function getWorkbookRevisionEntityType(kind: string) {
  return kind === "COUPON_PROMO" ? "coupon-promo-workbook" : "upload-promo";
}

function getWorkbookLabels(kind: string) {
  return kind === "COUPON_PROMO"
    ? {
        initialReason: "Initial coupon / promo workbook upload",
        title: "Coupon / Promo workbook uploaded",
      }
    : {
        initialReason: "Initial workbook upload",
        title: "Incremental promo workbook uploaded",
      };
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const workRequestId = Number(id);
  if (!Number.isFinite(workRequestId)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const uploads = await prisma.promotionUpload.findMany({
    where: { workRequestId },
    orderBy: { uploadedAt: "desc" },
  });

  return NextResponse.json(uploads);
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const workRequestId = Number(id);
    if (!Number.isFinite(workRequestId)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    const form = await req.formData();
    const kind = String(form.get("kind") || "");
    const file = form.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "Missing file" }, { status: 400 });
    }
    if (!PROMOTION_KINDS.has(kind)) {
      return NextResponse.json({ error: "Invalid kind" }, { status: 400 });
    }
    const labels = getWorkbookLabels(kind);

    const storedFile = await storePromoWorkbookFile({
      workRequestId,
      kind: kind as "INCREMENTAL_PROMO" | "COUPON_PROMO",
      file,
    });

    const rec = await prisma.$transaction(async (tx) => {
      const upload = await tx.promotionUpload.create({
        data: {
          workRequestId,
          kind: kind as "INCREMENTAL_PROMO" | "COUPON_PROMO",
          fileName: storedFile.fileName,
          mimeType: storedFile.mimeType,
          sizeBytes: storedFile.sizeBytes,
          storagePath: storedFile.storagePath,
        },
      });

      const revision = await createWorkItemRevision(
        {
          workRequestId,
          entityType: getWorkbookRevisionEntityType(kind),
          entityId: upload.id,
          snapshot: buildPromoWorkbookSnapshot(upload),
          changeReason: labels.initialReason,
        },
        tx
      );

      await logWorkRequestActivity(
        {
          workRequestId,
          action: "work-item.created",
          entityType: getWorkbookRevisionEntityType(kind),
          entityId: upload.id,
          title: labels.title,
          description: `${upload.fileName} saved as version ${revision.version}`,
          metadata: {
            kind: upload.kind,
            fileName: upload.fileName,
            sizeBytes: upload.sizeBytes,
            version: revision.version,
          },
        },
        tx
      );

      return upload;
    });

    return NextResponse.json({ ok: true, upload: rec }, { status: 201 });
  } catch (err) {
    console.error("Upload error", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Upload failed" },
      { status: 500 }
    );
  }
}
