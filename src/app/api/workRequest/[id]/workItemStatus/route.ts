import { NextResponse } from "next/server";
import prisma from "../../../../../../lib/prisma";
import { getCurrentRequestAccess } from "@/lib/workRequestAccess.server";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import {
  isWorkItemLifecycleStatus,
  WORK_ITEM_LIFECYCLE_LABELS,
} from "@/lib/statusLifecycle";

const ENTITY_LABELS: Record<string, string> = {
  "open-stock-sku": "SKU Request",
  "coupon-promo": "Coupon / Promo",
  "coupon-promo-workbook": "Coupon / Promo workbook",
  "upload-promo": "Incremental promo workbook",
  "email-campaign": "Email Request Form",
  "sms-notification": "SMS / Push Campaign",
  "whatsapp-request": "MX WhatsApp Request Form",
  "general-web-request": "General Web Request",
  "pdp-request": "Detail Page Request",
  "grow-update": "GROW Update",
};

function cleanText(value: unknown) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed || null;
}

async function itemBelongsToRequest({
  workRequestId,
  entityType,
  entityId,
}: {
  workRequestId: number;
  entityType: string;
  entityId: string;
}) {
  const id = Number(entityId);
  if (!Number.isFinite(id)) return false;

  switch (entityType) {
    case "open-stock-sku":
      return Boolean(
        await prisma.openStock.findFirst({
          where: { id, workRequestItem: { workRequestId } },
          select: { id: true },
        })
      );
    case "coupon-promo":
      return Boolean(
        await prisma.coupon.findFirst({
          where: { id, workRequestId },
          select: { id: true },
        })
      );
    case "coupon-promo-workbook":
    case "upload-promo":
      return Boolean(
        await prisma.promotionUpload.findFirst({
          where: { id, workRequestId },
          select: { id: true },
        })
      );
    case "email-campaign":
      return Boolean(
        await prisma.emailRequest.findFirst({
          where: { id, workRequestId },
          select: { id: true },
        })
      );
    case "sms-notification":
      return Boolean(
        await prisma.smsNotification.findFirst({
          where: { id, workRequestId },
          select: { id: true },
        })
      );
    case "whatsapp-request":
      return Boolean(
        await prisma.whatsappRequest.findFirst({
          where: { id, workRequestId },
          select: { id: true },
        })
      );
    case "general-web-request":
      return Boolean(
        await prisma.generalWebRequest.findFirst({
          where: { id, workRequestId },
          select: { id: true },
        })
      );
    case "pdp-request":
      return Boolean(
        await prisma.pdpRequest.findFirst({
          where: { id, workRequestId },
          select: { id: true },
        })
      );
    case "grow-update":
      return Boolean(
        await prisma.growUpdate.findFirst({
          where: { id, workRequestId },
          select: { id: true },
        })
      );
    default:
      return false;
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const workRequestId = Number(id);

  if (!Number.isFinite(workRequestId)) {
    return NextResponse.json({ error: "Invalid request id" }, { status: 400 });
  }

  const access = await getCurrentRequestAccess();
  if (!access.canViewAllRequests) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const entityType = cleanText(body?.entityType);
  const entityId = cleanText(body?.entityId);
  const status = body?.status;

  if (!entityType || !entityId || !ENTITY_LABELS[entityType]) {
    return NextResponse.json({ error: "Invalid work item" }, { status: 400 });
  }

  if (!isWorkItemLifecycleStatus(status)) {
    return NextResponse.json({ error: "Invalid work item status" }, { status: 400 });
  }

  const belongs = await itemBelongsToRequest({ workRequestId, entityType, entityId });
  if (!belongs) {
    return NextResponse.json({ error: "Work item not found" }, { status: 404 });
  }

  const reason = cleanText(body?.reason);
  const actorName = cleanText(body?.actorName);
  const actorEmail = cleanText(body?.actorEmail);

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.workItemStatus.findUnique({
      where: { entityType_entityId: { entityType, entityId } },
      select: { status: true },
    });

    const updated = await tx.workItemStatus.upsert({
      where: { entityType_entityId: { entityType, entityId } },
      update: {
        status,
        statusReason: reason,
        statusChangedAt: new Date(),
      },
      create: {
        workRequestId,
        entityType,
        entityId,
        status,
        statusReason: reason,
        statusChangedAt: new Date(),
      },
    });

    await logWorkRequestActivity(
      {
        workRequestId,
        action: "work-item.status-updated",
        entityType,
        entityId,
        title: `${ENTITY_LABELS[entityType]} status changed to ${WORK_ITEM_LIFECYCLE_LABELS[status]}`,
        description:
          reason ??
          `Status changed${existing ? ` from ${WORK_ITEM_LIFECYCLE_LABELS[existing.status]}` : ""} to ${WORK_ITEM_LIFECYCLE_LABELS[status]}.`,
        actorName,
        actorEmail,
        metadata: {
          from: existing?.status ?? null,
          to: status,
          reason,
        },
      },
      tx
    );

    return updated;
  });

  return NextResponse.json({
    ...result,
    createdAt: result.createdAt.toISOString(),
    updatedAt: result.updatedAt.toISOString(),
    statusChangedAt: result.statusChangedAt?.toISOString() ?? null,
  });
}
