import type { Prisma } from "@prisma/client";
import prisma from "../../../lib/prisma";
import type { QaFinding, QaResult } from "@/lib/qa/types";
import { richTextToPlainText } from "@/lib/richText";
import type { ParseIssue, SkuRequest } from "@/lib/import/skuModel";
import { applyCheckoff, changedDescriptionCheckoffs, effectiveStamps, readBuildDetails, readCheckoffs, type CheckoffAction } from "./buildSheet";
import { COUPON_ENTITIES, INCREMENTAL_ENTITIES, isCouponEntity, isIncrementalEntity, offeredCultures, type IncrementalRequest } from "@/lib/import/incrementalRequest";
import { EU_VIP_ENTITY, isVipEntity } from "@/lib/import/euVipRequest";
import { originalLinks } from "@/lib/import/original.server";
import { COUPON_SAVINGS_CULTURE, VIP_SAVINGS_CULTURE, couponFingerprints, incrementalFingerprints, savingsCultures, stepFingerprints, vipFingerprints } from "./stepFingerprints";
import { importPrecheckFingerprint, importPrecheckInput } from "./importPrecheck.server";
import { readPrecheck } from "./precheck";
import { runPrecheck } from "./precheck.server";
import { readCmsCheck, reviewableCmsFinding, type CmsReviewAction, type CmsSnapshot } from "./cmsCheck";
import { buildCmsCheck, cmsExpectationFingerprint, cmsMarkets, importCmsExpectation } from "./importCmsCheck.server";
import { getCmsSnapshot } from "@/lib/qa/cmsContent.server";
import { getTranslationJobs } from "@/lib/qa/smartling.server";
import { jobFieldFills, readTranslation, type TranslationJob } from "./translation";
import { buildPacket, copyBlocks } from "./buildPacket.server";
import { advancesToReceived, applyAutoCheckoffs, familyIdToFill, translationArrived } from "./autoCheckoff";
import type { ContentSku, TrackingForm } from "./types";

/**
 * The build sheet for requests that came in through the import staging layer. A request appears here once its latest
 * accepted version exists; its progress (owner, initials per step, build details) lives in ImportTracking, keyed by the
 * request and sprint, so a revised file keeps it. A newer staged version is shown as pending until it is accepted.
 */

export const IMPORT_ENTITIES = ["SKU", EU_VIP_ENTITY, ...COUPON_ENTITIES, ...INCREMENTAL_ENTITIES];
export class ImportTrackingConflict extends Error {}

type Client = Pick<Prisma.TransactionClient, "importTracking">;

export async function ensureImportTracking(entityType: string, entityKey: string, sprintMonth: string, client: Client = prisma) {
  await client.importTracking.upsert({
    where: { entityType_entityKey_sprintMonth: { entityType, entityKey, sprintMonth } },
    create: { entityType, entityKey, sprintMonth },
    update: {},
  });
}

const keyOf = (r: { entityType: string; entityKey: string; sprintMonth: string }) => `${r.entityType}|${r.entityKey}|${r.sprintMonth}`;

type AcceptedRow = Prisma.ImportRowGetPayload<{ include: { batch: { select: { uploadedBy: true } } } }>;
type Tracking = Prisma.ImportTrackingGetPayload<object>;

function contentBundle(row: AcceptedRow, request: SkuRequest, stampOverride: string): string {
  return [
    `SKU: ${request.sku || "Not assigned yet"}`,
    `Request: ${row.sourceFile} (version ${row.version})`,
    `On sale: ${request.launchDate ?? "Not supplied"}${request.offSaleDate ? `   Off sale: ${request.offSaleDate}` : ""}`,
    `Off-sale messaging: ${request.offSale ? `${request.offSale.kind} ${Object.values(request.offSale.messages).join(" / ")}`.trim() : "None"}`,
    ...request.variants.flatMap((v) => [
      "",
      `MARKET: ${v.label} (${v.cultures.join(", ")})`,
      `Product name: ${v.productName}`,
      v.miniTitle ? `Mini title: ${v.miniTitle}` : "",
      `Short description: ${v.shortDescription}`,
      "Long description:",
      richTextToPlainText(v.longDescriptionHtml),
      `Size: ${[v.unit?.value, v.unit?.title].filter(Boolean).join(" ")}`,
    ]),
    "",
    ...request.savings.map((s) => `Savings ${s.market}: ${s.amount ?? s.text ?? ""} ${s.currency}${s.reference != null ? ` (reference ${s.reference})` : ""}`),
    `Recommended SKUs: ${request.recommended.join(", ")}`,
    `Accessories: ${request.accessories.join(", ")}`,
    `Stamps${stampOverride ? " (override)" : ""}: ${effectiveStamps(request.stamps, stampOverride).join(", ")}`,
    `Images: ${request.images.note}`,
    `Label: ${request.images.labelNote ?? ""}`,
    request.keywords?.length ? `Key words: ${request.keywords.join(", ")}` : "",
    request.comments.length ? `Requester notes: ${request.comments.join(" | ")}` : "",
  ].filter((line, i, all) => line !== "" || all[i - 1] !== "").join("\n");
}

