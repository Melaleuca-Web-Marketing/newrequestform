export const runtime = "nodejs";

import { NextResponse } from "next/server";
import prisma from "../../../../../../../../../../lib/prisma";
import { createReadStream } from "fs";
import { stat } from "fs/promises";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string; generalId: string; attachmentId: string }> }
) {
  const { id, generalId, attachmentId } = await params;
  const workRequestId = Number(id);
  const generalWebRequestId = Number(generalId);
  const attachmentIdNum = Number(attachmentId);

  if (
    !Number.isFinite(workRequestId) ||
    !Number.isFinite(generalWebRequestId) ||
    !Number.isFinite(attachmentIdNum)
  ) {
    return NextResponse.json({ error: "Invalid ids" }, { status: 400 });
  }

  const attachment = await prisma.generalWebRequestAttachment.findFirst({
    where: {
      id: attachmentIdNum,
      generalWebRequestId,
      generalWebRequest: { workRequestId },
    },
  });

  if (!attachment) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  try {
    const fileStat = await stat(attachment.storagePath);
    const stream = createReadStream(attachment.storagePath);

    const headers = new Headers();
    headers.set("Content-Type", attachment.mimeType || "application/octet-stream");
    headers.set("Content-Disposition", `attachment; filename="${encodeURIComponent(attachment.fileName)}"`);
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
    return NextResponse.json({ error: "File missing on server" }, { status: 410 });
  }
}
