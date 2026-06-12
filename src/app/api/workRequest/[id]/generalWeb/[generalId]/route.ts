export const runtime = "nodejs";

import { NextResponse } from "next/server";
import prisma from "../../../../../../../lib/prisma";
import {
  buildGeneralWebRequestSnapshot,
  serializeGeneralWebRequest,
  storeGeneralWebAttachment,
} from "@/lib/generalWebRequestFiles";
import { sanitizeRichTextHtml } from "@/lib/richText";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import {
  createWorkItemRevision,
  normalizeRevisionReason,
} from "@/lib/workItemRevisions";

function cleanText(value: FormDataEntryValue | null) {
  return typeof value === "string" ? value.trim() : "";
}

function getFiles(form: FormData) {
  return form
    .getAll("files")
    .filter((value): value is File => value instanceof File && value.size > 0);
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string; generalId: string }> }
) {
  try {
    const { id, generalId } = await params;
    const workRequestId = Number(id);
    const itemId = Number(generalId);
    if (!Number.isFinite(workRequestId) || !Number.isFinite(itemId)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    const form = await req.formData();
    const title = cleanText(form.get("title"));
    const detailsHtml = sanitizeRichTextHtml(cleanText(form.get("detailsHtml")));
    const imagePaths = cleanText(form.get("imagePaths"));
    const changeReason = normalizeRevisionReason(form.get("changeReason"));

    if (!title) {
      return NextResponse.json({ error: "Title is required" }, { status: 400 });
    }

    const storedFiles = await Promise.all(
      getFiles(form).map((file) => storeGeneralWebAttachment({ workRequestId, file }))
    );

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.generalWebRequest.findFirst({
        where: { id: itemId, workRequestId },
      });

      if (!existing) return null;

      const next = await tx.generalWebRequest.update({
        where: { id: itemId },
        data: {
          title,
          detailsHtml: detailsHtml || null,
          imagePaths: imagePaths || null,
          ...(storedFiles.length
            ? {
                attachments: {
                  create: storedFiles.map((file) => ({
                    fileName: file.fileName,
                    mimeType: file.mimeType,
                    sizeBytes: file.sizeBytes,
                    storagePath: file.storagePath,
                  })),
                },
              }
            : {}),
        },
        include: { attachments: { orderBy: { uploadedAt: "desc" } } },
      });

      const revision = await createWorkItemRevision(
        {
          workRequestId,
          entityType: "general-web-request",
          entityId: next.id,
          snapshot: buildGeneralWebRequestSnapshot(next),
          changeReason,
        },
        tx
      );

      await logWorkRequestActivity(
        {
          workRequestId,
          action: "work-item.updated",
          entityType: "general-web-request",
          entityId: next.id,
          title: "General web request updated",
          description: `${next.title} saved as version ${revision.version}`,
          metadata: {
            version: revision.version,
            attachmentCount: next.attachments.length,
            addedAttachmentCount: storedFiles.length,
            changeReason,
          },
        },
        tx
      );

      return next;
    });

    if (!updated) {
      return NextResponse.json({ error: "General web request not found" }, { status: 404 });
    }

    return NextResponse.json(serializeGeneralWebRequest(updated));
  } catch (error) {
    console.error("Update general web request error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Server error" },
      { status: 500 }
    );
  }
}
