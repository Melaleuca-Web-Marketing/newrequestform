import prisma from "../../../../../../lib/prisma";
import { NextResponse } from "next/server";
import {
  buildFailedSubmissionUpdate,
  buildSubmissionPayload,
  getRequestSourceUrl,
  getSubmissionReadiness,
  loadWorkRequestForSubmission,
  parsePowerAutomateResponse,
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

  if (workRequest.submissionStatus === "SUBMITTED") {
    return NextResponse.json(
      {
        error: "Work request has already been submitted.",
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
        submissionError: readiness.errors.join(" "),
      },
    });

    await logWorkRequestActivity({
      workRequestId,
      action: "request.submit-blocked",
      entityType: "work-request",
      entityId: workRequestId,
      title: "Submit blocked",
      description: "Request is missing required information.",
      metadata: {
        errors: readiness.errors,
      },
    });

    return NextResponse.json(
      {
        error: "Work request is not ready to submit.",
        readiness,
        status: "DRAFT",
      },
      { status: 422 }
    );
  }

  const flowUrl = process.env.POWER_AUTOMATE_WORK_REQUEST_URL;
  const sourceUrl = getRequestSourceUrl(request, workRequestId);
  const payload = buildSubmissionPayload(workRequest, sourceUrl);

  await prisma.workRequest.update({
    where: { id: workRequestId },
    data: {
      submissionStatus: "SUBMITTING",
      submissionError: null,
    },
  });

  if (!flowUrl) {
    const placeholderMessage =
      "Power Automate Flow is not configured yet. This request is recorded locally and can be submitted to Azure DevOps after POWER_AUTOMATE_WORK_REQUEST_URL is set.";

    const updatedRequest = await prisma.workRequest.update({
      where: { id: workRequestId },
      data: {
        submissionStatus: "PENDING_AUTOMATION",
        submittedAt: new Date(),
        submissionError: placeholderMessage,
        powerAutomateRunId: "PENDING_FLOW_SETUP",
      },
      select: {
        id: true,
        submissionStatus: true,
        submittedAt: true,
        submissionError: true,
        powerAutomateRunId: true,
        adoWorkRequestId: true,
        adoWorkRequestUrl: true,
      },
    });

    await logWorkRequestActivity({
      workRequestId,
      action: "request.pending-automation",
      entityType: "work-request",
      entityId: workRequestId,
      title: "Submission saved pending automation",
      description: placeholderMessage,
      metadata: {
        workItemCount: payload.workItems.length,
        powerAutomateRunId: "PENDING_FLOW_SETUP",
      },
    });

    return NextResponse.json(
      {
        message: placeholderMessage,
        readiness,
        payloadPreview: payload,
        status: "PENDING_AUTOMATION",
        workRequest: updatedRequest,
      },
      { status: 202 }
    );
  }

  try {
    const flowResponse = await fetch(flowUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const responseText = await flowResponse.text();
    let responseJson: unknown = null;
    if (responseText.trim()) {
      try {
        responseJson = JSON.parse(responseText);
      } catch {
        responseJson = { rawResponse: responseText };
      }
    }

    if (!flowResponse.ok) {
      const error = `Power Automate returned ${flowResponse.status}: ${responseText || flowResponse.statusText}`;
      await prisma.workRequest.update({
        where: { id: workRequestId },
        data: buildFailedSubmissionUpdate(error),
      });

      await logWorkRequestActivity({
        workRequestId,
        action: "request.submit-failed",
        entityType: "work-request",
        entityId: workRequestId,
        title: "Submission failed",
        description: error,
        metadata: {
          httpStatus: flowResponse.status,
        },
      });

      return NextResponse.json(
        {
          error,
          status: "SUBMISSION_FAILED",
        },
        { status: 502 }
      );
    }

    const parsedResponse = parsePowerAutomateResponse(responseJson);
    const updatedRequest = await prisma.workRequest.update({
      where: { id: workRequestId },
      data: {
        submissionStatus: "SUBMITTED",
        submittedAt: new Date(),
        submissionError: null,
        powerAutomateRunId: parsedResponse.powerAutomateRunId,
        adoWorkRequestId: parsedResponse.adoWorkRequestId,
        adoWorkRequestUrl: parsedResponse.adoWorkRequestUrl,
        adoState: parsedResponse.adoState,
        adoStateReason: parsedResponse.adoStateReason,
        adoStateUpdatedAt: parsedResponse.adoState ? new Date() : null,
        adoRequest: parsedResponse.adoWorkRequestId,
        userStory: parsedResponse.userStory,
      },
      select: {
        id: true,
        submissionStatus: true,
        submittedAt: true,
        powerAutomateRunId: true,
        adoWorkRequestId: true,
        adoWorkRequestUrl: true,
        userStory: true,
        adoState: true,
        adoStateReason: true,
        adoStateUpdatedAt: true,
      },
    });

    await logWorkRequestActivity({
      workRequestId,
      action: "request.submitted",
      entityType: "work-request",
      entityId: workRequestId,
      title: "Submitted to Azure DevOps",
      description: parsedResponse.adoWorkRequestId
        ? `ADO Work Request #${parsedResponse.adoWorkRequestId}`
        : "Power Automate accepted the request.",
      metadata: {
        adoWorkRequestId: parsedResponse.adoWorkRequestId,
        adoWorkRequestUrl: parsedResponse.adoWorkRequestUrl,
        adoState: parsedResponse.adoState,
        adoStateReason: parsedResponse.adoStateReason,
        userStory: parsedResponse.userStory,
        powerAutomateRunId: parsedResponse.powerAutomateRunId,
      },
    });

    return NextResponse.json(
      {
        status: "SUBMITTED",
        workRequest: updatedRequest,
      },
      { status: 200 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to submit to Power Automate.";

    await prisma.workRequest.update({
      where: { id: workRequestId },
      data: buildFailedSubmissionUpdate(message),
    });

    await logWorkRequestActivity({
      workRequestId,
      action: "request.submit-failed",
      entityType: "work-request",
      entityId: workRequestId,
      title: "Submission failed",
      description: message,
    });

    return NextResponse.json(
      {
        error: message,
        status: "SUBMISSION_FAILED",
      },
      { status: 500 }
    );
  }
}
