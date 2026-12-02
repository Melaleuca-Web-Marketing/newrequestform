import { NextResponse } from "next/server";
import { importWordSku } from "@/lib/openStock/wordImport";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let file: File;
  try {
    const form = await req.formData();
    const upload = form.get("file");
    if (!(upload instanceof File)) return NextResponse.json({ error: "Choose a Word document." }, { status: 400 });
    file = upload;
  } catch {
    return NextResponse.json({ error: "Could not read upload." }, { status: 400 });
  }
  if (!/\.docx$/i.test(file.name)) return NextResponse.json({ error: "Choose a .docx Word document." }, { status: 422 });
  if (file.size > 5_000_000) return NextResponse.json({ error: "File is too large (max 5 MB)." }, { status: 413 });
  try {
    return NextResponse.json(await importWordSku(await file.arrayBuffer()));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not import the Word document." }, { status: 422 });
  }
}
