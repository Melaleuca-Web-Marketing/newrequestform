export const runtime = "nodejs";

import { createReadStream } from "fs";
import { stat } from "fs/promises";
import { NextResponse } from "next/server";
import prisma from "../../../../../../../lib/prisma";
import { getCurrentRequestAccess } from "@/lib/workRequestAccess.server";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const access = await getCurrentRequestAccess();
  if (!access.canViewAllRequests) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const { id } = await params;
  const feedbackId = Number(id);
  if (!Number.isInteger(feedbackId) || feedbackId <= 0) {
    return NextResponse.json({ error: "Invalid feedback id" }, { status: 400 });
  }

  const feedback = await prisma.feedbackSubmission.findUnique({
    where: { id: feedbackId },
    select: {
      screenshotFileName: true,
      screenshotMimeType: true,
      screenshotStoragePath: true,
    },
  });

  if (!feedback?.screenshotStoragePath || !feedback.screenshotFileName) {
    return NextResponse.json({ error: "Screenshot not found" }, { status: 404 });
  }

  try {
    const fileStat = await stat(feedback.screenshotStoragePath);
    const stream = createReadStream(feedback.screenshotStoragePath);
    const headers = new Headers();

    headers.set("Content-Type", feedback.screenshotMimeType || "application/octet-stream");
    headers.set(
      "Content-Disposition",
      `inline; filename="${encodeURIComponent(feedback.screenshotFileName)}"`
    );
    headers.set("Content-Length", String(fileStat.size));

    const readable = new ReadableStream({
      start(controller) {
        stream.on("data", (chunk) => controller.enqueue(chunk));
        stream.on("end", () => controller.close());
        stream.on("error", (error) => controller.error(error));
      },
      cancel() {
        stream.destroy();
      },
    });

    return new NextResponse(readable, { headers });
  } catch {
    return NextResponse.json({ error: "Screenshot file missing on server" }, { status: 410 });
  }
}
