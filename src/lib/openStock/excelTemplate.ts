import type { OpenStockSKUFormData } from "@/components/openStock/OpenStockTypes";
import { encodeProductFacetSelections, decodeProductFacetSelections } from "@/lib/openStock/categoryFacets";
import { UNIT_OF_MEASURE_TITLES } from "@/lib/openStock/constants";

/**
 * Canonical Excel column definitions for the SKU Request Form import template.
 * Both the template generator and the import parser read this list, so the
 * sheet and the parser can never drift out of sync.
 *
 * `kind` tells the parser how to interpret a cell:
 *  - "field": copy (as trimmed string) into the named form field
 *  - "markets" / "stamp" / "offSale" / "boolean" / "list" / "date" / "number" / "multiline":
 *    custom handling (see rowToImportPayload)
 */
export type ColumnKind =
  | "field"
  | "markets"
  | "stamp"
  | "offSale"
  | "boolean"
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

export const MARKET_DROPDOWN_OPTIONS = [
  "US",
  "CA",
  "MX",
  "US, CA",
  "US, MX",
  "CA, MX",
  "US, CA, MX",
] as const;

export const STAMP_DROPDOWN_OPTIONS = [
  "Limited Time",
  "Savings Pack",
  "New",
  "While Supplies Last",
  "Special Offer",
  "Black Week",
  "Limited Shelf Life",
] as const;

export const OFF_SALE_DROPDOWN_OPTIONS = [
  "Sold Out",
  "Temporarily Unavailable",
] as const;

export const UNIT_DROPDOWN_OPTIONS = UNIT_OF_MEASURE_TITLES;

export const YES_NO_DROPDOWN_OPTIONS = ["Yes", "No"] as const;

export const IMPORT_COLUMNS: ImportColumn[] = [
  { header: "Markets", key: "cultures", kind: "markets", width: 18, help: "Choose from the dropdown: US, CA, MX, or a market combination." },
  { header: "SKU Number", key: "skuNumber", kind: "field", width: 14, help: "Required. e.g. 60113" },
  { header: "Product Name", key: "productName", kind: "field", width: 32, help: "Required. Headline shown on the product page." },
  { header: "Stamp", key: "stamp", kind: "stamp", width: 14, help: "Choose from the dropdown." },
  { header: "Off Sale Messaging", key: "offSaleMessage", kind: "offSale", width: 18, help: "Choose from the dropdown." },
  { header: "Short Description (US)", key: "shortDescriptionenUS", kind: "field", width: 40, help: "Required. Short copy near the top of the page." },
  { header: "Short Description (Canada)", key: "shortDescriptionenCA", kind: "field", width: 40, help: "Only if different from the US copy." },
  { header: "Long Description", key: "longDescription", kind: "field", width: 50, help: "Required. Default full product description." },
  { header: "Long Description (Canada)", key: "longDescriptionenCA", kind: "field", width: 50, help: "Only if different from the default long description." },
  { header: "Long Description (Mexico)", key: "longDescriptionesMX", kind: "field", width: 50, help: "Only if different from the default long description." },
  { header: "Detail Page Requested for this SKU?", key: "isPdpRequested", kind: "boolean", width: 22, help: "Choose Yes if a Detail Page Request will be submitted separately." },

  { header: "Savings (US)", key: "savingsAmountenUS", kind: "number", width: 12, help: "Discount amount shown on the product page, e.g. 5.00" },
  { header: "Savings (Canada)", key: "savingsAmountenCA", kind: "number", width: 14 , help: "Discount amount shown on the product page in CAD." },
  { header: "Savings (Mexico)", key: "savingsAmountesMX", kind: "number", width: 14, help: "Discount amount shown on the product page in MXN." },

  { header: "On Sale Start (US)", key: "onSaleDateenUS", kind: "date", width: 16, help: "Required to complete. YYYY-MM-DD or a date cell." },
  { header: "On Sale End (US)", key: "offSaleDateenUS", kind: "date", width: 16, help: "Leave blank if ongoing." },
  { header: "On Sale Start (Canada)", key: "onSaleDateenCA", kind: "date", width: 18, help: "Required to complete. YYYY-MM-DD or a date cell." },
  { header: "On Sale End (Canada)", key: "offSaleDateenCA", kind: "date", width: 18, help: "Leave blank if ongoing." },
  { header: "On Sale Start (Mexico)", key: "onSaleDateesMX", kind: "date", width: 18, help: "Required to complete. YYYY-MM-DD or a date cell." },
  { header: "On Sale End (Mexico)", key: "offSaleDateesMX", kind: "date", width: 18, help: "Leave blank if ongoing." },

  { header: "Unit Value (US)", key: "unitOfMeasureValueenUS", kind: "field", width: 12, help: 'Required to complete. Number for the size, e.g. 8' },
  { header: "Unit (US)", key: "unitOfMeasureTitleenUS", kind: "field", width: 12, help: 'Required to complete. e.g. fl oz, capsules' },
  { header: "Unit Value (Canada)", key: "unitOfMeasureValueenCA", kind: "field", width: 14, help: "Required to complete. Size number for Canada." },
  { header: "Unit (Canada)", key: "unitOfMeasureTitleenCA", kind: "field", width: 14, help: "Required to complete. Unit for Canada." },
  { header: "Unit Value (Mexico)", key: "unitOfMeasureValueesMX", kind: "field", width: 14, help: "Required to complete. Size number for Mexico." },
  { header: "Unit (Mexico)", key: "unitOfMeasureTitleesMX", kind: "field", width: 14, help: "Required to complete. Unit for Mexico." },

  { header: "Recommended Products", key: "recommendedProducts", kind: "list", width: 24, help: "Enter a minimum of 12 product SKU numbers, comma-separated." },
  { header: "Accessories", key: "accessories", kind: "list", width: 24, help: "Comma-separated SKU numbers." },
  { header: "Suggested Categories", key: "categorySuggestions", kind: "list", width: 34, help: "Optional. Comma-separated category or subcategory suggestions." },
  { header: "Product Facets", key: "dietaryNeedFacets", kind: "list", width: 40, help: "Optional. Comma-separated facet refiners as Facet > Refiner. Example: Dietary Need > Vegan, Flavor > Vanilla." },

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
  "SAVINGS PACK": "SAVINGS_PACK",
  "WHILE SUPPLIES LAST": "WHILE_SUPPLIES_LAST",
  "SPECIAL OFFER": "SPECIAL_OFFER",
  "BLACK WEEK": "BLACK_WEEK",
  "LIMITED SHELF LIFE": "LIMITED_SHELF_LIFE",
};

