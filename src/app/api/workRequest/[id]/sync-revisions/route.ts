import prisma from "../../../../../../lib/prisma";
import { NextResponse } from "next/server";
import {
  getRequestSourceUrl,
  parsePowerAutomateResponse,
} from "@/lib/workRequestSubmission";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import { fetchAdoRelatedItemsFromFlow } from "@/lib/adoRelatedItems";
import {
  cacheAdoRelatedItems,
  getCachedAdoRelatedItems,
} from "@/lib/adoRelatedItemsCache";
import {
  buildRevisionSyncPayload,
  getRevisionSyncSummary,
  getUnsyncedRevisions,
  markRevisionsSyncFailed,
  markRevisionsSynced,
  markRevisionsSyncing,
} from "@/lib/workRequestRevisionSync";
import { canAccessWorkRequestId } from "@/lib/workRequestAccess.server";

export async function GET(
  _request: Request,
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

  const summary = await getRevisionSyncSummary(workRequestId);
  return NextResponse.json(summary);
}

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
      requesterName: true,
      requesterEmail: true,
      country: true,
      department: true,
      channel: true,
      dueDate: true,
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
      { error: "Submit the work request to ADO before syncing revisions." },
      { status: 409 }
    );
  }

  const adoWorkRequestId = workRequest.adoWorkRequestId ?? workRequest.adoRequest;
  if (!adoWorkRequestId) {
    return NextResponse.json(
      { error: "This request does not have an ADO Work Request ID yet." },
      { status: 409 }
    );
  }

  const revisions = await getUnsyncedRevisions(workRequestId);
  if (revisions.length === 0) {
    return NextResponse.json({
      status: "SYNCED",
      message: "No pending revisions to sync.",
      summary: await getRevisionSyncSummary(workRequestId),
    });
  }

  const sourceUrl = getRequestSourceUrl(request, workRequestId);
  const relatedFlowUrl = process.env.POWER_AUTOMATE_ADO_RELATED_ITEMS_URL;
  const adoRelatedItems = relatedFlowUrl
    ? await fetchAdoRelatedItemsFromFlow({
        flowUrl: relatedFlowUrl,
        workRequest,
        sourceUrl,
      })
        .then(async (relatedItems) => {
          await cacheAdoRelatedItems(workRequestId, relatedItems);
          return relatedItems;
        })
        .catch(async (error) => {
          console.warn("Unable to fetch linked ADO items before revision sync:", error);
          return getCachedAdoRelatedItems(workRequestId);
        })
    : await getCachedAdoRelatedItems(workRequestId);
  const payload = buildRevisionSyncPayload({
    workRequest,
    revisions,
    sourceUrl,
    adoRelatedItems: adoRelatedItems?.flatItems ?? null,
  });

  await markRevisionsSyncing(workRequestId, revisions);

  const flowUrl =
    process.env.POWER_AUTOMATE_WORK_REQUEST_UPDATE_URL ??
    process.env.POWER_AUTOMATE_WORK_REQUEST_URL;

  if (!flowUrl) {
    const message =
      "Power Automate revision Flow is not configured yet. Revisions are saved locally and can be posted to ADO after POWER_AUTOMATE_WORK_REQUEST_UPDATE_URL is set.";

    await markRevisionsSyncFailed({ workRequestId, revisions, error: message });

    await logWorkRequestActivity({
      workRequestId,
      action: "revision.sync-pending",
      entityType: "work-request",
      entityId: workRequestId,
      title: "Revision sync pending automation",
      description: message,
      metadata: {
        revisionCount: revisions.length,
        revisionIds: revisions.map((revision) => revision.id),
        adoWorkRequestId,
      },
    });

    return NextResponse.json(
      {
        status: "PENDING_AUTOMATION",
        message,
        payloadPreview: payload,
        summary: await getRevisionSyncSummary(workRequestId),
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
      await markRevisionsSyncFailed({ workRequestId, revisions, error });

      await logWorkRequestActivity({
        workRequestId,
        action: "revision.sync-failed",
        entityType: "work-request",
        entityId: workRequestId,
        title: "Revision sync failed",
        description: error,
        metadata: {
          revisionCount: revisions.length,
          httpStatus: flowResponse.status,
        },
      });

      return NextResponse.json(
        {
          error,
          status: "FAILED",
          summary: await getRevisionSyncSummary(workRequestId),
        },
        { status: 502 }
      );
    }

    const parsedResponse = parsePowerAutomateResponse(responseJson);
    await markRevisionsSynced({
      workRequestId,
      revisions,
      powerAutomateRunId: parsedResponse.powerAutomateRunId,
      adoWorkRequestId,
    });

    await logWorkRequestActivity({
      workRequestId,
      action: "revision.synced",
      entityType: "work-request",
      entityId: workRequestId,
      title: "Revisions posted to ADO",
      description: `${revisions.length} revision${revisions.length === 1 ? "" : "s"} added to ADO discussion.`,
      metadata: {
        revisionCount: revisions.length,
        revisionIds: revisions.map((revision) => revision.id),
        adoWorkRequestId,
        powerAutomateRunId: parsedResponse.powerAutomateRunId,
      },
    });

    return NextResponse.json({
      status: "SYNCED",
      message: "Revisions posted to ADO.",
      summary: await getRevisionSyncSummary(workRequestId),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to sync revisions to Power Automate.";
    await markRevisionsSyncFailed({ workRequestId, revisions, error: message });

    await logWorkRequestActivity({
      workRequestId,
      action: "revision.sync-failed",
      entityType: "work-request",
      entityId: workRequestId,
      title: "Revision sync failed",
      description: message,
    });

    return NextResponse.json(
      {
        error: message,
        status: "FAILED",
        summary: await getRevisionSyncSummary(workRequestId),
      },
      { status: 500 }
    );
  }
}
