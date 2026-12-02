import { NextResponse } from "next/server";
import prisma from "../../../../../../../lib/prisma";
import { getCurrentRequestAccess } from "@/lib/workRequestAccess.server";
import { RowBlocked, RowConflict, RowStatusInput, setRowStatus } from "@/lib/import/review.server";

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
  const row = await prisma.importRow.findUnique({ where: { id }, omit: { storagePath: true } });
  if (!row) return NextResponse.json({ error: "Import row not found." }, { status: 404 });
  const { parsedJson, issuesJson, changesJson, updatedAt, createdAt, ...summary } = row;
  return NextResponse.json({
    ...summary,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    parsed: JSON.parse(parsedJson),
    issues: JSON.parse(issuesJson),
    changes: JSON.parse(changesJson),
  });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getCurrentRequestAccess()).canViewAllRequests) return forbidden();
  const id = await parseId(params);
  if (!id) return NextResponse.json({ error: "Invalid import row." }, { status: 400 });
  const input = RowStatusInput.safeParse(await req.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Choose accepted, rejected, or staged." }, { status: 400 });
  try {
    const row = await setRowStatus(id, input.data);
    if (!row) return NextResponse.json({ error: "Import row not found." }, { status: 404 });
    return NextResponse.json({ row });
  } catch (error) {
    if (error instanceof RowConflict) return NextResponse.json({ error: error.message }, { status: 409 });
    if (error instanceof RowBlocked) return NextResponse.json({ error: error.message }, { status: 422 });
    throw error;
  }
}
