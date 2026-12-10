import { promises as fs } from "fs";
import path from "path";
import { requestFormUploadsRoot } from "./requestFormUploads.server";

export type StoredFeedbackScreenshot = {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
};

export function cleanFeedbackScreenshotFileName(fileName: string) {
  const cleaned = fileName.replace(/[^\w.\- ]+/g, "_").trim();
  return cleaned || "feedback-screenshot";
}

export async function storeFeedbackScreenshot(
  file: File
): Promise<StoredFeedbackScreenshot> {
  const uploadDir = path.join(requestFormUploadsRoot(), "feedback");
  await fs.mkdir(uploadDir, { recursive: true });

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const safeName = cleanFeedbackScreenshotFileName(file.name).replace(/\s+/g, "_");
  const storagePath = path.join(uploadDir, `${Date.now()}_${safeName}`);

  await fs.writeFile(storagePath, buffer);

  return {
    fileName: file.name,
    mimeType: file.type || "application/octet-stream",
    sizeBytes: buffer.length,
    storagePath,
  };
}
