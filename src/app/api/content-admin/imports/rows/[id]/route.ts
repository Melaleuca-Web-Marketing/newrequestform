import { NextResponse } from "next/server";
import prisma from "../../../../../../../lib/prisma";
import { getCurrentRequestAccess } from "@/lib/workRequestAccess.server";

/** Full parsed content for one staged row (kept out of the batch listing because it is large). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getCurrentRequestAccess()).canViewAllRequests) return NextResponse.json({ error: "Content Admin access is required." }, { status: 403 });
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return NextResponse.json({ error: "Invalid import row." }, { status: 400 });
  const row = await prisma.importRow.findUnique({ where: { id }, omit: { storagePath: true } });
  if (!row) return NextResponse.json({ error: "Import row not found." }, { status: 404 });
  const { parsedJson, issuesJson, changesJson, ...summary } = row;
  return NextResponse.json({ ...summary, parsed: JSON.parse(parsedJson), issues: JSON.parse(issuesJson), changes: JSON.parse(changesJson) });
}
