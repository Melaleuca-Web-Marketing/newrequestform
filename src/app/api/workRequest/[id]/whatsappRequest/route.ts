import { NextResponse } from "next/server";
import prisma from "../../../../../../lib/prisma";
import { z } from "zod";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import {
  createWorkItemRevision,
  normalizeRevisionReason,
} from "@/lib/workItemRevisions";
import {
  buildWhatsappRequestSnapshot,
  serializeWhatsappRequest,
  storeWhatsappSendListAttachment,
} from "@/lib/whatsappRequestFiles";

const nullifyEmpty = z
  .string()
  .optional()
  .nullable()
  .transform((v) => (v == null || !v.trim() ? null : v.trim()));

const Body = z.object({
  messageName: z.string().min(1, "Name of message is required"),
  bodyCopy: z.string().min(1, "Body copy is required"),
  sendDate: nullifyEmpty,
  requestorName: nullifyEmpty,
  messageTitle: nullifyEmpty,
  country: nullifyEmpty,
  language: nullifyEmpty,
  departmentBilled: nullifyEmpty,
  sendList: nullifyEmpty,
  attributes: nullifyEmpty,
  autoReplyMessage: nullifyEmpty,
  imageHeadline: nullifyEmpty,
  imageInstructions: nullifyEmpty,
  imagePath: nullifyEmpty,
  cta: nullifyEmpty,
  linkTo: nullifyEmpty,
  acceptedKeywords: nullifyEmpty,
  internalNotes: nullifyEmpty,
  markets: z
    .array(z.enum(["US", "CA", "MX", "GB", "IE", "NL", "DE", "PL", "LT"]))
    .default([])
    .transform((arr) => Array.from(new Set(arr))),
  cultures: z
    .array(z.string())
    .default([])
    .transform((arr) =>
      Array.from(new Set(arr.map((s) => s.trim()).filter(Boolean)))
    ),
  changeReason: nullifyEmpty,
});

function parseJsonArray(value: FormDataEntryValue | null) {
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getSendListFiles(form: FormData) {
  return form
    .getAll("sendListFiles")
    .filter((value): value is File => value instanceof File && value.size > 0);
}

async function parseRequest(req: Request) {
  const contentType = req.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    return {
      raw: {
        messageName: form.get("messageName"),
        bodyCopy: form.get("bodyCopy"),
        sendDate: form.get("sendDate"),
        requestorName: form.get("requestorName"),
        messageTitle: form.get("messageTitle"),
        country: form.get("country"),
        language: form.get("language"),
        departmentBilled: form.get("departmentBilled"),
        sendList: form.get("sendList"),
        attributes: form.get("attributes"),
        autoReplyMessage: form.get("autoReplyMessage"),
        imageHeadline: form.get("imageHeadline"),
        imageInstructions: form.get("imageInstructions"),
        imagePath: form.get("imagePath"),
        cta: form.get("cta"),
        linkTo: form.get("linkTo"),
        acceptedKeywords: form.get("acceptedKeywords"),
        internalNotes: form.get("internalNotes"),
        markets: parseJsonArray(form.get("markets")),
        cultures: parseJsonArray(form.get("cultures")),
        changeReason: form.get("changeReason"),
      },
      sendListFiles: getSendListFiles(form),
    };
  }

  return {
    raw: await req.json(),
    sendListFiles: [] as File[],
  };
}

