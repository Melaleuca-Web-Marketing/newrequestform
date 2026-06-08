import type { Prisma } from "@prisma/client";
import prisma from "../../lib/prisma";

type ActivityClient = Prisma.TransactionClient | typeof prisma;

export type WorkRequestActivityInput = {
  workRequestId: number;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  title: string;
  description?: string | null;
  actorName?: string | null;
  actorEmail?: string | null;
  metadata?: Record<string, unknown> | null;
};

export function serializeActivityMetadata(metadata?: Record<string, unknown> | null) {
  if (!metadata) return null;
  return JSON.stringify(metadata);
}

export async function logWorkRequestActivity(
  input: WorkRequestActivityInput,
  client: ActivityClient = prisma
) {
  return client.workRequestActivity.create({
    data: {
      workRequestId: input.workRequestId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId == null ? null : String(input.entityId),
      title: input.title,
      description: input.description ?? null,
      actorName: input.actorName ?? null,
      actorEmail: input.actorEmail ?? null,
      metadataJson: serializeActivityMetadata(input.metadata),
    },
  });
}

export async function getWorkRequestActivities(workRequestId: number) {
  return prisma.workRequestActivity.findMany({
    where: { workRequestId },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
}
