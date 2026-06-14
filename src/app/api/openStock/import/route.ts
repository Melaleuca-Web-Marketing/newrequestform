import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { rowToImportPayload } from "@/lib/openStock/excelTemplate";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let buffer: ArrayBuffer;
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof Blob)) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }
    if (file.size > 5_000_000) {
      return NextResponse.json({ error: "File is too large (max 5 MB)" }, { status: 413 });
    }
    buffer = await file.arrayBuffer();
  } catch {
    return NextResponse.json({ error: "Could not read upload" }, { status: 400 });
  }

  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    return NextResponse.json(
      { error: "That file isn't a readable .xlsx workbook." },
      { status: 422 }
    );
  }

  // Prefer the "SKU" sheet from our template; fall back to the first sheet.
  const sheet = workbook.getWorksheet("SKU") ?? workbook.worksheets[0];
  if (!sheet) {
    return NextResponse.json({ error: "The workbook has no sheets." }, { status: 422 });
  }

  // Vertical layout: column A = field name, column B = the value.
  const fieldToValue = new Map<string, unknown>();
  let hasValue = false;
  sheet.eachRow((row) => {
    const label = String(row.getCell(1).value ?? "").trim();
    if (!label) return;
    const value = row.getCell(2).value;
    fieldToValue.set(label, value);
    if (String(value ?? "").trim()) hasValue = true;
  });

  if (!hasValue) {
    return NextResponse.json(
      { error: "No values found. Fill in the 'Your value' column on the 'SKU' tab." },
      { status: 422 }
    );
  }

  const payload = rowToImportPayload((header) => fieldToValue.get(header));

  return NextResponse.json(payload, { status: 200 });
}
