/**
 * Brand / domain allow-list merged into the spell-checker so legitimate
 * Melaleuca terms, product lines, and ingredients aren't flagged as
 * misspellings. Edit this list directly — no build step required.
 *
 * Keep entries in their natural casing; matching is case-insensitive.
 */
export const BRAND_WORDS: string[] = [
  // Company & general
  "Melaleuca",
  "Melaleuca's",
  "Wellness",
  "Preferred",
  "Autoship",
  "PDP",
  "SKU",
  "SKUs",
  "UPC",

  // Product lines / brands
  "Renew",
  "Sei",
  "Bellisima",
  "Vitality",
  "Oligo",
  "Peak",
  "Performance",
  "Fiber",
  "Wisp",
  "Sustain",
  "Replenex",
  "FortiFy",
  "ProvexCV",
  "Phytomega",
  "Florify",
  "CounterAct",
  "Mela",
  "EcoSense",
  "Sol",
  "Luminex",
  "Attain",
  "Access",
  "GC",
  "ProFlex",

  // Ingredients / actives
  "Astaxanthin",
  "Collagen",
  "Probiotic",
  "Probiotics",
  "Prebiotic",
  "Antioxidant",
  "Antioxidants",
  "Curcumin",
  "Turmeric",
  "Melaleucol",
  "Theaflavin",
  "Theaflavins",
  "Glucosamine",
  "Coenzyme",
  "Ubiquinone",
  "Resveratrol",
  "Niacinamide",
  "Hyaluronic",
  "Squalane",
  "Tocopherol",
];
