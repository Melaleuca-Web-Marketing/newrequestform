import { NextResponse } from "next/server";
import prisma from "../../../../../../lib/prisma";
import { getCurrentRequestAccess } from "@/lib/workRequestAccess.server";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import {
  isRequestLifecycleStatus,
  REQUEST_LIFECYCLE_LABELS,
} from "@/lib/statusLifecycle";

function cleanText(value: unknown) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed || null;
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
  const status = body?.status;

  if (!isRequestLifecycleStatus(status)) {
    return NextResponse.json({ error: "Invalid request status" }, { status: 400 });
  }

  const reason = cleanText(body?.reason);
  const actorName = cleanText(body?.actorName);
  const actorEmail = cleanText(body?.actorEmail);

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.workRequest.findUnique({
      where: { id: workRequestId },
      select: { requestStatus: true },
    });

    if (!existing) return null;

    const updated = await tx.workRequest.update({
      where: { id: workRequestId },
      data: {
        requestStatus: status,
        requestStatusReason: reason,
        requestStatusChangedAt: new Date(),
      },
      select: {
        requestStatus: true,
        requestStatusReason: true,
        requestStatusChangedAt: true,
      },
    });

    await logWorkRequestActivity(
      {
        workRequestId,
        action: "request.status-updated",
        entityType: "request-details",
        entityId: workRequestId,
        title: `Work request status changed to ${REQUEST_LIFECYCLE_LABELS[status]}`,
        description:
          reason ??
          `Status changed from ${REQUEST_LIFECYCLE_LABELS[existing.requestStatus]} to ${REQUEST_LIFECYCLE_LABELS[status]}.`,
        actorName,
        actorEmail,
        metadata: {
          from: existing.requestStatus,
          to: status,
          reason,
        },
      },
      tx
    );

    return updated;
  });

  if (!result) {
    return NextResponse.json({ error: "Work request not found" }, { status: 404 });
  }

  return NextResponse.json({
    ...result,
    requestStatusChangedAt: result.requestStatusChangedAt?.toISOString() ?? null,
  });
}
