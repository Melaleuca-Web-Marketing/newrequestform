import { NextResponse } from "next/server";
import prisma from "../../../../../../lib/prisma";

export const runtime = "nodejs";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const termId = Number(id);
  if (!Number.isInteger(termId) || termId <= 0) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  try {
    await prisma.brandTerm.delete({ where: { id: termId } });
  } catch {
    return NextResponse.json({ error: "Term not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
