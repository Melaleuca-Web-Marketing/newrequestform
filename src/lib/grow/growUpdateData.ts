import type { Prisma, GrowPage } from "@prisma/client";
import { GROW_LOCALE_CODES, GROW_SLOTS } from "./slotTemplate";

/** Prisma include used everywhere a GrowUpdate is loaded for the UI/payload. */
export const growUpdateInclude = {
  banners: { include: { content: true }, orderBy: [{ page: "asc" }, { displayOrder: "asc" }, { position: "asc" }] },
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
    section: slot.section ?? null,
    displayOrder: slot.position,
    isVisible: true,
    content: {
      create: GROW_LOCALE_CODES.map((locale) => ({ locale, text: null })),
    },
  }));
}

export function missingBannerCreateData(
  existingSlotKeys: Iterable<string>
): Prisma.GrowBannerCreateWithoutGrowUpdateInput[] {
  const existing = new Set(existingSlotKeys);

  return GROW_SLOTS.filter((slot) => !existing.has(slot.slotKey)).map((slot) => ({
    page: slot.page as GrowPage,
    slotKey: slot.slotKey,
    position: slot.position,
    section: slot.section ?? null,
    displayOrder: slot.position,
    isVisible: true,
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
  section: string | null;
  displayOrder: number | null;
  isVisible: boolean;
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
      .sort((a, b) => {
        if (a.page !== b.page) return a.page.localeCompare(b.page);
        return (a.displayOrder ?? a.position) - (b.displayOrder ?? b.position);
      })
      .map((b) => ({
        id: b.id,
        page: b.page,
        slotKey: b.slotKey,
        position: b.position,
        section: b.section,
        displayOrder: b.displayOrder,
        isVisible: b.isVisible,
        size: b.size,
        ctaLabel: b.ctaLabel,
        linkDirection: b.linkDirection,
        imageInfo: b.imageInfo,
        imagePath: b.imagePath,
        content: {
          ...Object.fromEntries(GROW_LOCALE_CODES.map((locale) => [locale, ""])),
          ...Object.fromEntries(b.content.map((c) => [c.locale, c.text ?? ""])),
        },
      })),
  };
}

/** Revision snapshot — the serialized DTO is a stable, readable shape. */
export function buildGrowUpdateSnapshot(item: GrowUpdateWithBanners) {
  return serializeGrowUpdate(item);
}
