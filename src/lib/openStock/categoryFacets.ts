export const PRODUCT_CATEGORY_GROUPS = [
  { label: "Supplements", subcategories: [] },
  { label: "Cleaning and Laundry", subcategories: ["Cleaning", "Laundry"] },
  {
    label: "Personal Care",
    subcategories: [
      "Bath and Body",
      "Dental",
      "Hair Care",
      "Hand Soap and Sanitizer",
      "Outdoor",
      "Baby Care",
      "Acne Prevention",
    ],
  },
  {
    label: "Beauty",
    subcategories: [
      "Premium Skin Care",
      "Color Cosmetics",
      "Beauty Specials",
      "Hair Care",
      "Fragrance/Perfume",
      "Now Trending Seasonal Colors",
    ],
  },
  {
    label: "Healthy Foods and Drinks",
    subcategories: [
      "Healthy Weight and Protein",
      "Healthy Snacks",
      "Beverages",
      "Cooking Essentials",
      "Fiber Drink",
      "Mints",
      "Baking Mixes",
    ],
  },
  { label: "Medicines and Treatments", subcategories: [] },
  { label: "Home Fragrance", subcategories: [] },
  { label: "Essential Oils", subcategories: [] },
  { label: "New Member Savings Packs", subcategories: [] },
  { label: "Logo Gear", subcategories: [] },
  { label: "Sales Aids and Materials", subcategories: [] },
  { label: "New Products", subcategories: [] },
  { label: "Extra Savings", subcategories: ["Outlet Store", "Monthly Specials"] },
  { label: "Featured This Month", subcategories: [] },
] as const;

export const PRODUCT_CATEGORY_OPTIONS = PRODUCT_CATEGORY_GROUPS.flatMap((group) => [
  group.label,
  ...group.subcategories.map((subcategory) => `${group.label} > ${subcategory}`),
]);

export const DIETARY_NEED_OPTIONS = [
  "Gluten-Free",
  "Kosher",
  "Low Glycemic",
  "Organic",
  "Soy-Free",
  "Vegan",
] as const;

export const PRODUCT_FACET_GROUPS = [
  {
    label: "Dietary Need",
    refiners: DIETARY_NEED_OPTIONS,
  },
  {
    label: "Supplement Form",
    aliases: ["Form"],
    refiners: ["Capsule", "Drinks", "Soft Gels", "Tablet"],
  },
  {
    label: "Flavor",
    refiners: [
      "Apple",
      "Berry",
      "Blueberry",
      "Caramel",
      "Chocolate",
      "Cinnamon",
      "Coconut",
      "Cranberry",
      "Fruit Punch",
      "Kiwi",
      "Lemon",
      "Mango",
      "Mint",
      "Orange",
      "Peach",
      "Peanut Butter",
      "Raspberry",
      "Strawberry",
      "Tangerine",
      "Vanilla",
    ],
  },
  {
    label: "Application",
    refiners: ["Dilute", "Neat", "Photosensitive", "Ready to Use"],
  },
] as const;

export type ProductFacetLabel = (typeof PRODUCT_FACET_GROUPS)[number]["label"];
export type ProductFacetSelections = Partial<Record<ProductFacetLabel, string[]>>;

export function encodeOpenStockList(values: string[]) {
  return values.map((value) => value.trim()).filter(Boolean).join("\n");
}

export function decodeOpenStockList(value?: string | null) {
  if (!value) return [];
  return value
    .split(/\r?\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function encodeProductFacetSelections(selections: ProductFacetSelections) {
  return PRODUCT_FACET_GROUPS.flatMap((group) =>
    (selections[group.label] ?? [])
      .map((refiner) => normalizeFacetRefiner(group.label, refiner))
      .filter(Boolean)
      .map((refiner) => `${group.label} > ${refiner}`)
  );
}

export function decodeProductFacetSelections(value?: string | string[] | null): ProductFacetSelections {
  const selections: ProductFacetSelections = {};
  const values = Array.isArray(value) ? value : decodeOpenStockList(value);

  values.forEach((rawValue) => {
    const parsed = parseFacetValue(rawValue);
    if (!parsed) return;

    const existing = selections[parsed.facet] ?? [];
    if (!existing.includes(parsed.refiner)) {
      selections[parsed.facet] = [...existing, parsed.refiner];
    }
  });

  return selections;
}

export function summarizeProductFacetSelections(value?: string | string[] | null) {
  const selections = decodeProductFacetSelections(value);
  return PRODUCT_FACET_GROUPS.flatMap((group) => {
    const refiners = selections[group.label] ?? [];
    if (refiners.length === 0) return [];
    return [`${group.label}: ${refiners.join(", ")}`];
  });
}

export function formatProductFacetSelections(value?: string | string[] | null) {
  return summarizeProductFacetSelections(value).join("\n");
}

function parseFacetValue(value: string) {
  const cleanValue = value.trim();
  if (!cleanValue) return null;

  const explicitMatch = cleanValue.match(/^(.+?)\s*(?:>|:)\s*(.+)$/);
  if (explicitMatch) {
    const facet = normalizeFacetLabel(explicitMatch[1]);
    const refiner = facet ? normalizeFacetRefiner(facet, explicitMatch[2]) : null;
    return facet && refiner ? { facet, refiner } : null;
  }

  const inferred = inferFacetFromRefiner(cleanValue);
  if (inferred) return inferred;

  const dietaryRefiner = normalizeFacetRefiner("Dietary Need", cleanValue);
  return dietaryRefiner ? { facet: "Dietary Need" as const, refiner: dietaryRefiner } : null;
}

function normalizeFacetLabel(value: string): ProductFacetLabel | null {
  const normalized = normalize(value);
  const match = PRODUCT_FACET_GROUPS.find((group) => {
    if (normalize(group.label) === normalized) return true;
    return "aliases" in group && group.aliases?.some((alias) => normalize(alias) === normalized);
  });
  return match?.label ?? null;
}

function normalizeFacetRefiner(facet: ProductFacetLabel, value: string) {
  const normalized = normalize(value);
  const group = PRODUCT_FACET_GROUPS.find((item) => item.label === facet);
  return group?.refiners.find((refiner) => normalize(refiner) === normalized) ?? null;
}

function inferFacetFromRefiner(value: string) {
  const normalized = normalize(value);
  const matches = PRODUCT_FACET_GROUPS.flatMap((group) =>
    group.refiners
      .filter((refiner) => normalize(refiner) === normalized)
      .map((refiner) => ({ facet: group.label, refiner }))
  );
  return matches.length === 1 ? matches[0] : null;
}

function normalize(value: string) {
  return value.trim().toLowerCase().replace(/[\s_-]+/g, " ");
}
