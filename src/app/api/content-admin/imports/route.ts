import { NextResponse } from "next/server";
import prisma from "../../../../../lib/prisma";
import { getCurrentRequestAccess } from "@/lib/workRequestAccess.server";
import { IMPORT_PROFILES } from "@/lib/import/profiles";
import { StageConflict, UnknownImportProfile, stageImportFiles, type StageFile } from "@/lib/import/stage.server";
import { sprintMonthSchema } from "@/lib/contentAdmin/sprints";

export const runtime = "nodejs";

const MAX_FILES = 100;
const MAX_FILE_BYTES = 5_000_000;
const forbidden = () => NextResponse.json({ error: "Content Admin access is required." }, { status: 403 });

export async function GET() {
  if (!(await getCurrentRequestAccess()).canViewAllRequests) return forbidden();
  const batches = await prisma.importBatch.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { _count: { select: { rows: true } } },
  });
  return NextResponse.json({
    profiles: IMPORT_PROFILES.map(({ id, label, entityType }) => ({ id, label, entityType })),
    batches: batches.map(({ _count, createdAt, ...batch }) => ({ ...batch, rowCount: _count.rows, createdAt: createdAt.toISOString() })),
  });
}

/**
 * Multipart upload. Repeated fields line up by position with `file`:
 * `folder` (e.g. "UK") and `lastModified` (ms since epoch) are optional per file.
 */
export async function POST(req: Request) {
  const access = await getCurrentRequestAccess();
  if (!access.canViewAllRequests) return forbidden();

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Could not read upload." }, { status: 400 });
  }
  const uploads = form.getAll("file").filter((value): value is File => value instanceof File);
  if (!uploads.length) return NextResponse.json({ error: "Choose at least one file." }, { status: 400 });
  if (uploads.length > MAX_FILES) return NextResponse.json({ error: `Upload at most ${MAX_FILES} files at a time.` }, { status: 413 });
  const oversized = uploads.find((file) => file.size > MAX_FILE_BYTES);
  if (oversized) return NextResponse.json({ error: `${oversized.name} is too large (max 5 MB).` }, { status: 413 });

  const sprint = String(form.get("sprintMonth") ?? "").trim();
  if (sprint && !sprintMonthSchema.safeParse(sprint).success) return NextResponse.json({ error: "Choose a valid sprint month." }, { status: 400 });

  const folders = form.getAll("folder").map(String);
  const modified = form.getAll("lastModified").map(Number);
  const files: StageFile[] = await Promise.all(
    uploads.map(async (file, index) => ({
      fileName: file.name,
      folder: folders[index] ?? "",
      data: Buffer.from(await file.arrayBuffer()),
      modifiedAt: Number.isFinite(modified[index]) && modified[index] > 0 ? new Date(modified[index]) : undefined,
    }))
  );

  try {
    const result = await stageImportFiles(files, {
      profile: String(form.get("profile") ?? "EU_SKU_FORM"),
      sprintMonth: sprint || null,
      label: String(form.get("label") ?? "").slice(0, 200),
      uploadedBy: access.email,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof UnknownImportProfile) return NextResponse.json({ error: error.message }, { status: 400 });
    if (error instanceof StageConflict) return NextResponse.json({ error: error.message }, { status: 409 });
    throw error;
  }
}
