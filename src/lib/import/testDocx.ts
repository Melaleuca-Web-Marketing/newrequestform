import JSZip from "jszip";

/** Builders for small synthetic Word documents in the table-style SKU Request Form, for tests. */

export type TestParagraph = string | { text: string; bold?: boolean; list?: boolean };
export type TestCell = string | TestParagraph[];

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const runText = (text: string) => text.split("\n").map((part) => `<w:t xml:space="preserve">${esc(part)}</w:t>`).join("<w:br/>");
const paragraph = (p: TestParagraph) => {
  const { text, bold, list } = typeof p === "string" ? { text: p, bold: false, list: false } : { bold: false, list: false, ...p };
  return `<w:p>${list ? "<w:pPr><w:numPr><w:ilvl w:val=\"0\"/><w:numId w:val=\"1\"/></w:numPr></w:pPr>" : ""}<w:r>${bold ? "<w:rPr><w:b/></w:rPr>" : ""}${runText(text)}</w:r></w:p>`;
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

export interface ParagraphFormOptions {
  sku?: string;
  /** The single-line name at the top of the form. */
  topName?: string;
  standardOffSale?: string;
  customOffSale?: string;
  onSale?: string;
  offSaleDate?: string;
  /** The text after the instructions in the Recommended Products paragraph. */
  recommended?: string;
  accessories?: string;
  /** Answer paragraphs for the market-labelled sections ("US:  Soft Chew", "CDN:  ..."). */
  unitTitle?: string[];
  unitValue?: string[];
  savings?: string[];
  names?: string[];
  /** Short description answers: the first shares the section's label paragraph, like the real form. */
  short?: string[];
  /** Long description answers: the first shares the label paragraph; further entries are separate paragraphs. */
  long?: TestParagraph[];
  images?: string[];
  labels?: string[];
}

/** A document in the paragraph-style SKU Request Form, laid out the way the real forms are (instructions and answers share paragraphs). */
export async function paragraphFormDocx(o: ParagraphFormOptions = {}): Promise<Buffer> {
  const first = (section: string, instruction: string, answers: string[] | undefined, fallback: string[]) => {
    const [head, ...rest] = answers ?? fallback;
    return [`${section}\n${instruction}\n\n${head}`, ...rest];
  };
  const paragraphs: TestParagraph[] = [
    "SKU Request Form",
    `Product Name: ${o.topName ?? "Soft Chews"}`,
    `SKU Number: ${o.sku ?? "60292"}`,
    "Off Sale Messaging:",
    "(Select either standard off sale messaging or a custom off sale messaging)",
    `Standard off sale messaging: ${o.standardOffSale ?? "Sold Out"} `,
    "Custom off sale messaging (requires VP of Marketing Operations and VP of Digital Marketing approval):",
    ` ${o.customOffSale ?? "Click here to enter text."}`,
    `On sale date: ${o.onSale ?? "1/2/2027"}`,
    `Off sale date: ${o.offSaleDate ?? "Click here to enter text."}`,
    `Recommended Products \n(Enter a minimum of 12 product SKU numbers, comma separated): ${o.recommended ?? "1000, 1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008, 1009, 1010, 1011"}`,
    `Accessories: ${o.accessories ?? "Click here to enter text."}`,
    "Unit of Measure-Title: \n(Example of Unit of Measure title: products, bottles, oz., mL, fl. oz.)",
    ...(o.unitTitle ?? ["US:  Soft Chew", "CDN:  Click here to enter text."]),
    "Unit of Measure-Value: \n(This will be a numeric value: 8 oz., 36mL, 2 products)",
    ...(o.unitValue ?? ["US:  30", "CDN:  30Click here to enter text."]),
    "Savings Call Out (required for bundles, packs, etc): \n(When requesting a savings call out please include the actual dollar amount of the savings, no % or additional text can be used.)",
    ...(o.savings ?? ["US English  save $8.00", "CDN English:  save $10.00"]),
    "Product Name: \n(This title will display in the Subcategory list. Fill out information for Canada only if it is different than the US information.)",
    ...(o.names ?? ["US English:  Soft Chews", "CDN English:  Click here to enter text."]),
    ...first("Short Description:", "(This information provides the abbreviated description in the top right of the product page.) Max character limit: 180", o.short, ["US English:  Daily support for dogs.", "CDN English:  "]),
    ...(() => {
      const [head, ...rest] = o.long ?? ["US English:  Keep them moving.", { text: "More walks (and more play)", bold: true }, { text: "Joint support", list: true }, "CDN English: "];
      const label = typeof head === "string" ? head : head.text;
      return [`Long Description: \n(This is the description displayed on the product page when a detail page has not been created.)\n\n${label}`, ...rest];
    })(),
    "Product Images:",
    "List all individual SKU numbers to be featured in the image. Fill out information for Canada only if it is different than the US information.",
    ...(o.images ?? ["US SKU:  60292", "US Image path if applicable: ", "\\\\melaleuca.net\\Public\\hero.png", "CDN SKU:60292"]),
    "Labels:\nList the individual label to be featured. Fill out information for Canada only if it is different than the US information.",
    ...(o.labels ?? ["US:  Click here to enter text.", "US Packaging file path: Chews_0127.pdf", "CDN:Click here to enter text.", "CDN Packaging file path: "]),
  ];
  const zip = new JSZip();
  zip.file("word/document.xml", `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs.map(paragraph).join("")}</w:body></w:document>`);
  return zip.generateAsync({ type: "nodebuffer" });
}

// ---- Europe "Programming Request - Product Promotion" form --------------------------------------------------------------

export interface EuBlock { title?: string; price?: number | string; savings?: number | string; unit?: string; savingsLabel?: string; mobile?: string }
type EuKey = "uk" | "ie" | "nl" | "de" | "lt" | "pl";
export interface EuProduct extends Partial<Record<EuKey, EuBlock>> {
  sku?: string | number;
  group?: string;
  /** Leave out these language blocks. */
  omit?: EuKey[];
  image?: string;
  points?: number;
  /** Strike the UK product name through, as a withdrawn product would be. */
  struck?: boolean;
  /** Leave the Hidden SKU row out. */
  noSku?: boolean;
}
export interface EuDocOptions {
  name?: string;
  start?: string;
  end?: string;
  specialRequests?: string[];
  products?: EuProduct[];
}

const euCell = (text: string, strike = false) => `<w:tc><w:p><w:r>${strike ? "<w:rPr><w:strike/></w:rPr>" : ""}${runText(text)}</w:r></w:p></w:tc>`;
const euRow = (label: string, value = "", strike = false) => `<w:tr>${euCell(label)}${euCell(value, strike)}</w:tr>`;

/**
 * A synthetic EU promotion request: promotion details, then per product a table with UK, IE, NL, AT/DE and LT blocks and a
 * separate Poland table. By default every block is internally consistent (savings are 25% of the regular price, and each title
 * states its savings in the market's currency), so a test breaks exactly one thing.
 */
export async function euIncrementalDocx(o: EuDocOptions = {}): Promise<Buffer> {
  const details = [
    "Programming Request - Product Promotion", `Promotion Name: ${o.name ?? "EU December 2026"}`, "Contact Person: Test Person",
    `Start Date: ${o.start ?? "December 1, 2026"} at 12:01 AM`, `End Date: ${o.end ?? "December 31, 2026"} at 11:59 PM`,
    "Promotion Details:", "Location of Promotion: Web Checkout", "Customer Type: Preferred customers.", "Promotion Type: Extravaganza/BOGO",
    "All SKUs are to be hidden on the web.", "Special Requests:", ...(o.specialRequests ?? []),
  ].map(paragraph).join("");

  const tables = (o.products ?? [{}]).map((p, i) => {
    const sku = p.sku ?? 1000 + i;
    const name = `Item ${sku}`;
    const omit = p.omit ?? [];
    const block = (key: EuKey, heading: string, d: { title: string; price: number; savings: number; unit: string }, uk = false) => {
      const b = p[key] ?? {};
      const title = b.title ?? d.title;
      return [
        euRow("Product SKU Information:", heading),
        euRow("Unit of Measure", b.unit ?? d.unit),
        euRow(uk ? "Product Name:" : "Product Name/Mobile Description:", title, uk && p.struck),
        ...(uk ? [euRow("Description (Short)", `Short copy for ${name}`), euRow("Mobile Description", b.mobile ?? title)] : []),
        euRow("PC Price:", String(b.price ?? d.price)),
        euRow(b.savingsLabel ?? "PC Savings:", `${b.savings ?? d.savings} (25%)`),
      ];
    };
    const blocks: [EuKey, string, { title: string; price: number; savings: number; unit: string }][] = [
      ["uk", "UK English", { title: `Buy 1 ${name} and save £4.00!`, price: 12, savings: 4, unit: "2 products" }],
      ["ie", "IE English", { title: `Buy 1 ${name} and save €5.00!`, price: 15, savings: 5, unit: "2 products" }],
      ["nl", "NL Dutch", { title: `Koop 1 ${name} en bespaar € 5,00!`, price: 15, savings: 5, unit: "2 producten" }],
      ["de", "AT/DE German", { title: `Kaufen Sie 1 ${name} und sparen Sie 5,00 €!`, price: 15, savings: 5, unit: "2 Produkte" }],
      ["lt", "LT Liithuanian", { title: `Pirkite 1 ${name} ir sutaupykite 5,00 €!`, price: 15, savings: 5, unit: "2 produktai" }],
    ];
    const rows = [`<w:tr>${euCell(p.group ?? `Supplements EXTRAVAGANZA Catch All: ${name}`)}</w:tr>`];
    for (const [key, heading, d] of blocks) {
      if (omit.includes(key as EuKey)) continue;
      rows.push(euRow(""), ...block(key, heading, d, key === "uk"));
      if (key === "uk") {
        rows.push(euRow("Points:", String(p.points ?? 5)), ...(p.noSku ? [] : [euRow("Hidden SKU:", String(sku))]), euRow("Configurable SKU", "NO"), euRow("Customer Spec.", "NO"), euRow("Image:", p.image ?? "2 x 1235"));
      }
    }
    const pl = omit.includes("pl") ? "" : `<w:tbl>${block("pl", "PL Polish", { title: `Kup 1 ${name} i zaoszczędź 20,00 zł!`, price: 60, savings: 20, unit: "2 produkty" }).join("")}</w:tbl>`;
    return `<w:tbl>${rows.join("")}</w:tbl>${pl}`;
  });

  const zip = new JSZip();
  zip.file("word/document.xml", `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${details}${tables.join("")}</w:body></w:document>`);
  return zip.generateAsync({ type: "nodebuffer" });
}
