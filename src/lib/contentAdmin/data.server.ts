import prisma from "../../../lib/prisma";
import type { Prisma } from "@prisma/client";
import type { ContentSku, TrackingForm } from "./types";
import type { QaResult, QaFinding } from "@/lib/qa/types";
import type { OpenStockSKUFormData } from "@/components/openStock/OpenStockTypes";
import { buildQaContext } from "@/lib/qa/context";
import { runQaChecks } from "@/lib/qa/engine";
import { richTextToPlainText } from "@/lib/richText";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import { readBuildDetails, readCheckoffs } from "./buildSheet";
import { resolveSprintMonth } from "./sprints";
import { readPrecheck } from "./precheck";
import { precheckFingerprint } from "./precheck.server";

export const skuInclude = {
  content: true,
  recommendedProducts: true,
  accessories: true,
  contentTracking: true,
  workRequestItem: { include: { workRequest: true } },
} satisfies Prisma.OpenStockInclude;
export type TrackedSku = Prisma.OpenStockGetPayload<{ include: typeof skuInclude }>;
export const activeSkuWhere = {
  deletedAt: null,
  workRequestItem: { workRequest: { requestStatus: { not: "REMOVED" }, submissionStatus: { not: "CANCELLED" } } },
} satisfies Prisma.OpenStockWhereInput;

function readValidation(value: string | null | undefined): QaResult | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed.findings) && typeof parsed.errorCount === "number" && typeof parsed.ranAt === "number" ? parsed : null;
  } catch { return null; }
}

export function serializeSku(item: TrackedSku): ContentSku {
  const request = item.workRequestItem!.workRequest;
  const t = item.contentTracking;
  const validation = readValidation(t?.validationJson);
  const precheck = readPrecheck(t?.precheckJson);
  const build = readBuildDetails(t?.buildDetailsJson);
  const tracking: TrackingForm = {
    version: t?.version ?? 0,
    sprintMonth: t?.sprintOverride ? t.sprintMonth : null,
    sprintOverride: t?.sprintOverride ?? false,
    owner: t?.owner ?? "",
    cmsStatus: (t?.cmsStatus ?? "NOT_STARTED") as TrackingForm["cmsStatus"],
    cmsUrl: t?.cmsUrl ?? "",
    translationStatus: (t?.translationStatus ?? "NOT_STARTED") as TrackingForm["translationStatus"],
    translationUrl: t?.translationUrl ?? "",
    testingStatus: (t?.testingStatus ?? "NOT_STARTED") as TrackingForm["testingStatus"],
    testUrl: t?.testUrl ?? "",
    blocker: t?.blocker ?? "",
    notes: t?.notes ?? "",
    build,
  };
  const contentBundle = [
    `SKU: ${item.sku}`,
    `Request: #${request.id} ${request.title ?? ""}`,
    `Go-live: ${request.dueDate?.toISOString().slice(0, 10) ?? "Not supplied"}`,
    `Off-sale messaging: ${item.offSaleMessage ?? "None"}`,
    ...item.content.flatMap((c) => ["", `MARKET: ${c.culture}`, `Product name: ${c.productName}`,
      `Short description: ${c.shortDescription ?? ""}`, "Long description:", richTextToPlainText(c.longDescription),
      `Size: ${c.unitOfMeasureValue ?? ""} ${c.unitOfMeasureTitle ?? ""}`, `Savings: ${c.savingsAmount}`,
      `On sale: ${c.onSaleDate?.toISOString().slice(0, 10) ?? "Not supplied"}`,
      `Off sale: ${c.offSaleDate?.toISOString().slice(0, 10) ?? "Ongoing"}`]),
    "", `Recommended SKUs: ${item.recommendedProducts.map((p) => p.recommendedSku).join(", ")}`,
    `Accessory SKUs: ${item.accessories.map((p) => p.accessorySku).join(", ")}`,
    `US hero image: ${item.imageHeroPathUS ?? ""}`, `US glamour images: ${item.imageGlamourPathsUS ?? ""}`,
    `Canada hero image: ${item.imageHeroPathCA ?? ""}`, `Canada glamour images: ${item.imageGlamourPathsCA ?? ""}`,
    `US packaging: ${item.labelPackagingPathUS ?? ""}`, `Canada packaging: ${item.labelPackagingPathCA ?? ""}`,
    `Requester notes: ${item.notes ?? ""}`,
  ].join("\n");
  return {
    id: item.id, origin: "form", key: `form:${item.id}`, kind: "sku", cancelled: false, sku: item.sku,
    copy: Object.fromEntries(item.content.map((c) => [c.culture, { name: c.productName, short: c.shortDescription ?? "", long: richTextToPlainText(c.longDescription), unit: [c.unitOfMeasureValue, c.unitOfMeasureTitle].filter(Boolean).join(" ") }])),
    name: item.content.find((c) => c.culture === "enUS")?.productName ?? item.content[0]?.productName ?? "Untitled SKU",
    requestId: request.id, requestTitle: request.title ?? `Request #${request.id}`,
    requester: request.requesterName ?? "Unknown requester", submissionStatus: request.submissionStatus,
    receivedAt: (request.submittedAt ?? request.draftSubmittedAt)?.toISOString() ?? null,
    goLiveDate: request.dueDate?.toISOString().slice(0, 10) ?? null,
    sourceUpdatedAt: item.updatedAt.toISOString(), markets: item.content.map((c) => c.culture),
    sprintMonth: resolveSprintMonth(request.dueDate, request.sprintMonth, tracking),
    requestSprintMonth: resolveSprintMonth(request.dueDate, request.sprintMonth),
    requestSprintOverride: request.sprintMonth,
    requestUpdatedAt: request.updatedAt.toISOString(),
    tracking, validation, precheck,
    precheckStale: Boolean(precheck && precheck.fingerprint !== precheckFingerprint(item)),
    cmsCheck: null, cmsCheckStale: false,
    validationStale: Boolean(validation && t?.validatedSourceAt?.getTime() !== item.updatedAt.getTime()),
    contentBundle,
    build,
    checkoffs: readCheckoffs(t?.checkoffsJson),
    source: {
      adoStory: request.userStory ?? "", adoUrl: "",
      stamp: item.stamp === "NONE" ? "" : item.stamp ?? "",
      savings: Object.fromEntries(item.content.map((c) => [c.culture, c.savingsAmount.toString()])),
      isPdpRequested: item.isPdpRequested, pdpStory: item.pdpWorkRequest ?? "",
    },
  };
}

