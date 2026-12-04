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