function parseSendDate(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const workRequestId = Number(id);
  if (!Number.isFinite(workRequestId)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const whatsappRequest = await prisma.whatsappRequest.findUnique({
    where: { workRequestId },
    include: {
      markets: true,
      cultures: true,
      sendListAttachments: { orderBy: { uploadedAt: "desc" } },
    },
  });

  return NextResponse.json(
    whatsappRequest ? serializeWhatsappRequest(whatsappRequest) : null
  );
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const workRequestId = Number(id);
    if (!Number.isFinite(workRequestId)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    const existing = await prisma.whatsappRequest.findUnique({
      where: { workRequestId },
    });
    if (existing) {
      return NextResponse.json(
        { error: "MX WhatsApp request already exists for this work request" },
        { status: 409 }
      );
    }

    const requestPayload = await parseRequest(req);
    const parsed = Body.safeParse(requestPayload.raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid body", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const storedSendListFiles = await Promise.all(
      requestPayload.sendListFiles.map((file) =>
        storeWhatsappSendListAttachment({ workRequestId, file })
      )
    );

    const created = await prisma.$transaction(async (tx) => {
      const whatsapp = await tx.whatsappRequest.create({
        data: {
          workRequestId,
          sendDate: parseSendDate(d.sendDate),
          requestorName: d.requestorName,
          messageTitle: d.messageTitle,
          messageName: d.messageName,
          country: d.country,
          language: d.language,
          departmentBilled: d.departmentBilled,
          sendList: d.sendList,
          attributes: d.attributes,
          bodyCopy: d.bodyCopy.trim(),
          autoReplyMessage: d.autoReplyMessage,
          imageHeadline: d.imageHeadline,
          imageInstructions: d.imageInstructions,
          imagePath: d.imagePath,
          cta: d.cta,
          linkTo: d.linkTo,
          acceptedKeywords: d.acceptedKeywords,
          internalNotes: d.internalNotes,
          markets: { createMany: { data: d.markets.map((m) => ({ market: m })) } },
          cultures: { createMany: { data: d.cultures.map((c) => ({ cultureCode: c })) } },
          sendListAttachments: {
            create: storedSendListFiles.map((file) => ({
              fileName: file.fileName,
              mimeType: file.mimeType,
              sizeBytes: file.sizeBytes,
              storagePath: file.storagePath,
            })),
          },
        },
        include: {
          markets: true,
          cultures: true,
          sendListAttachments: { orderBy: { uploadedAt: "desc" } },
        },
      });

      const revision = await createWorkItemRevision(
        {
          workRequestId,
          entityType: "whatsapp-request",
          entityId: whatsapp.id,
          snapshot: buildWhatsappRequestSnapshot(whatsapp),
          changeReason: "Initial MX WhatsApp request",
        },
        tx
      );

      await logWorkRequestActivity(
        {
          workRequestId,
          action: "work-item.created",
          entityType: "whatsapp-request",
          entityId: whatsapp.id,
          title: "MX WhatsApp request added",
          description: whatsapp.messageName,
          metadata: {
            markets: whatsapp.markets.map((market) => market.market),
            cultures: whatsapp.cultures.map((culture) => culture.cultureCode),
            sendListAttachmentCount: whatsapp.sendListAttachments.length,
            version: revision.version,
          },
        },
        tx
      );

      return whatsapp;
    });

    return NextResponse.json(serializeWhatsappRequest(created), { status: 201 });
  } catch (err) {
    console.error("Create MX WhatsApp request error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const workRequestId = Number(id);
    if (!Number.isFinite(workRequestId)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    const requestPayload = await parseRequest(req);
    const parsed = Body.safeParse(requestPayload.raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid body", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const changeReason = normalizeRevisionReason(d.changeReason);
    const storedSendListFiles = await Promise.all(
      requestPayload.sendListFiles.map((file) =>
        storeWhatsappSendListAttachment({ workRequestId, file })
      )
    );

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.whatsappRequest.findUnique({
        where: { workRequestId },
      });

      if (!existing) return null;

      const next = await tx.whatsappRequest.update({
        where: { workRequestId },
        data: {
          sendDate: parseSendDate(d.sendDate),
          requestorName: d.requestorName,
          messageTitle: d.messageTitle,
          messageName: d.messageName,
          country: d.country,
          language: d.language,
          departmentBilled: d.departmentBilled,
          sendList: d.sendList,
          attributes: d.attributes,
          bodyCopy: d.bodyCopy.trim(),
          autoReplyMessage: d.autoReplyMessage,
          imageHeadline: d.imageHeadline,
          imageInstructions: d.imageInstructions,
          imagePath: d.imagePath,
          cta: d.cta,
          linkTo: d.linkTo,
          acceptedKeywords: d.acceptedKeywords,
          internalNotes: d.internalNotes,
          markets: {
            deleteMany: {},
            createMany: { data: d.markets.map((market) => ({ market })) },
          },
          cultures: {
            deleteMany: {},
            createMany: { data: d.cultures.map((cultureCode) => ({ cultureCode })) },
          },
          ...(storedSendListFiles.length
            ? {
                sendListAttachments: {
                  create: storedSendListFiles.map((file) => ({
                    fileName: file.fileName,
                    mimeType: file.mimeType,
                    sizeBytes: file.sizeBytes,
                    storagePath: file.storagePath,
                  })),
                },
              }
            : {}),
        },
        include: {
          markets: true,
          cultures: true,
          sendListAttachments: { orderBy: { uploadedAt: "desc" } },
        },
      });

      const revision = await createWorkItemRevision(
        {
          workRequestId,
          entityType: "whatsapp-request",
          entityId: next.id,
          snapshot: buildWhatsappRequestSnapshot(next),
          changeReason,
        },
        tx
      );

      await logWorkRequestActivity(
        {
          workRequestId,
          action: "work-item.updated",
          entityType: "whatsapp-request",
          entityId: next.id,
          title: "MX WhatsApp request updated",
          description: `${next.messageName} saved as version ${revision.version}`,
          metadata: {
            version: revision.version,
            changeReason,
            addedSendListAttachmentCount: storedSendListFiles.length,
          },
        },
        tx
      );

      return next;
    });

    if (!updated) {
      return NextResponse.json({ error: "MX WhatsApp request not found" }, { status: 404 });
    }

    return NextResponse.json(serializeWhatsappRequest(updated));
  } catch (err) {
    console.error("Update MX WhatsApp request error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
