import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { IMPORT_COLUMNS, rowToImportPayload } from "@/lib/openStock/excelTemplate";

export const runtime = "nodejs";

const WRONG_TEMPLATE_ERROR =
  "This doesn't look like the SKU Request Form template. Download the current template and try again.";

const REQUIRED_TEMPLATE_LABELS = [
  "Markets",
  "SKU Number",
  "Product Name",
  "Short Description (US)",
  "Long Description",
  "Recommended Products",
] as const;

function cellValueToString(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "object") {
    const obj = value as { text?: string; result?: unknown; richText?: { text: string }[] };
    if (Array.isArray(obj.richText)) return obj.richText.map((part) => part.text).join("");
    if (typeof obj.text === "string") return obj.text;
    if (obj.result != null) return String(obj.result);
  }
  return String(value).trim();
}

function normalizedCellValue(cell: ExcelJS.Cell): string {
  return cellValueToString(cell.value).trim();
}

function normalizedTemplateKey(value: string): string {
  return value.trim().toLowerCase();
}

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

  const sheet = workbook.getWorksheet("SKU");
  if (!sheet) {
    return NextResponse.json({ error: WRONG_TEMPLATE_ERROR }, { status: 422 });
  }

  const headerCells = [
    normalizedCellValue(sheet.getCell(1, 1)),
    normalizedCellValue(sheet.getCell(1, 2)),
    normalizedCellValue(sheet.getCell(1, 3)),
  ];
  const hasExpectedHeader =
    headerCells[0] === "Field" &&
    headerCells[1] === "Your value" &&
    headerCells[2] === "Notes";
  if (!hasExpectedHeader) {
    return NextResponse.json({ error: WRONG_TEMPLATE_ERROR }, { status: 422 });
  }

  const expectedLabels = new Set(IMPORT_COLUMNS.map((col) => normalizedTemplateKey(col.header)));
  const requiredLabels = new Set(
    REQUIRED_TEMPLATE_LABELS.map((label) => normalizedTemplateKey(label))
  );
  const presentTemplateLabels = new Set<string>();

  // Vertical layout: column A = field name, column B = the value.
  const fieldToValue = new Map<string, unknown>();
  let hasValue = false;
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const label = normalizedCellValue(row.getCell(1));
    if (!label) return;
    const normalizedLabel = normalizedTemplateKey(label);
    if (!expectedLabels.has(normalizedLabel)) return;

    presentTemplateLabels.add(normalizedLabel);
    const value = row.getCell(2).value;
    fieldToValue.set(label, value);
    if (cellValueToString(value).trim()) hasValue = true;
  });

  const hasRequiredLabels = Array.from(requiredLabels).every((label) =>
    presentTemplateLabels.has(label)
  );
  if (!hasRequiredLabels) {
    return NextResponse.json({ error: WRONG_TEMPLATE_ERROR }, { status: 422 });
  }

  if (!hasValue) {
    return NextResponse.json(
      { error: "No values found. Fill in the 'Your value' column on the 'SKU' tab." },
      { status: 422 }
    );
  }

  const payload = rowToImportPayload((header) => fieldToValue.get(header));

  return NextResponse.json(payload, { status: 200 });
}
