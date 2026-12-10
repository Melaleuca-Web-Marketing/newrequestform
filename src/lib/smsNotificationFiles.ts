import type {
  SmsNotification,
  SmsNotificationMessageVariant,
  SmsNotificationSendListAttachment,
} from "@prisma/client";
import { promises as fs } from "fs";
import path from "path";
import { requestFormUploadsRoot } from "./requestFormUploads.server";

export type StoredSmsNotificationFile = {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
};

export type SmsNotificationWithDetails = SmsNotification & {
  markets: { market: string }[];
  cultures: { cultureCode: string }[];
  messageVariants: SmsNotificationMessageVariant[];
  sendListAttachments: SmsNotificationSendListAttachment[];
};

export function cleanSmsNotificationFileName(fileName: string) {
  const cleaned = fileName.replace(/[^\w.\- ]+/g, "_").trim();
  return cleaned || "sms-send-list";
}

export async function storeSmsSendListAttachment({
  workRequestId,
  file,
}: {
  workRequestId: number;
  file: File;
}): Promise<StoredSmsNotificationFile> {
  const uploadDir = path.join(
    requestFormUploadsRoot(),
    "sms-notifications",
    String(workRequestId)
  );
  await fs.mkdir(uploadDir, { recursive: true });

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const safeName = cleanSmsNotificationFileName(file.name).replace(/\s+/g, "_");
  const storagePath = path.join(uploadDir, `${Date.now()}_${safeName}`);

  await fs.writeFile(storagePath, buffer);

  return {
    fileName: file.name,
    mimeType: file.type || "application/octet-stream",
    sizeBytes: buffer.length,
    storagePath,
  };
}

export function buildSmsNotificationSnapshot(item: SmsNotificationWithDetails) {
  return {
    id: item.id,
    workRequestId: item.workRequestId,
    campaignName: item.campaignName,
    deliveryMethod: item.deliveryMethod,
    requestorName: item.requestorName,
    sendDate: item.sendDate?.toISOString() ?? null,
    sendList: item.sendList,
    smsNeeded: item.smsNeeded,
    title: item.title,
    subtitle: item.subtitle,
    bodyCopy: item.bodyCopy,
    characterCount: item.bodyCopy.length,
    ctaLink: item.ctaLink,
    pushTitle: item.pushTitle,
    pushSubtitle: item.pushSubtitle,
    pushBodyCopy: item.pushBodyCopy,
    pushCtaLink: item.pushCtaLink,
    markets: item.markets.map((market) => market.market),
    cultures: item.cultures.map((culture) => culture.cultureCode),
    messageVariants: item.messageVariants.map((variant) => ({
      id: variant.id,
      market: variant.market,
      title: variant.title,
      subtitle: variant.subtitle,
      bodyCopy: variant.bodyCopy,
      characterCount: variant.bodyCopy.length,
      ctaLink: variant.ctaLink,
      pushTitle: variant.pushTitle,
      pushSubtitle: variant.pushSubtitle,
      pushBodyCopy: variant.pushBodyCopy,
      pushCtaLink: variant.pushCtaLink,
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

export function serializeSmsNotification(item: SmsNotificationWithDetails) {
  return {
    ...item,
    sendDate: item.sendDate?.toISOString() ?? null,
    sendListAttachments: item.sendListAttachments.map((attachment) => ({
      ...attachment,
      uploadedAt: attachment.uploadedAt.toISOString(),
    })),
  };
}
