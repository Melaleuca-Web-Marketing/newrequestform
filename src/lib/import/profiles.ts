import type { Workbook } from "exceljs";
import { AI_FORMAT_ID, parseAiSkuJson } from "./aiImport";
import type { FormatId } from "./detect";
import { crossCheck, parseEuSkuWorkbook } from "./euSkuRequest";
import { EU_FORMAT_ID, toSkuRequest } from "./euToSku";
import {
  COUPON_ENTITY,
  COUPON_FORMAT_ID,
  COUPON_MX_ENTITY,
  COUPON_MX_FORMAT_ID,
  INCREMENTAL_ENTITY,
  INCREMENTAL_FORMAT_ID,
  INCREMENTAL_EU_ENTITY,
  INCREMENTAL_EU_FORMAT_ID,
  INCREMENTAL_MX_ENTITY,
  INCREMENTAL_MX_FORMAT_ID,
  describeIncrementalChanges,
  parseIncrementalWorkbook,
  type IncrementalRegion,
  type IncrementalRequest,
} from "./incrementalRequest";
import { parseEuIncrementalDocument } from "./euIncrementalRequest";
import { parseCouponWorkbook, type CouponRegion } from "./couponRequest";
import { EU_VIP_ENTITY, EU_VIP_FORMAT_ID, parseEuVipWorkbook } from "./euVipRequest";
import { analyzeSkuBatch, describeSkuChanges, provisionalKey, validateSkuRequest, type ParseIssue, type SkuRequest } from "./skuModel";
import { WORD_PARAGRAPHS_FORMAT_ID, parseWordParagraphRequests } from "./wordParagraphRequest";
import { WORD_TABLE_FORMAT_ID, parseWordTableRequest } from "./wordTableRequest";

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

/** A file's content, opened for its container type. */
export type ImportSource = { kind: "xlsx"; workbook: Workbook } | { kind: "docx"; documentXml: string } | { kind: "json"; text: string };

/** Pass as the profile to detect each file's format automatically. */
export const AUTO_PROFILE = "AUTO";

/**
 * A source format we know how to read. Every SKU request format parses into the shared SkuRequest model, so
 * staging, versioning, validation and review work the same whichever template a request came in. New formats
 * (the paragraph-style US/CA Word form, ...) are added here; Incrementals and Coupons will bring their own entity types.
 */
export interface ImportProfile<T = unknown> {
  id: string;
  label: string;
  entityType: string;
  /** The detected template this profile reads (see detect.ts). */
  format: FormatId;
  kinds: ImportSource["kind"][];
  /** One entity per request in the file; most formats have one, some list several SKUs in a single document. */
  parse(source: ImportSource, context: { fileName: string; folder: string }): ParsedEntity<T>[];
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
    // A request with no SKU yet is tracked under a provisional key; the shared rules flag the missing number.
    entityKey: request.sku || provisionalKey(request),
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
  format: "EU_SKU_XLSX",
  kinds: ["xlsx"],
  parse(source, { fileName, folder }) {
    if (source.kind !== "xlsx") throw new Error("The EU SKU Request Form is an Excel workbook.");
    const eu = parseEuSkuWorkbook(source.workbook);
    const request = toSkuRequest(eu);
    // Parse-level issues from the reader, the shared rules, and the EU naming conventions (file name, folder).
    return [skuEntity(request, [...eu.issues, ...validateSkuRequest(request, { knownStamps: eu.referenceStamps }), ...crossCheck(eu, fileName, folder)])];
  },
  describeChanges: describeSkuChanges,
  analyzeBatch: skuBatchAnalysis,
};

// An EU VIP special: the EU form, tracked as its own kind of SKU (hidden, VIP stamp, no descriptions).
const euVipForm: ImportProfile<SkuRequest> = {
  id: EU_VIP_FORMAT_ID,
  label: "EU VIP SKU Request Form (Excel)",
  entityType: EU_VIP_ENTITY,
  format: "EU_VIP_XLSX",
  kinds: ["xlsx"],
  parse(source, { fileName, folder }) {
    if (source.kind !== "xlsx") throw new Error("The EU VIP SKU Request Form is an Excel workbook.");
    const { request, issues } = parseEuVipWorkbook(source.workbook, fileName, folder);
    return [skuEntity(request, issues)];
  },
  describeChanges: describeSkuChanges,
  analyzeBatch: skuBatchAnalysis,
};

