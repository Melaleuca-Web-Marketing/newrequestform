export const runtime = "nodejs";

import { NextResponse } from "next/server";
import prisma from "../../../../../../../../lib/prisma";
import { parseGrowWordImport } from "@/lib/grow/wordImport";
import { canAccessWorkRequestId } from "@/lib/workRequestAccess.server";

const MAX_DOCX_BYTES = 8 * 1024 * 1024;

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string; growId: string }> }
) {
  try {
    const { id, growId } = await params;
    const workRequestId = Number(id);
    const growUpdateId = Number(growId);
    if (!Number.isFinite(workRequestId) || !Number.isFinite(growUpdateId)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    if (!(await canAccessWorkRequestId(workRequestId))) {
      return NextResponse.json({ error: "GROW update not found" }, { status: 404 });
    }

    const existing = await prisma.growUpdate.findFirst({
      where: { id: growUpdateId, workRequestId },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "GROW update not found" }, { status: 404 });
    }

    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Upload a Word document to import." }, { status: 400 });
    }
    if (!file.name.toLowerCase().endsWith(".docx")) {
      return NextResponse.json({ error: "Only .docx Word documents are supported." }, { status: 400 });
    }
    if (file.size > MAX_DOCX_BYTES) {
      return NextResponse.json({ error: "Word document is too large. Keep imports under 8 MB." }, { status: 413 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await parseGrowWordImport(buffer, file.name);
    return NextResponse.json(result);
  } catch (error) {
    console.error("GROW Word import error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to import Word document." },
      { status: 500 }
    );
  }
}
