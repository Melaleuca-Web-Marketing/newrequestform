/**
 * Reading Word (.docx) documents. Only text, bold/italic runs, line breaks, lists and tables are read; nothing embedded
 * (images, links, macros, fields) is followed or executed.
 */

export function decodeXml(text: string): string {
  return text.replace(/&#(x[0-9a-f]+|\d+);|&(lt|gt|quot|apos|amp);/gi, (_, numeric: string | undefined, named: string | undefined) => {
    if (numeric) {
      const code = numeric[0].toLowerCase() === "x" ? parseInt(numeric.slice(1), 16) : Number(numeric);
      return code <= 0x10ffff ? String.fromCodePoint(code) : "";
    }
    return ({ lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" } as Record<string, string>)[(named ?? "").toLowerCase()];
  });
}

export const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const RUN = /<w:r(?:\s[^>]*)?>([\s\S]*?)<\/w:r>/g;
const TEXT_PIECE = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:(br|cr|tab)\b[^>]*\/>/g;
const on = (run: string, tag: "b" | "i" | "strike") => new RegExp(`<w:${tag}(?:\\s[^>]*)?\\s*/>`).test(run) && !new RegExp(`<w:${tag}\\b[^>]*w:val="(?:0|false|off)"`).test(run);

/** Plain text of a piece of Word XML, with line breaks and tabs kept. */
export function xmlText(xml: string): string {
  return decodeXml(
    Array.from(xml.matchAll(TEXT_PIECE), (m) => (m[2] ? (m[2] === "tab" ? "\t" : "\n") : m[1])).join("")
  );
}

export interface DocxRun {
  text: string;
  bold: boolean;
  italic: boolean;
  /** Struck through: in a request, the item was withdrawn. */
  strike?: boolean;
}

/** Inline HTML for runs: bold as <strong>, italic as <em>, line breaks as <br>; trailing line breaks are dropped. */
export function htmlFromRuns(runs: DocxRun[]): string {
  return runs
    .map((r) => {
      let piece = escapeHtml(r.text).replace(/\n/g, "<br>");
      if (r.bold && r.text.trim()) piece = `<strong>${piece}</strong>`;
      if (r.italic && r.text.trim()) piece = `<em>${piece}</em>`;
      return piece;
    })
    .join("")
    .replace(/(?:<br>\s*)+$/, "");
}

/** The runs after the first `start` characters of their text. */
export function sliceRuns(runs: DocxRun[], start: number): DocxRun[] {
  const out: DocxRun[] = [];
  let skip = start;
  for (const run of runs) {
    if (skip >= run.text.length) {
      skip -= run.text.length;
      continue;
    }
    out.push({ ...run, text: run.text.slice(skip) });
    skip = 0;
  }
  return out;
}

export interface DocxParagraph {
  text: string;
  /** Inline HTML: bold as <strong>, italic as <em>, line breaks as <br>. */
  html: string;
  /** True for numbered or bulleted paragraphs. */
  listItem: boolean;
  runs: DocxRun[];
}

export function paragraphsOf(xml: string): DocxParagraph[] {
  return Array.from(xml.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g), ([, paragraph]) => {
    let text = "";
    const runs: DocxRun[] = [];
    for (const [, run] of paragraph.matchAll(RUN)) {
      const value = xmlText(run);
      if (!value) continue;
      text += value;
      runs.push({ text: value, bold: on(run, "b"), italic: on(run, "i"), ...(on(run, "strike") ? { strike: true } : {}) });
    }
    return {
      text: text.replace(/ /g, " "),
      html: htmlFromRuns(runs),
      runs,
      listItem: /<w:numPr>/.test(paragraph) || /^\s*[•●▪]\s+/.test(text),
    };
  });
}

/** One line of a paragraph (paragraphs are split at line breaks), keeping its formatting. */
export interface DocxLine {
  text: string;
  runs: DocxRun[];
  listItem: boolean;
  /** Which paragraph the line came from, so lines of one paragraph can be put back together. */
  paragraph: number;
}

/** Every non-blank line of the paragraphs, in order. */
export function linesOf(paragraphs: DocxParagraph[]): DocxLine[] {
  const lines: DocxLine[] = [];
  paragraphs.forEach((p, paragraph) => {
    let current: DocxRun[] = [];
    const flush = () => {
      const text = current.map((r) => r.text).join("").replace(/ /g, " ");
      if (text.trim()) lines.push({ text, runs: current, listItem: p.listItem, paragraph });
      current = [];
    };
    for (const run of p.runs) {
      run.text.split("\n").forEach((part, i) => {
        if (i > 0) flush();
        if (part) current.push({ ...run, text: part });
      });
    }
    flush();
  });
  return lines;
}

/** Paragraphs to simple HTML (p, strong, em, br, ul, li): consecutive list paragraphs become one list. */
export function paragraphsToHtml(paragraphs: DocxParagraph[]): string {
  const out: string[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) out.push(`<ul>${list.map((item) => `<li>${item}</li>`).join("")}</ul>`);
    list = [];
  };
  for (const p of paragraphs) {
    if (!p.text.trim()) continue;
    if (p.listItem) {
      list.push(p.html.replace(/^\s*[•●▪]\s+/, "").trim());
      continue;
    }
    flush();
    out.push(`<p>${p.html.trim()}</p>`);
  }
  flush();
  return out.join("");
}

export interface DocxCell {
  xml: string;
  /** Paragraph text joined with line breaks. */
  text: string;
  paragraphs: DocxParagraph[];
}
export type DocxTable = DocxCell[][];

/** Every top-level table: rows of cells. */
export function tablesOf(documentXml: string): DocxTable[] {
  return Array.from(documentXml.matchAll(/<w:tbl>([\s\S]*?)<\/w:tbl>/g), (table) =>
    Array.from(table[1].matchAll(/<w:tr[ >][\s\S]*?<\/w:tr>/g), (row) =>
      Array.from(row[0].matchAll(/<w:tc>([\s\S]*?)<\/w:tc>/g), ([, xml]) => {
        const paragraphs = paragraphsOf(xml);
        return { xml, paragraphs, text: paragraphs.map((p) => p.text).filter((t) => t.trim()).join("\n").trim() };
      })
    )
  );
}

/** Paragraphs and table text reduced to what format fingerprints need. */
export interface DocxStructure {
  paragraphs: string[];
  tables: string[][][];
}

const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();

export function readDocxStructure(documentXml: string): DocxStructure {
  const tables = tablesOf(documentXml).map((table) => table.map((row) => row.map((cell) => oneLine(cell.text))));
  const outside = documentXml.replace(/<w:tbl>[\s\S]*?<\/w:tbl>/g, "");
  const paragraphs = paragraphsOf(outside).map((p) => oneLine(p.text)).filter(Boolean);
  return { paragraphs, tables };
}
