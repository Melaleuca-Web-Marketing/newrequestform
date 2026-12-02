import { NextResponse } from "next/server";
import type { Culture, Market, OffSaleMessage, PromotionKind, Stamp } from "@prisma/client";
import prisma from "../../../../../../../../lib/prisma";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import { createWorkItemRevision } from "@/lib/workItemRevisions";
import { buildPromoWorkbookSnapshot } from "@/lib/promoWorkbookFiles";
import { buildGeneralWebRequestSnapshot } from "@/lib/generalWebRequestFiles";
import { buildPdpRequestSnapshot } from "@/lib/pdpRequestFiles";
import { buildSmsNotificationSnapshot } from "@/lib/smsNotificationFiles";
import { buildWhatsappRequestSnapshot } from "@/lib/whatsappRequestFiles";

type SnapshotRecord = Record<string, unknown>;

const MARKETS = new Set(["US", "CA", "MX", "GB", "IE", "NL", "DE", "PL", "LT"]);
const PROMOTION_KINDS = new Set(["INCREMENTAL_PROMO", "COUPON_PROMO"]);
const STAMPS = new Set([
  "NONE",
  "NEW",
  "LIMITED_TIME",
  "SAVINGS_PACK",
  "WHILE_SUPPLIES_LAST",
  "SPECIAL_OFFER",
  "BLACK_WEEK",
  "LIMITED_SHELF_LIFE",
]);
const OFF_SALE_MESSAGES = new Set([
  "NOT_AVAILABLE",
  "LIMITED_TIME",
  "SOLD_OUT",
  "TEMPORARILY_UNAVAILABLE",
]);

function parseSnapshot(value: string): SnapshotRecord {
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? (parsed as SnapshotRecord) : {};
  } catch {
    return {};
  }
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function nullableText(value: unknown) {
  const cleaned = text(value);
  return cleaned ? cleaned : null;
}

function list(value: unknown) {
  return Array.isArray(value) ? value.filter((entry) => entry && typeof entry === "object") as SnapshotRecord[] : [];
}

function listEntries(value: unknown) {
  return Array.isArray(value) ? value : [];
}

