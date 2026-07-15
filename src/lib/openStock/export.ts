import ExcelJS from "exceljs";
import type { Prisma } from "@prisma/client";
import { CULTURE_LABELS, type CultureCode } from "@/lib/cultures";
import { formatDate } from "@/lib/dateUtils";
import {
  IMPORT_COLUMNS,
  MARKET_DROPDOWN_OPTIONS,
  OFF_SALE_DROPDOWN_OPTIONS,
  STAMP_DROPDOWN_OPTIONS,
  UNIT_DROPDOWN_OPTIONS,
  YES_NO_DROPDOWN_OPTIONS,
} from "@/lib/openStock/excelTemplate";
import {
  decodeProductFacetSelections,
  encodeProductFacetSelections,
  formatProductFacetSelections,
} from "@/lib/openStock/categoryFacets";
import { richTextToPlainText } from "@/lib/richText";
import { formatPrice, toTitleCase } from "@/lib/textUtils";

export type OpenStockExportRecord = Prisma.OpenStockGetPayload<{
  include: {
    content: true;
    accessories: true;
    recommendedProducts: true;
    workRequestItem: {
      include: {
        workRequest: true;
      };
    };
  };
}>;

type ExportContext = {
  item: OpenStockExportRecord;
  currentVersion: number;
};

function formatCulture(value: string) {
  return CULTURE_LABELS[value as CultureCode] ?? value;
}

function formatMaybeDate(value: Date | string | null | undefined) {
  if (!value) return "";
  return formatDate(value instanceof Date ? value.toISOString() : value);
}

