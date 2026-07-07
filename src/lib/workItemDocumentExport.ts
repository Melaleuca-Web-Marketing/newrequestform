import ExcelJS from "exceljs";

export type ExportRow = [label: string, value: string | number | boolean | null | undefined];

export type ExportTable = {
  title: string;
  columns: string[];
  rows: Array<Array<string | number | boolean | null | undefined>>;
};

export type ExportSection = {
  title: string;
  rows?: ExportRow[];
  tables?: ExportTable[];
};

export type WorkItemExportDocument = {
  title: string;
  subtitle?: string;
  sections: ExportSection[];
};

function display(value: string | number | boolean | null | undefined) {
  if (value === null || value === undefined || value === "") return "";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

function safeSheetName(value: string, fallback: string) {
  const cleaned = value.replace(/[*?:/\\[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 31);
  return cleaned || fallback;
}

export async function buildWorkItemExcelExport(document: WorkItemExportDocument) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "New Request Form";
  workbook.created = new Date();

  const details = workbook.addWorksheet("Details");
  details.columns = [
    { key: "field", width: 30 },
    { key: "value", width: 90 },
  ];

  const title = details.addRow({ field: document.title, value: document.subtitle ?? "" });
  title.font = { bold: true, size: 16, color: { argb: "FFFFFFFF" } };
  title.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF30862D" } };
  details.mergeCells(title.number, 1, title.number, 2);

  for (const section of document.sections) {
    details.addRow({});
    const heading = details.addRow({ field: section.title });
    heading.font = { bold: true, color: { argb: "FF1F2937" } };
    heading.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFF6EF" } };
    details.mergeCells(heading.number, 1, heading.number, 2);

    for (const [label, value] of section.rows ?? []) {
      const row = details.addRow({ field: label, value: display(value) });
      row.getCell("field").font = { bold: true };
      row.getCell("value").alignment = { wrapText: true, vertical: "top" };
    }
  }

  details.eachRow((row) => {
    row.eachCell((cell) => {
      cell.border = { bottom: { style: "thin", color: { argb: "FFE5E7EB" } } };
    });
  });
  details.views = [{ state: "frozen", ySplit: 1 }];

  let tableIndex = 1;
  for (const section of document.sections) {
    for (const table of section.tables ?? []) {
      const sheet = workbook.addWorksheet(safeSheetName(table.title, `Table ${tableIndex}`));
      tableIndex += 1;
      sheet.columns = table.columns.map((column) => ({ header: column, key: column, width: 28 }));
      sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
      sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF30862D" } };
      table.rows.forEach((values) => {
        sheet.addRow(Object.fromEntries(table.columns.map((column, index) => [column, display(values[index])])));
      });
      sheet.columns.forEach((column) => {
        column.alignment = { wrapText: true, vertical: "top" };
      });
      sheet.views = [{ state: "frozen", ySplit: 1 }];
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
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

function tableLine(columns: string[], values: Array<string | number | boolean | null | undefined>) {
  return columns.map((column, index) => `${column}: ${display(values[index])}`).join(" | ");
}

export function buildWorkItemPdfExport(document: WorkItemExportDocument) {
  const pageWidth = 612;
  const pageHeight = 792;
  const margin = 42;
  const top = 744;
  const lineHeight = 14;
  const maxChars = 98;
  const pages: string[][] = [[]];
  let y = top;

  const addLine = (text: string, options: { bold?: boolean; gap?: boolean; size?: number } = {}) => {
    if (options.gap) y -= 8;
    for (const wrapped of wrapText(text, maxChars)) {
      if (y < margin) {
        pages.push([]);
        y = top;
      }
      const font = options.bold ? "F2" : "F1";
      const size = options.size ?? (options.bold ? 12 : 10);
      pages[pages.length - 1].push(`BT /${font} ${size} Tf ${margin} ${y} Td ${pdfLiteral(wrapped)} Tj ET`);
      y -= lineHeight;
    }
  };

  addLine(document.title, { bold: true, size: 16 });
  if (document.subtitle) addLine(document.subtitle, { size: 11 });

  for (const section of document.sections) {
    addLine(section.title, { bold: true, gap: true, size: 12 });
    for (const [label, value] of section.rows ?? []) {
      addLine(`${label}: ${display(value)}`);
    }
    for (const table of section.tables ?? []) {
      addLine(table.title, { bold: true, gap: true });
      if (table.rows.length === 0) {
        addLine("None");
      } else {
        table.rows.forEach((row) => addLine(tableLine(table.columns, row)));
      }
    }
  }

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
