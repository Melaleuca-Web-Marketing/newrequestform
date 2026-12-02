import { NextResponse } from "next/server";
import { getCurrentRequestAccess } from "@/lib/workRequestAccess.server";
import { getBatchRows } from "@/lib/import/stage.server";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getCurrentRequestAccess()).canViewAllRequests) return NextResponse.json({ error: "Content Admin access is required." }, { status: 403 });
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return NextResponse.json({ error: "Invalid import batch." }, { status: 400 });
  const rows = await getBatchRows(id);
  if (!rows) return NextResponse.json({ error: "Import batch not found." }, { status: 404 });
  return NextResponse.json({ rows });
}