/** The issues recorded when the request was imported, shaped like the checks Content Admin already shows. */
function validationFrom(row: AcceptedRow): QaResult {
  let issues: ParseIssue[] = [];
  try {
    issues = JSON.parse(row.issuesJson) as ParseIssue[];
  } catch {
    issues = [];
  }
  const findings: QaFinding[] = issues.map((i) => ({ checkId: `import.${i.field}`, severity: i.severity, message: i.message }));
  const count = (s: QaFinding["severity"]) => findings.filter((f) => f.severity === s).length;
  return { findings, errorCount: count("error"), warningCount: count("warning"), infoCount: count("info"), passed: count("error") === 0, ranAt: row.createdAt.getTime() };
}

export function serializeImportItem(
  row: AcceptedRow,
  tracking: Tracking,
  pending: { version: number; changes: string[] } | null,
  originalUrl = ""
): ContentSku {
  const precheck = readPrecheck(tracking.precheckJson);
  const precheckInput = importPrecheckInput(row);
  const cmsCheck = readCmsCheck(tracking.cmsCheckJson);
  const build = readBuildDetails(tracking.buildDetailsJson);
  const { stampOverride } = build;
  const cmsExpected = importCmsExpectation(row, { translation: tracking.translationStatus !== "NOT_REQUIRED", stampOverride });
  const part = isIncrementalEntity(row.entityType) ? incrementalPart(row) : isVipEntity(row.entityType) ? vipPart(row) : isCouponEntity(row.entityType) ? couponPart(row) : skuPart(row, stampOverride);
  const sourceUpdatedAt = row.updatedAt.toISOString();
  const parsed = JSON.parse(row.parsedJson) as SkuRequest | IncrementalRequest;
  const translation = readTranslation(tracking.translationJson);
  const packet = buildPacket(row.entityType, parsed, { translation: tracking.translationStatus !== "NOT_REQUIRED", translations: translation, stampOverride }) ?? undefined;
  const copy = part.kind === "sku" ? copyBlocks(parsed as SkuRequest) : undefined;
  const fingerprints = part.fingerprints;
  // A step is current when the data behind it is unchanged since it was checked, even if the request was revised or
  // re-accepted since; only steps whose data changed fall back to their old timestamp and show as needing a re-check.
  const checkoffs = Object.fromEntries(
    Object.entries(readCheckoffs(tracking.checkoffsJson)).map(([key, c]) => [key, c.fingerprint !== undefined && c.fingerprint === fingerprints[key] ? { ...c, sourceUpdatedAt } : c])
  );
  const trackingForm: TrackingForm = {
    version: tracking.version,
    sprintMonth: null,
    sprintOverride: false,
    owner: tracking.owner,
    cmsStatus: tracking.cmsStatus as TrackingForm["cmsStatus"],
    cmsUrl: tracking.cmsUrl,
    translationStatus: tracking.translationStatus as TrackingForm["translationStatus"],
    translationUrl: tracking.translationUrl,
    testingStatus: tracking.testingStatus as TrackingForm["testingStatus"],
    testUrl: tracking.testUrl,
    blocker: tracking.blocker,
    notes: tracking.notes,
    build,
  };
  return {
    id: tracking.id,
    origin: "import",
    key: `import:${tracking.id}`,
    kind: part.kind,
    cancelled: part.cancelled,
    titles: part.titles,
    miniTitles: part.miniTitles,
    imageNote: part.imageNote,
    coupon: part.coupon,
    copy,
    packet,
    translation,
    importInfo: {
      rowId: row.id,
      version: row.version,
      sourceFile: row.sourceFile,
      aiExtracted: part.aiExtracted,
      pendingVersion: pending?.version ?? null,
      pendingChanges: pending?.changes ?? [],
      originalUrl,
    },
    sku: part.sku,
    name: part.name,
    requestId: 0,
    // Older imports stored the whole path as the file name; the app only ever shows the file's own name.
    requestTitle: row.sourceFile.split(/[\\/]/).pop() || row.sourceFile,
    requester: row.batch.uploadedBy || "Import",
    submissionStatus: "ACCEPTED",
    receivedAt: row.createdAt.toISOString(),
    goLiveDate: part.goLiveDate,
    sourceUpdatedAt,
    sprintMonth: row.sprintMonth || null,
    requestSprintMonth: row.sprintMonth || null,
    requestSprintOverride: null,
    requestUpdatedAt: sourceUpdatedAt,
    markets: part.markets,
    tracking: trackingForm,
    validation: validationFrom(row),
    validationStale: false,
    precheck,
    // A saved result is out of date once the SKU, its go-live date or its markets change, or when there is nothing left to check.
    precheckStale: Boolean(precheck && (!precheckInput || precheck.fingerprint !== importPrecheckFingerprint(precheckInput))),
    // Out of date once the request changes what it expects of the CMS, or when there is nothing left to check.
    cmsCheck,
    cmsCheckStale: Boolean(cmsCheck && (!cmsExpected || cmsCheck.fingerprint !== cmsExpectationFingerprint(cmsExpected))),
    contentBundle: part.contentBundle,
    build,
    source: part.source,
    checkoffs,
  };
}

