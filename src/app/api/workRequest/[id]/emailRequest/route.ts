import { NextResponse } from "next/server";
import prisma from "../../../../../../lib/prisma";
import { z } from "zod";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import {
  createWorkItemRevision,
  normalizeRevisionReason,
} from "@/lib/workItemRevisions";
import {
  buildEmailRequestSnapshot,
  serializeEmailRequest,
  storeEmailSendListAttachment,
} from "@/lib/emailRequestFiles";
import { sanitizeRichTextHtml } from "@/lib/richText";

const nullifyEmpty = z
  .string()
  .optional()
  .nullable()
  .transform((v) => (v == null || !v.trim() ? null : v.trim()));

const Body = z.object({
  emailName: z.string().min(1, "Email name is required"),
  subject: z.string().min(1, "Subject line is required"),
  sendDateYMD: nullifyEmpty,
  requestorName: nullifyEmpty,
  preheader: nullifyEmpty,
  bodyCopy: nullifyEmpty,
  deptBilled: nullifyEmpty,
  sendList: nullifyEmpty,
  sendFrom: nullifyEmpty,
  sendBasedOnCustomerPreferences: z.preprocess(
    (value) => value === true || value === "true",
    z.boolean()
  ),
  markets: z
    .array(z.enum(["US", "CA", "MX", "GB", "IE", "NL", "DE", "PL", "LT"]))
    .default([])
    .transform((arr) => Array.from(new Set(arr))),
  cultures: z
    .array(z.string())
    .default([])
    .transform((arr) => Array.from(new Set(arr.map((s) => s.trim()).filter(Boolean)))),
  assets: z
    .array(z.object({ imagePath: nullifyEmpty, linkTo: nullifyEmpty }))
    .default([]),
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
        emailName: form.get("emailName"),
        subject: form.get("subject"),
        sendDateYMD: form.get("sendDateYMD"),
        requestorName: form.get("requestorName"),
        preheader: form.get("preheader"),
        bodyCopy: form.get("bodyCopy"),
        deptBilled: form.get("deptBilled"),
        sendList: form.get("sendList"),
        sendFrom: form.get("sendFrom"),
        sendBasedOnCustomerPreferences: form.get("sendBasedOnCustomerPreferences"),
        markets: parseJsonArray(form.get("markets")),
        cultures: parseJsonArray(form.get("cultures")),
        assets: parseJsonArray(form.get("assets")),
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

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const workRequestId = Number(id);
  if (!Number.isFinite(workRequestId)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const emailRequest = await prisma.emailRequest.findUnique({
    where: { workRequestId },
    include: {
      markets: true,
      cultures: true,
      assets: { orderBy: { orderIndex: "asc" } },
      sendListAttachments: { orderBy: { uploadedAt: "desc" } },
    },
  });

  return NextResponse.json(emailRequest ? serializeEmailRequest(emailRequest) : null);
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

    const existing = await prisma.emailRequest.findUnique({ where: { workRequestId } });
    if (existing) {
      return NextResponse.json({ error: "Email request already exists for this work request" }, { status: 409 });
    }

    const requestPayload = await parseRequest(req);
    const parsed = Body.safeParse(requestPayload.raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid body", details: parsed.error.flatten() }, { status: 400 });
    }

    const d = parsed.data;
    const sendDate = d.sendDateYMD ? new Date(`${d.sendDateYMD}T12:00:00.000Z`) : null;
    const cleanedAssets = d.assets.filter((a) => a.imagePath || a.linkTo);
    const storedSendListFiles = await Promise.all(
      requestPayload.sendListFiles.map((file) => storeEmailSendListAttachment({ workRequestId, file }))
    );

    const created = await prisma.$transaction(async (tx) => {
      const email = await tx.emailRequest.create({
        data: {
          workRequestId,
          emailName: d.emailName,
          subject: d.subject,
          sendDate,
          requestorName: d.requestorName,
          preheader: d.preheader,
          bodyCopy: sanitizeRichTextHtml(d.bodyCopy) || null,
          deptBilled: d.deptBilled,
          sendList: d.sendList,
          sendFrom: d.sendFrom,
          sendBasedOnCustomerPreferences: d.sendBasedOnCustomerPreferences,
          markets: { createMany: { data: d.markets.map((m) => ({ market: m })) } },
          cultures: { createMany: { data: d.cultures.map((c) => ({ cultureCode: c })) } },
          assets: {
            create: cleanedAssets.map((a, i) => ({
              orderIndex: i,
              imagePath: a.imagePath,
              linkTo: a.linkTo,
            })),
          },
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
          assets: { orderBy: { orderIndex: "asc" } },
          sendListAttachments: { orderBy: { uploadedAt: "desc" } },
        },
      });

      const revision = await createWorkItemRevision(
        {
          workRequestId,
          entityType: "email-campaign",
          entityId: email.id,
          snapshot: buildEmailRequestSnapshot(email),
          changeReason: "Initial email request form",
        },
        tx
      );

      await logWorkRequestActivity(
        {
          workRequestId,
          action: "work-item.created",
          entityType: "email-campaign",
          entityId: email.id,
          title: "Email request form added",
          description: email.emailName,
          metadata: {
            subject: email.subject,
            markets: email.markets.map((market) => market.market),
            cultures: email.cultures.map((culture) => culture.cultureCode),
            assetCount: email.assets.length,
            sendListAttachmentCount: email.sendListAttachments.length,
            version: revision.version,
          },
        },
        tx
      );

      return email;
    });

    return NextResponse.json(serializeEmailRequest(created), { status: 201 });
  } catch (err) {
    console.error("Create email request error:", err);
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
      return NextResponse.json({ error: "Invalid body", details: parsed.error.flatten() }, { status: 400 });
    }

    const d = parsed.data;
    const sendDate = d.sendDateYMD ? new Date(`${d.sendDateYMD}T12:00:00.000Z`) : null;
    const cleanedAssets = d.assets.filter((a) => a.imagePath || a.linkTo);
    const changeReason = normalizeRevisionReason(d.changeReason);
    const storedSendListFiles = await Promise.all(
      requestPayload.sendListFiles.map((file) => storeEmailSendListAttachment({ workRequestId, file }))
    );

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.emailRequest.findUnique({
        where: { workRequestId },
        include: {
          markets: true,
          cultures: true,
          assets: { orderBy: { orderIndex: "asc" } },
          sendListAttachments: { orderBy: { uploadedAt: "desc" } },
        },
      });

      if (!existing) return null;

      const next = await tx.emailRequest.update({
        where: { workRequestId },
        data: {
          emailName: d.emailName,
          subject: d.subject,
          sendDate,
          requestorName: d.requestorName,
          preheader: d.preheader,
          bodyCopy: sanitizeRichTextHtml(d.bodyCopy) || null,
          deptBilled: d.deptBilled,
          sendList: d.sendList,
          sendFrom: d.sendFrom,
          sendBasedOnCustomerPreferences: d.sendBasedOnCustomerPreferences,
          markets: {
            deleteMany: {},
            createMany: { data: d.markets.map((market) => ({ market })) },
          },
          cultures: {
            deleteMany: {},
            createMany: { data: d.cultures.map((cultureCode) => ({ cultureCode })) },
          },
          assets: {
            deleteMany: {},
            create: cleanedAssets.map((asset, orderIndex) => ({
              orderIndex,
              imagePath: asset.imagePath,
              linkTo: asset.linkTo,
            })),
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
          assets: { orderBy: { orderIndex: "asc" } },
          sendListAttachments: { orderBy: { uploadedAt: "desc" } },
        },
      });

      const revision = await createWorkItemRevision(
        {
          workRequestId,
          entityType: "email-campaign",
          entityId: next.id,
          snapshot: buildEmailRequestSnapshot(next),
          changeReason,
        },
        tx
      );

      await logWorkRequestActivity(
        {
          workRequestId,
          action: "work-item.updated",
          entityType: "email-campaign",
          entityId: next.id,
          title: "Email request form updated",
          description: `${next.emailName} saved as version ${revision.version}`,
          metadata: {
            subject: next.subject,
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
      return NextResponse.json({ error: "Email request not found" }, { status: 404 });
    }

    return NextResponse.json(serializeEmailRequest(updated));
  } catch (err) {
    console.error("Update email request error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
