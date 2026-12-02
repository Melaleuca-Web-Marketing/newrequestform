import { NextResponse } from "next/server";
import prisma from "../../../../../../lib/prisma";
import { z } from "zod";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import {
  createWorkItemRevision,
  normalizeRevisionReason,
} from "@/lib/workItemRevisions";
import {
  buildSmsNotificationSnapshot,
  serializeSmsNotification,
  storeSmsSendListAttachment,
} from "@/lib/smsNotificationFiles";

const MARKET_VALUES = ["US", "CA", "MX", "GB", "IE", "NL", "DE", "PL", "LT"] as const;
const DELIVERY_METHODS = ["SMS", "PUSH", "PUSH_SMS_FALLBACK", "SMS_AND_PUSH"] as const;

const nullifyEmpty = z
  .string()
  .optional()
  .nullable()
  .transform((v) => (v == null || !v.trim() ? null : v.trim()));

const Body = z.object({
  campaignName: z.string().min(1, "Campaign name is required"),
  deliveryMethod: z.enum(DELIVERY_METHODS).default("SMS"),
  bodyCopy: z.string().max(160, "SMS body copy must be 160 characters or fewer").default(""),
  pushTitle: nullifyEmpty,
  pushSubtitle: nullifyEmpty,
  pushBodyCopy: z.string().max(160, "Push body copy must be 160 characters or fewer").default(""),
  pushCtaLink: nullifyEmpty,
  sendDate: nullifyEmpty,
  requestorName: nullifyEmpty,
  sendList: nullifyEmpty,
  smsNeeded: nullifyEmpty,
  title: nullifyEmpty,
  subtitle: nullifyEmpty,
  ctaLink: nullifyEmpty,
  markets: z
    .array(z.enum(MARKET_VALUES))
    .default([])
    .transform((arr) => Array.from(new Set(arr))),
  cultures: z
    .array(z.string())
    .default([])
    .transform((arr) =>
      Array.from(new Set(arr.map((s) => s.trim()).filter(Boolean)))
    ),
  messageVariants: z
    .array(z.object({
      market: z.enum(MARKET_VALUES),
      title: nullifyEmpty,
      subtitle: nullifyEmpty,
      bodyCopy: z.string().max(160, "SMS body copy must be 160 characters or fewer").default(""),
      ctaLink: nullifyEmpty,
      pushTitle: nullifyEmpty,
      pushSubtitle: nullifyEmpty,
      pushBodyCopy: z.string().max(160, "Push body copy must be 160 characters or fewer").default(""),
      pushCtaLink: nullifyEmpty,
    }))
    .optional(),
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

function cleanMessageVariants(
  variants: z.infer<typeof Body>["messageVariants"],
  markets: z.infer<typeof Body>["markets"],
  deliveryMethod: z.infer<typeof Body>["deliveryMethod"]
) {
  const selectedMarkets = new Set(markets);
  const seenMarkets = new Set<string>();

  return (variants ?? [])
    .map((variant) => ({
      ...variant,
      bodyCopy: variant.bodyCopy.trim(),
    }))
    .filter((variant) => {
      const hasSms = deliveryMethod !== "PUSH" && Boolean(variant.bodyCopy.trim());
      const hasPush = deliveryMethod !== "SMS" && Boolean(variant.pushBodyCopy.trim());
      if (!selectedMarkets.has(variant.market) || seenMarkets.has(variant.market) || (!hasSms && !hasPush)) {
        return false;
      }
      seenMarkets.add(variant.market);
      return true;
    });
}

function validateDeliveryContent(data: z.infer<typeof Body>) {
  const needsSms = data.deliveryMethod !== "PUSH";
  const needsPush = data.deliveryMethod !== "SMS";
  const errors: string[] = [];

  if (needsSms && !data.bodyCopy.trim()) errors.push("SMS body copy is required.");
  if (needsPush && !data.pushBodyCopy.trim()) errors.push("Push body copy is required.");
  return errors;
}

async function parseRequest(req: Request) {
  const contentType = req.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    return {
      raw: {
        campaignName: form.get("campaignName"),
        deliveryMethod: form.get("deliveryMethod") || "SMS",
        bodyCopy: form.get("bodyCopy") || "",
        pushTitle: form.get("pushTitle"),
        pushSubtitle: form.get("pushSubtitle"),
        pushBodyCopy: form.get("pushBodyCopy") || "",
        pushCtaLink: form.get("pushCtaLink"),
        sendDate: form.get("sendDate"),
        requestorName: form.get("requestorName"),
        sendList: form.get("sendList"),
        smsNeeded: form.get("smsNeeded"),
        title: form.get("title"),
        subtitle: form.get("subtitle"),
        ctaLink: form.get("ctaLink"),
        markets: parseJsonArray(form.get("markets")),
        cultures: parseJsonArray(form.get("cultures")),
        ...(form.has("messageVariants")
          ? { messageVariants: parseJsonArray(form.get("messageVariants")) }
          : {}),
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

  const smsNotification = await prisma.smsNotification.findUnique({
    where: { workRequestId },
    include: {
      markets: true,
      cultures: true,
      messageVariants: { orderBy: { market: "asc" } },
      sendListAttachments: { orderBy: { uploadedAt: "desc" } },
    },
  });

  return NextResponse.json(
    smsNotification ? serializeSmsNotification(smsNotification) : null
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

    const existing = await prisma.smsNotification.findUnique({
      where: { workRequestId },
    });
    if (existing) {
      return NextResponse.json(
        { error: "SMS notification already exists for this work request" },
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
    const deliveryErrors = validateDeliveryContent(d);
    if (deliveryErrors.length) {
      return NextResponse.json({ error: deliveryErrors[0] }, { status: 400 });
    }
    const messageVariants = cleanMessageVariants(d.messageVariants, d.markets, d.deliveryMethod);
    const storedSendListFiles = await Promise.all(
      requestPayload.sendListFiles.map((file) =>
        storeSmsSendListAttachment({ workRequestId, file })
      )
    );

    const created = await prisma.$transaction(async (tx) => {
      const sms = await tx.smsNotification.create({
        data: {
          workRequestId,
          campaignName: d.campaignName,
          deliveryMethod: d.deliveryMethod,
          sendDate: parseSendDate(d.sendDate),
          requestorName: d.requestorName,
          sendList: d.sendList,
          smsNeeded: d.smsNeeded,
          title: d.title,
          subtitle: d.subtitle,
          bodyCopy: d.bodyCopy.trim(),
          ctaLink: d.ctaLink,
          pushTitle: d.pushTitle,
          pushSubtitle: d.pushSubtitle,
          pushBodyCopy: d.pushBodyCopy.trim() || null,
          pushCtaLink: d.pushCtaLink,
          markets: { createMany: { data: d.markets.map((m) => ({ market: m })) } },
          cultures: { createMany: { data: d.cultures.map((c) => ({ cultureCode: c })) } },
          messageVariants: {
            create: messageVariants.map((variant) => ({
              market: variant.market,
              title: variant.title,
              subtitle: variant.subtitle,
              bodyCopy: variant.bodyCopy,
              ctaLink: variant.ctaLink,
              pushTitle: variant.pushTitle,
              pushSubtitle: variant.pushSubtitle,
              pushBodyCopy: variant.pushBodyCopy.trim() || null,
              pushCtaLink: variant.pushCtaLink,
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
          messageVariants: { orderBy: { market: "asc" } },
          sendListAttachments: { orderBy: { uploadedAt: "desc" } },
        },
      });

      const revision = await createWorkItemRevision(
        {
          workRequestId,
          entityType: "sms-notification",
          entityId: sms.id,
          snapshot: buildSmsNotificationSnapshot(sms),
          changeReason: "Initial SMS notification",
        },
        tx
      );

      await logWorkRequestActivity(
        {
          workRequestId,
          action: "work-item.created",
          entityType: "sms-notification",
          entityId: sms.id,
          title: "SMS notification added",
          description: sms.campaignName,
          metadata: {
            markets: sms.markets.map((market) => market.market),
            cultures: sms.cultures.map((culture) => culture.cultureCode),
            characterCount: sms.bodyCopy.length,
            messageVariantCount: sms.messageVariants.length,
            sendListAttachmentCount: sms.sendListAttachments.length,
            version: revision.version,
          },
        },
        tx
      );

      return sms;
    });

    return NextResponse.json(serializeSmsNotification(created), { status: 201 });
  } catch (err) {
    console.error("Create SMS notification error:", err);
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
    const deliveryErrors = validateDeliveryContent(d);
    if (deliveryErrors.length) {
      return NextResponse.json({ error: deliveryErrors[0] }, { status: 400 });
    }
    const changeReason = normalizeRevisionReason(d.changeReason);
    const shouldUpdateMessageVariants = d.messageVariants !== undefined;
    const messageVariants = cleanMessageVariants(d.messageVariants, d.markets, d.deliveryMethod);
    const storedSendListFiles = await Promise.all(
      requestPayload.sendListFiles.map((file) =>
        storeSmsSendListAttachment({ workRequestId, file })
      )
    );

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.smsNotification.findUnique({
        where: { workRequestId },
      });

      if (!existing) return null;

      const next = await tx.smsNotification.update({
        where: { workRequestId },
        data: {
          campaignName: d.campaignName,
          deliveryMethod: d.deliveryMethod,
          sendDate: parseSendDate(d.sendDate),
          requestorName: d.requestorName,
          sendList: d.sendList,
          smsNeeded: d.smsNeeded,
          title: d.title,
          subtitle: d.subtitle,
          bodyCopy: d.bodyCopy.trim(),
          ctaLink: d.ctaLink,
          pushTitle: d.pushTitle,
          pushSubtitle: d.pushSubtitle,
          pushBodyCopy: d.pushBodyCopy.trim() || null,
          pushCtaLink: d.pushCtaLink,
          markets: {
            deleteMany: {},
            createMany: { data: d.markets.map((market) => ({ market })) },
          },
          cultures: {
            deleteMany: {},
            createMany: { data: d.cultures.map((cultureCode) => ({ cultureCode })) },
          },
          ...(shouldUpdateMessageVariants
            ? {
                messageVariants: {
                  deleteMany: {},
                  create: messageVariants.map((variant) => ({
                    market: variant.market,
                    title: variant.title,
                    subtitle: variant.subtitle,
                    bodyCopy: variant.bodyCopy,
                    ctaLink: variant.ctaLink,
                    pushTitle: variant.pushTitle,
                    pushSubtitle: variant.pushSubtitle,
                    pushBodyCopy: variant.pushBodyCopy.trim() || null,
                    pushCtaLink: variant.pushCtaLink,
                  })),
                },
              }
            : {}),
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
          messageVariants: { orderBy: { market: "asc" } },
          sendListAttachments: { orderBy: { uploadedAt: "desc" } },
        },
      });

      const revision = await createWorkItemRevision(
        {
          workRequestId,
          entityType: "sms-notification",
          entityId: next.id,
          snapshot: buildSmsNotificationSnapshot(next),
          changeReason,
        },
        tx
      );

      await logWorkRequestActivity(
        {
          workRequestId,
          action: "work-item.updated",
          entityType: "sms-notification",
          entityId: next.id,
          title: "SMS notification updated",
          description: `${next.campaignName} saved as version ${revision.version}`,
          metadata: {
            version: revision.version,
            changeReason,
            characterCount: next.bodyCopy.length,
            messageVariantCount: next.messageVariants.length,
            addedSendListAttachmentCount: storedSendListFiles.length,
          },
        },
        tx
      );

      return next;
    });

    if (!updated) {
      return NextResponse.json({ error: "SMS notification not found" }, { status: 404 });
    }

    return NextResponse.json(serializeSmsNotification(updated));
  } catch (err) {
    console.error("Update SMS notification error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