/** What differs between the kinds of imported request when they become build rows. */
interface Part {
  kind: ContentSku["kind"];
  cancelled: boolean;
  aiExtracted: boolean;
  sku: string;
  name: string;
  goLiveDate: string | null;
  markets: string[];
  contentBundle: string;
  source: ContentSku["source"];
  titles?: Record<string, string>;
  miniTitles?: Record<string, string>;
  imageNote?: string;
  coupon?: IncrementalRequest["coupon"];
  fingerprints: Record<string, string>;
}

function skuPart(row: AcceptedRow, stampOverride: string): Part {
  const request = JSON.parse(row.parsedJson) as SkuRequest;
  const savings: Record<string, string> = {};
  for (const s of request.savings) for (const culture of savingsCultures(request, s.market)) savings[culture] = s.amount === null ? "" : String(s.amount);
  return {
    kind: "sku",
    cancelled: false,
    aiExtracted: Boolean(request.aiExtracted),
    sku: request.sku || "No SKU yet",
    name: request.variants[0]?.productName || request.title || "Untitled request",
    goLiveDate: request.launchDate,
    markets: [...new Set(request.variants.flatMap((v) => v.cultures))],
    contentBundle: contentBundle(row, request, stampOverride),
    source: { adoStory: "", adoUrl: "", stamp: request.stamps[0] ?? "", savings, isPdpRequested: false, pdpStory: "" },
    fingerprints: stepFingerprints(request, stampOverride),
  };
}

