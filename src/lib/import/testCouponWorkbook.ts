import ExcelJS from "exceljs";

export interface CouponBlock {
  sku?: string | number;
  code?: string;
  /** A Date for a real date cell, or text such as "11/01/2026". */
  start?: Date | string;
  end?: Date | string;
  max?: string | number;
  /** Titles in the order US English, US Spanish, Canada English, Canada French. */
  titles?: string[];
  /** Savings per language in the same order. */
  savings?: (number | string)[];
  prices?: (number | string)[];
  points?: (number | string)[];
  struck?: boolean;
  bom?: string;
  config?: string;
  image?: string;
}

export interface CouponFileOptions {
  /** "column": values in column B (December, January). "embedded": typed into the label cell (November). */
  style?: "column" | "embedded";
  /** Leave out the blank template block that heads every real sheet. */
  noTemplate?: boolean;
}

const HEADER = [null, null, null, "Product Title", "Short Description", "Price", "Points", "Savings", "Configurable FSKU(s) / No", "BOM / Associated Child SKU(s)", "Product Quantity", "Accessories", "Product SKU(s) for Image", "Regulated Product Rules", "Compass Admin Programming"];
const LABELS = ["US English", "US Spanish", "Canada English", "Canada French"];

/** A synthetic Coupon Programming Request, laid out like the real ones: a template block, then a block of five rows per coupon. */
export async function couponFile(blocks: CouponBlock[], options: CouponFileOptions = {}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Coupons");
  ws.addRow(["Coupon Programming Request(s): Include all your coupons here"]);
  ws.addRow(["Product Quantity and Product SKU(s) for Image are required"]);
  ws.addRow(["Fill out the cells highlighted blue"]);
  const embedded = options.style === "embedded";
  const block = (b: CouponBlock | null) => {
    const sku = b?.sku !== undefined ? String(b.sku) : "";
    const code = b?.code ?? "";
    const label = (text: string, value: string | Date | number | undefined) => {
      const shown = value === undefined || value === "" ? "" : value;
      return embedded && typeof shown !== "object" ? [`${text}${shown === "" ? "" : ` ${shown}`}`, null] : [text, shown === "" ? null : shown];
    };
    const header = ws.addRow([...label("SKU:", sku || undefined), null, ...HEADER.slice(3)]);
    const rows = [label("6 Character Coupon Code:", code || undefined), label("Start Date:", b?.start), label("End Date:", b?.end), label("Max Quantity Redemption:", b?.max)];
    rows.forEach((first, i) => {
      const t = b?.titles ?? [`Save $3.25 on Item ${sku}`, `Ahorre $3.25 en ${sku}`, `Save $4.25 on Item ${sku}`, `Économisez 4,25 $ sur ${sku}`];
      const savings = b?.savings ?? [3.25, 3.25, 4.25, "4,25 $"];
      const prices = b?.prices ?? [12.74, 12.74, 17.24, 17.24];
      const points = b?.points ?? [6, 6, 6, 6];
      const filled = Boolean(b);
      const row = ws.addRow([first[0], first[1], LABELS[i], filled ? t[i] : null, filled ? "Short description" : null, filled ? prices[i] : i === 3 ? "0,00 $" : null, filled ? points[i] : null, filled ? savings[i] : i === 3 ? "0,00 $" : null, filled ? b?.config ?? "no" : null, filled ? b?.bom ?? "4302" : null, filled ? 1 : null, null, filled ? b?.image ?? "4302" : null]);
      if (b?.struck) for (const col of [1, 2, 3]) row.getCell(col).font = { strike: true };
    });
    if (b?.struck) for (const col of [1, 2, 3]) header.getCell(col).font = { strike: true };
    ws.addRow([]);
  };
  if (!options.noTemplate) block(null);
  for (const b of blocks) block({ start: new Date(Date.UTC(2026, 11, 1)), end: new Date(Date.UTC(2026, 11, 31)), max: 2, ...b });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export interface MxCouponBlock {
  sku?: string | number;
  code?: string;
  /** The English source title and the Spanish title customers see. */
  english?: string;
  spanish?: string;
  savings?: number | string;
  prices?: [number | string, number | string];
  points?: number | string;
  config?: string;
  bom?: string;
  image?: string;
  /** A Date for a real date cell, or text. Defaults to a valid date. */
  start?: Date | string;
  end?: Date | string;
  max?: string | number;
  struck?: boolean;
}

/**
 * A synthetic Mexico Coupon Request Form, laid out like the real one: instructions in the first rows, then a block of five rows per
 * coupon with nothing between blocks. Rows are labelled "MX English" (source text) and "MX Spanish"; the label is "Coupon SKU:".
 */
export async function couponMxFile(blocks: MxCouponBlock[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Sheet1");
  ws.addRow(["Coupon Programming Request(s): Include all your monthly coupon requests"]);
  ws.addRow([null, "INPUT CELLS"]);
  ws.addRow(["Directions and Notes*: Copy Rows 4-8 and paste below for each coupon"]);
  for (const b of blocks) {
    const sku = b.sku !== undefined ? String(b.sku) : "";
    const english = b.english ?? `Save $31.00 on Item ${sku}`;
    const spanish = b.spanish ?? `Ahorre $31.00 en ${sku}`;
    const savings = b.savings ?? 31;
    const [priceEn, priceEs] = b.prices ?? [139, 139];
    const common = (title: string, price: number | string) => [title, "Short description", price, b.points ?? 4, savings, b.config ?? "No", b.bom ?? "3620", 1, "None", b.image ?? "3620"];
    const header = ws.addRow(["Coupon SKU:", sku, null, ...HEADER.slice(3)]);
    const rows = [
      ws.addRow(["6 Character Coupon Code:", b.code ?? "", "MX English", ...common(english, priceEn)]),
      ws.addRow(["Start Date:", b.start ?? new Date(Date.UTC(2027, 0, 1)), "MX Spanish", ...(b.spanish === "" ? [] : common(spanish, priceEs))]),
      ws.addRow(["End Date:", b.end ?? new Date(Date.UTC(2027, 0, 31))]),
      ws.addRow(["Max Quantity Redemption:", b.max ?? 2]),
    ];
    if (b.struck) for (const row of [header, ...rows]) for (const col of [1, 2, 3]) row.getCell(col).font = { strike: true };
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/**
 * The same workbook with every XML element written with a namespace prefix (`<x:workbook xmlns:x="...">`), the way some tools export
 * a file. Excel opens these; ExcelJS does not.
 */
export async function withNamespacePrefix(file: Buffer): Promise<Buffer> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(file);
  for (const name of ["xl/workbook.xml", "xl/styles.xml", "xl/sharedStrings.xml", "xl/worksheets/sheet1.xml"]) {
    const part = zip.file(name);
    if (!part) continue;
    const xml = await part.async("string");
    // Prefix every element name, and turn the root's default namespace into the prefix's declaration.
    // Elements that already carry another prefix (<x15ac:absPath>) are left as they are.
    zip.file(name, xml.replace(/<(\/?)([A-Za-z][\w.-]*)(?=[\s/>])/g, "<$1x:$2").replace(/\sxmlns="/, ' xmlns:x="'));
  }
  return zip.generateAsync({ type: "nodebuffer" });
}
