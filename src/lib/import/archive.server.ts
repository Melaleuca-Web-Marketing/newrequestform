import { promises as fs } from "node:fs";
import { z } from "zod";
import prisma from "../../../lib/prisma";
import { cleanOriginalLink, readOriginal } from "./original.server";

/**
 * Keeps a copy of every uploaded request file in SharePoint through a Power Automate flow (POWER_AUTOMATE_IMPORT_ARCHIVE_URL; empty or
 * unset turns it off). The flow takes the file as base64 and returns the link to the SharePoint copy, which becomes the file's link to
 * the original. The local copy stays as the fallback: an import never waits for, or fails because of, the archive. A failed upload is
 * recorded on the file (by its hash) and can be tried again from the review screen.
 */

const TIMEOUT_MS = 60_000;
/** Power Automate's HTTP trigger takes the file as base64, which is a third larger than the file. */
const MAX_BYTES = 20 * 1024 * 1024;
/** An upload still pending after this long did not finish (the server restarted, or the flow never answered). */
const STALLED_MS = 5 * 60_000;
const ARCHIVE_LINK_AUTHOR = "SharePoint archive";

export class ArchiveDisabled extends Error {}
export class ArchiveUnavailable extends Error {}

export const archiveUrl = () => (process.env.POWER_AUTOMATE_IMPORT_ARCHIVE_URL ?? "").trim();
export const archiveEnabled = () => Boolean(archiveUrl());

export interface ArchiveFile {
  fileHash: string;
  fileName: string;
  data: Buffer;
  sprintMonth: string;
  entityType: string;
  sourceModifiedAt: Date | null;
  uploadedBy: string;
}

export type ArchiveState = "PENDING" | "ARCHIVED" | "FAILED";
export interface ArchiveStatus {
  status: ArchiveState;
  attempts: number;
  lastError: string;
  webUrl: string;
  archivedAt: string | null;
}

const FlowResponse = z.object({ webUrl: z.string().min(1), itemId: z.union([z.string(), z.number()]).optional() });

/** The reason an upload failed. Node's fetch says only "fetch failed" and keeps the real reason (a refused connection, a certificate problem) in `cause`. */
const message = (error: unknown) => {
  if (!(error instanceof Error)) return "The upload failed.";
  const cause = error.cause as { code?: string; message?: string } | undefined;
  const detail = cause?.code || cause?.message;
  return (detail && !error.message.includes(detail) ? `${error.message} (${detail})` : error.message).slice(0, 300);
};

function present(record: { status: string; attempts: number; lastError: string; webUrl: string; archivedAt: Date | null; updatedAt: Date }): ArchiveStatus {
  const stalled = record.status === "PENDING" && Date.now() - record.updatedAt.getTime() > STALLED_MS;
  return {
    status: stalled ? "FAILED" : (record.status as ArchiveState),
    attempts: record.attempts,
    lastError: stalled ? "The upload did not finish." : record.lastError,
    webUrl: record.webUrl,
    archivedAt: record.archivedAt?.toISOString() ?? null,
  };
}

/** Where each file's SharePoint upload stands, keyed by file hash. A file that was never sent has no entry. */
export async function archiveStatuses(hashes: string[]): Promise<Map<string, ArchiveStatus>> {
  if (!hashes.length) return new Map();
  const records = await prisma.importFileArchive.findMany({ where: { fileHash: { in: [...new Set(hashes)] } } });
  return new Map(records.map((record) => [record.fileHash, present(record)]));
}

/** Show the SharePoint copy as the file's link, unless a person set a link of their own. */
async function linkToArchive(fileHash: string, webUrl: string) {
  const existing = await prisma.importFileLink.findUnique({ where: { fileHash } });
  if (existing && existing.updatedBy !== ARCHIVE_LINK_AUTHOR) return;
  await prisma.importFileLink.upsert({
    where: { fileHash },
    create: { fileHash, originalUrl: webUrl, updatedBy: ARCHIVE_LINK_AUTHOR },
    update: { originalUrl: webUrl, updatedBy: ARCHIVE_LINK_AUTHOR },
  });
}

