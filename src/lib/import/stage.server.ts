import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import prisma from "../../../lib/prisma";
import { requestFormUploadsRoot } from "../requestFormUploads.server";
import { defaultSprintMonth, sprintMonthSchema } from "@/lib/contentAdmin/sprints";
import { AUTO_PROFILE, getImportProfile, type BatchEntry, type ImportProfile } from "./profiles";
import { parseImportFile } from "./parseFile";
import { queueArchive, type ArchiveFile } from "./archive.server";
import type { ParseIssue } from "./skuModel";

export interface StageFile {
  fileName: string;
  /** Subfolder the file was filed under (e.g. "UK", "EU", "All Markets"). */
  folder?: string;
  data: Buffer;
  modifiedAt?: Date;
}

export interface StageOptions {
  profile: string;
  /** Applied to every row; otherwise the upload's most common launch-derived sprint is used. */
  sprintMonth?: string | null;
  label?: string;
  uploadedBy: string;
  /** Directory originals are saved under. Defaults to <cwd>/uploads/imports. */
  uploadsDir?: string;
}

export type StageOutcome =
  | { fileName: string; status: "staged"; rowId: number; entityKey: string; version: number; sprintMonth: string; changes: string[]; issues: ParseIssue[] }
  | { fileName: string; status: "unchanged"; entityKey: string; version: number; sprintMonth: string }
  | { fileName: string; status: "failed"; error: string };

export interface StageResult {
  batchId: number;
  outcomes: StageOutcome[];
}

export class UnknownImportProfile extends Error {}
export class StageConflict extends Error {}

/** Where uploaded request files are kept: IMPORT_UPLOADS_DIR when set (so it can be a shared or backed-up drive), otherwise uploads/imports. */
export const importUploadsRoot = () => (process.env.IMPORT_UPLOADS_DIR ? path.resolve(process.env.IMPORT_UPLOADS_DIR) : path.join(requestFormUploadsRoot(), "imports"));

export const sha256 = (data: Buffer) => createHash("sha256").update(data).digest("hex");

const safeName = (name: string) => path.basename(name).replace(/[^\w.\- ]+/g, "_").replace(/\s+/g, "_").slice(0, 120) || "upload.xlsx";

/** Originals are content-addressed, so re-uploading the same file never duplicates it on disk. */
async function storeOriginal(root: string, hash: string, fileName: string, data: Buffer) {
  const relative = `${hash.slice(0, 16)}_${safeName(fileName)}`;
  await fs.mkdir(root, { recursive: true });
  await fs.writeFile(path.join(root, relative), data);
  return relative;
}

function readJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

