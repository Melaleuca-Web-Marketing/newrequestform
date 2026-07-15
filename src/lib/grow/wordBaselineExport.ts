import "server-only";

import JSZip from "jszip";
import {
  GROW_LOCALE_CODES,
  GROW_LOCALES,
  GROW_UPDATE_CENTER_SECTIONS,
  type GrowLocale,
  type GrowPageKey,
} from "@/lib/grow/slotTemplate";
import type { GrowLiveImportBanner, GrowLiveImportResult } from "@/lib/liveImport/growTypes";
import { richTextToPlainText } from "@/lib/richText";

type DocCell = {
  text: string;
  fill?: string;
  bold?: boolean;
};

const CURRENT_FILL = "FFF2CC";
const REQUESTED_FILL = "E2F0D9";
const HEADER_FILL = "30862D";

function escapeXml(value: string | number | boolean | null | undefined) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function cleanText(value: string | null | undefined) {
  return richTextToPlainText(value ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/\r\n/g, "\n")
    .trim();
}

function cell(value: string | null | undefined, options: Omit<DocCell, "text"> = {}): DocCell {
  return { text: value ?? "", ...options };
}

function paragraph(text: string, options: { bold?: boolean; size?: number; color?: string; spacingAfter?: number } = {}) {
  const lines = text.split(/\r?\n/);
  const runProps = [
    options.bold ? "<w:b/>" : "",
    options.color ? `<w:color w:val="${options.color}"/>` : "",
    options.size ? `<w:sz w:val="${options.size * 2}"/>` : "",
  ].join("");

  return `<w:p><w:pPr>${options.spacingAfter !== undefined ? `<w:spacing w:after="${options.spacingAfter}"/>` : ""}</w:pPr><w:r><w:rPr>${runProps}</w:rPr>${lines
    .map((line, index) => `${index > 0 ? "<w:br/>" : ""}<w:t xml:space="preserve">${escapeXml(line)}</w:t>`)
    .join("")}</w:r></w:p>`;
}

function tableCell(data: DocCell, width: number) {
  return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${
    data.fill ? `<w:shd w:fill="${data.fill}"/>` : ""
  }<w:tcMar><w:top w:w="80" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tcMar></w:tcPr>${paragraph(
    data.text,
    { bold: data.bold, size: 8, color: data.fill === HEADER_FILL ? "FFFFFF" : undefined, spacingAfter: 0 }
  )}</w:tc>`;
}

function tableRow(cells: DocCell[], widths: number[]) {
  return `<w:tr>${cells.map((data, index) => tableCell(data, widths[index] ?? 1400)).join("")}</w:tr>`;
}

function table(headers: string[], rows: DocCell[][]) {
  const widths = [900, 1300, 1850, 850, 3000, 3000, 1100, 1100, 2200, 2200, 2200, 2200, 1800];
  return `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="25100" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="D9E0E6"/><w:left w:val="single" w:sz="4" w:color="D9E0E6"/><w:bottom w:val="single" w:sz="4" w:color="D9E0E6"/><w:right w:val="single" w:sz="4" w:color="D9E0E6"/><w:insideH w:val="single" w:sz="4" w:color="D9E0E6"/><w:insideV w:val="single" w:sz="4" w:color="D9E0E6"/></w:tblBorders></w:tblPr><w:tblGrid>${widths
    .map((width) => `<w:gridCol w:w="${width}"/>`)
    .join("")}</w:tblGrid>${tableRow(
    headers.map((header) => cell(header, { fill: HEADER_FILL, bold: true })),
    widths
  )}${rows.map((row) => tableRow(row, widths)).join("")}</w:tbl>`;
}

function localeLabel(locale: GrowLocale) {
  return GROW_LOCALES.find((item) => item.code === locale)?.short ?? locale;
}

function sectionLabel(value: string | null | undefined) {
  return GROW_UPDATE_CENTER_SECTIONS.find((section) => section.id === value)?.label ?? value ?? "";
}

function pageLabel(page: GrowPageKey) {
  return page === "HOME" ? "GROW Home Page" : "Update Center";
}

function imagePlacementNotes(banner: GrowLiveImportBanner) {
  return [banner.imageInfo ?? banner.imagePath, banner.size ? `Placement notes: ${banner.size}` : ""]
    .filter((value) => value?.trim())
    .join("\n");
}

function rowsForBanner(banner: GrowLiveImportBanner): DocCell[][] {
  return GROW_LOCALE_CODES.map((locale) => {
    const currentText = cleanText(banner.content[locale] || (locale === "en-US" ? banner.content["en-US"] : ""));
    return [
      cell(pageLabel(banner.page)),
      cell(sectionLabel(banner.section)),
      cell(banner.label),
      cell(localeLabel(locale)),
      cell(currentText, { fill: CURRENT_FILL }),
      cell("", { fill: REQUESTED_FILL }),
      cell(locale === "en-US" ? banner.ctaLabel : "", { fill: CURRENT_FILL }),
      cell("", { fill: REQUESTED_FILL }),
      cell(locale === "en-US" ? banner.linkDirection : "", { fill: CURRENT_FILL }),
      cell("", { fill: REQUESTED_FILL }),
      cell(locale === "en-US" ? imagePlacementNotes(banner) : "", { fill: CURRENT_FILL }),
      cell("", { fill: REQUESTED_FILL }),
      cell(""),
    ];
  });
}

function sectionBlock(title: string, banners: GrowLiveImportBanner[]) {
  const headers = [
    "Page",
    "Section",
    "Slot",
    "Locale",
    "Current Live Content",
    "Requested Update",
    "Current CTA",
    "Requested CTA",
    "Current Link",
    "Requested Link",
    "Current Image / Placement Notes",
    "Requested Image / Placement Notes",
    "Notes",
  ];
  const rows = banners.flatMap(rowsForBanner);
  return [
    paragraph(title, { bold: true, size: 14, color: "1F7A1F", spacingAfter: 80 }),
    table(headers, rows),
    paragraph("", { spacingAfter: 160 }),
  ].join("");
}

function contentTypesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`;
}

function relsXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
}

function documentRelsXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
}

function stylesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:ascii="Aptos" w:hAnsi="Aptos"/><w:sz w:val="20"/></w:rPr></w:style><w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:color="D9E0E6"/><w:left w:val="single" w:sz="4" w:color="D9E0E6"/><w:bottom w:val="single" w:sz="4" w:color="D9E0E6"/><w:right w:val="single" w:sz="4" w:color="D9E0E6"/><w:insideH w:val="single" w:sz="4" w:color="D9E0E6"/><w:insideV w:val="single" w:sz="4" w:color="D9E0E6"/></w:tblBorders></w:tblPr></w:style></w:styles>`;
}

function documentXml(result: GrowLiveImportResult) {
  const homeBanners = result.pages.HOME;
  const updateCenterBanners = result.pages.UPDATE_CENTER;
  const generatedDate = new Date(result.importedAt).toLocaleDateString("en-US");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraph(
    "GROW Update Baseline Request Template",
    { bold: true, size: 20, color: "1F7A1F", spacingAfter: 80 }
  )}${paragraph(`Generated from live GROW content on ${generatedDate}.`, { size: 10, spacingAfter: 120 })}${paragraph(
    "Use the yellow columns as the current live reference. Enter changes only in the green Requested columns. Rows with blank Requested columns will be ignored during import.",
    { bold: true, size: 10, spacingAfter: 120 }
  )}${paragraph("Go Live Date:", { spacingAfter: 40 })}${paragraph("Country / Language: North America / English & Spanish US / English & French CAN / Spanish MX", {
    spacingAfter: 40,
  })}${paragraph("Design Link:", { spacingAfter: 160 })}${sectionBlock(
    "GROW Home Page",
    homeBanners
  )}${sectionBlock("Update Center", updateCenterBanners)}<w:sectPr><w:pgSz w:w="15840" w:h="12240" w:orient="landscape"/><w:pgMar w:top="720" w:right="540" w:bottom="720" w:left="540" w:header="360" w:footer="360" w:gutter="0"/></w:sectPr></w:body></w:document>`;
}

export async function buildGrowBaselineWordDocument(result: GrowLiveImportResult) {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", contentTypesXml());
  zip.folder("_rels")?.file(".rels", relsXml());
  zip.folder("word")?.file("document.xml", documentXml(result));
  zip.folder("word")?.file("styles.xml", stylesXml());
  zip.folder("word")?.folder("_rels")?.file("document.xml.rels", documentRelsXml());
  return Buffer.from(await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
}