/** Send one file to the flow and record the outcome. Never throws: a failure is saved on the file. Does nothing when the archive is off. */
export async function archiveOriginalFile(file: ArchiveFile, { fetchImpl = fetch }: { fetchImpl?: typeof fetch } = {}): Promise<ArchiveStatus | null> {
  const url = archiveUrl();
  if (!url) return null;
  const existing = await prisma.importFileArchive.findUnique({ where: { fileHash: file.fileHash } });
  if (existing?.status === "ARCHIVED") return present(existing);
  const attempts = (existing?.attempts ?? 0) + 1;
  const fail = async (error: unknown) => present(await prisma.importFileArchive.upsert({
    where: { fileHash: file.fileHash },
    create: { fileHash: file.fileHash, status: "FAILED", attempts, lastError: message(error) },
    update: { status: "FAILED", attempts, lastError: message(error), webUrl: "" },
  }));

  if (file.data.length > MAX_BYTES) return fail(new Error(`The file is larger than ${MAX_BYTES / 1024 / 1024} MB.`));
  try {
    const response = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fileName: file.fileName,
        contentBase64: file.data.toString("base64"),
        sprintMonth: file.sprintMonth,
        entityType: file.entityType,
        sourceModifiedAt: file.sourceModifiedAt?.toISOString() ?? "",
        uploadedBy: file.uploadedBy,
        sha256: file.fileHash,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`The flow answered ${response.status}${response.statusText ? ` ${response.statusText}` : ""}.`);
    const parsed = FlowResponse.safeParse(await response.json().catch(() => null));
    if (!parsed.success) throw new Error("The flow did not return a link to the SharePoint copy.");
    let webUrl: string;
    try {
      webUrl = cleanOriginalLink(parsed.data.webUrl);
    } catch {
      throw new Error("The flow returned a link that is not a web address.");
    }
    const saved = await prisma.importFileArchive.upsert({
      where: { fileHash: file.fileHash },
      create: { fileHash: file.fileHash, status: "ARCHIVED", attempts, webUrl, archivedAt: new Date() },
      update: { status: "ARCHIVED", attempts, lastError: "", webUrl, archivedAt: new Date() },
    });
    await linkToArchive(file.fileHash, webUrl);
    return present(saved);
  } catch (error) {
    return fail(error instanceof Error && error.name === "TimeoutError" ? new Error("The flow did not answer in time.") : error);
  }
}

/**
 * Mark files as uploading and send them in the background, so the import answers at once. `done` settles when every upload has finished
 * (callers other than tests ignore it). Files the archive already holds are skipped.
 */
export async function queueArchive(files: ArchiveFile[], options: { fetchImpl?: typeof fetch } = {}): Promise<{ done: Promise<(ArchiveStatus | null)[]> } | null> {
  if (!archiveEnabled() || !files.length) return null;
  const unique = [...new Map(files.map((file) => [file.fileHash, file])).values()];
  const done = await prisma.importFileArchive.findMany({ where: { fileHash: { in: unique.map((file) => file.fileHash) }, status: "ARCHIVED" }, select: { fileHash: true } });
  const archived = new Set(done.map((record) => record.fileHash));
  const todo = unique.filter((file) => !archived.has(file.fileHash));
  for (const file of todo) {
    await prisma.importFileArchive.upsert({
      where: { fileHash: file.fileHash },
      create: { fileHash: file.fileHash, status: "PENDING" },
      update: { status: "PENDING", lastError: "" },
    });
  }
  return { done: Promise.all(todo.map((file) => archiveOriginalFile(file, options))) };
}

/** Send the stored copy of an import row's file to SharePoint again (or for the first time, for a file imported before the archive existed). */
export async function retryArchive(rowId: number, options: { fetchImpl?: typeof fetch; uploadsRoot?: string } = {}): Promise<ArchiveStatus | null> {
  if (!archiveEnabled()) throw new ArchiveDisabled("The SharePoint archive is not set up.");
  const row = await prisma.importRow.findUnique({
    where: { id: rowId },
    select: { fileHash: true, sourceFile: true, sprintMonth: true, entityType: true, sourceModifiedAt: true, batch: { select: { uploadedBy: true } } },
  });
  if (!row) return null;
  const held = await prisma.importFileArchive.findUnique({ where: { fileHash: row.fileHash } });
  if (held?.status === "ARCHIVED") return present(held);
  const original = await readOriginal(rowId, options.uploadsRoot);
  if (!original.ok) throw new ArchiveUnavailable("The app no longer has a copy of this file to send.");
  const data = await fs.readFile(original.path);
  await prisma.importFileArchive.upsert({
    where: { fileHash: row.fileHash },
    create: { fileHash: row.fileHash, status: "PENDING" },
    update: { status: "PENDING", lastError: "" },
  });
  return archiveOriginalFile({
    fileHash: row.fileHash, fileName: original.fileName, data, sprintMonth: row.sprintMonth, entityType: row.entityType,
    sourceModifiedAt: row.sourceModifiedAt, uploadedBy: row.batch.uploadedBy,
  }, options);
}