export async function getContentSkus() {
  const [items, removed] = await Promise.all([
    prisma.openStock.findMany({ where: activeSkuWhere, include: skuInclude, orderBy: { createdAt: "desc" } }),
    prisma.workItemStatus.findMany({ where: { entityType: "open-stock-sku", status: "REMOVED" }, select: { entityId: true } }),
  ]);
  const removedIds = new Set(removed.map((i) => i.entityId));
  return items.filter((i) => !removedIds.has(String(i.id))).map(serializeSku);
}

export async function validateContentSku(item: TrackedSku): Promise<QaResult> {
  const primary = item.content.find((c) => c.culture === "enUS") ?? item.content[0];
  const data = {
    skuNumber: item.sku, productName: primary?.productName ?? "", cultures: item.content.map((c) => c.culture),
    shortDescriptionenUS: primary?.shortDescription ?? "", longDescription: primary?.longDescription ?? "",
    imageHeroPathUS: item.imageHeroPathUS ?? "", imageGlamourPathsUS: item.imageGlamourPathsUS ?? "",
    labelPackagingPathUS: item.labelPackagingPathUS ?? "",
  } as OpenStockSKUFormData;
  const ongoingByCulture: Record<string, boolean> = {};
  for (const c of item.content) {
    Object.assign(data, {
      [`shortDescription${c.culture}`]: c.shortDescription ?? "",
      [`onSaleDate${c.culture}`]: c.onSaleDate?.toISOString().slice(0, 10) ?? "",
      [`offSaleDate${c.culture}`]: c.offSaleDate?.toISOString().slice(0, 10) ?? "",
      [`unitOfMeasureValue${c.culture}`]: c.unitOfMeasureValue ?? "",
      [`unitOfMeasureTitle${c.culture}`]: c.unitOfMeasureTitle ?? "",
      [`savingsAmount${c.culture}`]: c.savingsAmount.toString(),
    });
    ongoingByCulture[c.culture] = Boolean(c.onSaleDate && !c.offSaleDate);
  }
  const result = await runQaChecks(buildQaContext(data, {
    cultures: data.cultures, ongoingByCulture,
    recommendedProducts: item.recommendedProducts.map((p) => p.recommendedSku),
    accessories: item.accessories.map((p) => p.accessorySku), existingSkus: new Set(),
    separateCAShortDescription: false, separateCAImages: Boolean(item.imageHeroPathCA || item.imageGlamourPathsCA),
    checkSkuSetup: async () => null,
    checkSpelling: async () => { throw new Error("Spelling is available from the SKU request's full quality checks."); },
  }));
  const extra: QaFinding[] = [];
  const missing = (message: string) => extra.push({ checkId: "contentAdmin.required", severity: "error", message });
  if (!/^\d+$/.test(item.sku.trim())) missing("Enter one numeric SKU number per request.");
  if (!item.content.length) missing("No market content supplied.");
  for (const c of item.content) {
    if (!c.productName.trim()) missing(`${c.culture}: product name is missing.`);
    if (!c.shortDescription?.trim()) missing(`${c.culture}: short description is missing.`);
    if (!richTextToPlainText(c.longDescription).trim()) missing(`${c.culture}: long description is missing.`);
    if ((c.shortDescription?.length ?? 0) > 180 && c.culture !== "enUS") missing(`${c.culture}: short description exceeds 180 characters.`);
  }
  if (item.recommendedProducts.length < 12) missing("Supply at least 12 recommended product SKUs.");
  const duplicate = await prisma.openStock.count({ where: {
    id: { not: item.id }, sku: item.sku, deletedAt: null,
    workRequestItem: { workRequestId: item.workRequestItem!.workRequestId },
  } });
  if (duplicate) missing("This work request contains another entry for the same SKU.");
  const findings: QaFinding[] = [...extra, ...result.findings.filter((f) => !f.checkId.startsWith("skuSetup.") && !f.checkId.startsWith("spelling.")), {
    checkId: "contentAdmin.scope", severity: "info",
    message: "External SKU setup, spelling, CMS content, and live pages were not tested.",
    detail: "Use the source SKU form for full setup and spelling checks. Record CMS build and testing progress separately.",
  }];
  const errorCount = findings.filter((f) => f.severity === "error" && f.outcome !== "pass").length;
  const infoCount = findings.filter((f) => f.severity === "info" && f.outcome !== "pass").length;
  return { ...result, findings, errorCount, infoCount, passed: errorCount === 0 };
}

