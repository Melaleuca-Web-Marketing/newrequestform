export const runtime = "nodejs";

import { NextResponse } from "next/server";
import prisma from "../../../../../../../lib/prisma";
import {
  buildGrowUpdateSnapshot,
  growUpdateInclude,
  serializeGrowUpdate,
} from "@/lib/grow/growUpdateData";
import { GROW_LOCALE_CODES } from "@/lib/grow/slotTemplate";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import { createWorkItemRevision, normalizeRevisionReason } from "@/lib/workItemRevisions";

function cleanNullable(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function parseDate(value: unknown): Date | null | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !value.trim()) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

type BannerInput = {
  id: number;
  size?: unknown;
  ctaLabel?: unknown;
  linkDirection?: unknown;
  imageInfo?: unknown;
  content?: Record<string, unknown>;
};

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string; growId: string }> }
) {
  try {
    const { id, growId } = await params;
    const workRequestId = Number(id);
    const growUpdateId = Number(growId);
    if (!Number.isFinite(workRequestId) || !Number.isFinite(growUpdateId)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid body" }, { status: 400 });
    }

    const existing = await prisma.growUpdate.findFirst({
      where: { id: growUpdateId, workRequestId },
      include: { banners: { select: { id: true } } },
    });
    if (!existing) {
      return NextResponse.json({ error: "GROW update not found" }, { status: 404 });
    }
    const ownedBannerIds = new Set(existing.banners.map((b) => b.id));

    const meta = (body.meta ?? {}) as Record<string, unknown>;
    const banners = (Array.isArray(body.banners) ? body.banners : []) as BannerInput[];
    const changeReason = normalizeRevisionReason(body.changeReason);
    const localeSet = new Set<string>(GROW_LOCALE_CODES);

    const updated = await prisma.$transaction(async (tx) => {
      // GrowUpdate meta
      await tx.growUpdate.update({
        where: { id: growUpdateId },
        data: {
          goLiveStart: parseDate(meta.goLiveStart),
          goLiveEnd: parseDate(meta.goLiveEnd),
          designLink: cleanNullable(meta.designLink),
          notes: cleanNullable(meta.notes),
        },
      });

      // Per-banner scalar fields + per-locale content
      for (const banner of banners) {
        if (!ownedBannerIds.has(banner.id)) continue;
        await tx.growBanner.update({
          where: { id: banner.id },
          data: {
            size: cleanNullable(banner.size),
            ctaLabel: cleanNullable(banner.ctaLabel),
            linkDirection: cleanNullable(banner.linkDirection),
            imageInfo: cleanNullable(banner.imageInfo),
          },
        });

        if (banner.content && typeof banner.content === "object") {
          for (const [locale, raw] of Object.entries(banner.content)) {
            if (!localeSet.has(locale)) continue;
            const text = typeof raw === "string" && raw.trim() ? raw.trim() : null;
            await tx.growBannerContent.upsert({
              where: { bannerId_locale: { bannerId: banner.id, locale } },
              update: { text },
              create: { bannerId: banner.id, locale, text },
            });
          }
        }
      }

      const next = await tx.growUpdate.findUniqueOrThrow({
        where: { id: growUpdateId },
        include: growUpdateInclude,
      });

      const revision = await createWorkItemRevision(
        {
          workRequestId,
          entityType: "grow-update",
          entityId: growUpdateId,
          snapshot: buildGrowUpdateSnapshot(next),
          changeReason,
        },
        tx
      );

      await logWorkRequestActivity(
        {
          workRequestId,
          action: "work-item.updated",
          entityType: "grow-update",
          entityId: growUpdateId,
          title: "GROW update saved",
          description: `Saved as version ${revision.version}`,
          metadata: { version: revision.version, changeReason },
        },
        tx
      );

      return next;
    });

    return NextResponse.json(serializeGrowUpdate(updated));
  } catch (error) {
    console.error("Update GROW update error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Server error" },
      { status: 500 }
    );
  }
}
