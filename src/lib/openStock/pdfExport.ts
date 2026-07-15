import { CULTURE_LABELS, type CultureCode } from "@/lib/cultures";
import { formatDate } from "@/lib/dateUtils";
import type { OpenStockExportRecord } from "@/lib/openStock/export";
import { formatProductFacetSelections } from "@/lib/openStock/categoryFacets";
import { richTextToPlainText, sanitizeRichTextHtml } from "@/lib/richText";
import { formatPrice, toTitleCase } from "@/lib/textUtils";
import { readFileSync } from "fs";
import { join } from "path";
import { inflateSync } from "zlib";

type ExportContext = {
  item: OpenStockExportRecord;
  currentVersion: number;
};

type PdfColor = readonly [number, number, number];
type PdfFont = "F1" | "F2" | "F3" | "F4";
type PdfPage = { commands: string[] };
type KeyValueRow = readonly [string, string | null | undefined];
type PdfImage = { width: number; height: number; rgb: Buffer; alpha?: Buffer };
type PdfTextRun = { text: string; bold?: boolean; italic?: boolean };

const COLORS = {
  green: [0.18, 0.53, 0.18],
  darkGreen: [0.12, 0.39, 0.13],
  dark: [0.09, 0.12, 0.16],
  muted: [0.42, 0.45, 0.48],
  lightText: [1, 1, 1],
  border: [0.86, 0.88, 0.9],
  softGreen: [0.91, 0.97, 0.91],
  softGray: [0.97, 0.98, 0.99],
  white: [1, 1, 1],
} satisfies Record<string, PdfColor>;

function formatCulture(value: string) {
  return CULTURE_LABELS[value as CultureCode] ?? value;
}

function formatMaybeDate(value: Date | string | null | undefined) {
  if (!value) return "";
  return formatDate(value instanceof Date ? value.toISOString() : value);
}

function cleanRichText(value: string | null | undefined) {
  return richTextToPlainText(value ?? "");
}

function cleanPdfText(value: string | null | undefined) {
  return (value ?? "")
    .replace(/Â®/g, "(R)")
    .replace(/®/g, "(R)")
    .replace(/â„¢/g, "(TM)")
    .replace(/™/g, "(TM)")
    .replace(/[â€“â€”–—]/g, "-")
    .replace(/[â€œâ€“”]/g, '"')
    .replace(/[â€˜â€™‘’]/g, "'")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "")
    .replace(/\s+\n/g, "\n")
    .trim();
}

function pdfLiteral(value: string) {
  const safe = cleanPdfText(value);
  return `(${safe.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)")})`;
}

function cleanPdfInlineText(value: string | null | undefined) {
  return (value ?? "")
    .replace(/Ã‚Â®/g, "(R)")
    .replace(/Â®/g, "(R)")
    .replace(/Ã¢â€žÂ¢/g, "(TM)")
    .replace(/â„¢/g, "(TM)")
    .replace(/[Ã¢â‚¬â€œÃ¢â‚¬â€â€“â€”]/g, "-")
    .replace(/[Ã¢â‚¬Å“Ã¢â‚¬Ââ€œâ€]/g, '"')
    .replace(/[Ã¢â‚¬ËœÃ¢â‚¬â„¢â€˜â€™]/g, "'")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "");
}

function pdfInlineLiteral(value: string) {
  const safe = cleanPdfInlineText(value);
  return `(${safe.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)")})`;
}

function decodeHtmlEntities(value: string) {
  const namedEntities: Record<string, string> = {
    amp: "&",
    apos: "'",
    copy: "(C)",
    gt: ">",
    hellip: "...",
    ldquo: '"',
    lsquo: "'",
    lt: "<",
    mdash: "-",
    nbsp: " ",
    ndash: "-",
    quot: '"',
    rdquo: '"',
    reg: "(R)",
    rsquo: "'",
    trade: "(TM)",
  };

  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (entity, code: string) => {
    if (code.startsWith("#x") || code.startsWith("#X")) {
      const parsed = Number.parseInt(code.slice(2), 16);
      return Number.isFinite(parsed) ? String.fromCodePoint(parsed) : entity;
    }
    if (code.startsWith("#")) {
      const parsed = Number.parseInt(code.slice(1), 10);
      return Number.isFinite(parsed) ? String.fromCodePoint(parsed) : entity;
    }
    return namedEntities[code.toLowerCase()] ?? entity;
  });
}