/** A US/CA Coupon: a hidden SKU with a title per language, a Pack Savings amount per market, and a coupon code. */
function couponPart(row: AcceptedRow): Part {
  const request = JSON.parse(row.parsedJson) as IncrementalRequest;
  const cultures = offeredCultures(request);
  const coupon = request.coupon ?? { code: "", startDate: null, endDate: null, maxRedemptions: null };
  // One Pack Savings step per market, tracked under the market's first culture (English for US/Canada, Spanish for Mexico).
  const savings: Record<string, string> = {};
  for (const market of ["US", "CA", "MX"] as const) {
    const amount = request.savings[market];
    if (request.markets.includes(market) && amount != null) savings[COUPON_SAVINGS_CULTURE[market]] = String(amount);
  }
  return {
    kind: "coupon",
    cancelled: request.cancelled,
    aiExtracted: false,
    sku: request.sku || "No SKU yet",
    // The English title is the one the team reads at a glance; Mexico's is the source text its Spanish title was written from.
    name: request.sourceTitle || request.titles.enUS || request.titles.enCA || request.titles.esMX || `SKU ${request.sku}`,
    goLiveDate: coupon.startDate ?? row.launchDate,
    markets: cultures,
    titles: Object.fromEntries(cultures.map((c) => [c, request.titles[c] ?? ""])),
    coupon,
    source: { adoStory: "", adoUrl: "", stamp: "", savings, isPdpRequested: false, pdpStory: "" },
    contentBundle: [
      `Coupon SKU: ${request.sku || "Not assigned yet"}${request.cancelled ? " (CANCELLED)" : ""}`,
      `Request: ${row.sourceFile} (version ${row.version})`,
      "Hidden SKU: turn the CMS Hidden toggle on.",
      `Coupon code (CMS "Tips & Tricks" field): ${coupon.code}`,
      "",
      ...cultures.map((c) => `${CULTURE_LABEL[c]} title: ${request.titles[c] ?? ""}`),
      "",
      ...(request.sourceTitle ? [`English source title (not shown to customers): ${request.sourceTitle}`, ""] : []),
      ...(["US", "CA", "MX"] as const).filter((m) => request.markets.includes(m)).map((m) => `Pack Savings ${m}: $${request.savings[m] ?? ""}  (price ${request.prices?.[m] ?? ""})`),
      ...(request.points != null ? [`Points: ${request.points}`] : []),
      ...(request.configurable ? [`Configurable / F-SKUs: ${request.configurable}`] : []),
      ...(request.bom ? [`BOM: ${request.bom}${request.quantity != null ? ` (quantity ${request.quantity})` : ""}`] : []),
      ...(request.imageSkus.length ? [`Image SKUs: ${request.imageSkus.join(", ")}`] : []),
    ].join("\n"),
    fingerprints: couponFingerprints(request),
  };
}

/** An EU VIP SKU: a hidden SKU with a name and mini title per language, savings per market, the VIP stamp and an image. */
function vipPart(row: AcceptedRow): Part {
  const request = JSON.parse(row.parsedJson) as SkuRequest;
  const titles: Record<string, string> = {};
  const miniTitles: Record<string, string> = {};
  for (const v of request.variants) for (const c of v.cultures) {
    titles[c] = v.productName;
    miniTitles[c] = v.miniTitle ?? "";
  }
  // One savings step per market, tracked under that market's first culture (UK, IE, PL).
  const savings: Record<string, string> = {};
  for (const s of request.savings) {
    const culture = VIP_SAVINGS_CULTURE[s.market];
    if (culture) savings[culture] = s.amount === null ? "" : String(s.amount);
  }
  return {
    kind: "vip",
    cancelled: false,
    aiExtracted: false,
    sku: request.sku || "No SKU yet",
    name: request.variants[0]?.productName || request.title || "Untitled VIP SKU",
    goLiveDate: request.launchDate,
    markets: Object.keys(titles),
    titles,
    miniTitles,
    imageNote: request.images.note,
    source: { adoStory: "", adoUrl: "", stamp: request.stamps[0] ?? "", savings, isPdpRequested: false, pdpStory: "" },
    contentBundle: [
      `EU VIP SKU: ${request.sku || "Not assigned yet"}`,
      `Request: ${row.sourceFile} (version ${row.version})`,
      "Hidden SKU: turn the CMS Hidden toggle on. It is not shown on a product page, so it has no descriptions.",
      `Stamp: ${request.stamps.join(", ") || "None"}`,
      `On sale: ${request.launchDate ?? "Not supplied"}`,
      ...(request.categoriesRaw.trim() ? [`Category on the form: ${request.categoriesRaw.replace(/\s+/g, " ").trim()}`] : []),
      ...request.variants.flatMap((v) => ["", `${v.label} (${v.cultures.join(", ")})`, `  Product name: ${v.productName}`, `  Mini title: ${v.miniTitle ?? ""}`]),
      "",
      ...request.savings.map((s) => `Savings ${s.market}: ${s.amount ?? ""} ${s.currency}${s.reference != null ? ` (direct customer ${s.reference})` : ""}`),
      `Image: ${request.images.note}`,
      `Recommended SKUs: ${request.recommended.join(", ")}`,
      ...(request.offSale ? [`Off-sale: ${request.offSale.kind} ${Object.values(request.offSale.messages).join(" / ")}`.trim()] : []),
    ].join("\n"),
    fingerprints: vipFingerprints(request),
  };
}

