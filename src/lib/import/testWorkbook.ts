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
