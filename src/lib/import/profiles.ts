import type { Workbook } from "exceljs";
import { crossCheck, parseEuSkuWorkbook } from "./euSkuRequest";
import { EU_FORMAT_ID, toSkuRequest } from "./euToSku";
import { analyzeSkuBatch, describeSkuChanges, validateSkuRequest, type ParseIssue, type SkuRequest } from "./skuModel";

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
 * A source format we know how to read. Every SKU request format parses into the shared SkuRequest model, so
 * staging, versioning, validation and review work the same whichever template a request came in. New formats
 * (US/CA Word, Mexico Word, ...) are added here; Incrementals and Coupons will bring their own entity types.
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

/** The list-view facts every SKU request shares: its savings amount per market. */
export function skuSummary(request: SkuRequest): Record<string, number | null> {
  return Object.fromEntries(request.savings.map((s) => [`savings.${s.market}`, s.amount]));
}

/** What every SKU request profile does once its parser has produced a SkuRequest. */
export function skuEntity(request: SkuRequest, issues: ParseIssue[]): ParsedEntity<SkuRequest> {
  return {
    entityKey: request.sku,
    markets: request.markets,
    label: request.variants[0]?.productName || request.title,
    summary: skuSummary(request),
    launchDate: request.launchDate,
    data: request,
    issues,
  };
}

const skuBatchAnalysis = (entries: BatchEntry<SkuRequest>[]) =>
  analyzeSkuBatch(entries.map((e) => ({ fileName: e.fileName, folder: e.folder, request: e.entity.data, modifiedAt: e.modifiedAt })));

const euSkuForm: ImportProfile<SkuRequest> = {
  id: EU_FORMAT_ID,
  label: "EU SKU Request Form (Excel)",
  entityType: "SKU",
  extension: /\.xlsx$/i,
  parse(workbook, { fileName, folder }) {
    const eu = parseEuSkuWorkbook(workbook);
    const request = toSkuRequest(eu);
    // Parse-level issues from the reader, the shared rules, and the EU naming conventions (file name, folder).
    return skuEntity(request, [...eu.issues, ...validateSkuRequest(request, { knownStamps: eu.referenceStamps }), ...crossCheck(eu, fileName, folder)]);
  },
  describeChanges: describeSkuChanges,
  analyzeBatch: skuBatchAnalysis,
};

// Profiles differ in their data type; callers only see the erased interface.
export const IMPORT_PROFILES: readonly ImportProfile[] = [euSkuForm as unknown as ImportProfile];

export function getImportProfile(id: string): ImportProfile | undefined {
  return IMPORT_PROFILES.find((profile) => profile.id === id);
}