const CULTURE_LABEL = { enUS: "US English", esUS: "US Spanish", enCA: "Canada English", frCA: "Canada French", esMX: "MX Spanish", enGB: "UK English", enIE: "IE English", nlNL: "NL Dutch", deDE: "AT/DE German", ltLT: "LT Lithuanian", plPL: "PL Polish" } as const;

function incrementalPart(row: AcceptedRow): Part {
  const request = JSON.parse(row.parsedJson) as IncrementalRequest;
  const cultures = offeredCultures(request);
  return {
    kind: "incremental",
    cancelled: request.cancelled,
    aiExtracted: false,
    sku: request.sku,
    // The English title is the one the team reads at a glance; Mexico's is the source text its Spanish title was written from.
    name: request.sourceTitle || request.titles.enUS || request.titles.enCA || request.titles.enGB || request.titles.esMX || `SKU ${request.sku}`,
    goLiveDate: row.launchDate,
    markets: cultures,
    titles: Object.fromEntries(cultures.map((c) => [c, request.titles[c] ?? ""])),
    // Savings are not a field on an Incremental; they are written into the title.
    source: { adoStory: "", adoUrl: "", stamp: "", savings: {}, isPdpRequested: false, pdpStory: "" },
    contentBundle: [
      `Incremental SKU: ${request.sku}${request.cancelled ? " (CANCELLED for this month)" : ""}`,
      `Request: ${row.sourceFile} (version ${row.version})`,
      "Hidden SKU: turn the CMS Hidden toggle on.",
      "",
      ...cultures.map((c) => `${CULTURE_LABEL[c]} title: ${request.titles[c] ?? ""}`),
      ...(request.sourceTitle ? ["", `English source title (not shown to customers): ${request.sourceTitle}`] : []),
      // Europe: the promotion the product belongs to, and what the form asks for beyond the titles.
      ...(request.promotion ? [
        "",
        `Promotion: ${request.promotion.name}${request.promotion.startDate ? ` (${request.promotion.startDate} to ${request.promotion.endDate ?? "open"})` : ""}`,
        ...(request.points != null ? [`Points: ${request.points}`] : []),
        ...(request.promotion.specialRequests.length ? ["Special requests:", ...request.promotion.specialRequests.map((r) => `  ${r}`)] : []),
      ] : []),
    ].join("\n"),
    fingerprints: incrementalFingerprints(request),
  };
}

const include = { batch: { select: { uploadedBy: true } } } as const;

/** The latest accepted version of each imported SKU request, with its tracking and any newer version awaiting review. */
export async function getImportBuildItems(): Promise<ContentSku[]> {
  const accepted = await prisma.importRow.findMany({ where: { status: "ACCEPTED", entityType: { in: IMPORT_ENTITIES } }, orderBy: { version: "desc" }, include });
  const latest = new Map<string, AcceptedRow>();
  for (const row of accepted) if (!latest.has(keyOf(row))) latest.set(keyOf(row), row);
  const rows = [...latest.values()];
  if (!rows.length) return [];

  const where = { OR: rows.map((r) => ({ entityType: r.entityType, entityKey: r.entityKey, sprintMonth: r.sprintMonth })) };
  const pendingRows = await prisma.importRow.findMany({
    where: { status: "STAGED", OR: rows.map((r) => ({ entityType: r.entityType, entityKey: r.entityKey, sprintMonth: r.sprintMonth, version: { gt: r.version } })) },
    select: { entityType: true, entityKey: true, sprintMonth: true, version: true, changesJson: true },
    orderBy: { version: "desc" },
  });
  const pending = new Map<string, { version: number; changes: string[] }>();
  for (const p of pendingRows) {
    if (pending.has(keyOf(p))) continue;
    let changes: string[] = [];
    try {
      changes = JSON.parse(p.changesJson) as string[];
    } catch {
      changes = [];
    }
    pending.set(keyOf(p), { version: p.version, changes });
  }

  // Requests accepted before tracking existed get a tracking row now.
  for (const r of rows) await ensureImportTracking(r.entityType, r.entityKey, r.sprintMonth);
  const trackings = new Map((await prisma.importTracking.findMany({ where })).map((t) => [keyOf(t), t]));
  const links = await originalLinks(rows.map((r) => r.fileHash));
  return rows.flatMap((row) => {
    const tracking = trackings.get(keyOf(row));
    return tracking ? [serializeImportItem(row, tracking, pending.get(keyOf(row)) ?? null, links.get(row.fileHash) ?? "")] : [];
  });
}

