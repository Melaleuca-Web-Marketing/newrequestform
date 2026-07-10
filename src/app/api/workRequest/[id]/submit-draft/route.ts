import prisma from "../../../../../../lib/prisma";
import { NextResponse } from "next/server";
import {
  getSubmissionReadiness,
  loadWorkRequestForSubmission,
} from "@/lib/workRequestSubmission";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import { canAccessWorkRequestId } from "@/lib/workRequestAccess.server";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const workRequestId = Number(id);

  if (!Number.isInteger(workRequestId) || workRequestId <= 0) {
    return NextResponse.json({ error: "Invalid work request id" }, { status: 400 });
  }

  if (!(await canAccessWorkRequestId(workRequestId))) {
    return NextResponse.json({ error: "Work request not found" }, { status: 404 });
  }

  const workRequest = await loadWorkRequestForSubmission(workRequestId);

  if (!workRequest) {
    return NextResponse.json({ error: "Work request not found" }, { status: 404 });
  }

  if (
    workRequest.submissionStatus === "SUBMITTED" ||
    workRequest.submissionStatus === "PENDING_AUTOMATION"
  ) {
    return NextResponse.json(
      {
        error: "Work request has already been handed off for ADO submission.",
        status: workRequest.submissionStatus,
      },
      { status: 409 }
    );
  }

  const readiness = getSubmissionReadiness(workRequest);

  if (!readiness.isReady) {
    await prisma.workRequest.update({
      where: { id: workRequestId },
      data: {
        submissionStatus: "DRAFT",
        draftSubmittedAt: null,
        submissionError: readiness.errors.join(" "),
      },
    });

    await logWorkRequestActivity({
      workRequestId,
      action: "request.draft-submit-blocked",
      entityType: "work-request",
      entityId: workRequestId,
      title: "Draft submit blocked",
      description: "Request is missing required information.",
      metadata: {
        errors: readiness.errors,
      },
    });

    return NextResponse.json(
      {
        error: "Work request is not ready to submit as a draft.",
        readiness,
        status: "DRAFT",
      },
      { status: 422 }
    );
  }

  const draftSubmittedAt = new Date();
  const updatedRequest = await prisma.workRequest.update({
    where: { id: workRequestId },
    data: {
      submissionStatus: "DRAFT_SUBMITTED",
      draftSubmittedAt,
      submissionError: null,
    },
    select: {
      id: true,
      submissionStatus: true,
      draftSubmittedAt: true,
      submissionError: true,
    },
  });

  await logWorkRequestActivity({
    workRequestId,
    action: "request.draft-submitted",
    entityType: "work-request",
    entityId: workRequestId,
    title: "Draft submitted for review",
    description: "Request was handed off internally without submitting to ADO.",
    metadata: {
      workItemCount: readiness.itemCounts.total,
      draftSubmittedAt: draftSubmittedAt.toISOString(),
    },
  });

  return NextResponse.json(
    {
      message: "Draft submitted for review.",
      readiness,
      status: "DRAFT_SUBMITTED",
      workRequest: {
        ...updatedRequest,
        draftSubmittedAt: updatedRequest.draftSubmittedAt?.toISOString() ?? null,
      },
    },
    { status: 200 }
  );
}
