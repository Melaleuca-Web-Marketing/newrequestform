import prisma from "../../../../../../lib/prisma";
import { NextResponse } from "next/server";
import { fetchAdoRelatedItemsFromFlow } from "@/lib/adoRelatedItems";
import {
  cacheAdoRelatedItems,
  getCachedAdoRelatedItems,
} from "@/lib/adoRelatedItemsCache";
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

  const shouldRefresh =
    new URL(request.url).searchParams.get("refresh")?.toLowerCase() === "true" ||
    new URL(request.url).searchParams.get("refresh") === "1";
  if (!shouldRefresh) {
    const cached = await getCachedAdoRelatedItems(workRequestId);
    if (cached) {
      return NextResponse.json(cached);
    }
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
  try {
    const relatedItems = await fetchAdoRelatedItemsFromFlow({
      flowUrl,
      workRequest,
      sourceUrl,
    });

    await cacheAdoRelatedItems(workRequestId, relatedItems);

    return NextResponse.json(relatedItems);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to refresh related ADO items.";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