function dateOrNull(value: unknown) {
  if (typeof value !== "string" || !value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string; revisionId: string }> }
) {
  try {
    const { id, revisionId } = await params;
    const workRequestId = Number(id);
    const targetRevisionId = Number(revisionId);

    if (!Number.isInteger(workRequestId) || workRequestId <= 0 || !Number.isInteger(targetRevisionId)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    const reverted = await prisma.$transaction(async (tx) => {
      const revision = await tx.workItemRevision.findFirst({
        where: { id: targetRevisionId, workRequestId },
      });

      if (!revision) return null;

      const snapshot = parseSnapshot(revision.snapshotJson);
      const entityId = Number(revision.entityId);
      if (!Number.isInteger(entityId)) return null;

      switch (revision.entityType) {
        case "open-stock-sku": {
          const existing = await tx.openStock.findFirst({
            where: { id: entityId, workRequestItem: { workRequestId } },
          });
          if (!existing) return null;

          const stamp = text(snapshot.stamp);
          const offSaleMessage = text(snapshot.offSaleMessage);
          const next = await tx.openStock.update({
            where: { id: entityId },
            data: {
              sku: text(snapshot.sku) || existing.sku,
              stamp: STAMPS.has(stamp) && stamp !== "NONE" ? (stamp as Stamp) : null,
              offSaleMessage: OFF_SALE_MESSAGES.has(offSaleMessage)
                ? (offSaleMessage as OffSaleMessage)
                : null,
              isPdpRequested: snapshot.isPdpRequested === true,
              pdpWorkRequest: nullableText(snapshot.pdpWorkRequest),
              notes: nullableText(snapshot.notes),
              categorySuggestions: nullableText(snapshot.categorySuggestions),
              dietaryNeedFacets: nullableText(snapshot.dietaryNeedFacets),
              recommendedProducts: {
                deleteMany: {},
                create: list(snapshot.recommendedProducts)
                  .map((entry) => text(entry.recommendedSku))
                  .filter(Boolean)
                  .map((recommendedSku) => ({ recommendedSku })),
              },
              accessories: {
                deleteMany: {},
                create: list(snapshot.accessories)
                  .map((entry) => text(entry.accessorySku))
                  .filter(Boolean)
                  .map((accessorySku) => ({ accessorySku })),
              },
              content: {
                deleteMany: {},
                create: list(snapshot.content)
                  .filter((entry) => text(entry.culture))
                  .map((entry) => ({
                    culture: text(entry.culture) as Culture,
                    productName: text(entry.productName),
                    shortDescription: nullableText(entry.shortDescription),
                    longDescription: nullableText(entry.longDescription),
                    savingsAmount: Number(entry.savingsAmount ?? 0),
                    onSaleDate: dateOrNull(entry.onSaleDate),
                    offSaleDate: dateOrNull(entry.offSaleDate),
                    unitOfMeasureTitle: nullableText(entry.unitOfMeasureTitle),
                    unitOfMeasureValue: nullableText(entry.unitOfMeasureValue),
                  })),
              },
            },
            include: {
              content: true,
              accessories: true,
              recommendedProducts: true,
            },
          });

          const nextRevision = await createWorkItemRevision(
            {
              workRequestId,
              entityType: revision.entityType,
              entityId,
              snapshot: next,
              changeReason: `Reverted to Version ${revision.version}`,
            },
            tx
          );

          await logWorkRequestActivity(
            {
              workRequestId,
              action: "work-item.reverted",
              entityType: revision.entityType,
              entityId,
              title: "SKU Request reverted",
              description: `${next.sku} restored from version ${revision.version}`,
              metadata: {
                sku: next.sku,
                version: nextRevision.version,
                revertedFromVersion: revision.version,
              },
            },
            tx
          );

          return { revision: nextRevision };
        }
        case "coupon-promo": {
          const existing = await tx.coupon.findFirst({
            where: { id: entityId, workRequestId },
          });
          if (!existing) return null;

          const next = await tx.coupon.update({
            where: { id: entityId },
            data: {
              couponCode: text(snapshot.couponCode) || existing.couponCode,
              cultures: {
                deleteMany: {},
                create: list(snapshot.cultures)
                  .filter((entry) => text(entry.cultureCode))
                  .map((entry) => ({
                    cultureCode: text(entry.cultureCode),
                    name: text(entry.name),
                    shortDescription: nullableText(entry.shortDescription),
                  })),
              },
              markets: {
                deleteMany: {},
                create: list(snapshot.markets)
                  .filter((entry) => MARKETS.has(text(entry.market)))
                  .map((entry) => ({
                    market: text(entry.market) as Market,
                    savings: nullableText(entry.savings),
                    currency: nullableText(entry.currency),
                  })),
              },
            },
            include: { cultures: true, markets: true },
          });

          const nextRevision = await createWorkItemRevision(
            {
              workRequestId,
              entityType: revision.entityType,
              entityId,
              snapshot: next,
              changeReason: `Reverted to Version ${revision.version}`,
            },
            tx
          );

          await logWorkRequestActivity(
            {
              workRequestId,
              action: "work-item.reverted",
              entityType: revision.entityType,
              entityId,
              title: "Coupon / Promo reverted",
              description: `${next.couponCode} restored from version ${revision.version}`,
              metadata: {
                couponCode: next.couponCode,
                version: nextRevision.version,
                revertedFromVersion: revision.version,
              },
            },
            tx
          );

          return { revision: nextRevision };
        }
        case "upload-promo": {
          const existing = await tx.promotionUpload.findFirst({
            where: { id: entityId, workRequestId },
          });
          if (!existing) return null;

          const kind = text(snapshot.kind);
          const uploadedAt = dateOrNull(snapshot.uploadedAt) ?? existing.uploadedAt;
          const next = await tx.promotionUpload.update({
            where: { id: entityId },
            data: {
              fileName: text(snapshot.fileName) || existing.fileName,
              kind: PROMOTION_KINDS.has(kind) ? (kind as PromotionKind) : existing.kind,
              mimeType: text(snapshot.mimeType) || existing.mimeType,
              sizeBytes: Number(snapshot.sizeBytes ?? existing.sizeBytes),
              storagePath: text(snapshot.storagePath) || existing.storagePath,
              uploadedAt,
            },
          });

          const nextRevision = await createWorkItemRevision(
            {
              workRequestId,
              entityType: revision.entityType,
              entityId,
              snapshot: buildPromoWorkbookSnapshot(next),
              changeReason: `Reverted to Version ${revision.version}`,
            },
            tx
          );

          await logWorkRequestActivity(
            {
              workRequestId,
              action: "work-item.reverted",
              entityType: revision.entityType,
              entityId,
              title: "Incremental promo upload reverted",
              description: `${next.fileName} restored from version ${revision.version}`,
              metadata: {
                fileName: next.fileName,
                version: nextRevision.version,
                revertedFromVersion: revision.version,
              },
            },
            tx
          );

          return { revision: nextRevision };
        }
        case "coupon-promo-workbook": {
          const existing = await tx.promotionUpload.findFirst({
            where: { id: entityId, workRequestId },
          });
          if (!existing) return null;

          const kind = text(snapshot.kind);
          const uploadedAt = dateOrNull(snapshot.uploadedAt) ?? existing.uploadedAt;
          const next = await tx.promotionUpload.update({
            where: { id: entityId },
            data: {
              fileName: text(snapshot.fileName) || existing.fileName,
              kind: PROMOTION_KINDS.has(kind) ? (kind as PromotionKind) : existing.kind,
              mimeType: text(snapshot.mimeType) || existing.mimeType,
              sizeBytes: Number(snapshot.sizeBytes ?? existing.sizeBytes),
              storagePath: text(snapshot.storagePath) || existing.storagePath,
              uploadedAt,
            },
          });

          const nextRevision = await createWorkItemRevision(
            {
              workRequestId,
              entityType: revision.entityType,
              entityId,
              snapshot: buildPromoWorkbookSnapshot(next),
              changeReason: `Reverted to Version ${revision.version}`,
            },
            tx
          );

          await logWorkRequestActivity(
            {
              workRequestId,
              action: "work-item.reverted",
              entityType: revision.entityType,
              entityId,
              title: "Coupon / Promo workbook reverted",
              description: `${next.fileName} restored from version ${revision.version}`,
              metadata: {
                fileName: next.fileName,
                version: nextRevision.version,
                revertedFromVersion: revision.version,
              },
            },
            tx
          );

          return { revision: nextRevision };
        }
        case "email-campaign": {
          const existing = await tx.emailRequest.findFirst({
            where: { id: entityId, workRequestId },
          });
          if (!existing) return null;

          const next = await tx.emailRequest.update({
            where: { id: entityId },
            data: {
              emailName: text(snapshot.emailName) || existing.emailName,
              subject: text(snapshot.subject) || existing.subject,
              sendDate: dateOrNull(snapshot.sendDate),
              requestorName: nullableText(snapshot.requestorName),
              preheader: nullableText(snapshot.preheader),
              bodyCopy: nullableText(snapshot.bodyCopy),
              deptBilled: nullableText(snapshot.deptBilled),
              sendList: nullableText(snapshot.sendList),
              sendFrom: nullableText(snapshot.sendFrom),
              markets: {
                deleteMany: {},
                create: listEntries(snapshot.markets)
                  .map((entry) => text((entry as SnapshotRecord).market) || text(entry))
                  .filter((market) => MARKETS.has(market))
                  .map((market) => ({ market: market as Market })),
              },
              cultures: {
                deleteMany: {},
                create: listEntries(snapshot.cultures)
                  .map((entry) => text((entry as SnapshotRecord).cultureCode) || text(entry))
                  .filter(Boolean)
                  .map((cultureCode) => ({ cultureCode })),
              },
              assets: {
                deleteMany: {},
                create: list(snapshot.assets).map((entry, orderIndex) => ({
                  orderIndex: Number(entry.orderIndex ?? orderIndex),
                  imagePath: nullableText(entry.imagePath),
                  linkTo: nullableText(entry.linkTo),
                })),
              },
              sendListAttachments: {
                deleteMany: {},
                create: list(snapshot.sendListAttachments)
                  .filter((entry) => text(entry.fileName) && text(entry.storagePath))
                  .map((entry) => ({
                    fileName: text(entry.fileName),
                    mimeType: text(entry.mimeType) || "application/octet-stream",
                    sizeBytes: Number(entry.sizeBytes ?? 0),
                    storagePath: text(entry.storagePath),
                    uploadedAt: dateOrNull(entry.uploadedAt) ?? new Date(),
                  })),
              },
            },
            include: {
              markets: true,
              cultures: true,
              assets: { orderBy: { orderIndex: "asc" } },
              sendListAttachments: { orderBy: { uploadedAt: "desc" } },
            },
          });

          const nextRevision = await createWorkItemRevision(
            {
              workRequestId,
              entityType: revision.entityType,
              entityId,
              snapshot: next,
              changeReason: `Reverted to Version ${revision.version}`,
            },
            tx
          );

          await logWorkRequestActivity(
            {
              workRequestId,
              action: "work-item.reverted",
              entityType: revision.entityType,
              entityId,
              title: "Email request form reverted",
              description: `${next.emailName} restored from version ${revision.version}`,
              metadata: {
                subject: next.subject,
                version: nextRevision.version,
                revertedFromVersion: revision.version,
              },
            },
            tx
          );

          return { revision: nextRevision };
        }
        case "sms-notification": {
          const existing = await tx.smsNotification.findFirst({
            where: { id: entityId, workRequestId },
          });
          if (!existing) return null;

          const next = await tx.smsNotification.update({
            where: { id: entityId },
            data: {
              campaignName: text(snapshot.campaignName) || existing.campaignName,
              deliveryMethod: text(snapshot.deliveryMethod) || existing.deliveryMethod,
              sendDate: dateOrNull(snapshot.sendDate),
              requestorName: nullableText(snapshot.requestorName),
              sendList: nullableText(snapshot.sendList),
              smsNeeded: nullableText(snapshot.smsNeeded),
              title: nullableText(snapshot.title),
              subtitle: nullableText(snapshot.subtitle),
              bodyCopy: text(snapshot.bodyCopy) || existing.bodyCopy,
              ctaLink: nullableText(snapshot.ctaLink),
              pushTitle: nullableText(snapshot.pushTitle),
              pushSubtitle: nullableText(snapshot.pushSubtitle),
              pushBodyCopy: nullableText(snapshot.pushBodyCopy),
              pushCtaLink: nullableText(snapshot.pushCtaLink),
              markets: {
                deleteMany: {},
                create: listEntries(snapshot.markets)
                  .map((entry) => text((entry as SnapshotRecord).market) || text(entry))
                  .filter((market) => MARKETS.has(market))
                  .map((market) => ({ market: market as Market })),
              },
              cultures: {
                deleteMany: {},
                create: listEntries(snapshot.cultures)
                  .map((entry) => text((entry as SnapshotRecord).cultureCode) || text(entry))
                  .filter(Boolean)
                  .map((cultureCode) => ({ cultureCode })),
              },
              messageVariants: {
                deleteMany: {},
                create: listEntries(snapshot.messageVariants)
                  .map((entry) => ({
                    market: text((entry as SnapshotRecord).market),
                    title: nullableText((entry as SnapshotRecord).title),
                    subtitle: nullableText((entry as SnapshotRecord).subtitle),
                    bodyCopy: text((entry as SnapshotRecord).bodyCopy),
                    ctaLink: nullableText((entry as SnapshotRecord).ctaLink),
                    pushTitle: nullableText((entry as SnapshotRecord).pushTitle),
                    pushSubtitle: nullableText((entry as SnapshotRecord).pushSubtitle),
                    pushBodyCopy: nullableText((entry as SnapshotRecord).pushBodyCopy),
                    pushCtaLink: nullableText((entry as SnapshotRecord).pushCtaLink),
                  }))
                  .filter((entry) => MARKETS.has(entry.market) && (entry.bodyCopy || entry.pushBodyCopy))
                  .map((entry) => ({
                    market: entry.market as Market,
                    title: entry.title,
                    subtitle: entry.subtitle,
                    bodyCopy: entry.bodyCopy,
                    ctaLink: entry.ctaLink,
                    pushTitle: entry.pushTitle,
                    pushSubtitle: entry.pushSubtitle,
                    pushBodyCopy: entry.pushBodyCopy,
                    pushCtaLink: entry.pushCtaLink,
                  })),
              },
              sendListAttachments: {
                deleteMany: {},
                create: list(snapshot.sendListAttachments)
                  .filter((entry) => text(entry.fileName) && text(entry.storagePath))
                  .map((entry) => ({
                    fileName: text(entry.fileName),
                    mimeType: text(entry.mimeType) || "application/octet-stream",
                    sizeBytes: Number(entry.sizeBytes ?? 0),
                    storagePath: text(entry.storagePath),
                    uploadedAt: dateOrNull(entry.uploadedAt) ?? new Date(),
                  })),
              },
            },
            include: {
              markets: true,
              cultures: true,
              messageVariants: { orderBy: { market: "asc" } },
              sendListAttachments: { orderBy: { uploadedAt: "desc" } },
            },
          });

          const nextRevision = await createWorkItemRevision(
            {
              workRequestId,
              entityType: revision.entityType,
              entityId,
              snapshot: buildSmsNotificationSnapshot(next),
              changeReason: `Reverted to Version ${revision.version}`,
            },
            tx
          );

          await logWorkRequestActivity(
            {
              workRequestId,
              action: "work-item.reverted",
              entityType: revision.entityType,
              entityId,
              title: "SMS notification reverted",
              description: `${next.campaignName} restored from version ${revision.version}`,
              metadata: {
                version: nextRevision.version,
                revertedFromVersion: revision.version,
              },
            },
            tx
          );

          return { revision: nextRevision };
        }
        case "whatsapp-request": {
          const existing = await tx.whatsappRequest.findFirst({
            where: { id: entityId, workRequestId },
          });
          if (!existing) return null;

          const next = await tx.whatsappRequest.update({
            where: { id: entityId },
            data: {
              sendDate: dateOrNull(snapshot.sendDate),
              requestorName: nullableText(snapshot.requestorName),
              messageTitle: nullableText(snapshot.messageTitle),
              messageName: text(snapshot.messageName) || existing.messageName,
              country: nullableText(snapshot.country),
              language: nullableText(snapshot.language),
              departmentBilled: nullableText(snapshot.departmentBilled),
              sendList: nullableText(snapshot.sendList),
              attributes: nullableText(snapshot.attributes),
              bodyCopy: text(snapshot.bodyCopy) || existing.bodyCopy,
              autoReplyMessage: nullableText(snapshot.autoReplyMessage),
              imageHeadline: nullableText(snapshot.imageHeadline),
              imageInstructions: nullableText(snapshot.imageInstructions),
              imagePath: nullableText(snapshot.imagePath),
              cta: nullableText(snapshot.cta),
              linkTo: nullableText(snapshot.linkTo),
              acceptedKeywords: nullableText(snapshot.acceptedKeywords),
              internalNotes: nullableText(snapshot.internalNotes),
              markets: {
                deleteMany: {},
                create: listEntries(snapshot.markets)
                  .map((entry) => text((entry as SnapshotRecord).market) || text(entry))
                  .filter((market) => MARKETS.has(market))
                  .map((market) => ({ market: market as Market })),
              },
              cultures: {
                deleteMany: {},
                create: listEntries(snapshot.cultures)
                  .map((entry) => text((entry as SnapshotRecord).cultureCode) || text(entry))
                  .filter(Boolean)
                  .map((cultureCode) => ({ cultureCode })),
              },
              sendListAttachments: {
                deleteMany: {},
                create: list(snapshot.sendListAttachments)
                  .filter((entry) => text(entry.fileName) && text(entry.storagePath))
                  .map((entry) => ({
                    fileName: text(entry.fileName),
                    mimeType: text(entry.mimeType) || "application/octet-stream",
                    sizeBytes: Number(entry.sizeBytes ?? 0),
                    storagePath: text(entry.storagePath),
                    uploadedAt: dateOrNull(entry.uploadedAt) ?? new Date(),
                  })),
              },
            },
            include: {
              markets: true,
              cultures: true,
              sendListAttachments: { orderBy: { uploadedAt: "desc" } },
            },
          });

          const nextRevision = await createWorkItemRevision(
            {
              workRequestId,
              entityType: revision.entityType,
              entityId,
              snapshot: buildWhatsappRequestSnapshot(next),
              changeReason: `Reverted to Version ${revision.version}`,
            },
            tx
          );

          await logWorkRequestActivity(
            {
              workRequestId,
              action: "work-item.reverted",
              entityType: revision.entityType,
              entityId,
              title: "MX WhatsApp request reverted",
              description: `${next.messageName} restored from version ${revision.version}`,
              metadata: {
                version: nextRevision.version,
                revertedFromVersion: revision.version,
              },
            },
            tx
          );

          return { revision: nextRevision };
        }
        case "general-web-request": {
          const existing = await tx.generalWebRequest.findFirst({
            where: { id: entityId, workRequestId },
          });
          if (!existing) return null;

          const next = await tx.generalWebRequest.update({
            where: { id: entityId },
            data: {
              title: text(snapshot.title) || existing.title,
              detailsHtml: nullableText(snapshot.detailsHtml),
              imagePaths: nullableText(snapshot.imagePaths),
              attachments: {
                deleteMany: {},
                create: list(snapshot.attachments)
                  .filter((entry) => text(entry.fileName) && text(entry.storagePath))
                  .map((entry) => ({
                    fileName: text(entry.fileName),
                    mimeType: text(entry.mimeType) || "application/octet-stream",
                    sizeBytes: Number(entry.sizeBytes ?? 0),
                    storagePath: text(entry.storagePath),
                    uploadedAt: dateOrNull(entry.uploadedAt) ?? new Date(),
                  })),
              },
            },
            include: { attachments: { orderBy: { uploadedAt: "desc" } } },
          });

          const nextRevision = await createWorkItemRevision(
            {
              workRequestId,
              entityType: revision.entityType,
              entityId,
              snapshot: buildGeneralWebRequestSnapshot(next),
              changeReason: `Reverted to Version ${revision.version}`,
            },
            tx
          );

          await logWorkRequestActivity(
            {
              workRequestId,
              action: "work-item.reverted",
              entityType: revision.entityType,
              entityId,
              title: "General web request reverted",
              description: `${next.title} restored from version ${revision.version}`,
              metadata: {
                title: next.title,
                version: nextRevision.version,
                revertedFromVersion: revision.version,
              },
            },
            tx
          );

          return { revision: nextRevision };
        }
        case "pdp-request": {
          const existing = await tx.pdpRequest.findFirst({
            where: { id: entityId, workRequestId },
          });
          if (!existing) return null;

          const next = await tx.pdpRequest.update({
            where: { id: entityId },
            data: {
              title: text(snapshot.title) || existing.title,
              sku: nullableText(snapshot.sku),
              productName: nullableText(snapshot.productName),
              requestType: nullableText(snapshot.requestType),
              markets: JSON.stringify(listEntries(snapshot.markets).map(String).filter(Boolean)),
              cultures: JSON.stringify(listEntries(snapshot.cultures).map(String).filter(Boolean)),
              existingPdpUrl: nullableText(snapshot.existingPdpUrl),
              referenceUrl: nullableText(snapshot.referenceUrl),
              designLink: nullableText(snapshot.designLink),
              useSameAsUs: snapshot.useSameAsUs === true,
              pageSectionsHtml: nullableText(snapshot.pageSectionsHtml),
              notes: nullableText(snapshot.notes),
              attachments: {
                deleteMany: {},
                create: list(snapshot.attachments)
                  .filter((entry) => text(entry.fileName) && text(entry.storagePath))
                  .map((entry) => ({
                    fileName: text(entry.fileName),
                    mimeType: text(entry.mimeType) || "application/octet-stream",
                    sizeBytes: Number(entry.sizeBytes ?? 0),
                    storagePath: text(entry.storagePath),
                    uploadedAt: dateOrNull(entry.uploadedAt) ?? new Date(),
                  })),
              },
            },
            include: { attachments: { orderBy: { uploadedAt: "desc" } } },
          });

          const nextRevision = await createWorkItemRevision(
            {
              workRequestId,
              entityType: revision.entityType,
              entityId,
              snapshot: buildPdpRequestSnapshot(next),
              changeReason: `Reverted to Version ${revision.version}`,
            },
            tx
          );

          await logWorkRequestActivity(
            {
              workRequestId,
              action: "work-item.reverted",
              entityType: revision.entityType,
              entityId,
              title: "Detail page request reverted",
              description: `${next.title} restored from version ${revision.version}`,
              metadata: {
                title: next.title,
                version: nextRevision.version,
                revertedFromVersion: revision.version,
              },
            },
            tx
          );

          return { revision: nextRevision };
        }
        default:
          return null;
      }
    });

    if (!reverted) {
      return NextResponse.json({ error: "Revision or work item not found" }, { status: 404 });
    }

    return NextResponse.json({
      ok: true,
      revision: {
        id: reverted.revision.id,
        version: reverted.revision.version,
        createdAt: reverted.revision.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error("Revert work item revision error:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
