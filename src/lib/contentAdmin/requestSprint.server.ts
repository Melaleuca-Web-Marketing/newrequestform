import prisma from "../../../lib/prisma";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import { formatSprintMonth, resolveSprintMonth } from "./sprints";

export class RequestSprintConflict extends Error {}

export async function saveRequestSprint(id: number, sprintMonth: string | null, expectedUpdatedAt: string, actorEmail: string) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.workRequest.findUnique({ where: { id } });
    if (!existing || existing.requestStatus === "REMOVED") return null;
    const saved = await tx.workRequest.updateMany({ where: { id, updatedAt: new Date(expectedUpdatedAt) }, data: { sprintMonth } });
    if (!saved.count) throw new RequestSprintConflict();
    await logWorkRequestActivity({
      workRequestId: id, actorEmail, action: "content.request-sprint-updated", entityType: "request-details", entityId: id,
      title: "Request sprint updated",
      description: `${formatSprintMonth(resolveSprintMonth(existing.dueDate, sprintMonth))}${sprintMonth ? " (request override)" : " (automatic, month before go-live)"}. Inherited SKUs follow this assignment; individual overrides are retained.`,
      metadata: { before: existing.sprintMonth, after: sprintMonth },
    }, tx);
    const request = await tx.workRequest.findUniqueOrThrow({ where: { id } });
    return { id, sprintMonth: request.sprintMonth, dueDate: request.dueDate?.toISOString() ?? null, updatedAt: request.updatedAt.toISOString() };
  });
}
