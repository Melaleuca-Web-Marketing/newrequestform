import ExcelJS from "exceljs";

const HEADER = ["SKU:", null, "Product Title", "Short Description", "PC Savings", "Configurable/FSKU(S)", "BOM", "Product quantity", "Accessories", "Image SKU(s)", null, "Compass Admin Programming", "Disqualifying SKU(s)"];

export interface Block { sku: string; titles?: string[]; savings?: [number | string, number | string]; struck?: boolean; cultures?: number }

/** A synthetic Incrementals programming request: a repeated header row, then four culture rows per SKU. */
export async function incrementalFile(blocks: Block[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Web US");
  for (const b of blocks) {
    ws.addRow(HEADER);
    const titles = b.titles ?? [`Save $20.00 on Item ${b.sku}!`, `Ahorre $20.00 en ${b.sku}`, `Save $25.00 on Item ${b.sku}!`, `Économisez 25,00 $ sur ${b.sku}`];
    const [us, ca] = b.savings ?? [20, 25];
    ["enUS", "esUS", "enCA", "frCA"].slice(0, b.cultures ?? 4).forEach((c, i) => {
      const row = ws.addRow([i === 0 ? Number(b.sku) : null, c, titles[i], i === 0 ? "Never shown to customers" : null, i < 2 ? us : ca, "F100", "1 x F100(1, 2)", 1, i === 0 ? "None" : null, i === 0 ? "63029" : null, null, titles[i], i === 0 ? " 63028, 63027" : null]);
      if (b.struck) for (const col of [1, 2, 3]) row.getCell(col).font = { strike: true };
    });
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export interface MxBlock { sku: string | number; english?: string; spanish?: string; savings?: number; struck?: boolean; image?: string; rows?: number }

/** A synthetic Mexico Incrementals programming request: two rows per SKU, "US English" (the source text) and "MX Spanish". */
export async function incrementalMxFile(blocks: MxBlock[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Web MX");
  for (const b of blocks) {
    ws.addRow(HEADER);
    const english = b.english ?? `Save $300 on Item ${b.sku}!`;
    const spanish = b.spanish ?? `Ahorre $300 al comprar ${b.sku}`;
    [["US English", english], ["MX Spanish", spanish]].slice(0, b.rows ?? 2).forEach(([label, title], i) => {
      const row = ws.addRow([i === 0 ? b.sku : null, label, title, i === 0 ? "Never shown to customers" : null, b.savings ?? 300, "F100", "1 x F100(1, 2)", 1, i === 0 ? "None" : null, i === 0 ? b.image ?? "63029" : null, null, title, i === 0 ? " 63028, 63027" : null]);
      if (b.struck) for (const col of [1, 2, 3]) row.getCell(col).font = { strike: true };
    });
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