function mergeTextRun(runs: PdfTextRun[], text: string, bold: boolean, italic: boolean) {
  const clean = cleanPdfInlineText(decodeHtmlEntities(text)).replace(/[ \t\r\n]+/g, " ");
  if (!clean) return;
  const previous = runs[runs.length - 1];
  if (previous && Boolean(previous.bold) === bold && Boolean(previous.italic) === italic && !previous.text.endsWith("\n")) {
    previous.text += clean;
    return;
  }
  runs.push({ text: clean, bold, italic });
}

function appendRichBreak(runs: PdfTextRun[]) {
  const previous = runs[runs.length - 1];
  if (previous?.text.endsWith("\n")) return;
  runs.push({ text: "\n" });
}

function richTextToRuns(value: string | null | undefined) {
  const html = sanitizeRichTextHtml(value);
  if (!html) return [];

  const runs: PdfTextRun[] = [];
  let boldDepth = 0;
  let italicDepth = 0;

  for (const match of html.matchAll(/<[^>]+>|[^<]+/g)) {
    const token = match[0];
    if (!token.startsWith("<")) {
      mergeTextRun(runs, token, boldDepth > 0, italicDepth > 0);
      continue;
    }

    const tag = token
      .replace(/^<\s*\/?\s*/, "")
      .replace(/\s*\/?\s*>$/, "")
      .split(/\s+/)[0]
      ?.toLowerCase();
    const closing = /^<\s*\//.test(token);

    if (!tag) continue;
    if (tag === "br") appendRichBreak(runs);
    else if ((tag === "strong" || tag === "b") && closing) boldDepth = Math.max(0, boldDepth - 1);
    else if (tag === "strong" || tag === "b") boldDepth += 1;
    else if ((tag === "em" || tag === "i") && closing) italicDepth = Math.max(0, italicDepth - 1);
    else if (tag === "em" || tag === "i") italicDepth += 1;
    else if (tag === "li" && !closing) mergeTextRun(runs, "- ", boldDepth > 0, italicDepth > 0);
    else if (closing && /^(p|div|li|h[1-6]|blockquote)$/.test(tag)) appendRichBreak(runs);
  }

  while (runs[0]?.text === "\n") runs.shift();
  while (runs[runs.length - 1]?.text === "\n") runs.pop();
  return runs;
}

function colorOp(color: PdfColor, op: "rg" | "RG") {
  return `${color.map((part) => part.toFixed(3)).join(" ")} ${op}`;
}

function fontForRun(run: PdfTextRun): PdfFont {
  if (run.bold && run.italic) return "F4";
  if (run.italic) return "F3";
  if (run.bold) return "F2";
  return "F1";
}

function approxTextWidth(value: string, size: number, font: PdfFont = "F1") {
  const weight = font === "F2" || font === "F4" ? 0.58 : 0.52;
  return cleanPdfInlineText(value).length * size * weight;
}

function appendLineRun(line: PdfTextRun[], run: PdfTextRun) {
  if (!run.text) return;
  const previous = line[line.length - 1];
  if (
    previous &&
    Boolean(previous.bold) === Boolean(run.bold) &&
    Boolean(previous.italic) === Boolean(run.italic)
  ) {
    previous.text += run.text;
    return;
  }
  line.push({ ...run });
}

function wrapRichTextRuns(runs: PdfTextRun[], maxWidth: number, size: number) {
  const lines: PdfTextRun[][] = [];
  let line: PdfTextRun[] = [];
  let lineWidth = 0;

  function pushLine() {
    lines.push(line.length ? line : [{ text: "" }]);
    line = [];
    lineWidth = 0;
  }

  for (const run of runs) {
    const parts = run.text.split(/(\n|\s+)/).filter(Boolean);
    for (const part of parts) {
      if (part === "\n") {
        pushLine();
        continue;
      }
      if (/^\s+$/.test(part)) continue;

      const font = fontForRun(run);
      const spaceWidth = lineWidth > 0 ? approxTextWidth(" ", size, font) : 0;
      const wordWidth = approxTextWidth(part, size, font);
      if (lineWidth > 0 && lineWidth + spaceWidth + wordWidth > maxWidth) {
        pushLine();
      }
      if (lineWidth > 0) {
        appendLineRun(line, { text: " ", bold: run.bold, italic: run.italic });
        lineWidth += spaceWidth;
      }
      appendLineRun(line, { text: part, bold: run.bold, italic: run.italic });
      lineWidth += wordWidth;
    }
  }

  if (line.length) lines.push(line);
  return lines.length ? lines : [[{ text: "" }]];
}

