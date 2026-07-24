import type { Prisma } from "@prisma/client";
import prisma from "../../lib/prisma";
import { summarizeAdoRelatedItems, type AdoRelatedItem } from "@/lib/adoRelatedItems";
import {
  extractRichTextImages,
  richTextToPlainText,
  sanitizeRichTextHtml,
} from "@/lib/richText";
import { renderRevisionSnapshotHtml } from "@/lib/adoWorkItemHtml";

type RevisionSyncClient = Prisma.TransactionClient | typeof prisma;

export type RevisionSyncItem = Prisma.WorkItemRevisionGetPayload<{
  include: {
    syncs: true;
  };
}>;

export async function getUnsyncedRevisions(
  workRequestId: number,
  client: RevisionSyncClient = prisma
) {
  const workRequest = await client.workRequest.findUnique({
    where: { id: workRequestId },
    select: { submittedAt: true },
  });

  return client.workItemRevision.findMany({
    where: {
      workRequestId,
      OR: [
        { version: { gt: 1 } },
        ...(workRequest?.submittedAt
          ? [{ version: 1, createdAt: { gt: workRequest.submittedAt } }]
          : []),
      ],
      NOT: {
        syncs: {
          some: { status: "SYNCED" },
        },
      },
    },
    include: {
      syncs: true,
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function getRevisionSyncSummary(workRequestId: number) {
  const workRequest = await prisma.workRequest.findUnique({
    where: { id: workRequestId },
    select: { submittedAt: true },
  });
  const revisionWhere: Prisma.WorkItemRevisionWhereInput = {
    workRequestId,
    OR: [
      { version: { gt: 1 } },
      ...(workRequest?.submittedAt
        ? [{ version: 1, createdAt: { gt: workRequest.submittedAt } }]
        : []),
    ],
    NOT: {
      syncs: {
        some: { status: "SYNCED" },
      },
    },
  };

  const [pendingCount, failedCount, latestSynced] = await Promise.all([
    prisma.workItemRevision.count({
      where: revisionWhere,
    }),
    prisma.workRequestRevisionSync.count({
      where: { workRequestId, status: "FAILED" },
    }),
    prisma.workRequestRevisionSync.findFirst({
      where: { workRequestId, status: "SYNCED" },
      orderBy: { syncedAt: "desc" },
      select: { syncedAt: true },
    }),
  ]);

  return {
    pendingCount,
    failedCount,
    latestSyncedAt: latestSynced?.syncedAt?.toISOString() ?? null,
  };
}

export function buildRevisionDiscussion(revisions: RevisionSyncItem[]) {
  const lines = [
    `Revision update from Melaleuca Request Form`,
    ``,
    ...revisions.flatMap((revision) => {
      const label = formatEntityType(revision.entityType);
      const reason = revision.changeReason?.trim();
      const action =
        revision.version === 1
          ? `${label} #${revision.entityId} added as Version 1`
          : `${label} #${revision.entityId} saved as Version ${revision.version}`;
      return [
        `- ${action}`,
        ...(reason ? [`  Reason: ${reason}`] : []),
      ];
    }),
  ];

  return lines.join("\n");
}

export function buildRevisionSyncPayload({
  workRequest,
  revisions,
  sourceUrl,
  adoRelatedItems = null,
}: {
  workRequest: {
    id: number;
    title: string | null;
    requesterName: string | null;
    requesterEmail: string | null;
    country?: string | null;
    department?: string | null;
    channel?: string | null;
    dueDate?: Date | string | null;
    adoWorkRequestId: string | null;
    adoWorkRequestUrl: string | null;
    adoRequest: string | null;
  };
  revisions: RevisionSyncItem[];
  sourceUrl: string;
  adoRelatedItems?: AdoRelatedItem[] | null;
}) {
  const appBaseUrl = sourceUrl.replace(/\/workRequest\/\d+$/, "");
  const startDate = formatAdoDate(workRequest.dueDate);
  const discussionComment = buildRevisionDiscussion(revisions);
  const adoWorkRequestId = workRequest.adoWorkRequestId ?? workRequest.adoRequest;
  const linkedAdoItems = summarizeAdoRelatedItems(adoRelatedItems ?? []);
  const adoUpdateCommentHtml = buildRevisionUpdateCommentHtml({
    title: workRequest.title,
    requestId: workRequest.id,
    appBaseUrl,
    sourceUrl,
    revisions,
  });

  return {
    eventType: "work-request.revision",
    operation: "update",
    requestId: workRequest.id,
    title: workRequest.title,
    requester: {
      name: workRequest.requesterName,
      email: workRequest.requesterEmail,
    },
    adoFields: {
      country: workRequest.country ?? null,
      department: workRequest.department ?? null,
      channel: workRequest.channel ?? null,
      linkUrl: sourceUrl,
      startDate,
      goLiveDate: startDate,
      endDate: null,
      requestType: null,
      requestTypes: [],
    },
    adoWorkRequestId,
    adoWorkRequestUrl: workRequest.adoWorkRequestUrl,
    sourceUrl,
    adoRelatedItems: linkedAdoItems,
    adoUpdateTargets: [
      {
        id: adoWorkRequestId,
        url: workRequest.adoWorkRequestUrl,
        workItemType: "Web Marketing Request",
        title: workRequest.title,
        role: "work-request",
        relationType: null,
      },
      ...linkedAdoItems.map((item) => ({
        ...item,
        role:
          item.workItemType?.trim().toLowerCase() === "user story"
            ? "linked-user-story"
            : "linked-work-item",
      })),
    ].filter((item) => item.id),
    adoUpdateCommentHtml,
    adoDescriptionHtml: buildRevisionDescriptionHtml({
      title: workRequest.title,
      requesterName: workRequest.requesterName,
      requesterEmail: workRequest.requesterEmail,
      sourceUrl,
      discussionComment,
    }),
    discussionComment,
    revisions: revisions.map((revision) => ({
      revisionId: revision.id,
      entityType: revision.entityType,
      entityId: revision.entityId,
      version: revision.version,
      changeReason: revision.changeReason,
      createdAt: revision.createdAt.toISOString(),
      snapshot: buildRevisionSnapshotForPayload({
        revision,
        requestId: workRequest.id,
        appBaseUrl,
      }),
    })),
  };
}

export async function markRevisionsSyncing(
  workRequestId: number,
  revisions: RevisionSyncItem[],
  client: RevisionSyncClient = prisma
) {
  await Promise.all(
    revisions.map((revision) =>
      client.workRequestRevisionSync.upsert({
        where: { revisionId: revision.id },
        create: {
          workRequestId,
          revisionId: revision.id,
          status: "SYNCING",
        },
        update: {
          status: "SYNCING",
          error: null,
        },
      })
    )
  );
}

export async function markRevisionsSynced({
  workRequestId,
  revisions,
  powerAutomateRunId,
  adoWorkRequestId,
}: {
  workRequestId: number;
  revisions: RevisionSyncItem[];
  powerAutomateRunId?: string | null;
  adoWorkRequestId?: string | null;
}) {
  const syncedAt = new Date();
  await Promise.all(
    revisions.map((revision) =>
      prisma.workRequestRevisionSync.upsert({
        where: { revisionId: revision.id },
        create: {
          workRequestId,
          revisionId: revision.id,
          status: "SYNCED",
          syncedAt,
          powerAutomateRunId,
          adoWorkRequestId,
        },
        update: {
          status: "SYNCED",
          syncedAt,
          error: null,
          powerAutomateRunId,
          adoWorkRequestId,
        },
      })
    )
  );
}

export async function markRevisionsSyncFailed({
  workRequestId,
  revisions,
  error,
}: {
  workRequestId: number;
  revisions: RevisionSyncItem[];
  error: string;
}) {
  await Promise.all(
    revisions.map((revision) =>
      prisma.workRequestRevisionSync.upsert({
        where: { revisionId: revision.id },
        create: {
          workRequestId,
          revisionId: revision.id,
          status: "FAILED",
          error,
        },
        update: {
          status: "FAILED",
          error,
        },
      })
    )
  );
}

function buildRevisionUpdateCommentHtml({
  title,
  requestId,
  appBaseUrl,
  sourceUrl,
  revisions,
}: {
  title: string | null;
  requestId: number;
  appBaseUrl: string;
  sourceUrl: string;
  revisions: RevisionSyncItem[];
}) {
  const items = revisions
    .map((revision) => {
      const label = formatEntityType(revision.entityType);
      const action =
        revision.version === 1
          ? `${label} #${revision.entityId} added as Version 1`
          : `${label} #${revision.entityId} saved as Version ${revision.version}`;
      const reason = revision.changeReason?.trim();
      const snapshot = buildRevisionSnapshotForPayload({
        revision,
        requestId,
        appBaseUrl,
      });

      return [
        `<li>`,
        `<strong>${escapeHtml(action)}</strong>`,
        reason ? `<br /><span>Reason: ${escapeHtml(reason)}</span>` : "",
        `<br /><span>Created: ${escapeHtml(revision.createdAt.toISOString())}</span>`,
        renderRevisionSnapshotHtml(revision.entityType, snapshot),
        `</li>`,
      ].join("");
    })
    .join("");

  return [
    `<h3>Request form update submitted</h3>`,
    `<p><strong>Request:</strong> ${escapeHtml(title || "Untitled request")}</p>`,
    `<p><strong>Source:</strong> <a href="${escapeHtml(sourceUrl)}">Open request in app</a></p>`,
    `<p><strong>Updated versions:</strong> ${revisions.length}</p>`,
    `<hr />`,
    `<ul>${items}</ul>`,
  ].join("");
}

function parseSnapshot(value: string) {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function formatAdoDate(value: Date | string | null | undefined) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

function buildRevisionDescriptionHtml({
  title,
  requesterName,
  requesterEmail,
  sourceUrl,
  discussionComment,
}: {
  title: string | null;
  requesterName: string | null;
  requesterEmail: string | null;
  sourceUrl: string;
  discussionComment: string;
}) {
  const requester = [requesterName, requesterEmail ? `&lt;${escapeHtml(requesterEmail)}&gt;` : null]
    .filter(Boolean)
    .join(" ");

  return [
    `<p><strong>Request:</strong> ${escapeHtml(title || "Untitled request")}</p>`,
    `<p><strong>Requester:</strong> ${requester || "Not provided"}</p>`,
    `<p><strong>Source request:</strong> <a href="${escapeHtml(sourceUrl)}">Open request in app</a></p>`,
    `<pre>${escapeHtml(discussionComment)}</pre>`,
  ].join("");
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildRevisionSnapshotForPayload({
  revision,
  requestId,
  appBaseUrl,
}: {
  revision: RevisionSyncItem;
  requestId: number;
  appBaseUrl: string;
}) {
  const snapshot = parseSnapshot(revision.snapshotJson);

  const isWorkbookRevision =
    revision.entityType === "upload-promo" || revision.entityType === "coupon-promo-workbook";

  if (!isWorkbookRevision || !snapshot || typeof snapshot !== "object") {
    if (revision.entityType === "request-details" && snapshot && typeof snapshot === "object") {
      return buildRequestDetailsSnapshotForPayload(snapshot as Record<string, unknown>);
    }

    if (revision.entityType === "general-web-request" && snapshot && typeof snapshot === "object") {
      return buildGeneralWebSnapshotForPayload({
        snapshot: snapshot as Record<string, unknown>,
        requestId,
        appBaseUrl,
        route: "generalWeb",
      });
    }

    if (revision.entityType === "pdp-request" && snapshot && typeof snapshot === "object") {
      return buildGeneralWebSnapshotForPayload({
        snapshot: snapshot as Record<string, unknown>,
        requestId,
        appBaseUrl,
        route: "pdpRequest",
      });
    }

    return snapshot;
  }

  const safeSnapshot = { ...(snapshot as Record<string, unknown>) };
  delete safeSnapshot.storagePath;

  return {
    ...safeSnapshot,
    downloadUrl: `${appBaseUrl}/api/workRequest/${requestId}/workItemRevisions/${revision.id}/download`,
  };
}

function buildRequestDetailsSnapshotForPayload(snapshot: Record<string, unknown>) {
  const notes = typeof snapshot.notes === "string" ? snapshot.notes : null;
  const notesHtml = sanitizeRichTextHtml(notes);
  const notesText = richTextToPlainText(notes);

  return {
    ...snapshot,
    notes: notesText || null,
    notesHtml: notesHtml || null,
    notesText: notesText || null,
    notesImages: extractRichTextImages(notes),
  };
}

function buildGeneralWebSnapshotForPayload({
  snapshot,
  requestId,
  appBaseUrl,
  route,
}: {
  snapshot: Record<string, unknown>;
  requestId: number;
  appBaseUrl: string;
  route: "generalWeb" | "pdpRequest";
}) {
  const detailsHtml = typeof snapshot.detailsHtml === "string" ? snapshot.detailsHtml : null;
  const entityId = typeof snapshot.id === "number" || typeof snapshot.id === "string" ? String(snapshot.id) : "";
  const attachments = Array.isArray(snapshot.attachments) ? snapshot.attachments : [];

  return {
    ...snapshot,
    detailsHtml: sanitizeRichTextHtml(detailsHtml) || null,
    detailsText: richTextToPlainText(detailsHtml) || null,
    detailsImages: extractRichTextImages(detailsHtml),
    attachments: attachments
      .map((attachment) => {
        if (!attachment || typeof attachment !== "object") return null;
        const safeAttachment = { ...(attachment as Record<string, unknown>) };
        const attachmentId = safeAttachment.id;
        delete safeAttachment.storagePath;

        return {
          ...safeAttachment,
          downloadUrl:
            entityId && (typeof attachmentId === "number" || typeof attachmentId === "string")
              ? `${appBaseUrl}/api/workRequest/${requestId}/${route}/${entityId}/attachments/${attachmentId}/download`
              : null,
        };
      })
      .filter(Boolean),
  };
}

function formatEntityType(entityType: string) {
  return entityType
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}
