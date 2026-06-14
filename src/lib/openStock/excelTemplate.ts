import type { OpenStockSKUFormData } from "@/components/openStock/OpenStockTypes";

/**
 * Canonical Excel column definitions for the Open Stock import template.
 * Both the template generator and the import parser read this list, so the
 * sheet and the parser can never drift out of sync.
 *
 * `kind` tells the parser how to interpret a cell:
 *  - "field": copy (as trimmed string) into the named form field
 *  - "markets" / "stamp" / "offSale" / "list" / "date" / "number" / "multiline":
 *    custom handling (see rowToImportPayload)
 */
export type ColumnKind =
  | "field"
  | "markets"
  | "stamp"
  | "offSale"
  | "list"
  | "date"
  | "number"
  | "multiline";

export interface ImportColumn {
  header: string;
  /** Form field key, or a synthetic key for non-field columns. */
  key: string;
  kind: ColumnKind;
  help: string;
  width?: number;
}

export const IMPORT_COLUMNS: ImportColumn[] = [
  { header: "Markets", key: "cultures", kind: "markets", width: 18, help: "Which markets this SKU is for. Comma-separated: US, CA, MX." },
  { header: "SKU Number", key: "skuNumber", kind: "field", width: 14, help: "Required. e.g. 60113" },
  { header: "Product Name", key: "productName", kind: "field", width: 32, help: "Required. Headline shown on the product page." },
  { header: "Stamp", key: "stamp", kind: "stamp", width: 14, help: "One of: None, New, Limited Time." },
  { header: "Off Sale Messaging", key: "offSaleMessage", kind: "offSale", width: 18, help: "One of: None, Not Available, Limited Time." },
  { header: "Short Description (US)", key: "shortDescriptionenUS", kind: "field", width: 40, help: "Required. Short copy near the top of the page." },
  { header: "Short Description (Canada)", key: "shortDescriptionenCA", kind: "field", width: 40, help: "Only if different from the US copy." },
  { header: "Long Description", key: "longDescription", kind: "field", width: 50, help: "Required. Full product description." },

  { header: "Savings (US)", key: "savingsAmountenUS", kind: "number", width: 12, help: "Discount amount, e.g. 5.00" },
  { header: "Savings (Canada)", key: "savingsAmountenCA", kind: "number", width: 14 , help: "Discount amount in CAD." },
  { header: "Savings (Mexico)", key: "savingsAmountesMX", kind: "number", width: 14, help: "Discount amount in MXN." },

  { header: "On Sale Start (US)", key: "onSaleDateenUS", kind: "date", width: 16, help: "YYYY-MM-DD or a date cell." },
  { header: "On Sale End (US)", key: "offSaleDateenUS", kind: "date", width: 16, help: "Leave blank if ongoing." },
  { header: "On Sale Start (Canada)", key: "onSaleDateenCA", kind: "date", width: 18, help: "YYYY-MM-DD or a date cell." },
  { header: "On Sale End (Canada)", key: "offSaleDateenCA", kind: "date", width: 18, help: "Leave blank if ongoing." },
  { header: "On Sale Start (Mexico)", key: "onSaleDateesMX", kind: "date", width: 18, help: "YYYY-MM-DD or a date cell." },
  { header: "On Sale End (Mexico)", key: "offSaleDateesMX", kind: "date", width: 18, help: "Leave blank if ongoing." },

  { header: "Unit Value (US)", key: "unitOfMeasureValueenUS", kind: "field", width: 12, help: 'Number for the size, e.g. 8' },
  { header: "Unit (US)", key: "unitOfMeasureTitleenUS", kind: "field", width: 12, help: 'e.g. fl oz, capsules' },
  { header: "Unit Value (Canada)", key: "unitOfMeasureValueenCA", kind: "field", width: 14, help: "Size number for Canada." },
  { header: "Unit (Canada)", key: "unitOfMeasureTitleenCA", kind: "field", width: 14, help: "Unit for Canada." },
  { header: "Unit Value (Mexico)", key: "unitOfMeasureValueesMX", kind: "field", width: 14, help: "Size number for Mexico." },
  { header: "Unit (Mexico)", key: "unitOfMeasureTitleesMX", kind: "field", width: 14, help: "Unit for Mexico." },

  { header: "Recommended Products", key: "recommendedProducts", kind: "list", width: 24, help: "Comma-separated SKU numbers." },
  { header: "Accessories", key: "accessories", kind: "list", width: 24, help: "Comma-separated SKU numbers." },

  { header: "Image SKUs (US)", key: "imageSkusUS", kind: "field", width: 18, help: "SKUs featured in the image." },
  { header: "Hero Image Path (US)", key: "imageHeroPathUS", kind: "field", width: 50, help: "\\\\melaleuca.net\\… path." },
  { header: "Glamour Image Paths (US)", key: "imageGlamourPathsUS", kind: "multiline", width: 50, help: "One path per line, or separate with ' | '." },
  { header: "Image SKUs (Canada)", key: "imageSkusCA", kind: "field", width: 18, help: "Only if different from US." },
  { header: "Hero Image Path (Canada)", key: "imageHeroPathCA", kind: "field", width: 50, help: "Only if different from US." },
  { header: "Glamour Image Paths (Canada)", key: "imageGlamourPathsCA", kind: "multiline", width: 50, help: "Only if different from US." },
  { header: "Label", key: "labelInfoUS", kind: "field", width: 24, help: "Label to be featured." },
  { header: "Packaging File Path (US)", key: "labelPackagingPathUS", kind: "field", width: 50, help: "\\\\melaleuca.net\\… path." },
  { header: "Packaging File Path (Canada)", key: "labelPackagingPathCA", kind: "field", width: 50, help: "Only if different from US." },

  { header: "Additional Details", key: "notes", kind: "field", width: 40, help: "Any notes for the team." },
];

