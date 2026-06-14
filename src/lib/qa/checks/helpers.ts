import type { Culture } from "@prisma/client";
import type { OpenStockSKUFormData } from "@/components/openStock/OpenStockTypes";
import { countries } from "@/lib/openStock/constants";

/** Human label for a culture code, e.g. "enUS" → "United States". */
export function marketLabel(culture: Culture | string): string {
  return countries.find((c) => c.cultureCode === culture)?.name ?? String(culture);
}

/** Read a per-culture flat field, e.g. field("savingsAmount", "enUS"). */
export function cultureField(
  data: OpenStockSKUFormData,
  base: string,
  culture: Culture | string
): string | undefined {
  const value = data[`${base}${culture}` as keyof OpenStockSKUFormData];
  return typeof value === "string" ? value : undefined;
}

/** Parse a YYYY-MM-DD (or ISO) date string in local time; undefined if blank/invalid. */
export function parseDate(value?: string): Date | undefined {
  if (!value) return undefined;
  const [y, m, d] = value.split("-").map(Number);
  if (!y || !m || !d) return undefined;
  return new Date(y, m - 1, d);
}

/** Start-of-day copy, for date-only comparisons. */
export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Split a newline-separated multi-path field into trimmed, non-empty lines. */
export function splitPaths(value?: string): string[] {
  if (!value) return [];
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Strip a single pair of surrounding quotes, if present. */
export function unquote(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

/** Normalize a SKU for comparison (trim + upper-case). */
export function normalizeSku(sku: string): string {
  return sku.trim().toUpperCase();
}
