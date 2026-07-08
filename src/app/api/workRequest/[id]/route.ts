import prisma from "../../../../../lib/prisma";
import { NextResponse } from "next/server";
import { createWorkItemRevision, normalizeRevisionReason } from "@/lib/workItemRevisions";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import { sanitizeRichTextHtml } from "@/lib/richText";
import { DEFAULT_WORK_REQUEST_DEPARTMENT } from "@/lib/workRequestMetadata";

type UpdateWorkRequestPayload = {
  title?: string | null;
  requesterName?: string | null;
  requesterEmail?: string | null;
  country?: string | null;
  department?: string | null;
  channel?: string | null;
  dueDate?: string | null;
  notes?: string | null;
  changeReason?: string | null;
};

function cleanNullableString(value: unknown) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function parseNullableDate(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = new Date(`${value.slice(0, 10)}T12:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function serializeWorkRequest(workRequest: {
  id: number;
  createdAt: Date;
  updatedAt: Date;
  dueDate: Date | null;
  draftSubmittedAt: Date | null;
  submittedAt: Date | null;
  [key: string]: unknown;
}) {
  return {
    ...workRequest,
    createdAt: workRequest.createdAt.toISOString(),
    updatedAt: workRequest.updatedAt.toISOString(),
    dueDate: workRequest.dueDate?.toISOString() ?? null,
    draftSubmittedAt: workRequest.draftSubmittedAt?.toISOString() ?? null,
    submittedAt: workRequest.submittedAt?.toISOString() ?? null,
  };
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const parsedId = Number(id);

    if (!Number.isInteger(parsedId) || parsedId <= 0) {
      return NextResponse.json(
        { message: "Invalid work request id" },
        { status: 400 }
      );
    }

    const workRequest = await prisma.workRequest.findUnique({
      where: { id: parsedId },
    });

    if (!workRequest) {
      return NextResponse.json({ message: "Not Found" }, { status: 404 });
    }

    return NextResponse.json(workRequest, { status: 200 });
  } catch (error) {
    console.error("Failed to fetch work request", error);
    return NextResponse.json(
      { message: "Failed to fetch work request" },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const parsedId = Number(id);

    if (!Number.isInteger(parsedId) || parsedId <= 0) {
      return NextResponse.json(
        { message: "Invalid work request id" },
        { status: 400 }
      );
    }

    const body = (await request.json()) as UpdateWorkRequestPayload;
    const requesterName = cleanNullableString(body.requesterName);
    const requesterEmail = cleanNullableString(body.requesterEmail);
    const country = cleanNullableString(body.country);
    const department = cleanNullableString(body.department) ?? DEFAULT_WORK_REQUEST_DEPARTMENT;
    const channel = cleanNullableString(body.channel);
    const notesHtml = sanitizeRichTextHtml(body.notes);

    if (!requesterName || !requesterEmail) {
      return NextResponse.json(
        { message: "Requester name and email are required" },
        { status: 400 }
      );
    }

    const changeReason = normalizeRevisionReason(body.changeReason);

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.workRequest.findUnique({
        where: { id: parsedId },
      });

      if (!existing) return null;

      const next = await tx.workRequest.update({
        where: { id: parsedId },
        data: {
          title: cleanNullableString(body.title),
          requesterName,
          requesterEmail,
          country,
          department,
          channel,
          dueDate: parseNullableDate(body.dueDate),
          notes: notesHtml || null,
        },
      });

      const revision = await createWorkItemRevision(
        {
          workRequestId: parsedId,
          entityType: "request-details",
          entityId: parsedId,
          snapshot: next,
          changeReason,
          createdByName: requesterName,
          createdByEmail: requesterEmail,
        },
        tx
      );

      await logWorkRequestActivity(
        {
          workRequestId: parsedId,
          action: "request.details-updated",
          entityType: "request-details",
          entityId: parsedId,
          title: "Request details updated",
          description: `Request details saved as version ${revision.version}`,
          actorName: requesterName,
          actorEmail: requesterEmail,
          metadata: {
            version: revision.version,
            changeReason,
          },
        },
        tx
      );

      return next;
    });

    if (!updated) {
      return NextResponse.json({ message: "Not Found" }, { status: 404 });
    }

    return NextResponse.json(serializeWorkRequest(updated), { status: 200 });
  } catch (error) {
    console.error("Failed to update work request", error);
    return NextResponse.json(
      { message: "Failed to update work request" },
      { status: 500 }
    );
  }
}
