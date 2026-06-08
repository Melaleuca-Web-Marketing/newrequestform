import { NextResponse } from "next/server";
import prisma from "../../../../../../lib/prisma";

function parseSnapshot(value: string) {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const workRequestId = Number(id);

  if (!Number.isInteger(workRequestId) || workRequestId <= 0) {
    return NextResponse.json({ error: "Invalid work request id" }, { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  const entityType = searchParams.get("entityType")?.trim();
  const entityId = searchParams.get("entityId")?.trim();

  if (!entityType || !entityId) {
    return NextResponse.json(
      { error: "entityType and entityId are required" },
      { status: 400 }
    );
  }

  const revisions = await prisma.workItemRevision.findMany({
    where: {
      workRequestId,
      entityType,
      entityId,
    },
    orderBy: { version: "asc" },
    include: {
      syncs: {
        orderBy: { updatedAt: "desc" },
        take: 1,
      },
    },
  });

  return NextResponse.json(
    revisions.map((revision) => ({
      id: revision.id,
      workRequestId: revision.workRequestId,
      entityType: revision.entityType,
      entityId: revision.entityId,
      version: revision.version,
      changeReason: revision.changeReason,
      createdAt: revision.createdAt.toISOString(),
      createdByName: revision.createdByName,
      createdByEmail: revision.createdByEmail,
      snapshot: parseSnapshot(revision.snapshotJson),
      syncStatus: revision.syncs[0]?.status ?? null,
      syncedAt: revision.syncs[0]?.syncedAt?.toISOString() ?? null,
    }))
  );
}