const wordTableForm: ImportProfile<SkuRequest> = {
  id: WORD_TABLE_FORMAT_ID,
  label: "SKU Request Form (Word table: US / Canada / Mexico)",
  entityType: "SKU",
  format: "SKU_WORD_TABLE",
  kinds: ["docx"],
  parse(source) {
    if (source.kind !== "docx") throw new Error("This SKU Request Form is a Word document.");
    const { request, issues } = parseWordTableRequest(source.documentXml);
    // Savings only matter for bundles and savings offers, and this template has no off-sale messaging.
    return [skuEntity(request, [...issues, ...validateSkuRequest(request, { savingsRequired: false, offSaleRequired: false, imageReferenceCheck: false, bundleImageSkus: true })])];
  },
  describeChanges: describeSkuChanges,
  analyzeBatch: skuBatchAnalysis,
};

const wordParagraphForm: ImportProfile<SkuRequest> = {
  id: WORD_PARAGRAPHS_FORMAT_ID,
  label: "SKU Request Form (Word, paragraph style: US / Canada / Mexico)",
  entityType: "SKU",
  format: "SKU_WORD_PARAGRAPHS",
  kinds: ["docx"],
  parse(source) {
    if (source.kind !== "docx") throw new Error("This SKU Request Form is a Word document.");
    // One request per SKU listed on the form. Savings only matter for bundles and offers, and the form's image section lists
    // the SKUs shown (which include the request's own), so the EU image-reference check does not apply.
    return parseWordParagraphRequests(source.documentXml).map(({ request, issues }) =>
      skuEntity(request, [...issues, ...validateSkuRequest(request, { savingsRequired: false, imageReferenceCheck: false, bundleImageSkus: true })])
    );
  },
  describeChanges: describeSkuChanges,
  analyzeBatch: skuBatchAnalysis,
};

