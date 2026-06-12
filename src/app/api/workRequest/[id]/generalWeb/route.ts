export const runtime = "nodejs";

import { NextResponse } from "next/server";
import prisma from "../../../../../../lib/prisma";
import {
  buildGeneralWebRequestSnapshot,
  serializeGeneralWebRequest,
  storeGeneralWebAttachment,
} from "@/lib/generalWebRequestFiles";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import { createWorkItemRevision } from "@/lib/workItemRevisions";
import { sanitizeRichTextHtml } from "@/lib/richText";

function cleanText(value: FormDataEntryValue | null) {
  return typeof value === "string" ? value.trim() : "";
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

  const items = await prisma.generalWebRequest.findMany({
    where: { workRequestId },
    orderBy: { createdAt: "desc" },
    include: { attachments: { orderBy: { uploadedAt: "desc" } } },
  });

  return NextResponse.json(items.map(serializeGeneralWebRequest));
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
    const detailsHtml = sanitizeRichTextHtml(cleanText(form.get("detailsHtml")));
    const imagePaths = cleanText(form.get("imagePaths"));

    if (!title) {
      return NextResponse.json({ error: "Title is required" }, { status: 400 });
    }

    const storedFiles = await Promise.all(
      getFiles(form).map((file) => storeGeneralWebAttachment({ workRequestId, file }))
    );

    const created = await prisma.$transaction(async (tx) => {
      const item = await tx.generalWebRequest.create({
        data: {
          workRequestId,
          title,
          detailsHtml: detailsHtml || null,
          imagePaths: imagePaths || null,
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
          entityType: "general-web-request",
          entityId: item.id,
          snapshot: buildGeneralWebRequestSnapshot(item),
          changeReason: "Initial general web request",
        },
        tx
      );

      await logWorkRequestActivity(
        {
          workRequestId,
          action: "work-item.created",
          entityType: "general-web-request",
          entityId: item.id,
          title: "General web request added",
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

    return NextResponse.json(serializeGeneralWebRequest(created), { status: 201 });
  } catch (error) {
    console.error("Create general web request error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Server error" },
      { status: 500 }
    );
  }
}
