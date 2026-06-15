export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { GrowPage } from "@prisma/client";
import prisma from "../../../../../../../lib/prisma";
import {
  buildGrowUpdateSnapshot,
  growUpdateInclude,
  missingBannerCreateData,
  serializeGrowUpdate,
} from "@/lib/grow/growUpdateData";
import {
  GROW_LOCALE_CODES,
  GROW_UPDATE_CENTER_SECTIONS,
  updateCenterSectionForSlot,
} from "@/lib/grow/slotTemplate";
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

function cleanBoolean(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

function cleanNumber(value: unknown): number | undefined {
  if (value === undefined) return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function cleanSection(value: unknown, slotKey?: string): string | null | undefined {
  if (value === undefined) return slotKey ? updateCenterSectionForSlot(slotKey) : undefined;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  const allowed = new Set(GROW_UPDATE_CENTER_SECTIONS.map((section) => section.id));
  return allowed.has(trimmed as (typeof GROW_UPDATE_CENTER_SECTIONS)[number]["id"]) ? trimmed : null;
}

function cleanPage(value: unknown): GrowPage | null {
  return value === GrowPage.HOME || value === GrowPage.UPDATE_CENTER ? value : null;
}

type BannerInput = {
  id?: number;
  page?: unknown;
  slotKey?: unknown;
  position?: unknown;
  section?: unknown;
  displayOrder?: unknown;
  isVisible?: unknown;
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

    let existing = await prisma.growUpdate.findFirst({
      where: { id: growUpdateId, workRequestId },
      include: { banners: { select: { id: true, slotKey: true } } },
    });
    if (!existing) {
      return NextResponse.json({ error: "GROW update not found" }, { status: 404 });
    }

    const missingBanners = missingBannerCreateData(existing.banners.map((banner) => banner.slotKey));
    if (missingBanners.length > 0) {
      existing = await prisma.growUpdate.update({
        where: { id: growUpdateId },
        data: { banners: { create: missingBanners } },
        include: { banners: { select: { id: true, slotKey: true } } },
      });
    }

    const ownedBannerIds = new Set(existing.banners.map((b) => b.id));
    const ownedSlotKeys = new Set(existing.banners.map((b) => b.slotKey));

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
        const slotKey = typeof banner.slotKey === "string" ? banner.slotKey.trim() : "";
        const id = typeof banner.id === "number" ? banner.id : undefined;
        const isExisting = id !== undefined && ownedBannerIds.has(id);

        let bannerId = isExisting ? id : undefined;

        if (isExisting && bannerId !== undefined) {
          await tx.growBanner.update({
            where: { id: bannerId },
            data: {
              section: cleanSection(banner.section, slotKey),
              displayOrder: cleanNumber(banner.displayOrder),
              isVisible: cleanBoolean(banner.isVisible),
              size: cleanNullable(banner.size),
              ctaLabel: cleanNullable(banner.ctaLabel),
              linkDirection: cleanNullable(banner.linkDirection),
              imageInfo: cleanNullable(banner.imageInfo),
            },
          });
        } else if (slotKey && !ownedSlotKeys.has(slotKey)) {
          const page = cleanPage(banner.page) ?? GrowPage.UPDATE_CENTER;
          const created = await tx.growBanner.create({
            data: {
              growUpdateId,
              page,
              slotKey,
              position: cleanNumber(banner.position) ?? 1000,
              section: cleanSection(banner.section, slotKey),
              displayOrder: cleanNumber(banner.displayOrder),
              isVisible: cleanBoolean(banner.isVisible) ?? true,
              size: cleanNullable(banner.size),
              ctaLabel: cleanNullable(banner.ctaLabel),
              linkDirection: cleanNullable(banner.linkDirection),
              imageInfo: cleanNullable(banner.imageInfo),
              content: {
                create: GROW_LOCALE_CODES.map((locale) => ({
                  locale,
                  text:
                    typeof banner.content?.[locale] === "string" &&
                    banner.content[locale].trim()
                      ? banner.content[locale].trim()
                      : null,
                })),
              },
            },
            select: { id: true, slotKey: true },
          });
          bannerId = created.id;
          ownedBannerIds.add(created.id);
          ownedSlotKeys.add(created.slotKey);
        } else {
          continue;
        }

        if (bannerId !== undefined && isExisting && banner.content && typeof banner.content === "object") {
          for (const [locale, raw] of Object.entries(banner.content)) {
            if (!localeSet.has(locale)) continue;
            const text = typeof raw === "string" && raw.trim() ? raw.trim() : null;
            await tx.growBannerContent.upsert({
              where: { bannerId_locale: { bannerId, locale } },
              update: { text },
              create: { bannerId, locale, text },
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

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string; growId: string }> }
) {
  try {
    const { id, growId } = await params;
    const workRequestId = Number(id);
    const growUpdateId = Number(growId);
    if (!Number.isFinite(workRequestId) || !Number.isFinite(growUpdateId)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    const existing = await prisma.growUpdate.findFirst({
      where: { id: growUpdateId, workRequestId },
      select: {
        id: true,
        banners: { select: { id: true } },
        workRequest: { select: { submissionStatus: true } },
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "GROW update not found" }, { status: 404 });
    }

    if (
      existing.workRequest.submissionStatus === "SUBMITTED" ||
      existing.workRequest.submissionStatus === "PENDING_AUTOMATION"
    ) {
      return NextResponse.json(
        { error: "Submitted work requests cannot remove GROW updates as drafts." },
        { status: 409 }
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.workItemRevision.deleteMany({
        where: {
          workRequestId,
          entityType: "grow-update",
          entityId: String(growUpdateId),
        },
      });

      await tx.growUpdate.delete({
        where: { id: growUpdateId },
      });

      await logWorkRequestActivity(
        {
          workRequestId,
          action: "work-item.removed",
          entityType: "grow-update",
          entityId: growUpdateId,
          title: "GROW update draft removed",
          description: `Removed draft with ${existing.banners.length} banner slots.`,
          metadata: { bannerCount: existing.banners.length },
        },
        tx
      );
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Delete GROW update error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Server error" },
      { status: 500 }
    );
  }
}
