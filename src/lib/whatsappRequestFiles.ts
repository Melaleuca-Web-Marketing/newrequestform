import type {
  WhatsappRequest,
  WhatsappRequestSendListAttachment,
} from "@prisma/client";
import { promises as fs } from "fs";
import path from "path";
import { requestFormUploadsRoot } from "./requestFormUploads.server";

export type StoredWhatsappRequestFile = {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
};

export type WhatsappRequestWithDetails = WhatsappRequest & {
  markets: { market: string }[];
  cultures: { cultureCode: string }[];
  sendListAttachments: WhatsappRequestSendListAttachment[];
};

export function cleanWhatsappRequestFileName(fileName: string) {
  const cleaned = fileName.replace(/[^\w.\- ]+/g, "_").trim();
  return cleaned || "whatsapp-send-list";
}

export async function storeWhatsappSendListAttachment({
  workRequestId,
  file,
}: {
  workRequestId: number;
  file: File;
}): Promise<StoredWhatsappRequestFile> {
  const uploadDir = path.join(
    requestFormUploadsRoot(),
    "whatsapp-requests",
    String(workRequestId)
  );
  await fs.mkdir(uploadDir, { recursive: true });

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const safeName = cleanWhatsappRequestFileName(file.name).replace(/\s+/g, "_");
  const storagePath = path.join(uploadDir, `${Date.now()}_${safeName}`);

  await fs.writeFile(storagePath, buffer);

  return {
    fileName: file.name,
    mimeType: file.type || "application/octet-stream",
    sizeBytes: buffer.length,
    storagePath,
  };
}

export function buildWhatsappRequestSnapshot(item: WhatsappRequestWithDetails) {
  return {
    id: item.id,
    workRequestId: item.workRequestId,
    sendDate: item.sendDate?.toISOString() ?? null,
    requestorName: item.requestorName,
    messageTitle: item.messageTitle,
    messageName: item.messageName,
    country: item.country,
    language: item.language,
    departmentBilled: item.departmentBilled,
    sendList: item.sendList,
    attributes: item.attributes,
    bodyCopy: item.bodyCopy,
    autoReplyMessage: item.autoReplyMessage,
    imageHeadline: item.imageHeadline,
    imageInstructions: item.imageInstructions,
    imagePath: item.imagePath,
    cta: item.cta,
    linkTo: item.linkTo,
    acceptedKeywords: item.acceptedKeywords,
    internalNotes: item.internalNotes,
    markets: item.markets.map((market) => market.market),
    cultures: item.cultures.map((culture) => culture.cultureCode),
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

export function serializeWhatsappRequest(item: WhatsappRequestWithDetails) {
  return {
    ...item,
    sendDate: item.sendDate?.toISOString() ?? null,
    sendListAttachments: item.sendListAttachments.map((attachment) => ({
      ...attachment,
      uploadedAt: attachment.uploadedAt.toISOString(),
    })),
  };
}
