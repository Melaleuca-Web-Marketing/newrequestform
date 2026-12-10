import type { GeneralWebRequest, GeneralWebRequestAttachment } from "@prisma/client";
import { promises as fs } from "fs";
import path from "path";
import { requestFormUploadsRoot } from "./requestFormUploads.server";
import { extractRichTextImages, richTextToPlainText, sanitizeRichTextHtml } from "@/lib/richText";

export type StoredGeneralWebAttachment = {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
};

export type GeneralWebRequestWithAttachments = GeneralWebRequest & {
  attachments: GeneralWebRequestAttachment[];
};

export function cleanGeneralWebAttachmentFileName(fileName: string) {
  const cleaned = fileName.replace(/[^\w.\- ]+/g, "_").trim();
  return cleaned || "general-web-attachment";
}

export async function storeGeneralWebAttachment({
  workRequestId,
  file,
}: {
  workRequestId: number;
  file: File;
}): Promise<StoredGeneralWebAttachment> {
  const uploadDir = path.join(requestFormUploadsRoot(), "general-web-requests", String(workRequestId));
  await fs.mkdir(uploadDir, { recursive: true });

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const safeName = cleanGeneralWebAttachmentFileName(file.name).replace(/\s+/g, "_");
  const storagePath = path.join(uploadDir, `${Date.now()}_${safeName}`);

  await fs.writeFile(storagePath, buffer);

  return {
    fileName: file.name,
    mimeType: file.type || "application/octet-stream",
    sizeBytes: buffer.length,
    storagePath,
  };
}

export function buildGeneralWebRequestSnapshot(item: GeneralWebRequestWithAttachments) {
  const detailsHtml = sanitizeRichTextHtml(item.detailsHtml);

  return {
    id: item.id,
    workRequestId: item.workRequestId,
    title: item.title,
    detailsHtml: detailsHtml || null,
    detailsText: richTextToPlainText(item.detailsHtml) || null,
    detailsImages: extractRichTextImages(item.detailsHtml),
    imagePaths: item.imagePaths,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
    attachments: item.attachments.map((attachment) => ({
      id: attachment.id,
      fileName: attachment.fileName,
      mimeType: attachment.mimeType,
      sizeBytes: attachment.sizeBytes,
      storagePath: attachment.storagePath,
      uploadedAt: attachment.uploadedAt.toISOString(),
    })),
  };
}

export function serializeGeneralWebRequest(item: GeneralWebRequestWithAttachments) {
  return {
    ...item,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
    attachments: item.attachments.map((attachment) => ({
      ...attachment,
      uploadedAt: attachment.uploadedAt.toISOString(),
    })),
  };
}