/** One build row by its tracking id, or null when the request no longer has an accepted version. */
export async function getImportBuildItem(trackingId: number): Promise<ContentSku | null> {
  const tracking = await prisma.importTracking.findUnique({ where: { id: trackingId } });
  if (!tracking) return null;
  const row = await prisma.importRow.findFirst({
    where: { entityType: tracking.entityType, entityKey: tracking.entityKey, sprintMonth: tracking.sprintMonth, status: "ACCEPTED" },
    orderBy: { version: "desc" },
    include,
  });
  if (!row) return null;
  const newer = await prisma.importRow.findFirst({
    where: { entityType: row.entityType, entityKey: row.entityKey, sprintMonth: row.sprintMonth, status: "STAGED", version: { gt: row.version } },
    orderBy: { version: "desc" },
    select: { version: true, changesJson: true },
  });
  let changes: string[] = [];
  try {
    changes = newer ? (JSON.parse(newer.changesJson) as string[]) : [];
  } catch {
    changes = [];
  }
  return serializeImportItem(row, tracking, newer ? { version: newer.version, changes } : null, (await originalLinks([row.fileHash])).get(row.fileHash) ?? "");
}

export type ImportTrackingChanges = Partial<Omit<TrackingForm, "version" | "build" | "sprintMonth" | "sprintOverride">> & { buildDetailsJson?: string; checkoffsJson?: string; precheckJson?: string; cmsCheckJson?: string; translationJson?: string };

/** Save tracking changes if nobody else changed it since `version`. */
export async function saveImportTracking(trackingId: number, version: number, changes: ImportTrackingChanges) {
  const data = { ...changes };
  if (data.buildDetailsJson !== undefined && data.checkoffsJson === undefined) {
    const current = await prisma.importTracking.findUnique({
      where: { id: trackingId, version },
      select: { entityType: true, buildDetailsJson: true, checkoffsJson: true },
    });
    if (!current) throw new ImportTrackingConflict();
    if (current.entityType === "SKU") {
      const previous = readBuildDetails(current.buildDetailsJson);
      const next = readBuildDetails(data.buildDetailsJson);
      const reset = changedDescriptionCheckoffs(previous, next);
      if (next.stampOverride !== previous.stampOverride) reset.push("stamp", "sortOrder");
      const checkoffs = readCheckoffs(current.checkoffsJson);
      if (reset.some((key) => checkoffs[key])) {
        for (const key of reset) delete checkoffs[key];
        data.checkoffsJson = JSON.stringify(checkoffs);
      }
    }
  }
  const saved = await prisma.importTracking.updateMany({ where: { id: trackingId, version }, data: { ...data, version: { increment: 1 } } });
  if (!saved.count) throw new ImportTrackingConflict();
}

/** The data fingerprint of each step for a stored request, whichever kind it is. */
const fingerprintsFor = (row: { entityType: string; parsedJson: string }, stampOverride: string) =>
  isIncrementalEntity(row.entityType) ? incrementalFingerprints(JSON.parse(row.parsedJson) as IncrementalRequest)
    : isVipEntity(row.entityType) ? vipFingerprints(JSON.parse(row.parsedJson) as SkuRequest)
    : isCouponEntity(row.entityType) ? couponFingerprints(JSON.parse(row.parsedJson) as IncrementalRequest)
    : stepFingerprints(JSON.parse(row.parsedJson) as SkuRequest, stampOverride);

/** The request changed (re-accepted or replaced) after the person loaded the sheet. */
export class ImportSourceChanged extends Error {}

