import ExcelJS from "exceljs";
import {
  IMPORT_COLUMNS,
  MARKET_DROPDOWN_OPTIONS,
  OFF_SALE_DROPDOWN_OPTIONS,
  STAMP_DROPDOWN_OPTIONS,
  UNIT_DROPDOWN_OPTIONS,
  YES_NO_DROPDOWN_OPTIONS,
} from "@/lib/openStock/excelTemplate";

export const runtime = "nodejs";

function writeListOptions(
  sheet: ExcelJS.Worksheet,
  columnIndex: number,
  options: readonly string[]
) {
  options.forEach((option, index) => {
    sheet.getCell(index + 1, columnIndex).value = option;
  });
}

function listFormula(columnLetter: string, optionCount: number) {
  return `'Lists'!$${columnLetter}$1:$${columnLetter}$${optionCount}`;
}

export async function GET() {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Melaleuca Web Marketing";
  workbook.created = new Date(0); // fixed for deterministic output

  // ── One SKU per sheet, laid out vertically: ──
  //   Column A = field name, Column B = the value to fill in, Column C = guidance.
  const sheet = workbook.addWorksheet("SKU");
  const listsSheet = workbook.addWorksheet("Lists", { state: "veryHidden" });
  writeListOptions(listsSheet, 1, MARKET_DROPDOWN_OPTIONS);
  writeListOptions(listsSheet, 2, STAMP_DROPDOWN_OPTIONS);
  writeListOptions(listsSheet, 3, OFF_SALE_DROPDOWN_OPTIONS);
  writeListOptions(listsSheet, 4, UNIT_DROPDOWN_OPTIONS);
  writeListOptions(listsSheet, 5, YES_NO_DROPDOWN_OPTIONS);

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

    if (col.kind === "markets") {
      row.getCell("value").dataValidation = {
        type: "list",
        allowBlank: false,
        showErrorMessage: true,
        errorStyle: "error",
        errorTitle: "Choose a market option",
        error: "Select a market or market combination from the dropdown.",
        promptTitle: "Markets",
        prompt: "Choose US, CA, MX, or a supported combination.",
        formulae: [listFormula("A", MARKET_DROPDOWN_OPTIONS.length)],
      };
    }

    if (col.kind === "stamp") {
      row.getCell("value").dataValidation = {
        type: "list",
        allowBlank: true,
        showErrorMessage: true,
        errorStyle: "error",
        errorTitle: "Choose a stamp",
        error: "Select a stamp from the dropdown.",
        promptTitle: "Stamp",
        prompt: "Choose a product stamp.",
        formulae: [listFormula("B", STAMP_DROPDOWN_OPTIONS.length)],
      };
    }

    if (col.kind === "offSale") {
      row.getCell("value").dataValidation = {
        type: "list",
        allowBlank: true,
        showErrorMessage: true,
        errorStyle: "error",
        errorTitle: "Choose off sale messaging",
        error: "Select off sale messaging from the dropdown.",
        promptTitle: "Off Sale Messaging",
        prompt: "Choose the unavailable-stock message.",
        formulae: [listFormula("C", OFF_SALE_DROPDOWN_OPTIONS.length)],
      };
    }

    if (col.key.startsWith("unitOfMeasureTitle")) {
      row.getCell("value").dataValidation = {
        type: "list",
        allowBlank: true,
        showErrorMessage: true,
        errorStyle: "error",
        errorTitle: "Choose a unit",
        error: "Select a unit from the dropdown or leave blank.",
        promptTitle: "Unit",
        prompt: "Choose the unit shown in the SKU Request Form.",
        formulae: [listFormula("D", UNIT_DROPDOWN_OPTIONS.length)],
      };
    }

    if (col.kind === "boolean") {
      row.getCell("value").dataValidation = {
        type: "list",
        allowBlank: true,
        showErrorMessage: true,
        errorStyle: "error",
        errorTitle: "Choose Yes or No",
        error: "Select Yes or No from the dropdown.",
        promptTitle: "Detail Page Requested",
        prompt: "Choose Yes if a Detail Page Request will be submitted separately.",
        formulae: [listFormula("E", YES_NO_DROPDOWN_OPTIONS.length)],
      };
    }

    if (col.kind === "date") {
      row.getCell("value").numFmt = "yyyy-mm-dd";
      row.getCell("value").dataValidation = {
        type: "date",
        allowBlank: true,
        showErrorMessage: true,
        errorStyle: "error",
        errorTitle: "Enter a valid date",
        error: "Use a valid date, preferably YYYY-MM-DD.",
        promptTitle: "Date",
        prompt: "Enter a date as YYYY-MM-DD or use Excel's date picker.",
        operator: "greaterThan",
        formulae: [new Date(2000, 0, 1)],
      };
    }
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
