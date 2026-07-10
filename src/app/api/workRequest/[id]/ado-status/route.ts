import prisma from "../../../../../../lib/prisma";
import { NextResponse } from "next/server";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import { parseAdoStatusResponse } from "@/lib/workRequestSubmission";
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

  const workRequest = await prisma.workRequest.findUnique({
    where: { id: workRequestId },
    select: {
      id: true,
      title: true,
      adoRequest: true,
      adoWorkRequestId: true,
      adoWorkRequestUrl: true,
      adoState: true,
      submissionStatus: true,
    },
  });

  if (!workRequest) {
    return NextResponse.json({ error: "Work request not found" }, { status: 404 });
  }

  if (workRequest.submissionStatus !== "SUBMITTED") {
    return NextResponse.json(
      { error: "ADO status can only be refreshed after submission." },
      { status: 409 }
    );
  }

  const adoWorkRequestId = workRequest.adoWorkRequestId ?? workRequest.adoRequest;
  if (!adoWorkRequestId) {
    return NextResponse.json(
      { error: "This request does not have an ADO work request id yet." },
      { status: 422 }
    );
  }

  const flowUrl = process.env.POWER_AUTOMATE_ADO_STATUS_URL;
  if (!flowUrl) {
    return NextResponse.json(
      {
        error:
          "Power Automate ADO status Flow is not configured yet. Add POWER_AUTOMATE_ADO_STATUS_URL to the environment.",
      },
      { status: 503 }
    );
  }

  const payload = {
    operation: "get-status",
    requestId: workRequestId,
    title: workRequest.title,
    adoWorkRequestId,
    adoWorkRequestUrl: workRequest.adoWorkRequestUrl,
  };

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
      return NextResponse.json({ error }, { status: 502 });
    }

    const parsedResponse = parseAdoStatusResponse(responseJson);
    if (!parsedResponse.adoState) {
      return NextResponse.json(
        {
          error:
            "Power Automate did not return an ADO state. Return adoState or fields['System.State'].",
        },
        { status: 502 }
      );
    }

    const updatedRequest = await prisma.workRequest.update({
      where: { id: workRequestId },
      data: {
        adoState: parsedResponse.adoState,
        adoStateReason: parsedResponse.adoStateReason,
        adoStateUpdatedAt: new Date(),
        adoWorkRequestUrl: parsedResponse.adoWorkRequestUrl ?? workRequest.adoWorkRequestUrl,
        powerAutomateRunId: parsedResponse.powerAutomateRunId ?? undefined,
      },
      select: {
        adoState: true,
        adoStateReason: true,
        adoStateUpdatedAt: true,
        adoWorkRequestUrl: true,
        powerAutomateRunId: true,
      },
    });

    if (workRequest.adoState !== parsedResponse.adoState) {
      await logWorkRequestActivity({
        workRequestId,
        action: "ado.status-refreshed",
        entityType: "work-request",
        entityId: workRequestId,
        title: "ADO status refreshed",
        description: `ADO state is ${parsedResponse.adoState}.`,
        metadata: {
          previousState: workRequest.adoState,
          adoState: parsedResponse.adoState,
          adoStateReason: parsedResponse.adoStateReason,
          adoWorkRequestId,
        },
      });
    }

    return NextResponse.json({
      status: "OK",
      workRequest: updatedRequest,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to refresh ADO status.";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
