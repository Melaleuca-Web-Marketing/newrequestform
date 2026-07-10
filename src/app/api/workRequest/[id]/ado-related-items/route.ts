import prisma from "../../../../../../lib/prisma";
import { NextResponse } from "next/server";
import {
  buildAdoRelatedItemsPayload,
  parseAdoRelatedItemsResponse,
} from "@/lib/adoRelatedItems";
import { canAccessWorkRequestId } from "@/lib/workRequestAccess.server";
import { getRequestSourceUrl } from "@/lib/workRequestSubmission";

export async function GET(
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
      submissionStatus: true,
    },
  });

  if (!workRequest) {
    return NextResponse.json({ error: "Work request not found" }, { status: 404 });
  }

  if (workRequest.submissionStatus !== "SUBMITTED") {
    return NextResponse.json(
      { error: "Related ADO items can only be checked after submission." },
      { status: 409 }
    );
  }

  const adoWorkRequestId = workRequest.adoWorkRequestId ?? workRequest.adoRequest;
  if (!adoWorkRequestId) {
    return NextResponse.json(
      { error: "This request does not have an ADO Work Request ID yet." },
      { status: 422 }
    );
  }

  const flowUrl = process.env.POWER_AUTOMATE_ADO_RELATED_ITEMS_URL;
  if (!flowUrl) {
    return NextResponse.json(
      {
        error:
          "Power Automate ADO related items Flow is not configured yet. Add POWER_AUTOMATE_ADO_RELATED_ITEMS_URL to the environment.",
      },
      { status: 503 }
    );
  }

  const sourceUrl = getRequestSourceUrl(request, workRequestId);
  const payload = buildAdoRelatedItemsPayload({
    workRequest,
    sourceUrl,
  });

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

    return NextResponse.json(
      parseAdoRelatedItemsResponse(
        responseJson,
        adoWorkRequestId,
        workRequest.adoWorkRequestUrl
      )
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to refresh related ADO items.";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
