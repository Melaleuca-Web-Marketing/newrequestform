import ExcelJS from "exceljs";
import { IMPORT_COLUMNS } from "@/lib/openStock/excelTemplate";

export const runtime = "nodejs";

export async function GET() {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Melaleuca Web Marketing";
  workbook.created = new Date(0); // fixed for deterministic output

  // ── One SKU per sheet, laid out vertically: ──
  //   Column A = field name, Column B = the value to fill in, Column C = guidance.
  const sheet = workbook.addWorksheet("SKU");
  sheet.columns = [
    { key: "field", width: 30 },
    { key: "value", width: 48 },
    { key: "notes", width: 64 },
  ];

  const headerRow = sheet.addRow({
    field: "Field",
    value: "Your value",
    notes: "Notes",
  });
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF30862D" },
  };
  headerRow.height = 20;

  for (const col of IMPORT_COLUMNS) {
    const row = sheet.addRow({ field: col.header, value: "", notes: col.help });
    row.getCell("field").font = { bold: true };
    row.getCell("notes").font = { color: { argb: "FF888888" }, size: 10 };
    row.getCell("notes").alignment = { wrapText: true, vertical: "top" };
    row.getCell("value").alignment = { wrapText: true, vertical: "top" };
  }

  // Keep the field column and header visible while scrolling.
  sheet.views = [{ state: "frozen", xSplit: 1, ySplit: 1 }];

  const buffer = await workbook.xlsx.writeBuffer();
  return new Response(buffer, {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="open-stock-sku-template.xlsx"',
    },
  });
}
