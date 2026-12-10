import type { EmailRequest, EmailRequestSendListAttachment } from "@prisma/client";
import { promises as fs } from "fs";
import path from "path";
import { requestFormUploadsRoot } from "./requestFormUploads.server";
import { extractRichTextImages, richTextToPlainText, sanitizeRichTextHtml } from "@/lib/richText";

export type StoredEmailRequestFile = {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
};

export type EmailRequestWithDetails = EmailRequest & {
  markets: { market: string }[];
  cultures: { cultureCode: string }[];
  assets: { id: number; orderIndex: number; imagePath: string | null; linkTo: string | null }[];
  sendListAttachments: EmailRequestSendListAttachment[];
};

export function cleanEmailRequestFileName(fileName: string) {
  const cleaned = fileName.replace(/[^\w.\- ]+/g, "_").trim();
  return cleaned || "email-send-list";
}

export async function storeEmailSendListAttachment({
  workRequestId,
  file,
}: {
  workRequestId: number;
  file: File;
}): Promise<StoredEmailRequestFile> {
  const uploadDir = path.join(requestFormUploadsRoot(), "email-requests", String(workRequestId));
  await fs.mkdir(uploadDir, { recursive: true });

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const safeName = cleanEmailRequestFileName(file.name).replace(/\s+/g, "_");
  const storagePath = path.join(uploadDir, `${Date.now()}_${safeName}`);

  await fs.writeFile(storagePath, buffer);

  return {
    fileName: file.name,
    mimeType: file.type || "application/octet-stream",
    sizeBytes: buffer.length,
    storagePath,
  };
}

export function buildEmailRequestSnapshot(item: EmailRequestWithDetails) {
  const bodyHtml = sanitizeRichTextHtml(item.bodyCopy);

  return {
    id: item.id,
    workRequestId: item.workRequestId,
    emailName: item.emailName,
    requestorName: item.requestorName,
    sendDate: item.sendDate?.toISOString() ?? null,
    subject: item.subject,
    preheader: item.preheader,
    bodyCopy: bodyHtml || null,
    bodyText: richTextToPlainText(item.bodyCopy) || null,
    bodyImages: extractRichTextImages(item.bodyCopy),
    deptBilled: item.deptBilled,
    sendList: item.sendList,
    sendFrom: item.sendFrom,
    sendBasedOnCustomerPreferences: item.sendBasedOnCustomerPreferences,
    markets: item.markets.map((market) => market.market),
    cultures: item.cultures.map((culture) => culture.cultureCode),
    assets: item.assets.map((asset) => ({
      id: asset.id,
      imagePath: asset.imagePath,
      linkTo: asset.linkTo,
      orderIndex: asset.orderIndex,
    })),
    sendListAttachments: item.sendListAttachments.map((attachment) => ({
      id: attachment.id,
      fileName: attachment.fileName,
      mimeType: attachment.mimeType,
      sizeBytes: attachment.sizeBytes,
      storagePath: attachment.storagePath,
      uploadedAt: attachment.uploadedAt.toISOString(),
    })),
  };
}

export function serializeEmailRequest(item: EmailRequestWithDetails) {
  return {
    ...item,
    sendDate: item.sendDate?.toISOString() ?? null,
    sendListAttachments: item.sendListAttachments.map((attachment) => ({
      ...attachment,
      uploadedAt: attachment.uploadedAt.toISOString(),
    })),
  };
}