const OFF_SALE_MAP: Record<string, string> = {
  "NOT AVAILABLE": "NOT_AVAILABLE",
  NOTAVAILABLE: "NOT_AVAILABLE",
  "LIMITED TIME": "LIMITED_TIME",
  LIMITED: "LIMITED_TIME",
  "SOLD OUT": "SOLD_OUT",
  SOLDOUT: "SOLD_OUT",
  "TEMPORARILY UNAVAILABLE": "TEMPORARILY_UNAVAILABLE",
};

const YES_VALUES = new Set(["YES", "Y", "TRUE", "1"]);
const NO_VALUES = new Set(["NO", "N", "FALSE", "0"]);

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

function datePartsToString(year: number, month: number, day: number) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return "";
  }

  const normalizedYear = year < 100 ? year + (year >= 70 ? 1900 : 2000) : year;
  const date = new Date(Date.UTC(normalizedYear, month - 1, day));
  if (
    date.getUTCFullYear() !== normalizedYear ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return "";
  }

  return [
    String(normalizedYear).padStart(4, "0"),
    String(month).padStart(2, "0"),
    String(day).padStart(2, "0"),
  ].join("-");
}

function excelSerialDateToString(value: number) {
  if (!Number.isFinite(value) || value <= 0 || value > 60000) return "";
  const wholeDays = Math.floor(value);
  const utc = Date.UTC(1899, 11, 30) + wholeDays * 24 * 60 * 60 * 1000;
  const date = new Date(utc);
  return datePartsToString(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate()
  );
}

/** YYYY-MM-DD; matches the form's date input string format. */
export function toDateString(value: unknown): string {
  if (value instanceof Date) {
    return datePartsToString(
      value.getUTCFullYear(),
      value.getUTCMonth() + 1,
      value.getUTCDate()
    );
  }
  if (typeof value === "number") {
    return excelSerialDateToString(value);
  }
  if (value && typeof value === "object") {
    const obj = value as { result?: unknown; text?: string; richText?: { text: string }[] };
    if (obj.result != null) return toDateString(obj.result);
    if (typeof obj.text === "string") return toDateString(obj.text);
    if (Array.isArray(obj.richText)) {
      return toDateString(obj.richText.map((part) => part.text).join(""));
    }
  }
  const s = String(value ?? "").trim();
  if (!s) return "";
  const numeric = Number(s);
  if (/^\d+(\.\d+)?$/.test(s)) return excelSerialDateToString(numeric);

  // Accept already-formatted strings and normalize common M/D/Y input.
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    return datePartsToString(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  }
  const monthFirst = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (monthFirst) {
    return datePartsToString(
      Number(monthFirst[3]),
      Number(monthFirst[1]),
      Number(monthFirst[2])
    );
  }

  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? "" : toDateString(parsed);
}

export interface ImportPayload {
  fields: OpenStockSKUFormData;
  recommendedProducts: string[];
  accessories: string[];
  categorySuggestions: string[];
  dietaryNeedFacets: string[];
}

/** A complete form-data object with every field defaulted to empty. */
function emptyFields(): OpenStockSKUFormData {
  return {
    cultures: [],
    skuNumber: "",
    productName: "",
    shortDescriptionenUS: "",
    longDescription: "",
    longDescriptionenCA: "",
    longDescriptionesMX: "",
    isPdpRequested: false,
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
  const categorySuggestions: string[] = [];
  const dietaryNeedFacets: string[] = [];

  const setField = (key: string, value: string) => {
    (fields as Record<string, unknown>)[key] = value;
  };

  for (const col of IMPORT_COLUMNS) {
    const raw = getCell(col.header);
    const str =
      col.key === "dietaryNeedFacets"
        ? cellToString(raw) || cellToString(getCell("Dietary Need Facets"))
        : col.key === "isPdpRequested"
          ? cellToString(raw) || cellToString(getCell("PDP Requested for this SKU?"))
          : cellToString(raw);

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
      case "boolean": {
        const normalized = str.trim().toUpperCase();
        if (YES_VALUES.has(normalized)) {
          (fields as Record<string, unknown>)[col.key] = true;
        } else if (NO_VALUES.has(normalized)) {
          (fields as Record<string, unknown>)[col.key] = false;
        }
        break;
      }
      case "list": {
        const items = str
          .split(/[,;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        if (col.key === "recommendedProducts") recommendedProducts.push(...items);
        else if (col.key === "accessories") accessories.push(...items);
        else if (col.key === "categorySuggestions") categorySuggestions.push(...items);
        else if (col.key === "dietaryNeedFacets") {
          dietaryNeedFacets.push(...encodeProductFacetSelections(decodeProductFacetSelections(items)));
        }
        break;
      }
    }
  }

  return { fields, recommendedProducts, accessories, categorySuggestions, dietaryNeedFacets };
}
