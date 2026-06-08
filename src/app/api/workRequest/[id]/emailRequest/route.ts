import { NextResponse } from "next/server";
import prisma from "../../../../../../lib/prisma";
import { z } from "zod";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import {
  createWorkItemRevision,
  normalizeRevisionReason,
} from "@/lib/workItemRevisions";

const nullifyEmpty = z
  .string()
  .optional()
  .nullable()
  .transform((v) => (v == null || !v.trim() ? null : v.trim()));

const Body = z.object({
  emailName: z.string().min(1, "Email name is required"),
  subject: z.string().min(1, "Subject line is required"),
  sendDateYMD: nullifyEmpty,
  preheader: nullifyEmpty,
  bodyCopy: nullifyEmpty,
  deptBilled: nullifyEmpty,
  sendList: nullifyEmpty,
  sendFrom: nullifyEmpty,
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
    include: { markets: true, cultures: true, assets: { orderBy: { orderIndex: "asc" } } },
  });

  return NextResponse.json(emailRequest);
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

    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid body", details: parsed.error.flatten() }, { status: 400 });
    }

    const d = parsed.data;
    const sendDate = d.sendDateYMD ? new Date(`${d.sendDateYMD}T12:00:00.000Z`) : null;
    const cleanedAssets = d.assets.filter((a) => a.imagePath || a.linkTo);

    const created = await prisma.$transaction(async (tx) => {
      const email = await tx.emailRequest.create({
        data: {
          workRequestId,
          emailName: d.emailName,
          subject: d.subject,
          sendDate,
          preheader: d.preheader,
          bodyCopy: d.bodyCopy,
          deptBilled: d.deptBilled,
          sendList: d.sendList,
          sendFrom: d.sendFrom,
          markets: { createMany: { data: d.markets.map((m) => ({ market: m })) } },
          cultures: { createMany: { data: d.cultures.map((c) => ({ cultureCode: c })) } },
          assets: {
            create: cleanedAssets.map((a, i) => ({
              orderIndex: i,
              imagePath: a.imagePath,
              linkTo: a.linkTo,
            })),
          },
        },
        include: { markets: true, cultures: true, assets: true },
      });

      const revision = await createWorkItemRevision(
        {
          workRequestId,
          entityType: "email-campaign",
          entityId: email.id,
          snapshot: email,
          changeReason: "Initial email campaign",
        },
        tx
      );

      await logWorkRequestActivity(
        {
          workRequestId,
          action: "work-item.created",
          entityType: "email-campaign",
          entityId: email.id,
          title: "Email campaign added",
          description: email.emailName,
          metadata: {
            subject: email.subject,
            markets: email.markets.map((market) => market.market),
            cultures: email.cultures.map((culture) => culture.cultureCode),
            assetCount: email.assets.length,
            version: revision.version,
          },
        },
        tx
      );

      return email;
    });

    return NextResponse.json(created, { status: 201 });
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

    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid body", details: parsed.error.flatten() }, { status: 400 });
    }

    const d = parsed.data;
    const sendDate = d.sendDateYMD ? new Date(`${d.sendDateYMD}T12:00:00.000Z`) : null;
    const cleanedAssets = d.assets.filter((a) => a.imagePath || a.linkTo);
    const changeReason = normalizeRevisionReason(d.changeReason);

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.emailRequest.findUnique({
        where: { workRequestId },
        include: {
          markets: true,
          cultures: true,
          assets: { orderBy: { orderIndex: "asc" } },
        },
      });

      if (!existing) return null;

      const next = await tx.emailRequest.update({
        where: { workRequestId },
        data: {
          emailName: d.emailName,
          subject: d.subject,
          sendDate,
          preheader: d.preheader,
          bodyCopy: d.bodyCopy,
          deptBilled: d.deptBilled,
          sendList: d.sendList,
          sendFrom: d.sendFrom,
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
        },
        include: {
          markets: true,
          cultures: true,
          assets: { orderBy: { orderIndex: "asc" } },
        },
      });

      const revision = await createWorkItemRevision(
        {
          workRequestId,
          entityType: "email-campaign",
          entityId: next.id,
          snapshot: next,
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
          title: "Email campaign updated",
          description: `${next.emailName} saved as version ${revision.version}`,
          metadata: {
            subject: next.subject,
            version: revision.version,
            changeReason,
          },
        },
        tx
      );

      return next;
    });

    if (!updated) {
      return NextResponse.json({ error: "Email request not found" }, { status: 404 });
    }

    return NextResponse.json({
      ...updated,
      sendDate: updated.sendDate?.toISOString() ?? null,
    });
  } catch (err) {
    console.error("Update email request error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
