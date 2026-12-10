import type { PdpRequest, PdpRequestAttachment } from "@prisma/client";
import { promises as fs } from "fs";
import path from "path";
import { requestFormUploadsRoot } from "./requestFormUploads.server";
import { extractRichTextImages, richTextToPlainText, sanitizeRichTextHtml } from "@/lib/richText";

export type StoredPdpAttachment = {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
};

export type PdpRequestWithAttachments = PdpRequest & {
  attachments: PdpRequestAttachment[];
};

export function cleanPdpAttachmentFileName(fileName: string) {
  const cleaned = fileName.replace(/[^\w.\- ]+/g, "_").trim();
  return cleaned || "pdp-attachment";
}

export async function storePdpAttachment({
  workRequestId,
  file,
}: {
  workRequestId: number;
  file: File;
}): Promise<StoredPdpAttachment> {
  const uploadDir = path.join(requestFormUploadsRoot(), "pdp-requests", String(workRequestId));
  await fs.mkdir(uploadDir, { recursive: true });

  const buffer = Buffer.from(await file.arrayBuffer());
  const safeName = cleanPdpAttachmentFileName(file.name).replace(/\s+/g, "_");
  const storagePath = path.join(uploadDir, `${Date.now()}_${safeName}`);

  await fs.writeFile(storagePath, buffer);

  return {
    fileName: file.name,
    mimeType: file.type || "application/octet-stream",
    sizeBytes: buffer.length,
    storagePath,
  };
}

export function parsePdpList(value: string | null | undefined) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return parsed.map((item) => String(item).trim()).filter(Boolean);
    }
  } catch {
    // Fall back to legacy/newline-delimited values.
  }
  return value
    .split(/\r?\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function buildPdpRequestSnapshot(item: PdpRequestWithAttachments) {
  const pageSectionsHtml = sanitizeRichTextHtml(item.pageSectionsHtml);

  return {
    id: item.id,
    workRequestId: item.workRequestId,
    title: item.title,
    sku: item.sku,
    productName: item.productName,
    requestType: item.requestType,
    markets: parsePdpList(item.markets),
    cultures: parsePdpList(item.cultures),
    existingPdpUrl: item.existingPdpUrl,
    referenceUrl: item.referenceUrl,
    designLink: item.designLink,
    useSameAsUs: item.useSameAsUs,
    pageSectionsHtml: pageSectionsHtml || null,
    pageSectionsText: richTextToPlainText(item.pageSectionsHtml) || null,
    pageSectionImages: extractRichTextImages(item.pageSectionsHtml),
    notes: item.notes,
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

export function serializePdpRequest(item: PdpRequestWithAttachments) {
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
