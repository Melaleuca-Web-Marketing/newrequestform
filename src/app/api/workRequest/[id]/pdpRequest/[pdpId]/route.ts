export const runtime = "nodejs";

import { NextResponse } from "next/server";
import prisma from "../../../../../../../lib/prisma";
import {
  buildPdpRequestSnapshot,
  serializePdpRequest,
  storePdpAttachment,
} from "@/lib/pdpRequestFiles";
import { sanitizeRichTextHtml } from "@/lib/richText";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import {
  createWorkItemRevision,
  normalizeRevisionReason,
} from "@/lib/workItemRevisions";

function cleanText(value: FormDataEntryValue | null) {
  return typeof value === "string" ? value.trim() : "";
}

function cleanOptionalText(value: FormDataEntryValue | null) {
  const text = cleanText(value);
  return text || null;
}

function cleanBoolean(value: FormDataEntryValue | null) {
  return value === "true" || value === "on" || value === "1";
}

function getFiles(form: FormData) {
  return form
    .getAll("files")
    .filter((value): value is File => value instanceof File && value.size > 0);
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string; pdpId: string }> }
) {
  try {
    const { id, pdpId } = await params;
    const workRequestId = Number(id);
    const itemId = Number(pdpId);
    if (!Number.isFinite(workRequestId) || !Number.isFinite(itemId)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    const form = await req.formData();
    const title = cleanText(form.get("title"));
    const pageSectionsHtml = sanitizeRichTextHtml(cleanText(form.get("pageSectionsHtml")));
    const changeReason = normalizeRevisionReason(form.get("changeReason"));

    if (!title) {
      return NextResponse.json({ error: "Title is required" }, { status: 400 });
    }

    const storedFiles = await Promise.all(
      getFiles(form).map((file) => storePdpAttachment({ workRequestId, file }))
    );

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.pdpRequest.findFirst({
        where: { id: itemId, workRequestId },
      });

      if (!existing) return null;

      const next = await tx.pdpRequest.update({
        where: { id: itemId },
        data: {
          title,
          sku: cleanOptionalText(form.get("sku")),
          productName: cleanOptionalText(form.get("productName")),
          requestType: cleanOptionalText(form.get("requestType")),
          markets: cleanOptionalText(form.get("markets")),
          cultures: cleanOptionalText(form.get("cultures")),
          existingPdpUrl: cleanOptionalText(form.get("existingPdpUrl")),
          referenceUrl: cleanOptionalText(form.get("referenceUrl")),
          designLink: cleanOptionalText(form.get("designLink")),
          useSameAsUs: cleanBoolean(form.get("useSameAsUs")),
          pageSectionsHtml: pageSectionsHtml || null,
          notes: cleanOptionalText(form.get("notes")),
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
          entityType: "pdp-request",
          entityId: next.id,
          snapshot: buildPdpRequestSnapshot(next),
          changeReason,
        },
        tx
      );

      await logWorkRequestActivity(
        {
          workRequestId,
          action: "work-item.updated",
          entityType: "pdp-request",
          entityId: next.id,
          title: "Detail page request updated",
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
      return NextResponse.json({ error: "Detail page request not found" }, { status: 404 });
    }

    return NextResponse.json(serializePdpRequest(updated));
  } catch (error) {
    console.error("Update detail page request error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Server error" },
      { status: 500 }
    );
  }
}
