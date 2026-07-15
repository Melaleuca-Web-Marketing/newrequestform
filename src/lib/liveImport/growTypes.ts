import type { GrowPageKey, GrowUpdateCenterSection } from "@/lib/grow/slotTemplate";

export type GrowImportMeta = {
  goLiveStart?: string | null;
  goLiveEnd?: string | null;
  designLink?: string | null;
  notes?: string | null;
};

export type GrowLiveImportBanner = {
  page: GrowPageKey;
  slotKey: string;
  label: string;
  section: GrowUpdateCenterSection | null;
  position: number | null;
  displayOrder: number | null;
  isVisible: boolean;
  size: string | null;
  ctaLabel: string | null;
  linkDirection: string | null;
  imageInfo: string | null;
  imagePath: string | null;
  content: Record<string, string>;
};

export type GrowLiveImportUnmapped = {
  page: GrowPageKey;
  label: string;
  reason: string;
  preview: string;
  imageInfo: string | null;
  section: GrowUpdateCenterSection | null;
  ctaLabel: string | null;
  linkDirection: string | null;
  content: Record<string, string>;
};

export type GrowLiveImportResult = {
  importedAt: string;
  source?: "live" | "word";
  fileName?: string;
  meta?: GrowImportMeta;
  pages: {
    HOME: GrowLiveImportBanner[];
    UPDATE_CENTER: GrowLiveImportBanner[];
  };
  unmapped: GrowLiveImportUnmapped[];
};
