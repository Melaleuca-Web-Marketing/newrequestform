import ExcelJS from "exceljs";

/** A small synthetic EU SKU Request Form for tests. */
export function workbook(opts: { sku?: string; extraRow?: boolean; launch?: string; productName?: string } = {}) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("SKU Request Form");
  const rows: (string | null)[][] = [
    ["EU SKU Request Form Test Serum - Black Week"],
    [opts.launch ?? "Launch: Novmeber 23, 2026"],
    [],
    ["SKU number", null, opts.sku ?? "79178"],
    ...(opts.extraRow ? [["Mini Title: (max characters: 35 including spaces)", null, "A very long mini title that exceeds the limit"]] : []),
    ["Facets/Refiners 1", null, "Product Type: \n- Serum"],
    ["Recommended Products", null, "1, 2, 3"],
    ["Saving amounts", null, "Preferred Customer\nEUR 24.50\nPLN 108.75\n\nDirect Customer\nEUR 46.25\nPLN 202.50"],
    [],
    [null, null, "GBEN - IE", "NL"],
    ["Unit of Measure - Title:", null, "ml", "ml"],
    ["Unit of Measure - Value:", null, "50", "50"],
    ["Product Name:", null, opts.productName ?? "Test Serum", "Test Serum NL"],
    ["Detail description (max character limit 180)"],
    [null, null, "Test Serum Short copy", "Test Serum NL Korte tekst"],
    ["Long description"],
    [null, null, "Heading", "Kop"],
    [null, null, "• one\n• two", "• een\n• twee"],
    ["Item Off-Sale Title", null, "Limited time offer\n\nUK: Sold out\nNL: Uitverkocht"],
    ["Stamps Please select ONE", null, "Black Week"],
    ["Stamps Please select ONE", null, "Bogus"],
    ["Stamps Please select ONE", null, "Image hero"],
  ];
  rows.forEach((r) => ws.addRow(r));
  const header = ws.getRow(rows.findIndex((r) => r[2] === "GBEN - IE") + 1);
  header.getCell(3).value = "GBEN - IE";
  ws.getCell(`C${rows.findIndex((r) => r[0] === "Detail description (max character limit 180)") + 2}`).value = {
    richText: [{ text: "Test Serum ", font: { bold: true } }, { text: "Short copy" }],
  };
  const ref = wb.addWorksheet("Reference");
  ref.addRow([]);
  ref.addRow(["New", "Comment"]);
  ref.addRow(["Black Week", "Image hero"]);
  return wb;
}

export interface VipOptions {
  sku?: string;
  /** The form's title; a regular form has no "VIP" in it. */
  title?: string;
  stamp?: string | null;
  extraStamp?: string;
  category?: string;
  /** Product name per language column, in the order GBEN, NL, DE, PL, LT. */
  names?: string[];
  minis?: (string | null)[];
  /** Leave the "LT" heading off the header row while keeping the column's content, as one real form does. */
  noLtHeading?: boolean;
  savings?: string;
}

/** A small synthetic EU VIP special: the EU form with the description sections removed, the VIP stamp, and a VIP category. */
export function vipWorkbook(opts: VipOptions = {}) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("SKU Request Form");
  const names = opts.names ?? ["VIP Special Test Pack - Save 25%", "VIP Special Test pakket - Bespaar 25%", "VIP Special Test Paket - Sparen Sie 25%", "VIP Special Test Zestaw - Zaoszczędź 25%", "VIP specialusis pasiūlymas Test - Sutaupykite 25%"];
  const minis = opts.minis ?? ["Test Pack - Special offer", "Test pakket - Speciaal aanbod", "Test Paket - Sonderangebot", "Test Zestaw - Oferta", "Test pakuotė - Pasiūlymas"];
  const set = (address: string, value: string) => { ws.getCell(address).value = value; };
  set("A1", opts.title ?? "EU SKU Request Form VIP Special Test Pack");
  set("A2", "Launch: January 1, 2027");
  set("A4", "SKU number"); set("C4", opts.sku ?? "29748");
  set("A5", "Please use"); set("C5", "US image of 2x 2468");
  set("A7", "Category"); set("C7", opts.category ?? "Extra Savings - VIP Specials");
  set("A12", "Recommended Products"); set("C12", "9581, 4117, 4118, 2468, 23959, 20061, 20062, 20063, 20064, 20065, 20050, 6277");
  set("A13", "Comments"); set("C13", "Limited time offer");
  set("A14", "Saving amounts"); set("C14", opts.savings ?? "Preferred Customer EUR 3.84 GBP 3.12 PLN 16.74");
  set("A15", "Hidden Can not appear in categories");
  const headings = ["GBEN", "NL", "DE", "PL", opts.noLtHeading ? "" : "LT"];
  const units = ["products", "producten", "Produkte", "produkty", "produktai"];
  headings.forEach((h, i) => { const col = String.fromCharCode(67 + i); if (h) set(`${col}17`, h); set(`${col}18`, units[i]); set(`${col}19`, "2"); set(`${col}20`, names[i]); if (minis[i]) set(`${col}21`, minis[i]!); });
  set("A18", "Unit of Measure - Title:"); set("A19", "Unit of Measure - Value:"); set("A20", "Product Name:"); set("A21", "Mini Title: (max characters: 35 including spaces)");
  set("A24", "Item Off-Sale Title"); set("C24", "Limited time offer\n\nUK: Sold out\nNL: Uitverkocht");
  set("A26", "Stamps Please select ONE"); if (opts.stamp !== null) set("C26", opts.stamp ?? "VIP");
  if (opts.extraStamp) { set("A27", "Stamps Please select ONE"); set("C27", opts.extraStamp); }
  const ref = wb.addWorksheet("Reference");
  ref.addRow([]);
  ref.addRow(["New", "Comment"]);
  ref.addRow(["VIP", "Image hero"]);
  return wb;
}
