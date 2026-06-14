import type { Prisma, GrowPage } from "@prisma/client";
import { GROW_LOCALE_CODES, GROW_SLOTS } from "./slotTemplate";

/** Prisma include used everywhere a GrowUpdate is loaded for the UI/payload. */
export const growUpdateInclude = {
  banners: { include: { content: true }, orderBy: { position: "asc" } },
} satisfies Prisma.GrowUpdateInclude;

export type GrowUpdateWithBanners = Prisma.GrowUpdateGetPayload<{
  include: typeof growUpdateInclude;
}>;

/** Nested create data that seeds every template slot with blank per-locale text. */
export function seedBannerCreateData(): Prisma.GrowBannerCreateWithoutGrowUpdateInput[] {
  return GROW_SLOTS.map((slot) => ({
    page: slot.page as GrowPage,
    slotKey: slot.slotKey,
    position: slot.position,
    content: {
      create: GROW_LOCALE_CODES.map((locale) => ({ locale, text: null })),
    },
  }));
}

export interface GrowBannerDTO {
  id: number;
  page: GrowPage;
  slotKey: string;
  position: number;
  size: string | null;
  ctaLabel: string | null;
  linkDirection: string | null;
  imageInfo: string | null;
  imagePath: string | null;
  /** locale code → text ("" when blank), for easy form binding. */
  content: Record<string, string>;
}

export interface GrowUpdateDTO {
  id: number;
  workRequestId: number;
  goLiveStart: string | null;
  goLiveEnd: string | null;
  designLink: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  banners: GrowBannerDTO[];
}

export function serializeGrowUpdate(item: GrowUpdateWithBanners): GrowUpdateDTO {
  return {
    id: item.id,
    workRequestId: item.workRequestId,
    goLiveStart: item.goLiveStart?.toISOString() ?? null,
    goLiveEnd: item.goLiveEnd?.toISOString() ?? null,
    designLink: item.designLink,
    notes: item.notes,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
    banners: [...item.banners]
      .sort((a, b) => a.position - b.position)
      .map((b) => ({
        id: b.id,
        page: b.page,
        slotKey: b.slotKey,
        position: b.position,
        size: b.size,
        ctaLabel: b.ctaLabel,
        linkDirection: b.linkDirection,
        imageInfo: b.imageInfo,
        imagePath: b.imagePath,
        content: Object.fromEntries(b.content.map((c) => [c.locale, c.text ?? ""])),
      })),
  };
}

/** Revision snapshot — the serialized DTO is a stable, readable shape. */
export function buildGrowUpdateSnapshot(item: GrowUpdateWithBanners) {
  return serializeGrowUpdate(item);
}
