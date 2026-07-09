import type { ImportPayload } from "@/lib/openStock/excelTemplate";
import type { OpenStockSKUFormData } from "@/components/openStock/OpenStockTypes";
import { sanitizeRichTextHtml } from "@/lib/richText";

export type RawLiveSku = {
  sku: string;
  productName: string;
  skuDetails: string;
  shortDescription: string;
  longDescriptionHtml: string;
  stampText: string;
  stampClasses: string;
  heroImageUrl: string;
};

function emptyFields(): OpenStockSKUFormData {
  return {
    cultures: ["enUS"],
    skuNumber: "",
    productName: "",
    shortDescriptionenUS: "",
    longDescription: "",
  } as OpenStockSKUFormData;
}

function normalizeStamp(text: string, className: string) {
  const source = `${text} ${className}`.toUpperCase();
  if (source.includes("NEW") || source.includes("BLUESOLID")) return "NEW";
  if (source.includes("LIMITED")) return "LIMITED_TIME";
  return undefined;
}

function parseUnitOfMeasure(details: string, sku: string) {
  const withoutSku = details
    .replace(new RegExp(`\\bSKU\\s*#?\\s*${sku}\\b`, "i"), "")
    .replace(new RegExp(`\\b${sku}\\b`), "")
    .replace(/[|•]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const match = withoutSku.match(/(\d+(?:\.\d+)?)\s*([a-zA-Z][a-zA-Z\s./-]*)/);
  if (!match) return { value: "", title: "" };

  return {
    value: match[1] ?? "",
    title: (match[2] ?? "").trim(),
  };
}

function normalizeMelaleucaLongDescriptionHtml(value: string) {
  return value
    .replace(
      /<span\b(?=[^>]*\bclass=(["'])[^"']*\bfont-medium\b[^"']*\1)[^>]*>([\s\S]*?)<\/span>/gi,
      "<strong>$2</strong>"
    )
    .replace(/<div\b(?=[^>]*\bclass=(["'])[^"']*\bfont-light\b[^"']*\bpx-10\b[^"']*\1)[^>]*>/gi, "")
    .replace(/<\/div>/gi, "");
}

export function parseLiveSku(raw: RawLiveSku): ImportPayload {
  const fields = emptyFields();
  const unitOfMeasure = parseUnitOfMeasure(raw.skuDetails, raw.sku);

  fields.skuNumber = raw.sku;
  fields.productName = raw.productName.trim();
  fields.shortDescriptionenUS = raw.shortDescription.trim();
  fields.longDescription = sanitizeRichTextHtml(
    normalizeMelaleucaLongDescriptionHtml(raw.longDescriptionHtml)
  );
  fields.imageHeroPathUS = raw.heroImageUrl.trim();
  fields.unitOfMeasureValueenUS = unitOfMeasure.value;
  fields.unitOfMeasureTitleenUS = unitOfMeasure.title;

  const stamp = normalizeStamp(raw.stampText, raw.stampClasses);
  if (stamp) fields.stamp = stamp as OpenStockSKUFormData["stamp"];

  fields.notes = "Imported from live Melaleuca PDP. Review all fields before saving.";

  return {
    fields,
    recommendedProducts: [],
    accessories: [],
    categorySuggestions: [],
    dietaryNeedFacets: [],
  };
}
