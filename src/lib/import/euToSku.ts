import type { EuLocale, EuSkuRequest } from "./euSkuRequest";
import { EU_MARKETS } from "./euSkuRequest";
import { MARKET_INFO, type Culture, type MarketSavings, type SkuRequest, type SkuVariant } from "./skuModel";

export const EU_FORMAT_ID = "EU_SKU_FORM";

const LANGUAGE: Record<EuLocale, string> = { en: "English", nlNL: "Dutch", deDE: "German", plPL: "Polish", ltLT: "Lithuanian" };
const OTHER_CULTURE: Record<Exclude<EuLocale, "en">, Culture> = { nlNL: "nlNL", deDE: "deDE", plPL: "plPL", ltLT: "ltLT" };

/**
 * The English column serves whichever English storefronts the request covers: UK when it quotes GBP (or when English is
 * the only column), Ireland when it quotes EUR or the column is headed "GBEN - IE".
 */
function englishCultures(eu: EuSkuRequest): Culture[] {
  const onlyEnglish = eu.locales.length === 1 && eu.locales[0] === "en";
  const cultures: Culture[] = [];
  if (eu.markets.includes("UK") || onlyEnglish) cultures.push("enGB");
  if (eu.markets.includes("EU") || /\bIE\b/i.test(eu.englishHeader)) cultures.push("enIE");
  return cultures.length ? cultures : ["enGB", "enIE"];
}

/** Map the EU form's parsed content into the shared model. */
export function toSkuRequest(eu: EuSkuRequest): SkuRequest {
  const variants: SkuVariant[] = eu.locales.map((locale) => {
    const cultures = locale === "en" ? englishCultures(eu) : [OTHER_CULTURE[locale]];
    const market = cultures.map((c) => (c === "enGB" ? "UK" : c === "enIE" ? "IE" : "")).filter(Boolean).join(" · ");
    return {
      id: locale,
      label: locale === "en" && market ? `English (${market})` : LANGUAGE[locale],
      cultures,
      productName: eu.productName[locale] ?? "",
      shortDescription: eu.detailDescription[locale] ?? "",
      longDescriptionHtml: eu.longDescriptionHtml[locale] ?? "",
      unit: eu.unitOfMeasure[locale] ?? { title: "", value: "" },
      miniTitle: eu.miniTitle[locale],
      optionName: eu.optionName[locale],
    };
  });

  const savings: MarketSavings[] = EU_MARKETS.flatMap((market) => {
    const s = eu.savingsByMarket[market];
    return s ? [{ market, currency: MARKET_INFO[market].currency, amount: s.preferred ?? null, reference: s.direct ?? null }] : [];
  });

  // The EU form calls its "detail description" what the shared model calls the short description.
  const highlights = Object.fromEntries(Object.entries(eu.highlights).map(([key, color]) => [key.replace(/^detailDescription\./, "shortDescription."), color]));

  return {
    schemaVersion: 1,
    format: EU_FORMAT_ID,
    sku: eu.sku,
    title: eu.title,
    launchDate: eu.launchDate,
    launchText: eu.launchText,
    offSaleDate: null,
    markets: eu.markets,
    savings,
    savingsLabels: { amount: "Preferred customer", reference: "Direct customer" },
    variants,
    categories: eu.categories,
    categoriesRaw: eu.categoriesRaw,
    facets: eu.facets,
    recommended: eu.recommended,
    accessories: [],
    stamps: eu.stamps,
    assetUpdates: eu.assetUpdates,
    images: { note: eu.imageNote },
    offSale: eu.offSale ? { kind: eu.offSale.kind, messages: eu.offSale.titles } : null,
    comments: eu.comments,
    highlights,
  };
}