export class TrackingConflict extends Error {}

type TrackingChanges = Partial<Omit<TrackingForm, "version" | "build">> & {
  precheckJson?: string;
  validationJson?: string;
  validatedSourceAt?: Date;
  buildDetailsJson?: string;
  checkoffsJson?: string;
};

export async function saveTrackingChanges(item: TrackedSku, version: number, changes: TrackingChanges, actorEmail: string, validation?: QaResult | null) {
  await prisma.$transaction(async (tx) => {
    // Source changes also invalidate an in-flight check or save rather than silently overwriting it.
    const currentSource = await tx.openStock.findFirst({ where: { id: item.id, ...activeSkuWhere }, select: { updatedAt: true } });
    if (!currentSource || currentSource.updatedAt.getTime() !== item.updatedAt.getTime()) throw new TrackingConflict();
    if (item.contentTracking) {
      const saved = await tx.contentSkuTracking.updateMany({ where: { openStockId: item.id, version }, data: { ...changes, version: { increment: 1 } } });
      if (!saved.count) throw new TrackingConflict();
    } else {
      const existing = await tx.contentSkuTracking.findUnique({ where: { openStockId: item.id } });
      if (existing || version !== 0) throw new TrackingConflict();
      await tx.contentSkuTracking.create({ data: { openStockId: item.id, ...changes, version: 1 } });
    }
    await logWorkRequestActivity({
      workRequestId: item.workRequestItem!.workRequestId, actorEmail,
      action: changes.precheckJson ? "content.sku-prechecked" : validation ? "content.validation-run" : changes.checkoffsJson ? "content.step-updated" : "content.tracking-updated", entityType: "open-stock-sku", entityId: item.id,
      title: changes.precheckJson ? "SKU API precheck completed" : validation ? "Content validation completed" : changes.checkoffsJson ? "SKU build checkoff updated" : "Content tracking updated",
      description: changes.precheckJson ? `SKU ${item.sku}: ${readPrecheck(changes.precheckJson)?.status}. Web, price and points setup checked; Kit Details require manual review.` : validation ? `SKU ${item.sku}: ${validation.errorCount} errors, ${validation.warningCount} warnings. Content checks only.` : `Updated authoring progress for SKU ${item.sku}.`,
      metadata: { before: item.contentTracking, after: changes },
    }, tx);
  });
  const updated = await prisma.openStock.findUniqueOrThrow({ where: { id: item.id }, include: skuInclude });
  return serializeSku(updated);
}