function wrapText(value: string | null | undefined, maxWidth: number, size: number, font: PdfFont = "F1") {
  const paragraphs = cleanPdfText(value).split(/\r?\n/);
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
      if (approxTextWidth(next, size, font) <= maxWidth) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      if (approxTextWidth(word, size, font) <= maxWidth) {
        line = word;
        continue;
      }
      const maxChars = Math.max(8, Math.floor(maxWidth / (size * 0.52)));
      for (let index = 0; index < word.length; index += maxChars) {
        const chunk = word.slice(index, index + maxChars);
        if (index + maxChars >= word.length) line = chunk;
        else lines.push(chunk);
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function listText(value: string | null | undefined) {
  return cleanPdfText(value).replace(/\r?\n/g, ", ");
}

function marketRows(content: OpenStockExportRecord["content"][number]): KeyValueRow[] {
  return [
    ["Product Title", content.productName || ""],
    ["Short Description", content.shortDescription || ""],
    ["Text Long Description", cleanRichText(content.longDescription)],
    ["Savings", formatPrice(Number(content.savingsAmount ?? 0))],
    ["On Sale Date", formatMaybeDate(content.onSaleDate)],
    ["Off Sale Date", formatMaybeDate(content.offSaleDate)],
    ["Unit", [content.unitOfMeasureValue, content.unitOfMeasureTitle].filter(Boolean).join(" ")],
  ];
}

function normalizedMarketValue(value: unknown) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "number") return Number.isFinite(value) ? String(Number(value)) : "";
  if (value && typeof value === "object" && "toNumber" in value && typeof value.toNumber === "function") {
    const numeric = value.toNumber();
    return Number.isFinite(numeric) ? String(Number(numeric)) : "";
  }
  return cleanPdfText(String(value ?? "")).toLowerCase();
}

function marketsRenderSame(
  left: OpenStockExportRecord["content"][number],
  right: OpenStockExportRecord["content"][number]
) {
  const leftRows = marketRows(left);
  const rightRows = marketRows(right);
  return leftRows.every(([, value], index) => normalizedMarketValue(value) === normalizedMarketValue(rightRows[index]?.[1]));
}

function paethPredictor(left: number, up: number, upperLeft: number) {
  const p = left + up - upperLeft;
  const pa = Math.abs(p - left);
  const pb = Math.abs(p - up);
  const pc = Math.abs(p - upperLeft);
  if (pa <= pb && pa <= pc) return left;
  if (pb <= pc) return up;
  return upperLeft;
}

function hexStream(buffer: Buffer) {
  return `${buffer.toString("hex")}>`;
}

function resizeImageNearest(image: PdfImage, targetWidth: number) {
  if (image.width <= targetWidth) return image;
  const targetHeight = Math.max(1, Math.round(image.height * (targetWidth / image.width)));
  const rgb = Buffer.alloc(targetWidth * targetHeight * 3);
  const alpha = image.alpha ? Buffer.alloc(targetWidth * targetHeight) : undefined;

  for (let y = 0; y < targetHeight; y += 1) {
    const sourceY = Math.min(image.height - 1, Math.floor((y * image.height) / targetHeight));
    for (let x = 0; x < targetWidth; x += 1) {
      const sourceX = Math.min(image.width - 1, Math.floor((x * image.width) / targetWidth));
      const sourcePixel = sourceY * image.width + sourceX;
      const targetPixel = y * targetWidth + x;
      rgb[targetPixel * 3] = image.rgb[sourcePixel * 3];
      rgb[targetPixel * 3 + 1] = image.rgb[sourcePixel * 3 + 1];
      rgb[targetPixel * 3 + 2] = image.rgb[sourcePixel * 3 + 2];
      if (alpha && image.alpha) alpha[targetPixel] = image.alpha[sourcePixel];
    }
  }

  return { width: targetWidth, height: targetHeight, rgb, alpha };
}

