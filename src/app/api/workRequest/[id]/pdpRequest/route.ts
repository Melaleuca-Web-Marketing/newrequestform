export const runtime = "nodejs";

import { NextResponse } from "next/server";
import prisma from "../../../../../../lib/prisma";
import {
  buildPdpRequestSnapshot,
  serializePdpRequest,
  storePdpAttachment,
} from "@/lib/pdpRequestFiles";
import { sanitizeRichTextHtml } from "@/lib/richText";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import { createWorkItemRevision } from "@/lib/workItemRevisions";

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

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const workRequestId = Number(id);
  if (!Number.isFinite(workRequestId)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const items = await prisma.pdpRequest.findMany({
    where: { workRequestId },
    orderBy: { createdAt: "desc" },
    include: { attachments: { orderBy: { uploadedAt: "desc" } } },
  });

  return NextResponse.json(items.map(serializePdpRequest));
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
    const title = cleanText(form.get("title"));
    const pageSectionsHtml = sanitizeRichTextHtml(cleanText(form.get("pageSectionsHtml")));

    if (!title) {
      return NextResponse.json({ error: "Title is required" }, { status: 400 });
    }

    const storedFiles = await Promise.all(
      getFiles(form).map((file) => storePdpAttachment({ workRequestId, file }))
    );

    const created = await prisma.$transaction(async (tx) => {
      const item = await tx.pdpRequest.create({
        data: {
          workRequestId,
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
          attachments: {
            create: storedFiles.map((file) => ({
              fileName: file.fileName,
              mimeType: file.mimeType,
              sizeBytes: file.sizeBytes,
              storagePath: file.storagePath,
            })),
          },
        },
        include: { attachments: { orderBy: { uploadedAt: "desc" } } },
      });

      const revision = await createWorkItemRevision(
        {
          workRequestId,
          entityType: "pdp-request",
          entityId: item.id,
          snapshot: buildPdpRequestSnapshot(item),
          changeReason: "Initial detail page request",
        },
        tx
      );

      await logWorkRequestActivity(
        {
          workRequestId,
          action: "work-item.created",
          entityType: "pdp-request",
          entityId: item.id,
          title: "Detail page request added",
          description: `${item.title} saved as version ${revision.version}`,
          metadata: {
            version: revision.version,
            attachmentCount: item.attachments.length,
          },
        },
        tx
      );

      return item;
    });

    return NextResponse.json(serializePdpRequest(created), { status: 201 });
  } catch (error) {
    console.error("Create detail page request error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Server error" },
      { status: 500 }
    );
  }
}
