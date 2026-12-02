import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentRequestAccess } from "@/lib/workRequestAccess.server";
import { getBatchRows } from "@/lib/import/stage.server";
import { acceptCleanRows } from "@/lib/import/review.server";

const forbidden = () => NextResponse.json({ error: "Content Admin access is required." }, { status: 403 });
const parseId = async (params: Promise<{ id: string }>) => {
  const id = Number((await params).id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getCurrentRequestAccess()).canViewAllRequests) return forbidden();
  const id = await parseId(params);
  if (!id) return NextResponse.json({ error: "Invalid import batch." }, { status: 400 });
  const rows = await getBatchRows(id);
  if (!rows) return NextResponse.json({ error: "Import batch not found." }, { status: 404 });
  return NextResponse.json({ rows });
}

/** Bulk review actions for a batch. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getCurrentRequestAccess()).canViewAllRequests) return forbidden();
  const id = await parseId(params);
  if (!id) return NextResponse.json({ error: "Invalid import batch." }, { status: 400 });
  const input = z.object({ action: z.literal("acceptClean") }).safeParse(await req.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  if (!(await getBatchRows(id))) return NextResponse.json({ error: "Import batch not found." }, { status: 404 });
  return NextResponse.json(await acceptCleanRows(id));
}
