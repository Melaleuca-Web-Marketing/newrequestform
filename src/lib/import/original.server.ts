import path from "node:path";
import { stat } from "node:fs/promises";
import prisma from "../../../lib/prisma";
import { importUploadsRoot } from "./stage.server";

/**
 * Access to the file an import row came from. Every uploaded file is kept as it arrived (see stage.server.ts), so anyone reviewing
 * a request can open the exact document. A person can also attach a link to where the file lives outside the app (SharePoint,
 * OneDrive, a shared folder), which "Open original" goes to.
 */

const CONTENT_TYPES: Record<string, string> = {
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".json": "application/json",
};

/** The file's own name: older imports stored a whole path as the name, and a path must never reach a download header. */
export const originalFileName = (sourceFile: string) => sourceFile.split(/[\\/]/).pop()?.trim() || "request";

export type OriginalFile =
  | { ok: true; path: string; fileName: string; contentType: string; size: number }
  | { ok: false; reason: "not-found" | "no-copy" | "invalid" | "missing" };

/** Where the stored copy of an import row's file is, or why it cannot be served. Never returns a path outside the uploads folder. */
export async function readOriginal(rowId: number, root = importUploadsRoot()): Promise<OriginalFile> {
  const row = await prisma.importRow.findUnique({ where: { id: rowId }, select: { storagePath: true, sourceFile: true } });
  if (!row) return { ok: false, reason: "not-found" };
  if (!row.storagePath) return { ok: false, reason: "no-copy" };
  // The stored value is a bare file name inside the uploads folder; anything else is refused rather than trusted.
  const base = path.resolve(root);
  const resolved = path.resolve(base, row.storagePath);
  if (path.basename(row.storagePath) !== row.storagePath || !resolved.startsWith(base + path.sep)) return { ok: false, reason: "invalid" };
  try {
    const info = await stat(resolved);
    if (!info.isFile()) return { ok: false, reason: "missing" };
    const fileName = originalFileName(row.sourceFile);
    return { ok: true, path: resolved, fileName, contentType: CONTENT_TYPES[path.extname(fileName).toLowerCase()] ?? "application/octet-stream", size: info.size };
  } catch {
    return { ok: false, reason: "missing" };
  }
}

/** A Content-Disposition value that carries the real name for any browser and a plain ASCII fallback for old ones. */
export function attachmentHeader(fileName: string) {
  const fallback = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

export class InvalidOriginalLink extends Error {}

/** A web link people can open: http or https only, so nothing like javascript: or file: is ever stored or shown as a link. */
export function cleanOriginalLink(value: string): string {
  const text = value.trim();
  if (!text) return "";
  if (text.length > 2000) throw new InvalidOriginalLink("Enter a link of 2000 characters or fewer.");
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new InvalidOriginalLink("Enter a full link, starting with https://");
  }
  if (!["http:", "https:"].includes(url.protocol)) throw new InvalidOriginalLink("Enter a full http or https link.");
  return url.toString();
}

/** The links for a set of file hashes, keyed by hash. */
export async function originalLinks(hashes: string[]): Promise<Map<string, string>> {
  if (!hashes.length) return new Map();
  const links = await prisma.importFileLink.findMany({ where: { fileHash: { in: [...new Set(hashes)] } } });
  return new Map(links.map((l) => [l.fileHash, l.originalUrl]));
}

/**
 * Set (or, with an empty link, clear) the link for the file an import row came from. The link belongs to the file, so every request
 * in that workbook shares it. Nothing on the import rows changes, so no build checkoff is disturbed. Returns the stored link, or
 * null when the row does not exist.
 */
export async function setOriginalLink(rowId: number, value: string, actorEmail: string): Promise<string | null> {
  const row = await prisma.importRow.findUnique({ where: { id: rowId }, select: { fileHash: true } });
  if (!row) return null;
  const url = cleanOriginalLink(value);
  if (!url) {
    await prisma.importFileLink.deleteMany({ where: { fileHash: row.fileHash } });
    return "";
  }
  await prisma.importFileLink.upsert({
    where: { fileHash: row.fileHash },
    create: { fileHash: row.fileHash, originalUrl: url, updatedBy: actorEmail },
    update: { originalUrl: url, updatedBy: actorEmail },
  });
  return url;
}
