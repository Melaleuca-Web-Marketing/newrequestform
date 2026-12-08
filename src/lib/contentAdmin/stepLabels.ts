import { BUILD_STEPS, COPY_LOCALES, COUPON_STEPS, INCREMENTAL_STEPS, MARKET_DESCRIPTION_STEPS } from "./buildSheet";

const SAVINGS_LABELS: Record<string, string> = {
  enUS: "US savings", esUS: "US Spanish savings", enCA: "Canada savings", frCA: "Canada French savings", esMX: "Mexico savings",
  enGB: "UK savings", enIE: "Ireland savings", nlNL: "Netherlands savings", deDE: "Germany savings", ltLT: "Lithuania savings", plPL: "Poland savings",
};

/** A checklist step's name for people: "US English copy", "Canada savings", "Hidden toggle on" (never the internal key). */
export function stepLabel(key: string): string {
  if (key.startsWith("copy.")) {
    const locale = key.slice(5);
    return `${COPY_LOCALES[locale as keyof typeof COPY_LOCALES] ?? locale} copy`;
  }
  if (key.startsWith("savings.")) return SAVINGS_LABELS[key.slice(8)] ?? key.slice(8);
  const all: Record<string, string> = { ...BUILD_STEPS, ...INCREMENTAL_STEPS, ...COUPON_STEPS, ...MARKET_DESCRIPTION_STEPS };
  return all[key] ?? key;
}

/** The CMS page a step is entered on, so results can be grouped the way the CMS is laid out. */
export function stepPage(key: string): string {
  if (key === "familyImage" || key === "defaultCategory" || key === "categoryList") return "Product Family";
  if (key === "hidden" || key === "incrementalSku") return "SKU page · country-wide";
  if (key === "facets" || key === "configurable") return "Facets & Refiners";
  if (key === "productImage" || key === "ingredientLabel") return "SKU page · media";
  if (key === "stamp") return "SKU page · stamp";
  if (key === "liveSku" || key === "sortOrder") return "Go live";
  return "SKU page · localized";
}

export const PAGE_ORDER = ["Product Family", "SKU page · country-wide", "SKU page · localized", "SKU page · stamp", "SKU page · media", "Facets & Refiners", "Go live"];