/** Most common sprint among the given launch dates (ties go to the latest), or "" when none can be derived. */
export function commonSprint(launchDates: (string | null)[]): string {
  const counts = new Map<string, number>();
  for (const date of launchDates) {
    const sprint = defaultSprintMonth(date);
    if (sprint) counts.set(sprint, (counts.get(sprint) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0]?.[0] ?? "";
}

/**
 * Parse files and stage them as ImportRows. Nothing here touches live SKU tables.
 * The same entity (e.g. SKU 69783) in the same sprint becomes version 2, 3, ... of one row set,
 * with the change list against the previous version; a byte-identical re-upload is skipped.
 */
export async function stageImportFiles(files: StageFile[], options: StageOptions): Promise<StageResult> {
  if (options.profile !== AUTO_PROFILE && !getImportProfile(options.profile)) throw new UnknownImportProfile(`Unknown import profile "${options.profile}".`);
  const batchSprint = options.sprintMonth ? sprintMonthSchema.parse(options.sprintMonth) : null;
  const root = options.uploadsDir ?? importUploadsRoot();

  // A file can hold several requests (a form listing several SKUs), so each file maps to a list of outcomes.
  const outcomes = new Map<string, StageOutcome[]>();
  const record = (key: string, outcome: StageOutcome) => outcomes.set(key, [...(outcomes.get(key) ?? []), outcome]);
  type Parsed = BatchEntry & { file: StageFile; hash: string; key: string; profile: ImportProfile };
  const parsed: Parsed[] = [];
  for (const file of files) {
    const key = `${file.folder ?? ""}/${file.fileName}`;
    const result = await parseImportFile(file.data, file.fileName, file.folder ?? "", options.profile);
    if (!result.ok) {
      record(key, { fileName: file.fileName, status: "failed", error: result.error });
      continue;
    }
    for (const entity of result.entities) {
      if (!entity.entityKey) {
        record(key, { fileName: file.fileName, status: "failed", error: "This request has nothing to track it by (no SKU number or name)." });
        continue;
      }
      parsed.push({ fileName: file.fileName, folder: file.folder ?? "", entity, modifiedAt: file.modifiedAt, file, hash: sha256(file.data), key, profile: result.profile });
    }
  }

  // Oldest first, so when a request is widened later the newer file becomes the higher version.
  parsed.sort((a, b) => (a.modifiedAt?.getTime() ?? 0) - (b.modifiedAt?.getTime() ?? 0) || a.fileName.localeCompare(b.fileName));
  // Cross-file checks run across every file of the same kind of request, whichever format each one came in.
  for (const entityType of new Set(parsed.map((p) => p.profile.entityType))) {
    const group = parsed.map((item, index) => ({ item, index })).filter(({ item }) => item.profile.entityType === entityType);
    group[0].item.profile.analyzeBatch(group.map(({ item }) => item)).forEach((issues, i) => parsed[group[i].index].entity.issues.push(...issues));
  }

  // Without an explicit sprint, the whole upload shares its most common sprint. Deriving it per file would let a
  // stale launch date (a form copied and not updated) push one file into another sprint and hide the duplicate.
  const uploadSprint = batchSprint ?? commonSprint(parsed.map((p) => p.entity.launchDate));

  const storagePaths = new Map<string, string>();
  for (const item of parsed) if (!storagePaths.has(item.key)) storagePaths.set(item.key, await storeOriginal(root, item.hash, item.fileName, item.file.data));

  const toArchive: ArchiveFile[] = [];
  const batch = await prisma
    .$transaction(async (tx) => {
      const created = await tx.importBatch.create({
        data: { profile: options.profile, label: options.label?.trim() ?? "", sprintMonth: batchSprint, uploadedBy: options.uploadedBy },
      });
      for (const item of parsed) {
        const entity = item.entity;
        const sprintMonth = uploadSprint;
        const latest = await tx.importRow.findFirst({
          where: { entityType: item.profile.entityType, entityKey: entity.entityKey, sprintMonth },
          orderBy: { version: "desc" },
        });
        if (latest && latest.fileHash === item.hash) {
          record(item.key, { fileName: item.fileName, status: "unchanged", entityKey: entity.entityKey, version: latest.version, sprintMonth });
          continue;
        }
        const version = (latest?.version ?? 0) + 1;
        let changes: string[] = [];
        if (latest) {
          try {
            changes = item.profile.describeChanges(readJson(latest.parsedJson, entity.data), entity.data);
          } catch {
            // The previous version was staged before the shared model existed, so it cannot be compared field by field.
            changes = ["previous version used an older format"];
          }
        }
        const row = await tx.importRow.create({
          data: {
            batchId: created.id,
            sourceFile: item.fileName,
            sourceFolder: item.folder,
            sourceModifiedAt: item.modifiedAt,
            fileHash: item.hash,
            storagePath: storagePaths.get(item.key),
            entityType: item.profile.entityType,
            entityKey: entity.entityKey,
            entityLabel: entity.label,
            summaryJson: JSON.stringify(entity.summary),
            sprintMonth,
            version,
            markets: entity.markets.join(","),
            launchDate: entity.launchDate,
            parsedJson: JSON.stringify(entity.data),
            issuesJson: JSON.stringify(entity.issues),
            changesJson: JSON.stringify(changes),
            errorCount: entity.issues.filter((i) => i.severity === "error").length,
            warningCount: entity.issues.filter((i) => i.severity === "warning").length,
          },
        });
        toArchive.push({ fileHash: item.hash, fileName: item.fileName, data: item.file.data, sprintMonth, entityType: item.profile.entityType, sourceModifiedAt: item.modifiedAt ?? null, uploadedBy: options.uploadedBy });
        record(item.key, { fileName: item.fileName, status: "staged", rowId: row.id, entityKey: entity.entityKey, version, sprintMonth, changes, issues: entity.issues });
      }
      return created;
    })
    .catch((error) => {
      // Unique key (entityType, entityKey, sprintMonth, version): another upload staged the same SKU first.
      if ((error as { code?: string }).code === "P2002") throw new StageConflict("Another import staged one of these SKUs at the same time. Try again.");
      throw error;
    });

  // A copy goes to SharePoint in the background (when the archive is set up); the import does not wait for it or depend on it.
  const uploading = await queueArchive(toArchive).catch(() => null);
  uploading?.done.catch(() => undefined);

  return { batchId: batch.id, outcomes: files.flatMap((f) => outcomes.get(`${f.folder ?? ""}/${f.fileName}`) ?? []) };
}

export interface ImportRowSummary {
  id: number;
  batchId: number;
  sourceFile: string;
  sourceFolder: string;
  entityType: string;
  entityKey: string;
  /** Display name, e.g. the English product name. */
  label: string;
  /** Key facts for list views, e.g. savings per market. */
  summary: Record<string, string | number | null>;
  sprintMonth: string;
  version: number;
  /** True when no higher version of this entity exists in the sprint. */
  current: boolean;
  status: string;
  /** Status of the version before this one, so a change to an already-accepted request stands out. */
  previousStatus: string | null;
  updatedAt: string;
  markets: string[];
  launchDate: string | null;
  errorCount: number;
  warningCount: number;
  issues: ParseIssue[];
  changes: string[];
  createdAt: string;
}

export async function getBatchRows(batchId: number): Promise<ImportRowSummary[] | null> {
  const batch = await prisma.importBatch.findUnique({ where: { id: batchId } });
  if (!batch) return null;
  const rows = await prisma.importRow.findMany({
    where: { batchId },
    select: {
      id: true, batchId: true, sourceFile: true, sourceFolder: true, entityType: true, entityKey: true, entityLabel: true, summaryJson: true, sprintMonth: true, version: true,
      status: true, markets: true, launchDate: true, errorCount: true, warningCount: true, issuesJson: true, changesJson: true, createdAt: true, updatedAt: true,
    },
    orderBy: [{ entityKey: "asc" }, { version: "asc" }],
  });
  if (!rows.length) return [];
  // Newest version per entity+sprint across all batches, so older versions show as superseded.
  const newest = await prisma.importRow.groupBy({
    by: ["entityType", "entityKey", "sprintMonth"],
    where: { OR: rows.map((r) => ({ entityType: r.entityType, entityKey: r.entityKey, sprintMonth: r.sprintMonth })) },
    _max: { version: true },
  });
  const latest = new Map(newest.map((n) => [`${n.entityType}|${n.entityKey}|${n.sprintMonth}`, n._max.version]));
  const later = rows.filter((r) => r.version > 1);
  const earlier = later.length
    ? await prisma.importRow.findMany({
        where: { OR: later.map((r) => ({ entityType: r.entityType, entityKey: r.entityKey, sprintMonth: r.sprintMonth, version: r.version - 1 })) },
        select: { entityType: true, entityKey: true, sprintMonth: true, version: true, status: true },
      })
    : [];
  const previous = new Map(earlier.map((e) => [`${e.entityType}|${e.entityKey}|${e.sprintMonth}|${e.version}`, e.status]));
  return rows.map(({ issuesJson, changesJson, createdAt, updatedAt, markets, entityLabel, summaryJson, ...row }) => ({
    ...row,
    label: entityLabel,
    summary: readJson<Record<string, string | number | null>>(summaryJson, {}),
    markets: markets ? markets.split(",") : [],
    issues: readJson<ParseIssue[]>(issuesJson, []),
    changes: readJson<string[]>(changesJson, []),
    current: latest.get(`${row.entityType}|${row.entityKey}|${row.sprintMonth}`) === row.version,
    previousStatus: previous.get(`${row.entityType}|${row.entityKey}|${row.sprintMonth}|${row.version - 1}`) ?? null,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
  }));
}

export async function listBatches() {
  const batches = await prisma.importBatch.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { rows: { select: { status: true, errorCount: true } } },
  });
  return batches.map(({ rows, createdAt, ...batch }) => ({
    ...batch,
    createdAt: createdAt.toISOString(),
    rowCount: rows.length,
    staged: rows.filter((r) => r.status === "STAGED").length,
    accepted: rows.filter((r) => r.status === "ACCEPTED").length,
    rejected: rows.filter((r) => r.status === "REJECTED").length,
    withErrors: rows.filter((r) => r.errorCount > 0).length,
  }));
}
export type ImportBatchSummary = Awaited<ReturnType<typeof listBatches>>[number];
