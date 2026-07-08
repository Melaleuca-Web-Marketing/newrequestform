import { createReadStream } from "fs";
import { stat } from "fs/promises";
import { NextResponse } from "next/server";
import prisma from "../../../../../../../../../lib/prisma";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; attachmentId: string }> }
) {
  try {
    const { id, attachmentId } = await params;
    const workRequestId = Number(id);
    const fileId = Number(attachmentId);

    if (!Number.isInteger(workRequestId) || !Number.isInteger(fileId)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    const attachment = await prisma.whatsappRequestSendListAttachment.findFirst({
      where: {
        id: fileId,
        whatsappRequest: { workRequestId },
      },
    });

    if (!attachment) {
      return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
    }

    const fileStat = await stat(attachment.storagePath);
    const stream = createReadStream(attachment.storagePath);

    return new Response(stream as unknown as BodyInit, {
      headers: {
        "Content-Type": attachment.mimeType || "application/octet-stream",
        "Content-Length": String(fileStat.size),
        "Content-Disposition": `attachment; filename="${attachment.fileName.replace(/"/g, "")}"`,
      },
    });
  } catch (error) {
    console.error("Download MX WhatsApp send list attachment error:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
