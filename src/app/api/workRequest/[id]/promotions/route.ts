export const runtime = "nodejs";

import { NextResponse } from "next/server";
import prisma from "../../../../../../lib/prisma";
import { promises as fs } from "fs";
import path from "path";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import { createWorkItemRevision } from "@/lib/workItemRevisions";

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
    if (!["INCREMENTAL_PROMO"].includes(kind)) {
      return NextResponse.json({ error: "Invalid kind" }, { status: 400 });
    }

    const uploadDir = path.join(process.cwd(), "uploads");
    await fs.mkdir(uploadDir, { recursive: true });

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const safeName = file.name.replace(/[^\w.\-]+/g, "_");
    const outName = `${workRequestId}_${kind}_${Date.now()}_${safeName}`;
    const outPath = path.join(uploadDir, outName);
    await fs.writeFile(outPath, buffer);

    const rec = await prisma.$transaction(async (tx) => {
      const upload = await tx.promotionUpload.create({
        data: {
          workRequestId,
          kind: kind as "INCREMENTAL_PROMO",
          fileName: file.name,
          mimeType: file.type || "application/octet-stream",
          sizeBytes: buffer.length,
          storagePath: outPath,
        },
      });

      const revision = await createWorkItemRevision(
        {
          workRequestId,
          entityType: "upload-promo",
          entityId: upload.id,
          snapshot: upload,
          changeReason: "Initial promo upload",
        },
        tx
      );

      await logWorkRequestActivity(
        {
          workRequestId,
          action: "work-item.created",
          entityType: "upload-promo",
          entityId: upload.id,
          title: "Incremental promo uploaded",
          description: upload.fileName,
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
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