function readLogoPngImage(): PdfImage | null {
  try {
    const png = readFileSync(join(process.cwd(), "public", "melaleuca-logo-reverse.png"));
    if (png.toString("ascii", 1, 4) !== "PNG") return null;

    let offset = 8;
    let width = 0;
    let height = 0;
    let bitDepth = 0;
    let colorType = 0;
    let interlace = 0;
    const idatChunks: Buffer[] = [];
    let palette: Buffer | null = null;
    let transparency: Buffer | null = null;

    while (offset < png.length) {
      const length = png.readUInt32BE(offset);
      const type = png.toString("ascii", offset + 4, offset + 8);
      const data = png.subarray(offset + 8, offset + 8 + length);
      offset += 12 + length;

      if (type === "IHDR") {
        width = data.readUInt32BE(0);
        height = data.readUInt32BE(4);
        bitDepth = data[8];
        colorType = data[9];
        interlace = data[12];
      } else if (type === "PLTE") {
        palette = data;
      } else if (type === "tRNS") {
        transparency = data;
      } else if (type === "IDAT") {
        idatChunks.push(data);
      } else if (type === "IEND") {
        break;
      }
    }

    if (!width || !height || bitDepth !== 8 || interlace !== 0 || idatChunks.length === 0) return null;

    const bytesPerPixel =
      colorType === 0 ? 1 :
      colorType === 2 ? 3 :
      colorType === 3 ? 1 :
      colorType === 4 ? 2 :
      colorType === 6 ? 4 :
      0;
    if (!bytesPerPixel) return null;

    const inflated = inflateSync(Buffer.concat(idatChunks));
    const stride = width * bytesPerPixel;
    const rows = Buffer.alloc(height * stride);
    let sourceOffset = 0;

    for (let row = 0; row < height; row += 1) {
      const filter = inflated[sourceOffset++];
      const rowOffset = row * stride;
      const previousRowOffset = rowOffset - stride;
      for (let col = 0; col < stride; col += 1) {
        const raw = inflated[sourceOffset++];
        const left = col >= bytesPerPixel ? rows[rowOffset + col - bytesPerPixel] : 0;
        const up = row > 0 ? rows[previousRowOffset + col] : 0;
        const upperLeft = row > 0 && col >= bytesPerPixel ? rows[previousRowOffset + col - bytesPerPixel] : 0;
        const value =
          filter === 0 ? raw :
          filter === 1 ? raw + left :
          filter === 2 ? raw + up :
          filter === 3 ? raw + Math.floor((left + up) / 2) :
          filter === 4 ? raw + paethPredictor(left, up, upperLeft) :
          raw;
        rows[rowOffset + col] = value & 0xff;
      }
    }

    const rgb = Buffer.alloc(width * height * 3);
    const alpha = Buffer.alloc(width * height);
    let hasAlpha = false;

    for (let pixel = 0; pixel < width * height; pixel += 1) {
      const source = pixel * bytesPerPixel;
      const target = pixel * 3;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 255;

      if (colorType === 0) {
        r = g = b = rows[source];
      } else if (colorType === 2) {
        r = rows[source];
        g = rows[source + 1];
        b = rows[source + 2];
      } else if (colorType === 3) {
        const paletteIndex = rows[source];
        r = palette?.[paletteIndex * 3] ?? 0;
        g = palette?.[paletteIndex * 3 + 1] ?? 0;
        b = palette?.[paletteIndex * 3 + 2] ?? 0;
        a = transparency?.[paletteIndex] ?? 255;
      } else if (colorType === 4) {
        r = g = b = rows[source];
        a = rows[source + 1];
      } else if (colorType === 6) {
        r = rows[source];
        g = rows[source + 1];
        b = rows[source + 2];
        a = rows[source + 3];
      }

      rgb[target] = r;
      rgb[target + 1] = g;
      rgb[target + 2] = b;
      alpha[pixel] = a;
      if (a < 255) hasAlpha = true;
    }

    return resizeImageNearest({ width, height, rgb, alpha: hasAlpha ? alpha : undefined }, 420);
  } catch {
    return null;
  }
}

