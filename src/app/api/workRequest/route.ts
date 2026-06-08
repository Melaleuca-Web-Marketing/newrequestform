import prisma from "../../../../lib/prisma";
import { NextResponse } from "next/server";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import { createWorkItemRevision } from "@/lib/workItemRevisions";

type CreateWorkRequestPayload = {
  data?: {
    title?: string;
    requesterName?: string;
    requesterEmail?: string;
    mandatoryDate?: string;
    notes?: string;
    adoRequest?: string;
    userStory?: string;
  };
};

function parseOptionalDate(rawDate: unknown): Date | null {
  if (typeof rawDate !== "string" || rawDate.trim() === "") return null;

  const parsedDate = new Date(rawDate);
  return Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as CreateWorkRequestPayload;
    const data = body?.data;

    if (
      !data ||
      typeof data.requesterName !== "string" ||
      typeof data.requesterEmail !== "string"
    ) {
      return NextResponse.json(
        { message: "Invalid work request payload" },
        { status: 400 }
      );
    }

    const requesterName = data.requesterName.trim();
    const requesterEmail = data.requesterEmail.trim();

    const createdRequest = await prisma.$transaction(async (tx) => {
      const created = await tx.workRequest.create({
        data: {
          title: data.title?.trim() ? data.title.trim() : null,
          requesterName,
          requesterEmail,
          dueDate: parseOptionalDate(data.mandatoryDate),
          notes: data.notes?.trim() ? data.notes.trim() : null,
          adoRequest: data.adoRequest?.trim() ? data.adoRequest.trim() : null,
          userStory: data.userStory?.trim() ? data.userStory.trim() : null,
        },
      });

      const revision = await createWorkItemRevision(
        {
          workRequestId: created.id,
          entityType: "request-details",
          entityId: created.id,
          snapshot: created,
          changeReason: "Initial request details",
          createdByName: requesterName,
          createdByEmail: requesterEmail,
        },
        tx
      );

      await logWorkRequestActivity(
        {
          workRequestId: created.id,
          action: "request.created",
          entityType: "request-details",
          entityId: created.id,
          title: "Request details set",
          description: data.title?.trim() || "Initial request details were set.",
          actorName: requesterName,
          actorEmail: requesterEmail,
          metadata: { version: revision.version },
        },
        tx
      );

      return { id: created.id };
    });

    return NextResponse.json(createdRequest, { status: 201 });
  } catch (error) {
    console.error("Failed to create work request", error);
    return NextResponse.json(
      { message: "Failed to create work request" },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const requests = await prisma.workRequest.findMany({
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(requests, { status: 200 });
  } catch (error) {
    console.error("Failed to fetch work requests", error);
    return NextResponse.json(
      { message: "Failed to fetch work requests" },
      { status: 500 }
    );
  }
}
