import type { Prisma } from "@prisma/client";
import prisma from "../../lib/prisma";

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
}: {
  workRequest: {
    id: number;
    title: string | null;
    requesterName: string | null;
    requesterEmail: string | null;
    adoWorkRequestId: string | null;
    adoWorkRequestUrl: string | null;
    adoRequest: string | null;
  };
  revisions: RevisionSyncItem[];
  sourceUrl: string;
}) {
  return {
    eventType: "work-request.revision",
    requestId: workRequest.id,
    title: workRequest.title,
    requester: {
      name: workRequest.requesterName,
      email: workRequest.requesterEmail,
    },
    adoWorkRequestId: workRequest.adoWorkRequestId ?? workRequest.adoRequest,
    adoWorkRequestUrl: workRequest.adoWorkRequestUrl,
    sourceUrl,
    discussionComment: buildRevisionDiscussion(revisions),
    revisions: revisions.map((revision) => ({
      revisionId: revision.id,
      entityType: revision.entityType,
      entityId: revision.entityId,
      version: revision.version,
      changeReason: revision.changeReason,
      createdAt: revision.createdAt.toISOString(),
      snapshot: parseSnapshot(revision.snapshotJson),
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

function parseSnapshot(value: string) {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function formatEntityType(entityType: string) {
  return entityType
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}