function formatImportDate(value: Date | string | null | undefined) {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return [
    String(date.getUTCFullYear()).padStart(4, "0"),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

function cleanRichText(value: string | null | undefined) {
  return richTextToPlainText(value ?? "");
}

function enumLabel(value: string | null | undefined) {
  return value ? toTitleCase(value) : "";
}

function fileSafe(value: string) {
  return value.replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "open-stock-sku";
}

export function openStockExportFileName(item: OpenStockExportRecord, extension: "pdf" | "xlsx") {
  return `${fileSafe(`open-stock-${item.sku}`)}.${extension}`;
}

function summaryRows({ item, currentVersion }: ExportContext) {
  const request = item.workRequestItem?.workRequest;
  const productName = item.content[0]?.productName || "Untitled product";
  return [
    ["Work Request", request ? `#${request.id} - ${request.title || "Untitled request"}` : ""],
    ["Requester", request?.requesterName || ""],
    ["Due Date", request?.dueDate ? formatMaybeDate(request.dueDate) : ""],
    ["SKU Number", item.sku],
    ["Product Title", productName],
    ["Status", toTitleCase(item.status)],
    ["Current Version", `Version ${currentVersion}`],
    ["Stamp", item.stamp ? toTitleCase(item.stamp) : "None"],
    ["Off Sale Messaging", item.offSaleMessage ? toTitleCase(item.offSaleMessage) : "None"],
    ["Detail Page Requested", item.isPdpRequested ? "Yes" : "No"],
    ["Detail Page Work Request", item.pdpWorkRequest || ""],
    ["Notes", item.notes || ""],
    ["Suggested Categories", item.categorySuggestions || ""],
    ["Product Facets", formatProductFacetSelections(item.dietaryNeedFacets)],
    ["US Image SKUs", item.imageSkusUS || ""],
    ["US Hero Image Path", item.imageHeroPathUS || ""],
    ["US Glamour Image Paths", item.imageGlamourPathsUS || ""],
    ["CA Image SKUs", item.imageSkusCA || ""],
    ["CA Hero Image Path", item.imageHeroPathCA || ""],
    ["CA Glamour Image Paths", item.imageGlamourPathsCA || ""],
    ["US Label Info", item.labelInfoUS || ""],
    ["US Label / Packaging Path", item.labelPackagingPathUS || ""],
    ["CA Label / Packaging Path", item.labelPackagingPathCA || ""],
  ];
}

export async function buildOpenStockExcelExport(context: ExportContext) {
  const { item } = context;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Melaleuca Web Marketing";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("SKU");
  const listsSheet = workbook.addWorksheet("Lists", { state: "veryHidden" });
  writeListOptions(listsSheet, 1, MARKET_DROPDOWN_OPTIONS);
  writeListOptions(listsSheet, 2, STAMP_DROPDOWN_OPTIONS);
  writeListOptions(listsSheet, 3, OFF_SALE_DROPDOWN_OPTIONS);
  writeListOptions(listsSheet, 4, UNIT_DROPDOWN_OPTIONS);
  writeListOptions(listsSheet, 5, YES_NO_DROPDOWN_OPTIONS);

  sheet.columns = [
    { key: "field", width: 30 },
    { key: "value", width: 50 },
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

  const values = importTemplateValues(item);
  for (const col of IMPORT_COLUMNS) {
    const row = sheet.addRow({ field: col.header, value: values[col.key] ?? "", notes: col.help });
    row.getCell("field").font = { bold: true };
    row.getCell("notes").font = { color: { argb: "FF888888" }, size: 10 };
    row.getCell("notes").alignment = { wrapText: true, vertical: "top" };
    row.getCell("value").alignment = { wrapText: true, vertical: "top" };
    if (col.width) sheet.getColumn(2).width = Math.max(sheet.getColumn(2).width ?? 0, Math.min(col.width, 56));
    applyImportTemplateValidation(row.getCell("value"), col);
    if (col.kind === "date" && values[col.key]) {
      row.getCell("value").value = values[col.key];
      row.getCell("value").numFmt = "yyyy-mm-dd";
    }
    row.eachCell((cell) => {
      cell.border = {
        bottom: { style: "thin", color: { argb: "FFE5E7EB" } },
      };
    });
  }
  sheet.views = [{ state: "frozen", xSplit: 1, ySplit: 1 }];

  const reference = workbook.addWorksheet("Read Only Summary");
  reference.columns = [
    { header: "Field", key: "field", width: 28 },
    { header: "Value", key: "value", width: 90 },
  ];
  summaryRows(context).forEach(([field, value]) => reference.addRow({ field, value }));
  reference.getRow(1).font = { bold: true };
  reference.getColumn("value").alignment = { wrapText: true, vertical: "top" };
  reference.eachRow((row) => {
    row.eachCell((cell) => {
      cell.border = {
        bottom: { style: "thin", color: { argb: "FFE5E7EB" } },
      };
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

function writeListOptions(sheet: ExcelJS.Worksheet, columnIndex: number, options: readonly string[]) {
  options.forEach((option, index) => {
    sheet.getCell(index + 1, columnIndex).value = option;
  });
}

function listFormula(columnLetter: string, optionCount: number) {
  return `'Lists'!$${columnLetter}$1:$${columnLetter}$${optionCount}`;
}

function applyImportTemplateValidation(cell: ExcelJS.Cell, col: (typeof IMPORT_COLUMNS)[number]) {
  if (col.kind === "markets") {
    cell.dataValidation = {
      type: "list",
      allowBlank: false,
      showErrorMessage: true,
      errorStyle: "error",
      errorTitle: "Choose a market option",
      error: "Select a market or market combination from the dropdown.",
      formulae: [listFormula("A", MARKET_DROPDOWN_OPTIONS.length)],
    };
  }

  if (col.kind === "stamp") {
    cell.dataValidation = {
      type: "list",
      allowBlank: true,
      showErrorMessage: true,
      errorStyle: "error",
      errorTitle: "Choose a stamp",
      error: "Select a stamp from the dropdown.",
      formulae: [listFormula("B", STAMP_DROPDOWN_OPTIONS.length)],
    };
  }

  if (col.kind === "offSale") {
    cell.dataValidation = {
      type: "list",
      allowBlank: true,
      showErrorMessage: true,
      errorStyle: "error",
      errorTitle: "Choose off sale messaging",
      error: "Select off sale messaging from the dropdown.",
      formulae: [listFormula("C", OFF_SALE_DROPDOWN_OPTIONS.length)],
    };
  }

  if (col.key.startsWith("unitOfMeasureTitle")) {
    cell.dataValidation = {
      type: "list",
      allowBlank: true,
      showErrorMessage: true,
      errorStyle: "error",
      errorTitle: "Choose a unit",
      error: "Select a unit from the dropdown or leave blank.",
      formulae: [listFormula("D", UNIT_DROPDOWN_OPTIONS.length)],
    };
  }

  if (col.kind === "boolean") {
    cell.dataValidation = {
      type: "list",
      allowBlank: true,
      showErrorMessage: true,
      errorStyle: "error",
      errorTitle: "Choose Yes or No",
      error: "Select Yes or No from the dropdown.",
      formulae: [listFormula("E", YES_NO_DROPDOWN_OPTIONS.length)],
    };
  }

  if (col.kind === "date") {
    cell.numFmt = "yyyy-mm-dd";
    cell.dataValidation = {
      type: "date",
      allowBlank: true,
      showErrorMessage: true,
      errorStyle: "error",
      errorTitle: "Enter a valid date",
      error: "Use a valid date, preferably YYYY-MM-DD.",
      operator: "greaterThan",
      formulae: [new Date(2000, 0, 1)],
    };
  }
}

function importTemplateValues(item: OpenStockExportRecord): Record<string, string> {
  const byCulture = new Map(item.content.map((content) => [content.culture, content]));
  const us = byCulture.get("enUS") ?? byCulture.get("esUS");
  const ca = byCulture.get("enCA") ?? byCulture.get("frCA");
  const mx = byCulture.get("esMX");
  const primary = us ?? ca ?? mx ?? item.content[0];
  const markets = [
    (us || byCulture.has("esUS")) && "US",
    (ca || byCulture.has("frCA")) && "CA",
    mx && "MX",
  ].filter(Boolean);

  return {
    cultures: markets.join(", "),
    skuNumber: item.sku,
    productName: primary?.productName || "",
    stamp: enumLabel(item.stamp),
    offSaleMessage: enumLabel(item.offSaleMessage),
    shortDescriptionenUS: us?.shortDescription || "",
    shortDescriptionenCA: ca?.shortDescription || "",
    longDescription: cleanRichText((us ?? primary)?.longDescription),
    longDescriptionenCA: cleanRichText(ca?.longDescription),
    longDescriptionesMX: cleanRichText(mx?.longDescription),
    isPdpRequested: item.isPdpRequested ? "Yes" : "No",
    savingsAmountenUS: us?.savingsAmount?.toString() ?? "",
    savingsAmountenCA: ca?.savingsAmount?.toString() ?? "",
    savingsAmountesMX: mx?.savingsAmount?.toString() ?? "",
    onSaleDateenUS: formatImportDate(us?.onSaleDate),
    offSaleDateenUS: formatImportDate(us?.offSaleDate),
    onSaleDateenCA: formatImportDate(ca?.onSaleDate),
    offSaleDateenCA: formatImportDate(ca?.offSaleDate),
    onSaleDateesMX: formatImportDate(mx?.onSaleDate),
    offSaleDateesMX: formatImportDate(mx?.offSaleDate),
    unitOfMeasureValueenUS: us?.unitOfMeasureValue || "",
    unitOfMeasureTitleenUS: us?.unitOfMeasureTitle || "",
    unitOfMeasureValueenCA: ca?.unitOfMeasureValue || "",
    unitOfMeasureTitleenCA: ca?.unitOfMeasureTitle || "",
    unitOfMeasureValueesMX: mx?.unitOfMeasureValue || "",
    unitOfMeasureTitleesMX: mx?.unitOfMeasureTitle || "",
    recommendedProducts: item.recommendedProducts.map((entry) => entry.recommendedSku).join(", "),
    accessories: item.accessories.map((entry) => entry.accessorySku).join(", "),
    categorySuggestions: item.categorySuggestions || "",
    dietaryNeedFacets: encodeProductFacetSelections(
      decodeProductFacetSelections(item.dietaryNeedFacets)
    ).join(", "),
    imageSkusUS: item.imageSkusUS || "",
    imageHeroPathUS: item.imageHeroPathUS || "",
    imageGlamourPathsUS: item.imageGlamourPathsUS || "",
    imageSkusCA: item.imageSkusCA || "",
    imageHeroPathCA: item.imageHeroPathCA || "",
    imageGlamourPathsCA: item.imageGlamourPathsCA || "",
    labelInfoUS: item.labelInfoUS || "",
    labelPackagingPathUS: item.labelPackagingPathUS || "",
    labelPackagingPathCA: item.labelPackagingPathCA || "",
    notes: item.notes || "",
  };
}

function wrapText(text: string, maxLength: number) {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];
  for (const paragraph of paragraphs) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (next.length > maxLength && line) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    lines.push(line);
  }
  return lines;
}

function pdfLiteral(value: string) {
  const safe = value
    .replace(/®/g, "(R)")
    .replace(/™/g, "(TM)")
    .replace(/[–—]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "");
  return `(${safe.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)")})`;
}

function buildPdfLines(context: ExportContext) {
  const { item, currentVersion } = context;
  const productName = item.content[0]?.productName || "Untitled product";
  const lines: Array<{ text: string; bold?: boolean; gap?: boolean }> = [
    { text: "Open Stock SKU Request", bold: true },
    { text: `${productName} - SKU ${item.sku}`, bold: true },
    { text: `Current Version: ${currentVersion}`, gap: true },
    { text: "Summary", bold: true },
  ];

  summaryRows(context).forEach(([field, value]) => {
    lines.push({ text: `${field}: ${value || ""}` });
  });

  lines.push({ text: "Market Content", bold: true, gap: true });
  item.content.forEach((content) => {
    lines.push({ text: formatCulture(content.culture), bold: true });
    [
      ["Product Title", content.productName || ""],
      ["Short Description", content.shortDescription || ""],
      ["Text Long Description", cleanRichText(content.longDescription)],
      ["Savings", formatPrice(Number(content.savingsAmount ?? 0))],
      ["On Sale Date", formatMaybeDate(content.onSaleDate)],
      ["Off Sale Date", formatMaybeDate(content.offSaleDate)],
      ["Unit", [content.unitOfMeasureValue, content.unitOfMeasureTitle].filter(Boolean).join(" ")],
    ].forEach(([field, value]) => lines.push({ text: `${field}: ${value}` }));
    lines.push({ text: "", gap: true });
  });

  lines.push({ text: "Related SKUs", bold: true });
  lines.push({
    text: `Recommended Products: ${item.recommendedProducts.map((entry) => entry.recommendedSku).join(", ") || "None"}`,
  });
  lines.push({ text: `Accessories: ${item.accessories.map((entry) => entry.accessorySku).join(", ") || "None"}` });
  lines.push({ text: "Categories & Facets", bold: true, gap: true });
  lines.push({ text: `Suggested Categories: ${item.categorySuggestions?.replace(/\r?\n/g, ", ") || "None"}` });
  lines.push({ text: `Product Facets: ${formatProductFacetSelections(item.dietaryNeedFacets).replace(/\r?\n/g, "; ") || "None"}` });
  return lines;
}

export function buildOpenStockPdfExport(context: ExportContext) {
  const pageWidth = 612;
  const pageHeight = 792;
  const margin = 42;
  const top = 744;
  const lineHeight = 14;
  const maxChars = 96;
  const pages: string[][] = [[]];
  let y = top;

  const addLine = (text: string, bold = false, gap = false) => {
    if (gap) y -= 8;
    for (const wrapped of wrapText(text, maxChars)) {
      if (y < margin) {
        pages.push([]);
        y = top;
      }
      const font = bold ? "F2" : "F1";
      const size = bold ? 12 : 10;
      pages[pages.length - 1].push(`BT /${font} ${size} Tf ${margin} ${y} Td ${pdfLiteral(wrapped)} Tj ET`);
      y -= lineHeight;
    }
  };

  buildPdfLines(context).forEach((line) => addLine(line.text, line.bold, line.gap));

  const objects: string[] = [];
  const addObject = (body: string) => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = addObject("<< /Type /Catalog /Pages 2 0 R >>");
  const pagesId = addObject("");
  const fontId = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const boldFontId = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
  const pageIds: number[] = [];

  for (const pageLines of pages) {
    const stream = pageLines.join("\n");
    const contentId = addObject(`<< /Length ${Buffer.byteLength(stream, "ascii")} >>\nstream\n${stream}\nendstream`);
    const pageId = addObject(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 ${fontId} 0 R /F2 ${boldFontId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(pdf, "ascii"));
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf, "ascii");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let index = 1; index < offsets.length; index += 1) {
    pdf += `${offsets[index].toString().padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, "ascii");
}