export function buildOpenStockPdfExport({ item, currentVersion }: ExportContext) {
  const pageWidth = 612;
  const pageHeight = 792;
  const margin = 40;
  const contentWidth = pageWidth - margin * 2;
  const footerHeight = 28;
  const top = pageHeight - margin;
  const pages: PdfPage[] = [{ commands: [] }];
  let y = top;
  const logoImage = readLogoPngImage();

  const sortedContent = [...item.content].sort((a, b) => {
    const order = (culture: string) => (culture === "enUS" ? 0 : culture === "enCA" ? 1 : 2);
    return order(a.culture) - order(b.culture) || a.culture.localeCompare(b.culture);
  });
  const enUSContent = sortedContent.find((content) => content.culture === "enUS");
  const productName = enUSContent?.productName || sortedContent[0]?.productName || "Untitled product";
  const visibleContent = sortedContent.filter((content) => {
    if (content.culture !== "enCA" || !enUSContent) return true;
    return !marketsRenderSame(content, enUSContent);
  });
  const marketLabels = sortedContent.map((content) => formatCulture(content.culture)).join(", ") || "None";
  const recommendedSkus = item.recommendedProducts.map((entry) => entry.recommendedSku).join(", ");
  const accessorySkus = item.accessories.map((entry) => entry.accessorySku).join(", ");

  const currentPage = () => pages[pages.length - 1];
  const command = (value: string) => currentPage().commands.push(value);

  function drawRect(x: number, topY: number, width: number, height: number, fill?: PdfColor, stroke?: PdfColor) {
    const ops = ["q"];
    if (fill) ops.push(colorOp(fill, "rg"));
    if (stroke) ops.push(colorOp(stroke, "RG"));
    ops.push(`${x} ${topY - height} ${width} ${height} re`);
    ops.push(fill && stroke ? "B" : fill ? "f" : "S");
    ops.push("Q");
    command(ops.join(" "));
  }

  function drawText(
    value: string,
    x: number,
    baselineY: number,
    size = 10,
    font: PdfFont = "F1",
    color: PdfColor = COLORS.dark
  ) {
    if (!cleanPdfText(value)) return;
    command(`BT /${font} ${size} Tf ${colorOp(color, "rg")} ${x} ${baselineY} Td ${pdfLiteral(value)} Tj ET`);
  }

  function drawRichLine(
    runs: PdfTextRun[],
    x: number,
    baselineY: number,
    size = 9,
    color: PdfColor = COLORS.dark
  ) {
    const textOps = runs
      .filter((run) => Boolean(run.text))
      .map((run) => `/${fontForRun(run)} ${size} Tf ${pdfInlineLiteral(run.text)} Tj`);

    if (textOps.length === 0) return;

    command(`BT ${colorOp(color, "rg")} ${x.toFixed(2)} ${baselineY} Td ${textOps.join(" ")} ET`);
  }

  function drawLogo(x: number, topY: number, width: number) {
    if (!logoImage) {
      drawText("Melaleuca", x, topY - 18, 25, "F2", COLORS.lightText);
      return;
    }
    const height = width * (logoImage.height / logoImage.width);
    command(`q ${width.toFixed(2)} 0 0 ${height.toFixed(2)} ${x.toFixed(2)} ${(topY - height).toFixed(2)} cm /ImLogo Do Q`);
  }

  function newPage() {
    pages.push({ commands: [] });
    y = top;
    drawText("Confidential - Internal Use Only", margin, pageHeight - 24, 8, "F2", COLORS.muted);
    drawText(`SKU ${item.sku}`, pageWidth - margin - 72, pageHeight - 24, 8, "F1", COLORS.muted);
    y -= 8;
  }

  function ensureSpace(height: number) {
    if (y - height < margin + footerHeight) newPage();
  }

  function verticalGap(amount = 12) {
    y -= amount;
  }

  function addHero() {
    drawRect(0, pageHeight, pageWidth, 110, COLORS.green);
    drawLogo(margin, pageHeight - 26, 128);
    drawText("Confidential - Internal Use Only", margin, pageHeight - 84, 10, "F2", COLORS.lightText);
    drawText("For internal SKU setup and review. Do not distribute externally.", margin, pageHeight - 100, 8, "F1", COLORS.lightText);

    const detailX = pageWidth - margin - 230;
    drawRect(detailX, pageHeight - 22, 230, 86, COLORS.darkGreen);
    drawText("SKU Request Form", detailX + 14, pageHeight - 39, 8, "F2", COLORS.lightText);
    drawText(`SKU ${item.sku}`, detailX + 14, pageHeight - 60, 18, "F2", COLORS.lightText);
    wrapText(productName, 195, 10, "F1")
      .slice(0, 2)
      .forEach((line, index) => drawText(line, detailX + 14, pageHeight - 77 - index * 13, 10, "F1", COLORS.lightText));
    drawText(`Version ${currentVersion} - ${toTitleCase(item.status)}`, detailX + 14, pageHeight - 103, 8, "F2", COLORS.lightText);
    y = pageHeight - 132;
  }

  function addSection(title: string, subtitle?: string) {
    const height = subtitle ? 46 : 36;
    ensureSpace(height + 18);
    verticalGap(8);
    drawRect(margin, y, contentWidth, height, COLORS.softGreen, COLORS.border);
    drawText(title, margin + 12, y - 16, 12, "F2", COLORS.green);
    if (subtitle) drawText(subtitle, margin + 12, y - 34, 8, "F1", COLORS.muted);
    y -= height + 12;
  }

  function addMetricCards(cards: KeyValueRow[], columns = 3) {
    const gap = 8;
    const width = (contentWidth - gap * (columns - 1)) / columns;
    const height = 54;
    for (let index = 0; index < cards.length; index += columns) {
      const row = cards.slice(index, index + columns);
      ensureSpace(height + 12);
      row.forEach(([label, value], colIndex) => {
        const x = margin + colIndex * (width + gap);
        drawRect(x, y, width, height, COLORS.white, COLORS.border);
        drawText(label.toUpperCase(), x + 10, y - 16, 7, "F2", COLORS.muted);
        wrapText(value || "None", width - 20, 10, "F2")
          .slice(0, 2)
          .forEach((line, lineIndex) => {
            drawText(line, x + 10, y - 32 - lineIndex * 12, 10, "F2", COLORS.dark);
          });
      });
      y -= height + 10;
    }
  }

  function addKeyValueRows(rows: KeyValueRow[]) {
    const labelWidth = 118;
    rows.forEach(([label, rawValue], index) => {
      const value = rawValue || "None";
      const valueWidth = contentWidth - labelWidth - 24;
      const lines = wrapText(value, valueWidth, 9);
      const height = Math.max(34, lines.length * 12 + 16);
      ensureSpace(height + 4);
      drawRect(margin, y, contentWidth, height, index % 2 === 0 ? COLORS.softGray : COLORS.white, COLORS.border);
      drawText(label, margin + 10, y - 16, 8, "F2", COLORS.muted);
      lines.forEach((line, lineIndex) => {
        drawText(line, margin + labelWidth, y - 16 - lineIndex * 12, 9, "F1", COLORS.dark);
      });
      y -= height;
    });
    verticalGap(6);
  }

  function addRichKeyValueRow(label: string, richHtml: string | null | undefined) {
    const labelWidth = 118;
    const valueWidth = contentWidth - labelWidth - 24;
    const runs = richTextToRuns(richHtml);
    const lines = wrapRichTextRuns(runs, valueWidth, 9);
    const height = Math.max(34, lines.length * 12 + 16);
    ensureSpace(height + 4);
    drawRect(margin, y, contentWidth, height, COLORS.softGray, COLORS.border);
    drawText(label, margin + 10, y - 16, 8, "F2", COLORS.muted);
    lines.forEach((line, lineIndex) => {
      drawRichLine(line, margin + labelWidth, y - 16 - lineIndex * 12, 9, COLORS.dark);
    });
    y -= height;
    verticalGap(6);
  }

  function addSubsection(title: string) {
    ensureSpace(28);
    drawText(title, margin, y - 4, 11, "F2", COLORS.dark);
    drawRect(margin, y - 10, contentWidth, 1, COLORS.border);
    y -= 22;
  }

  addHero();

  addSection("Build Overview", "Core setup information for creating and reviewing this SKU.");
  addMetricCards([
    ["SKU Number", item.sku],
    ["Product Title", productName],
    ["Markets", marketLabels],
    ["Stamp", item.stamp ? toTitleCase(item.stamp) : "None"],
    ["Off Sale Messaging", item.offSaleMessage ? toTitleCase(item.offSaleMessage) : "None"],
    ["Detail Page Requested", item.isPdpRequested ? "Yes" : "No"],
  ]);
  addKeyValueRows([
    ["Notes", item.notes || ""],
  ]);

  addSection("Market Content", "Localized copy, offer details, dates, and unit information.");
  visibleContent.forEach((content) => {
    addSubsection(formatCulture(content.culture));
    const rows = marketRows(content);
    addKeyValueRows(rows.slice(0, 2));
    addRichKeyValueRow("Text Long Description", content.longDescription);
    addKeyValueRows(rows.slice(3));
  });

  addSection("Categories & Facets", "Optional placement and filter suggestions.");
  addKeyValueRows([
    ["Suggested Categories", listText(item.categorySuggestions) || ""],
    ["Product Facets", formatProductFacetSelections(item.dietaryNeedFacets)],
  ]);

  addSection("Related SKUs", "Copy-friendly SKU lists for recommendations and accessories.");
  addKeyValueRows([
    ["Recommended Products", recommendedSkus],
    ["Accessories", accessorySkus],
  ]);

  addSection("Images & Label Assets", "Source paths and image SKU references.");
  addKeyValueRows([
    ["US Image SKUs", item.imageSkusUS || ""],
    ["US Hero Image Path", item.imageHeroPathUS || ""],
    ["US Glamour Image Paths", item.imageGlamourPathsUS || ""],
    ["CA Image SKUs", item.imageSkusCA || ""],
    ["CA Hero Image Path", item.imageHeroPathCA || ""],
    ["CA Glamour Image Paths", item.imageGlamourPathsCA || ""],
    ["US Label Info", item.labelInfoUS || ""],
    ["US Label / Packaging Path", item.labelPackagingPathUS || ""],
    ["CA Label / Packaging Path", item.labelPackagingPathCA || ""],
  ]);

  const objects: string[] = [];
  const addObject = (body: string) => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = addObject("<< /Type /Catalog /Pages 2 0 R >>");
  const pagesId = addObject("");
  const fontId = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const boldFontId = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
  const italicFontId = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique >>");
  const boldItalicFontId = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-BoldOblique >>");
  let logoImageId: number | null = null;
  if (logoImage) {
    let logoMaskId: number | null = null;
    if (logoImage.alpha) {
      const maskStream = hexStream(logoImage.alpha);
      logoMaskId = addObject(
        `<< /Type /XObject /Subtype /Image /Width ${logoImage.width} /Height ${logoImage.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /ASCIIHexDecode /Length ${Buffer.byteLength(maskStream, "ascii")} >>\nstream\n${maskStream}\nendstream`
      );
    }
    const imageStream = hexStream(logoImage.rgb);
    logoImageId = addObject(
      `<< /Type /XObject /Subtype /Image /Width ${logoImage.width} /Height ${logoImage.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /ASCIIHexDecode ${logoMaskId ? `/SMask ${logoMaskId} 0 R ` : ""}/Length ${Buffer.byteLength(imageStream, "ascii")} >>\nstream\n${imageStream}\nendstream`
    );
  }
  const pageIds: number[] = [];

  for (const [pageIndex, page] of pages.entries()) {
    const footer = [
      `BT /F1 8 Tf ${colorOp(COLORS.muted, "rg")} ${margin} 24 Td ${pdfLiteral(`SKU Request Form SKU ${item.sku}`)} Tj ET`,
      `BT /F1 8 Tf ${colorOp(COLORS.muted, "rg")} ${pageWidth - margin - 64} 24 Td ${pdfLiteral(`Page ${pageIndex + 1} of ${pages.length}`)} Tj ET`,
    ];
    const stream = [...page.commands, ...footer].join("\n");
    const contentId = addObject(`<< /Length ${Buffer.byteLength(stream, "ascii")} >>\nstream\n${stream}\nendstream`);
    const xObjectResources = logoImageId ? `/XObject << /ImLogo ${logoImageId} 0 R >> ` : "";
    const pageId = addObject(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 ${fontId} 0 R /F2 ${boldFontId} 0 R /F3 ${italicFontId} 0 R /F4 ${boldItalicFontId} 0 R >> ${xObjectResources}>> /Contents ${contentId} 0 R >>`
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