const MARKET_TO_CULTURE: Record<string, string> = {
  US: "enUS",
  USA: "enUS",
  "UNITED STATES": "enUS",
  CA: "enCA",
  CAN: "enCA",
  CANADA: "enCA",
  MX: "esMX",
  MEX: "esMX",
  MEXICO: "esMX",
};

const STAMP_MAP: Record<string, string> = {
  NEW: "NEW",
  "LIMITED TIME": "LIMITED_TIME",
  LIMITED: "LIMITED_TIME",
};

const OFF_SALE_MAP: Record<string, string> = {
  "NOT AVAILABLE": "NOT_AVAILABLE",
  NOTAVAILABLE: "NOT_AVAILABLE",
  "LIMITED TIME": "LIMITED_TIME",
  LIMITED: "LIMITED_TIME",
};

function cellToString(value: unknown): string {
  if (value == null) return "";
  if (value instanceof Date) return toDateString(value);
  if (typeof value === "object") {
    // ExcelJS rich text / hyperlink cells
    const obj = value as { text?: string; result?: unknown; richText?: { text: string }[] };
    if (Array.isArray(obj.richText)) return obj.richText.map((r) => r.text).join("");
    if (typeof obj.text === "string") return obj.text;
    if (obj.result != null) return String(obj.result);
  }
  return String(value).trim();
}

/** Local-time YYYY-MM-DD; matches the form's date string format. */
export function toDateString(value: unknown): string {
  if (value instanceof Date) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, "0");
    const d = String(value.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const s = String(value ?? "").trim();
  if (!s) return "";
  // Accept already-formatted strings; normalize common M/D/Y too.
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
  }
  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? "" : toDateString(parsed);
}

export interface ImportPayload {
  fields: OpenStockSKUFormData;
  recommendedProducts: string[];
  accessories: string[];
}

/** A complete form-data object with every field defaulted to empty. */
function emptyFields(): OpenStockSKUFormData {
  return {
    cultures: [],
    skuNumber: "",
    productName: "",
    shortDescriptionenUS: "",
    longDescription: "",
  } as OpenStockSKUFormData;
}

/**
 * Turn one spreadsheet row into a normalized form payload. `getCell(header)`
 * returns the raw cell value for a column (or undefined). Pure — no ExcelJS
 * types leak in, so this is unit-testable and reusable server-side.
 */
export function rowToImportPayload(
  getCell: (header: string) => unknown
): ImportPayload {
  const fields = emptyFields();
  const recommendedProducts: string[] = [];
  const accessories: string[] = [];

  const setField = (key: string, value: string) => {
    (fields as Record<string, unknown>)[key] = value;
  };

  for (const col of IMPORT_COLUMNS) {
    const raw = getCell(col.header);
    const str = cellToString(raw);

    switch (col.kind) {
      case "field":
        if (str) setField(col.key, str);
        break;
      case "number":
        if (str) setField(col.key, str.replace(/[$,\s]/g, ""));
        break;
      case "date": {
        const d = toDateString(raw);
        if (d) setField(col.key, d);
        break;
      }
      case "multiline":
        if (str) {
          const lines = str
            .split(/\r?\n|\s*\|\s*/)
            .map((l) => l.trim())
            .filter(Boolean);
          if (lines.length) setField(col.key, lines.join("\n"));
        }
        break;
      case "markets": {
        const tokens = str
          .split(/[,;/]+/)
          .map((t) => t.trim().toUpperCase())
          .filter(Boolean);
        const cultures = Array.from(
          new Set(tokens.map((t) => MARKET_TO_CULTURE[t]).filter(Boolean))
        );
        fields.cultures = cultures as OpenStockSKUFormData["cultures"];
        break;
      }
      case "stamp": {
        const mapped = STAMP_MAP[str.trim().toUpperCase()];
        if (mapped) (fields as Record<string, unknown>).stamp = mapped;
        break;
      }
      case "offSale": {
        const mapped = OFF_SALE_MAP[str.trim().toUpperCase()];
        if (mapped) (fields as Record<string, unknown>).offSaleMessage = mapped;
        break;
      }
      case "list": {
        const items = str
          .split(/[,;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        if (col.key === "recommendedProducts") recommendedProducts.push(...items);
        else if (col.key === "accessories") accessories.push(...items);
        break;
      }
    }
  }

  return { fields, recommendedProducts, accessories };
}
