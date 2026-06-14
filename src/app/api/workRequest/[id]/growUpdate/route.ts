export const runtime = "nodejs";

import { NextResponse } from "next/server";
import prisma from "../../../../../../lib/prisma";
import {
  buildGrowUpdateSnapshot,
  growUpdateInclude,
  seedBannerCreateData,
  serializeGrowUpdate,
} from "@/lib/grow/growUpdateData";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import { createWorkItemRevision } from "@/lib/workItemRevisions";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const workRequestId = Number(id);
  if (!Number.isFinite(workRequestId)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const items = await prisma.growUpdate.findMany({
    where: { workRequestId },
    orderBy: { createdAt: "desc" },
    include: growUpdateInclude,
  });

  return NextResponse.json(items.map(serializeGrowUpdate));
}

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const workRequestId = Number(id);
    if (!Number.isFinite(workRequestId)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    const created = await prisma.$transaction(async (tx) => {
      const item = await tx.growUpdate.create({
        data: {
          workRequestId,
          banners: { create: seedBannerCreateData() },
        },
        include: growUpdateInclude,
      });

      const revision = await createWorkItemRevision(
        {
          workRequestId,
          entityType: "grow-update",
          entityId: item.id,
          snapshot: buildGrowUpdateSnapshot(item),
          changeReason: "Initial GROW update",
        },
        tx
      );

      await logWorkRequestActivity(
        {
          workRequestId,
          action: "work-item.created",
          entityType: "grow-update",
          entityId: item.id,
          title: "GROW update added",
          description: `Seeded ${item.banners.length} banner slots (v${revision.version})`,
          metadata: { version: revision.version, bannerCount: item.banners.length },
        },
        tx
      );

      return item;
    });

    return NextResponse.json(serializeGrowUpdate(created), { status: 201 });
  } catch (error) {
    console.error("Create GROW update error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Server error" },
      { status: 500 }
    );
  }
}
