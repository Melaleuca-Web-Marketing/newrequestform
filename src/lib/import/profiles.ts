import type { Workbook } from "exceljs";
import {
  analyzeBatch,
  crossCheck,
  describeChanges,
  parseEuSkuWorkbook,
  type EuSkuRequest,
  type ParseIssue,
} from "./euSkuRequest";

/** What a profile hands to the staging layer for one source file. */
export interface ParsedEntity<T = unknown> {
  /** Natural key within the entity type, e.g. the SKU number. */
  entityKey: string;
  markets: string[];
  /** Display name for lists, e.g. the English product name. */
  label: string;
  /** A few key facts for list views (kept small; the full data lives in `data`). */
  summary: Record<string, string | number | null>;
  /** ISO date; used to derive the sprint when the batch does not set one. */
  launchDate: string | null;
  data: T;
  issues: ParseIssue[];
}

export interface BatchEntry<T = unknown> {
  fileName: string;
  folder: string;
  entity: ParsedEntity<T>;
  modifiedAt?: Date;
}

/**
 * A source format we know how to read. New formats (Incrementals, Coupons, the savings
 * summary sheet, ...) are added here; staging, versioning and review work off this interface.
 */
export interface ImportProfile<T = unknown> {
  id: string;
  label: string;
  entityType: string;
  extension: RegExp;
  parse(workbook: Workbook, context: { fileName: string; folder: string }): ParsedEntity<T>;
  describeChanges(previous: T, next: T): string[];
  /** Cross-file checks within one upload; keyed by the entry's index. */
  analyzeBatch(entries: BatchEntry<T>[]): Map<number, ParseIssue[]>;
}

const euSkuForm: ImportProfile<EuSkuRequest> = {
  id: "EU_SKU_FORM",
  label: "EU SKU Request Form (Excel)",
  entityType: "SKU",
  extension: /\.xlsx$/i,
  parse(workbook, { fileName, folder }) {
    const parsed = parseEuSkuWorkbook(workbook);
    return {
      entityKey: parsed.sku,
      markets: parsed.markets,
      label: parsed.productName.en ?? parsed.title,
      // Preferred-customer savings per market: what the storefront shows.
      summary: {
        savingsUK: parsed.savingsByMarket.UK?.preferred ?? null,
        savingsEU: parsed.savingsByMarket.EU?.preferred ?? null,
        savingsPL: parsed.savingsByMarket.PL?.preferred ?? null,
      },
      launchDate: parsed.launchDate,
      data: parsed,
      issues: [...parsed.issues, ...crossCheck(parsed, fileName, folder)],
    };
  },
  describeChanges,
  analyzeBatch: (entries) =>
    analyzeBatch(entries.map((e) => ({ fileName: e.fileName, folder: e.folder, parsed: e.entity.data, modifiedAt: e.modifiedAt }))),
};

// Profiles differ in their data type; callers only see the erased interface.
export const IMPORT_PROFILES: readonly ImportProfile[] = [euSkuForm as unknown as ImportProfile];

export function getImportProfile(id: string): ImportProfile | undefined {
  return IMPORT_PROFILES.find((profile) => profile.id === id);
}
