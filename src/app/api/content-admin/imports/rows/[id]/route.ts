import { NextResponse } from "next/server";
import prisma from "../../../../../../../lib/prisma";
import { getCurrentRequestAccess } from "@/lib/workRequestAccess.server";
import { InvalidOriginalLink, originalLinks, setOriginalLink } from "@/lib/import/original.server";
import { archiveEnabled, archiveStatuses } from "@/lib/import/archive.server";
import { correctImportedIncremental, correctImportedProductName, IncrementalCorrectionInput, ProductNameCorrectionInput, RowBlocked, RowConflict, RowStatusInput, setRowStatus } from "@/lib/import/review.server";

const forbidden = () => NextResponse.json({ error: "Content Admin access is required." }, { status: 403 });
const parseId = async (params: Promise<{ id: string }>) => {
  const id = Number((await params).id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

/** Full parsed content for one staged row (kept out of the batch listing because it is large). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getCurrentRequestAccess()).canViewAllRequests) return forbidden();
  const id = await parseId(params);
  if (!id) return NextResponse.json({ error: "Invalid import row." }, { status: 400 });
  const row = await prisma.importRow.findUnique({ where: { id } });
  if (!row) return NextResponse.json({ error: "Import row not found." }, { status: 404 });
  // The stored path stays on the server; the page only learns whether a copy exists and where the original is linked from.
  const { parsedJson, issuesJson, changesJson, updatedAt, createdAt, storagePath, ...summary } = row;
  return NextResponse.json({
    ...summary,
    hasOriginal: Boolean(storagePath),
    originalUrl: (await originalLinks([row.fileHash])).get(row.fileHash) ?? "",
    archive: archiveEnabled() ? { enabled: true, ...((await archiveStatuses([row.fileHash])).get(row.fileHash) ?? { status: "NOT_SENT" as const }) } : { enabled: false },
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    parsed: JSON.parse(parsedJson),
    issues: JSON.parse(issuesJson),
    changes: JSON.parse(changesJson),
  });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await getCurrentRequestAccess();
  if (!access.canViewAllRequests) return forbidden();
  const id = await parseId(params);
  if (!id) return NextResponse.json({ error: "Invalid import row." }, { status: 400 });
  const body = await req.json().catch(() => null);
  // Setting or clearing the link to the original file (an empty link clears it).
  if (body && typeof body === "object" && "originalUrl" in body) {
    if (typeof body.originalUrl !== "string") return NextResponse.json({ error: "Enter a link." }, { status: 400 });
    try {
      const originalUrl = await setOriginalLink(id, body.originalUrl, access.email);
      if (originalUrl === null) return NextResponse.json({ error: "Import row not found." }, { status: 404 });
      return NextResponse.json({ originalUrl });
    } catch (error) {
      if (error instanceof InvalidOriginalLink) return NextResponse.json({ error: error.message }, { status: 400 });
      throw error;
    }
  }
  try {
    if (body?.action === "correct-incremental") {
      const input = IncrementalCorrectionInput.safeParse(body);
      if (!input.success) return NextResponse.json({ error: input.error.issues[0]?.message ?? "Invalid correction." }, { status: 400 });
      const result = await correctImportedIncremental(id, input.data, access.email);
      if (!result) return NextResponse.json({ error: "Import row not found." }, { status: 404 });
      return NextResponse.json(result);
    }
    if (body?.action === "correct-product-name") {
      const input = ProductNameCorrectionInput.safeParse(body);
      if (!input.success) return NextResponse.json({ error: input.error.issues[0]?.message ?? "Invalid product name correction." }, { status: 400 });
      const result = await correctImportedProductName(id, input.data, access.email);
      if (!result) return NextResponse.json({ error: "Import row not found." }, { status: 404 });
      return NextResponse.json(result);
    }
    const input = RowStatusInput.safeParse(body);
    if (!input.success) return NextResponse.json({ error: "Choose accepted, rejected, or staged." }, { status: 400 });
    const row = await setRowStatus(id, input.data);
    if (!row) return NextResponse.json({ error: "Import row not found." }, { status: 404 });
    return NextResponse.json({ row });
  } catch (error) {
    if (error instanceof RowConflict) return NextResponse.json({ error: error.message }, { status: 409 });
    if (error instanceof RowBlocked) return NextResponse.json({ error: error.message }, { status: 422 });
    throw error;
  }
}