/**
 * Record or clear a step's initials. The step remembers a fingerprint of the request data behind it, so a later revision
 * that changes only that data flags only that step for a re-check.
 */
export async function recordImportCheckoff(trackingId: number, input: CheckoffAction, actorEmail: string): Promise<ContentSku | null> {
  const tracking = await prisma.importTracking.findUnique({ where: { id: trackingId } });
  if (!tracking) return null;
  const row = await prisma.importRow.findFirst({
    where: { entityType: tracking.entityType, entityKey: tracking.entityKey, sprintMonth: tracking.sprintMonth, status: "ACCEPTED" },
    orderBy: { version: "desc" },
  });
  if (!row) return null;
  const sourceUpdatedAt = row.updatedAt.toISOString();
  if (input.sourceUpdatedAt !== sourceUpdatedAt) throw new ImportSourceChanged();
  if (input.version !== tracking.version) throw new ImportTrackingConflict();
  const checkoffs = applyCheckoff(readCheckoffs(tracking.checkoffsJson), input, actorEmail, sourceUpdatedAt);
  if (checkoffs[input.key]) checkoffs[input.key] = { ...checkoffs[input.key], fingerprint: fingerprintsFor(row, readBuildDetails(tracking.buildDetailsJson).stampOverride)[input.key] };
  await saveImportTracking(tracking.id, tracking.version, { checkoffsJson: JSON.stringify(checkoffs) });
  return getImportBuildItem(tracking.id);
}

/** There is nothing to check against the product API for this request (a cancelled one, or one only in markets the API does not cover). */
export class PrecheckNotApplicable extends Error {}

/**
 * Run the SKU API precheck for an imported request and save the result on its tracking row. The request is read at its latest
 * accepted version, and the save fails with ImportTrackingConflict if someone changed the row since `version`.
 */
export async function runImportPrecheck(trackingId: number, version: number, actorEmail: string, lookup?: Parameters<typeof runPrecheck>[3]): Promise<ContentSku | null> {
  const tracking = await prisma.importTracking.findUnique({ where: { id: trackingId } });
  if (!tracking) return null;
  const row = await prisma.importRow.findFirst({
    where: { entityType: tracking.entityType, entityKey: tracking.entityKey, sprintMonth: tracking.sprintMonth, status: "ACCEPTED" },
    orderBy: { version: "desc" },
  });
  if (!row) return null;
  if (version !== tracking.version) throw new ImportTrackingConflict();
  const input = importPrecheckInput(row);
  if (!input) throw new PrecheckNotApplicable();
  const result = await runPrecheck(input, actorEmail, importPrecheckFingerprint(input), lookup);
  await saveImportTracking(tracking.id, tracking.version, { precheckJson: JSON.stringify(result) });
  return getImportBuildItem(tracking.id);
}

/** There is nothing to read from the CMS for this request (cancelled, no SKU number yet, or only in markets the product service does not cover). */
export class CmsCheckNotApplicable extends Error {}
export class CmsFindingChanged extends Error {}

/** Record a decision on the current evidence without changing the result, the build checkoffs, or the CMS. */
export async function recordImportCmsReview(trackingId: number, input: CmsReviewAction, actorEmail: string): Promise<ContentSku | null> {
  const item = await getImportBuildItem(trackingId);
  if (!item) return null;
  if (input.version !== item.tracking.version) throw new ImportTrackingConflict();
  const check = item.cmsCheck;
  const step = check?.steps[input.key];
  if (!check || item.cancelled || item.cmsCheckStale || !Object.hasOwn(check.steps, input.key) || !reviewableCmsFinding(step) || step?.evidence !== input.evidence) throw new CmsFindingChanged();
  const reviews = { ...check.reviews };
  if (input.decision === "REOPEN") delete reviews[input.key];
  else reviews[input.key] = { decision: input.decision, reason: input.reason, at: new Date().toISOString(), actorEmail, evidence: input.evidence };
  await saveImportTracking(trackingId, input.version, { cmsCheckJson: JSON.stringify({ ...check, reviews }) });
  return getImportBuildItem(trackingId);
}

/**
 * Compare the built content in the CMS with an imported request and save the result on its tracking row. "fresh" skips the short-lived
 * cache of CMS reads, for a person who has just fixed something. "read" is the CMS reader, replaceable in tests.
 */
