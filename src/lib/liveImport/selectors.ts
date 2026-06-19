export const PDP_SELECTORS = {
  productRoot: "#section-pdp-top, .o-productDetails",
  productName: ".o-productDetails__heading, #section-pdp-top h1, .o-productDetails h1",
  skuDetails: ".o-productDetails__details, #section-pdp-top [class*='details'], .o-productDetails [class*='details']",
  shortDescription: ".o-productDetails__desc, #section-pdp-top [class*='desc'], .o-productDetails [class*='desc']",
  longDescription: "#textLongDescription, #section-pdp-about .font-light.px-10, .font-light.px-10",
  stamp: ".a-stamp",
  heroImage: ".m-prodMedia__image, .m-prodMedia img, .o-productDetails img",
} as const;

export type PdpSelectorKey = keyof typeof PDP_SELECTORS;
