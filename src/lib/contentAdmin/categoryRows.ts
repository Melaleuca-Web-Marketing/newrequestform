import type { CmsFamilyCategories } from "./cmsCheck";

export const CATEGORY_MARKETS = [["enUS", "US"], ["enCA", "CA"], ["esMX", "MX"]] as const;
export type CategoryMarketKey = (typeof CATEGORY_MARKETS)[number][0];
export type CategoryMarkets = Partial<Record<CategoryMarketKey, { sortOrder: number | null; isDefault: boolean }>>;
export type CategoryRow = { id: number; name: string; markets: CategoryMarkets };

/**
 * The family's categories as one line per category (not per market): its id and name, and where it is assigned with its sort order there.
 * Lines run in sort order, so the categories a SKU is listed first in come first. `notes` say why a market gave no categories.
 */
export function categoryRows(result: CmsFamilyCategories): { rows: CategoryRow[]; notes: string[] } {
  const rows = new Map<number, CategoryRow>();
  const notes: string[] = [];
  for (const [key, market] of CATEGORY_MARKETS) {
    const read = result[key];
    if (!read) continue;
    if (read.categories === null) {
      notes.push(`${market} · ${read.message === "No CMS family assigned." ? "No family" : "Unavailable"}`);
      continue;
    }
    for (const category of read.categories) {
      const row = rows.get(category.id) ?? { id: category.id, name: category.name, markets: {} };
      if (!row.name) row.name = category.name;
      row.markets[key] = { sortOrder: category.sortOrder, isDefault: category.isDefault };
      rows.set(category.id, row);
    }
  }
  const first = (row: CategoryRow) => Math.min(...Object.values(row.markets).map((m) => m?.sortOrder ?? Number.MAX_SAFE_INTEGER));
  return { rows: [...rows.values()].sort((a, b) => first(a) - first(b) || a.id - b.id), notes };
}
