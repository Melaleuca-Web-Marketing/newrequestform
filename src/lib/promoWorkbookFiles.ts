import type { PromotionKind, PromotionUpload } from "@prisma/client";
import { promises as fs } from "fs";
import path from "path";
import { requestFormUploadsRoot } from "./requestFormUploads.server";

const WORKBOOK_EXTENSIONS = new Set([".xls", ".xlsx", ".xlsm"]);

export type StoredPromoWorkbook = {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
};

export function cleanPromoWorkbookFileName(fileName: string) {
  const cleaned = fileName.replace(/[^\w.\- ]+/g, "_").trim();
  return cleaned || "incremental-promo-workbook.xlsx";
}

export function assertPromoWorkbookFile(file: File) {
  const extension = path.extname(file.name).toLowerCase();
  if (!WORKBOOK_EXTENSIONS.has(extension)) {
    throw new Error("Upload an Excel workbook (.xlsx, .xls, or .xlsm).");
  }
}

export async function storePromoWorkbookFile({
  workRequestId,
  kind,
  file,
}: {
  workRequestId: number;
  kind: PromotionKind;
  file: File;
}): Promise<StoredPromoWorkbook> {
  assertPromoWorkbookFile(file);

  const uploadDir = path.join(requestFormUploadsRoot(), "promo-workbooks", String(workRequestId));
  await fs.mkdir(uploadDir, { recursive: true });

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const safeName = cleanPromoWorkbookFileName(file.name).replace(/\s+/g, "_");
  const storedName = `${kind}_${Date.now()}_${safeName}`;
  const storagePath = path.join(uploadDir, storedName);

  await fs.writeFile(storagePath, buffer);

  return {
    fileName: file.name,
    mimeType: file.type || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    sizeBytes: buffer.length,
    storagePath,
  };
}

export function buildPromoWorkbookSnapshot(upload: PromotionUpload) {
  return {
    id: upload.id,
    workRequestId: upload.workRequestId,
    kind: upload.kind,
    fileName: upload.fileName,
    mimeType: upload.mimeType,
    sizeBytes: upload.sizeBytes,
    storagePath: upload.storagePath,
    uploadedAt: upload.uploadedAt.toISOString(),
  };
}