/** The CMS could not be read at all (no network or VPN, a DNS failure, the service down). The last check is kept. */
export class CmsUnreachable extends Error {}

export async function runImportCmsCheck(
  trackingId: number, version: number, actorEmail: string,
  { fresh = false, read = getCmsSnapshot, jobs = getTranslationJobs }: { fresh?: boolean; read?: (sku: string, markets: string[], options: { fresh?: boolean; family?: boolean }) => Promise<CmsSnapshot>; jobs?: (sku: string, options: { fresh?: boolean }) => Promise<TranslationJob[]> } = {}
): Promise<ContentSku | null> {
  const tracking = await prisma.importTracking.findUnique({ where: { id: trackingId } });
  if (!tracking) return null;
  const row = await prisma.importRow.findFirst({
    where: { entityType: tracking.entityType, entityKey: tracking.entityKey, sprintMonth: tracking.sprintMonth, status: "ACCEPTED" },
    orderBy: { version: "desc" },
  });
  if (!row) return null;
  if (version !== tracking.version) throw new ImportTrackingConflict();
  const build = readBuildDetails(tracking.buildDetailsJson);
  const expected = importCmsExpectation(row, { translation: tracking.translationStatus !== "NOT_REQUIRED", stampOverride: build.stampOverride });
  if (!expected) throw new CmsCheckNotApplicable();
  const snapshot = await read(expected.sku, cmsMarkets(expected), { fresh, family: Boolean(expected.images) });
  // A read that failed outright says nothing about what the CMS holds, so it must not replace the last result (its pictures, ticks and findings).
  if (!snapshot.content && snapshot.errors.content) throw new CmsUnreachable(snapshot.errors.content);
  const check = buildCmsCheck(expected, snapshot, actorEmail);
  const previous = readCmsCheck(tracking.cmsCheckJson);
  const reviews = Object.fromEntries(Object.entries(previous?.reviews ?? {}).filter(([key, review]) =>
    check.steps[key]?.outcome === "unchecked" || check.steps[key]?.evidence === review.evidence));
  if (Object.keys(reviews).length) check.reviews = reviews;
  // The steps the CMS matches are ticked for the author (and a tick the CMS no longer backs is taken back); a person's own ticks are never touched.
  const { checkoffs } = applyAutoCheckoffs(readCheckoffs(tracking.checkoffsJson), check.steps, fingerprintsFor(row, build.stampOverride), row.updatedAt.toISOString(), actorEmail);
  // What the CMS shows also settles two cells: the family the SKU is in (when the Family ID cell is empty), and whether the translation has
  // arrived (the translation status moves to Received, with today's date, once the CMS holds every translated language).
  const familyId = familyIdToFill(build.familyId, snapshot.familyIds);
  const received = advancesToReceived(tracking.translationStatus, translationArrived(expected.translated, check.steps));
  // The Smartling connector knows what was submitted: its jobs fill the Translation columns and move the status to Requested. A connector that
  // cannot be reached leaves what was stored.
  let translation: TranslationJob[] | null = null;
  if (expected.translated?.length) { try { translation = await jobs(expected.sku, { fresh }); } catch { translation = null; } }
  const submitted = (translation ?? readTranslation(tracking.translationJson)).some((j) => j.state !== "cancelled" && j.state !== "error");
  const filled = {
    ...build,
    ...(familyId ? { familyId } : {}),
    ...(translation ? jobFieldFills(translation, build) : {}),
    ...(received && !build.translationReceived ? { translationReceived: new Date().toISOString().slice(0, 10) } : {}),
  };
  const status = received ? "RECEIVED" as const : tracking.translationStatus === "NOT_STARTED" && submitted ? "REQUESTED" as const : null;
  await saveImportTracking(tracking.id, tracking.version, {
    cmsCheckJson: JSON.stringify(check), checkoffsJson: JSON.stringify(checkoffs),
    ...(JSON.stringify(filled) !== JSON.stringify(build) ? { buildDetailsJson: JSON.stringify(filled) } : {}),
    ...(status ? { translationStatus: status } : {}),
    ...(translation ? { translationJson: JSON.stringify(translation) } : {}),
  });
  return getImportBuildItem(tracking.id);
}
