export const runtime = "nodejs";

import { createReadStream } from "fs";
import { stat } from "fs/promises";
import { NextResponse } from "next/server";
import prisma from "../../../../../../../../lib/prisma";

function parseSnapshot(value: string) {
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function readText(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; revisionId: string }> }
) {
  const { id, revisionId } = await params;
  const workRequestId = Number(id);
  const targetRevisionId = Number(revisionId);

  if (!Number.isInteger(workRequestId) || workRequestId <= 0 || !Number.isInteger(targetRevisionId)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const revision = await prisma.workItemRevision.findFirst({
    where: {
      id: targetRevisionId,
      workRequestId,
      entityType: { in: ["upload-promo", "coupon-promo-workbook"] },
    },
  });

  if (!revision) {
    return NextResponse.json({ error: "Revision not found" }, { status: 404 });
  }

  const snapshot = parseSnapshot(revision.snapshotJson);
  const storagePath = readText(snapshot.storagePath);
  const fileName = readText(snapshot.fileName) ?? `incremental-promo-v${revision.version}.xlsx`;
  const mimeType =
    readText(snapshot.mimeType) ?? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

  if (!storagePath) {
    return NextResponse.json({ error: "Revision has no stored workbook" }, { status: 410 });
  }

  try {
    const fileStat = await stat(storagePath);
    const stream = createReadStream(storagePath);

    const headers = new Headers();
    headers.set("Content-Type", mimeType);
    headers.set("Content-Disposition", `attachment; filename="${encodeURIComponent(fileName)}"`);
    headers.set("Content-Length", String(fileStat.size));

    const readable = new ReadableStream({
      start(controller) {
        stream.on("data", (chunk) => controller.enqueue(chunk));
        stream.on("end", () => controller.close());
        stream.on("error", (err) => controller.error(err));
      },
      cancel() {
        stream.destroy();
      },
    });

    return new NextResponse(readable, { headers });
  } catch {
    return NextResponse.json({ error: "Workbook missing on server" }, { status: 410 });
  }
}
