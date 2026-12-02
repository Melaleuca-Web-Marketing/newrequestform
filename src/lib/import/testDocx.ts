import JSZip from "jszip";

/** Builders for small synthetic Word documents in the table-style SKU Request Form, for tests. */

export type TestParagraph = string | { text: string; bold?: boolean; list?: boolean };
export type TestCell = string | TestParagraph[];

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const paragraph = (p: TestParagraph) => {
  const { text, bold, list } = typeof p === "string" ? { text: p, bold: false, list: false } : { bold: false, list: false, ...p };
  return `<w:p>${list ? "<w:pPr><w:numPr><w:ilvl w:val=\"0\"/><w:numId w:val=\"1\"/></w:numPr></w:pPr>" : ""}<w:r>${bold ? "<w:rPr><w:b/></w:rPr>" : ""}<w:t xml:space="preserve">${esc(text)}</w:t></w:r></w:p>`;
};
const cell = (content: TestCell) => `<w:tc>${(Array.isArray(content) ? content : [content]).map(paragraph).join("")}</w:tc>`;

export const ROW_LABELS = {
  sku: "SKU Number",
  name: "Product Name",
  onSale: "On Sale Date",
  offSale: "Off Sale Date",
  recommended: "Recommended Products",
  accessories: "Accessories",
  tag: "Product Tag",
  unitTitle: "Unit of Measure – Title",
  unitValue: "Unit of Measure – Value",
  short: "Short Description",
  long: "Long Description",
  image: "Product Image",
  label: "Product Label",
  savings: "Savings",
  keywords: "Key Words",
} as const;
export type RowKey = keyof typeof ROW_LABELS;

export const RECOMMENDED = Array.from({ length: 12 }, (_, i) => String(1000 + i)).join(", ");
const DEFAULTS: Record<RowKey, TestCell> = {
  sku: "123",
  name: "Soap",
  onSale: "11/1/2026",
  offSale: "",
  recommended: RECOMMENDED,
  accessories: "",
  tag: "",
  unitTitle: "ml",
  unitValue: "50 ml",
  short: "Short copy",
  long: [{ text: "Heading", bold: true }, "Body copy", { text: "First point", list: true }, { text: "Second point", list: true }],
  image: "Hero image path",
  label: "",
  savings: "$5.00",
  keywords: "soap, clean",
};

export interface TableDocOptions {
  /** Column headings, e.g. ["United States", "Canada"] or ["Mexico"]. */
  markets: string[];
  /** Per-row values: one entry per market, or one value used for every market. */
  rows?: Partial<Record<RowKey, TestCell | TestCell[]>>;
  /** Rows to leave out of the table. */
  omit?: RowKey[];
  /** A heading paragraph before the table. */
  heading?: string;
}

export async function skuTableDocx({ markets, rows = {}, omit = [], heading = "SKU Request Form" }: TableDocOptions): Promise<Buffer> {
  const valueFor = (key: RowKey, index: number): TestCell => {
    const given = rows[key];
    if (given === undefined) return DEFAULTS[key];
    // An array of cells is per-market only when it has one entry per market and holds cells (strings or paragraph lists).
    if (Array.isArray(given) && given.length === markets.length && markets.length > 1 && given.every((c) => typeof c === "string" || Array.isArray(c))) return (given as TestCell[])[index];
    return given as TestCell;
  };
  const labelCell = (label: string) => cell([label, "(instructions for this row)"]);
  const header = `<w:tr>${cell("")}${markets.map((m) => cell(m)).join("")}</w:tr>`;
  const body = (Object.keys(ROW_LABELS) as RowKey[])
    .filter((key) => !omit.includes(key))
    .map((key) => `<w:tr>${labelCell(ROW_LABELS[key])}${markets.map((_, i) => cell(valueFor(key, i))).join("")}</w:tr>`)
    .join("");
  const zip = new JSZip();
  zip.file("word/document.xml", `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraph(heading)}<w:tbl>${header}${body}</w:tbl></w:body></w:document>`);
  return zip.generateAsync({ type: "nodebuffer" });
}

/** A document with only paragraphs, for tests of files that are not requests. */
export async function paragraphsDocx(texts: string[]): Promise<Buffer> {
  const zip = new JSZip();
  zip.file("word/document.xml", `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${texts.map(paragraph).join("")}</w:body></w:document>`);
  return zip.generateAsync({ type: "nodebuffer" });
}
