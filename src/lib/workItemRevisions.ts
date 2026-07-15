import type { Prisma } from "@prisma/client";
import prisma from "../../lib/prisma";

type RevisionClient = Prisma.TransactionClient | typeof prisma;

export type WorkItemRevisionEntityType =
  | "request-details"
  | "open-stock-sku"
  | "coupon-promo"
  | "coupon-promo-workbook"
  | "upload-promo"
  | "email-campaign"
  | "sms-notification"
  | "whatsapp-request"
  | "general-web-request"
  | "pdp-request"
  | "grow-update";

export type CreateWorkItemRevisionInput = {
  workRequestId: number;
  entityType: WorkItemRevisionEntityType;
  entityId: number | string;
  snapshot: unknown;
  changeReason?: string | null;
  createdByName?: string | null;
  createdByEmail?: string | null;
};

export function normalizeRevisionReason(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export async function createWorkItemRevision(
  input: CreateWorkItemRevisionInput,
  client: RevisionClient = prisma
) {
  const entityId = String(input.entityId);
  const latest = await client.workItemRevision.findFirst({
    where: {
      entityType: input.entityType,
      entityId,
    },
    orderBy: { version: "desc" },
    select: { version: true },
  });

  return client.workItemRevision.create({
    data: {
      workRequestId: input.workRequestId,
      entityType: input.entityType,
      entityId,
      version: (latest?.version ?? 0) + 1,
      snapshotJson: JSON.stringify(input.snapshot),
      changeReason: input.changeReason ?? null,
      createdByName: input.createdByName ?? null,
      createdByEmail: input.createdByEmail ?? null,
    },
  });
}