const aiJsonForm: ImportProfile<SkuRequest> = {
  id: AI_FORMAT_ID,
  label: "AI-extracted SKU request (JSON)",
  entityType: "SKU",
  format: "SKU_JSON",
  kinds: ["json"],
  parse(source) {
    if (source.kind !== "json") throw new Error("The AI import is a JSON file.");
    // One request per SKU in the file. Held to the same shared rules as every other format, with the lenient options the
    // Word forms use: savings and off-sale messaging are not required, and the image section is not checked for the SKU.
    return parseAiSkuJson(source.text).map(({ request, issues }) =>
      skuEntity(request, [...issues, ...validateSkuRequest(request, { savingsRequired: false, offSaleRequired: false, imageReferenceCheck: false, bundleImageSkus: true })])
    );
  },
  describeChanges: describeSkuChanges,
  analyzeBatch: skuBatchAnalysis,
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** The first day of the month a programming request is named for ("NA Dec 2026 INC Programming Request.xlsx"), which sets its sprint. */
export function monthFromFileName(fileName: string): string | null {
  const match = fileName.match(/(?<![a-z])(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?[\s_-]*(20\d\d)\b/i);
  if (match) return `${match[2]}-${String(MONTHS.indexOf(match[1].toLowerCase()) + 1).padStart(2, "0")}-01`;
  // "MX 01_2027 Coupon Request Form": a month number and a year.
  const numeric = fileName.match(/(?<!\d)(0[1-9]|1[0-2])[\s_-](20\d\d)(?!\d)/);
  return numeric ? `${numeric[2]}-${numeric[1]}-01` : null;
}

/** One duplicate-SKU error per repeated SKU within an upload; the first occurrence is the one that counts. */
function analyzeIncrementalBatch(entries: BatchEntry<IncrementalRequest>[]): Map<number, ParseIssue[]> {
  const result = new Map<number, ParseIssue[]>();
  const seen = new Map<string, number>();
  entries.forEach((entry, index) => {
    const sku = entry.entity.data.sku;
    const first = seen.get(sku);
    if (first === undefined) seen.set(sku, index);
    else result.set(index, [{ severity: "error", field: "sku", message: `SKU ${sku} is listed more than once (also in ${entries[first].fileName}).` }]);
  });
  return result;
}

/** The Incrementals profiles differ only in the layout they read and the entity type they are tracked under. */
function incrementalProfile(options: { id: string; label: string; entityType: string; format: FormatId; region: IncrementalRegion }): ImportProfile<IncrementalRequest> {
  return {
    id: options.id,
    label: options.label,
    entityType: options.entityType,
    format: options.format,
    kinds: ["xlsx"],
    parse(source, { fileName }) {
      if (source.kind !== "xlsx") throw new Error("The Incrementals programming request is an Excel workbook.");
      // One entity per SKU, covering every language it is offered in.
      return parseIncrementalWorkbook(source.workbook, options.region).requests.map(({ request, issues }) => ({
        entityKey: request.sku,
        markets: request.markets,
        // The English title is the one the team reads at a glance; for Mexico it is the source text the Spanish title was written from.
        label: request.sourceTitle || request.titles.enUS || request.titles.enCA || request.titles.esMX || `SKU ${request.sku}`,
        summary: Object.fromEntries([...request.markets.map((m) => [`savings.${m}`, request.savings[m] ?? null]), ["status", request.cancelled ? "Cancelled" : "Build"]]),
        launchDate: monthFromFileName(fileName),
        data: request,
        issues,
      }));
    },
    describeChanges: describeIncrementalChanges,
    analyzeBatch: analyzeIncrementalBatch,
  };
}

const incrementalsUsCa = incrementalProfile({ id: INCREMENTAL_FORMAT_ID, label: "US/CA Incrementals programming request (Excel)", entityType: INCREMENTAL_ENTITY, format: "INCREMENTAL_US_CA_XLSX", region: "NA" });
const incrementalsMx = incrementalProfile({ id: INCREMENTAL_MX_FORMAT_ID, label: "MX Incrementals programming request (Excel)", entityType: INCREMENTAL_MX_ENTITY, format: "INCREMENTAL_MX_XLSX", region: "MX" });

/** The EU form lists several products, so one product's title being copied onto another is worth catching as well as a repeated SKU. */
function analyzeEuIncrementalBatch(entries: BatchEntry<IncrementalRequest>[]): Map<number, ParseIssue[]> {
  const result = analyzeIncrementalBatch(entries);
  const seen = new Map<string, number>();
  entries.forEach((entry, index) => {
    const title = (entry.entity.data.titles.enGB ?? "").trim().toLowerCase();
    if (!title) return;
    const first = seen.get(title);
    if (first === undefined) seen.set(title, index);
    else if (entries[first].entity.data.sku !== entry.entity.data.sku) {
      result.set(index, [...(result.get(index) ?? []), { severity: "warning", field: "title.enGB", message: `The UK title is the same as SKU ${entries[first].entity.data.sku}'s. It may have been copied and not updated.` }]);
    }
  });
  return result;
}

const incrementalsEu: ImportProfile<IncrementalRequest> = {
  id: INCREMENTAL_EU_FORMAT_ID,
  label: "EU Incrementals promotion request (Word)",
  entityType: INCREMENTAL_EU_ENTITY,
  format: "INCREMENTAL_EU_DOCX",
  kinds: ["docx"],
  parse(source) {
    if (source.kind !== "docx") throw new Error("The EU promotion request is a Word document.");
    // One entity per product on the form. The promotion's start date is the go-live date, which sets the sprint.
    const { promotion, requests } = parseEuIncrementalDocument(source.documentXml);
    return requests.map(({ request, issues }) => ({
      entityKey: request.sku || `NEW-${request.productGroup ?? "product"}`,
      markets: request.markets,
      label: request.titles.enGB || request.productGroup || `SKU ${request.sku}`,
      summary: Object.fromEntries([...request.markets.map((m) => [`savings.${m}`, request.savings[m] ?? null]), ["status", request.cancelled ? "Cancelled" : "Build"]]),
      launchDate: promotion.startDate,
      data: request,
      issues,
    }));
  },
  describeChanges: describeIncrementalChanges,
  analyzeBatch: analyzeEuIncrementalBatch,
};

/** One error per repeated SKU or repeated coupon code within an upload; the first occurrence is the one that counts. */
function analyzeCouponBatch(entries: BatchEntry<IncrementalRequest>[]): Map<number, ParseIssue[]> {
  const result = analyzeIncrementalBatch(entries);
  const codes = new Map<string, number>();
  entries.forEach((entry, index) => {
    const code = (entry.entity.data.coupon?.code ?? "").trim().toUpperCase();
    if (!code) return;
    const first = codes.get(code);
    if (first === undefined) codes.set(code, index);
    else result.set(index, [...(result.get(index) ?? []), { severity: "error", field: "coupon.code", message: `Coupon code ${code} is also used by SKU ${entries[first].entity.data.sku}.` }]);
  });
  return result;
}

/** The two Coupon profiles differ in the layout they read and the entity type they are tracked under. */
function couponProfile(options: { id: string; label: string; entityType: string; format: FormatId; region: CouponRegion }): ImportProfile<IncrementalRequest> {
  return {
    id: options.id,
    label: options.label,
    entityType: options.entityType,
    format: options.format,
    kinds: ["xlsx"],
    parse(source, { fileName }) {
      if (source.kind !== "xlsx") throw new Error("The Coupon programming request is an Excel workbook.");
      const fromFileName = monthFromFileName(fileName);
      // One entity per coupon. Its start date is the go-live date, which sets the sprint.
      return parseCouponWorkbook(source.workbook, options.region).requests.map(({ request, issues }) => {
        const start = request.coupon?.startDate ?? null;
        // A draft form often has no usable dates yet; the month in the file name ("MX 01_2027 ...") still says which sprint it is for.
        const fallback: ParseIssue[] = !start && fromFileName && !request.cancelled
          ? [{ severity: "info", field: "coupon.dates", message: `The sprint is taken from the month in the file name (${fromFileName.slice(0, 7)}).` }]
          : [];
        return {
          entityKey: request.sku || `NEW-${request.coupon?.code || "coupon"}`,
          markets: request.markets,
          // The English title is the one the team reads at a glance; for Mexico it is the source text the Spanish title was written from.
          label: request.sourceTitle || request.titles.enUS || request.titles.enCA || request.titles.esMX || `SKU ${request.sku}`,
          summary: Object.fromEntries([...request.markets.map((m) => [`savings.${m}`, request.savings[m] ?? null]), ["code", request.coupon?.code ?? ""], ["status", request.cancelled ? "Cancelled" : "Build"]]),
          launchDate: start ?? fromFileName,
          data: request,
          issues: [...issues, ...fallback],
        };
      });
    },
    describeChanges: describeIncrementalChanges,
    analyzeBatch: analyzeCouponBatch,
  };
}

const couponsUsCa = couponProfile({ id: COUPON_FORMAT_ID, label: "US/CA Coupon programming request (Excel)", entityType: COUPON_ENTITY, format: "COUPON_US_CA_XLSX", region: "NA" });
const couponsMx = couponProfile({ id: COUPON_MX_FORMAT_ID, label: "MX Coupon request form (Excel)", entityType: COUPON_MX_ENTITY, format: "COUPON_MX_XLSX", region: "MX" });

// Profiles differ in their data type; callers only see the erased interface.
export const IMPORT_PROFILES: readonly ImportProfile[] = [euSkuForm, euVipForm, wordTableForm, wordParagraphForm, aiJsonForm, incrementalsUsCa, incrementalsMx, incrementalsEu, couponsUsCa, couponsMx] as unknown as ImportProfile[];

export function getImportProfile(id: string): ImportProfile | undefined {
  return IMPORT_PROFILES.find((profile) => profile.id === id);
}

export function profileForFormat(format: FormatId): ImportProfile | undefined {
  return IMPORT_PROFILES.find((profile) => profile.format === format);
}
