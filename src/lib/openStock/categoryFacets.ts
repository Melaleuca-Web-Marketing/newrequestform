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
