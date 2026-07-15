import prisma from "../../../../lib/prisma";
import { NextResponse } from "next/server";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import { createWorkItemRevision } from "@/lib/workItemRevisions";
import { sanitizeRichTextHtml } from "@/lib/richText";
import {
  normalizeAccessEmail,
  parseWorkRequestContacts,
  type WorkRequestContactInput,
  workRequestVisibilityWhere,
} from "@/lib/workRequestAccess";
import { getCurrentRequestAccess } from "@/lib/workRequestAccess.server";
import { DEFAULT_WORK_REQUEST_DEPARTMENT } from "@/lib/workRequestMetadata";

type CreateWorkRequestPayload = {
  mode?: "quick-draft";
  requestedWorkItemType?: string;
  data?: {
    title?: string;
    requesterName?: string;
    requesterEmail?: string;
    country?: string;
    department?: string;
    channel?: string;
    mandatoryDate?: string;
    notes?: string;
    adoRequest?: string;
    userStory?: string;
    customerContacts?: string | WorkRequestContactInput[];
  };
};

const QUICK_DRAFT_WORK_ITEM_TYPES = new Set([
  "open-stock-sku",
  "pdp-request",
  "coupon-promo",
  "upload-promo",
  "email",
  "sms",
  "whatsapp",
  "general-web",
  "grow",
]);

function parseOptionalDate(rawDate: unknown): Date | null {
  if (typeof rawDate !== "string" || rawDate.trim() === "") return null;

  const parsedDate = new Date(rawDate);
  return Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
}

function cleanOptionalString(value: unknown) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as CreateWorkRequestPayload;
    const data = body?.data;

    if (body?.mode === "quick-draft") {
      if (
        body.requestedWorkItemType &&
        !QUICK_DRAFT_WORK_ITEM_TYPES.has(body.requestedWorkItemType)
      ) {
        return NextResponse.json(
          { message: "Invalid quick add work item type" },
          { status: 400 }
        );
      }

      const requesterName = cleanOptionalString(data?.requesterName);
      const requesterEmail = cleanOptionalString(data?.requesterEmail);
      const requesterEmailNormalized = normalizeAccessEmail(requesterEmail);
      const department = cleanOptionalString(data?.department) ?? DEFAULT_WORK_REQUEST_DEPARTMENT;

      const createdRequest = await prisma.$transaction(async (tx) => {
        const created = await tx.workRequest.create({
          data: {
            requesterName,
            requesterEmail,
            requesterEmailNormalized,
            department,
            submissionStatus: "DRAFT",
          },
        });

        const revision = await createWorkItemRevision(
          {
            workRequestId: created.id,
            entityType: "request-details",
            entityId: created.id,
            snapshot: created,
            changeReason: "Quick draft created",
            createdByName: requesterName,
            createdByEmail: requesterEmail,
          },
          tx
        );

        await logWorkRequestActivity(
          {
            workRequestId: created.id,
            action: "request.quick-draft-created",
            entityType: "request-details",
            entityId: created.id,
            title: "Quick draft created",
            description: body.requestedWorkItemType
              ? `Draft request created for ${body.requestedWorkItemType}.`
              : "Draft request created for quick add.",
            actorName: requesterName,
            actorEmail: requesterEmail,
            metadata: {
              requestedWorkItemType: body.requestedWorkItemType ?? null,
              version: revision.version,
            },
          },
          tx
        );

        return { id: created.id };
      });

      return NextResponse.json(createdRequest, { status: 201 });
    }

    if (!data) {
      return NextResponse.json(
        { message: "Invalid work request payload" },
        { status: 400 }
      );
    }

    const title = cleanOptionalString(data.title);
    const requesterName = cleanOptionalString(data.requesterName);
    const requesterEmail = cleanOptionalString(data.requesterEmail);
    const requesterEmailNormalized = normalizeAccessEmail(requesterEmail);
    const customerContacts = parseWorkRequestContacts(data.customerContacts).filter(
      (contact) => contact.email !== requesterEmailNormalized
    );
    const country = cleanOptionalString(data.country);
    const department = cleanOptionalString(data.department) ?? DEFAULT_WORK_REQUEST_DEPARTMENT;
    const channel = cleanOptionalString(data.channel);
    const startDate = parseOptionalDate(data.mandatoryDate);
    const notesHtml = sanitizeRichTextHtml(data.notes);

    if (!title || !requesterName || !requesterEmail || !country || !channel || !startDate) {
      return NextResponse.json(
        { message: "Title, requester, email, country, go-live date, and channel are required" },
        { status: 400 }
      );
    }

    const createdRequest = await prisma.$transaction(async (tx) => {
      const created = await tx.workRequest.create({
        data: {
          title,
          requesterName,
          requesterEmail,
          requesterEmailNormalized,
          country,
          department,
          channel,
          dueDate: startDate,
          notes: notesHtml || null,
          adoRequest: data.adoRequest?.trim() ? data.adoRequest.trim() : null,
          userStory: data.userStory?.trim() ? data.userStory.trim() : null,
          contacts: {
            create: customerContacts,
          },
        },
        include: { contacts: true },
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
    const currentAccess = await getCurrentRequestAccess();
    const requests = await prisma.workRequest.findMany({
      where: workRequestVisibilityWhere(
        currentAccess.email,
        currentAccess.canViewAllRequests
      ),
      orderBy: { createdAt: "desc" },
      include: { contacts: true },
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
