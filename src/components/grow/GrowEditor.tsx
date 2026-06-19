"use client";

import { useMemo, useState, type FocusEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  FileText,
  Home,
  Image as ImageIcon,
  Languages,
  LayoutDashboard,
  Link2,
  Loader2,
  PanelTop,
  Plus,
  Rows3,
  ShieldCheck,
  Trash2,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import RichTextEditor from "@/components/ui/rich-text-editor";
import {
  GROW_LOCALE_CODES,
  GROW_LOCALES,
  GROW_PAGES,
  GROW_UPDATE_CENTER_SECTIONS,
  findSlot,
  slotsForPage,
  updateCenterSectionForSlot,
  type GrowPageKey,
  type GrowSlot,
  type GrowUpdateCenterSection,
} from "@/lib/grow/slotTemplate";
import type { GrowUpdateDTO, GrowBannerDTO } from "@/lib/grow/growUpdateData";
import GrowPreviewPane from "./GrowPreviewPane";

const DETAILS_MARKER = "<!-- GROW_DETAILS -->";
const UPDATE_CENTER_HERO_SLOT = "video-player";

type GrowQaSeverity = "error" | "warning" | "info";

type GrowQaFinding = {
  severity: GrowQaSeverity;
  title: string;
  detail: string;
  page?: GrowPageKey;
  slotKey?: string;
  locale?: string;
};

type GrowQaResult = {
  findings: GrowQaFinding[];
  counts: Record<GrowQaSeverity, number>;
};

const PAGE_DETAILS: Record<
  GrowPageKey,
  { eyebrow: string; title: string; description: string; icon: typeof Home }
> = {
  HOME: {
    eyebrow: "GROW Home Page",
    title: "Homepage banners and cards",
    description: "Edit the top banner, hero carousel, monthly incentive cards, and homepage promo tiles.",
    icon: Home,
  },
  UPDATE_CENTER: {
    eyebrow: "Update Center",
    title: "Monthly update content",
    description: "Manage the video header and reusable content blocks grouped by Promotions, Business Updates, and Product Updates.",
    icon: FileText,
  },
};

const HOME_EDITOR_SECTIONS = [
  {
    id: "top",
    title: "Top Banner",
    description: "Slim sitewide message above the hero carousel.",
    icon: PanelTop,
    matches: (slot: GrowSlot) => slot.slotKey === "top-banner",
  },
  {
    id: "hero",
    title: "Hero Carousel",
    description: "Primary carousel slides. Focusing a slide pauses preview autoplay.",
    icon: Video,
    matches: (slot: GrowSlot) => slot.slotKey.startsWith("hero-"),
  },
  {
    id: "monthly",
    title: "Monthly Incentives",
    description: "Three variable promo cards shown below the dashboard row.",
    icon: Rows3,
    matches: (slot: GrowSlot) => slot.slotKey.startsWith("monthly-incentives"),
  },
  {
    id: "dashboard",
    title: "Dashboard Tiles",
    description: "Additional homepage content tiles and links.",
    icon: LayoutDashboard,
    matches: (slot: GrowSlot) =>
      slot.slotKey !== "top-banner" &&
      !slot.slotKey.startsWith("hero-") &&
      !slot.slotKey.startsWith("monthly-incentives"),
  },
];

function splitDetailsContent(value: string) {
  const index = value.indexOf(DETAILS_MARKER);
  if (index === -1) {
    return { summary: value, details: "" };
  }

  return {
    summary: value.slice(0, index),
    details: value.slice(index + DETAILS_MARKER.length),
  };
}

function joinDetailsContent(summary: string, details: string) {
  return details.trim() ? `${summary}${DETAILS_MARKER}${details}` : summary;
}

function sectionForBanner(banner: GrowBannerDTO): GrowUpdateCenterSection {
  const persisted = banner.section;
  if (persisted && GROW_UPDATE_CENTER_SECTIONS.some((section) => section.id === persisted)) {
    return persisted as GrowUpdateCenterSection;
  }

  return updateCenterSectionForSlot(banner.slotKey) ?? "PROMOTIONS";
}

function orderForBanner(banner: GrowBannerDTO) {
  return banner.displayOrder ?? banner.position;
}

function sortedUpdateCenterBlocks(banners: GrowBannerDTO[]) {
  return banners
    .filter((banner) => banner.page === "UPDATE_CENTER")
    .filter((banner) => banner.slotKey !== UPDATE_CENTER_HERO_SLOT)
    .filter((banner) => banner.isVisible !== false)
    .sort((a, b) => orderForBanner(a) - orderForBanner(b));
}

function plainText(value: string | null | undefined) {
  return (value ?? "")
    .replace(new RegExp(DETAILS_MARKER, "g"), " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hasValue(value: string | null | undefined) {
  return Boolean((value ?? "").trim());
}

function hasUrlLikeValue(value: string | null | undefined) {
  const trimmed = (value ?? "").trim();
  return /^https?:\/\//i.test(trimmed) || trimmed.startsWith("/") || trimmed.startsWith("#");
}

function bannerDisplayName(banner: GrowBannerDTO) {
  return findSlot(banner.slotKey)?.label ?? (banner.slotKey.startsWith("custom-") ? "Custom block" : banner.slotKey);
}

function evaluateGrowQa({
  banners,
  meta,
}: {
  banners: GrowBannerDTO[];
  meta: { goLiveStart: string; goLiveEnd: string; designLink: string; notes: string };
}): GrowQaResult {
  const findings: GrowQaFinding[] = [];
  const activeBanners = banners.filter((banner) => banner.isVisible !== false);

  if (!meta.goLiveStart) {
    findings.push({
      severity: "error",
      title: "Go-live start is missing",
      detail: "Add a start date so the implementation team knows when this content should appear.",
    });
  }

  if (!meta.goLiveEnd) {
    findings.push({
      severity: "warning",
      title: "Go-live end is missing",
      detail: "If this update is temporary, add an end date. Leave it blank only when the content is ongoing.",
    });
  }

  if (meta.goLiveStart && meta.goLiveEnd && meta.goLiveEnd < meta.goLiveStart) {
    findings.push({
      severity: "error",
      title: "Go-live end is before the start date",
      detail: "Adjust the date range before handing this request off.",
    });
  }

  if (!hasValue(meta.designLink)) {
    findings.push({
      severity: "info",
      title: "Design link is empty",
      detail: "Add a Figma, DAM, SharePoint, or ticket link if creative reference exists.",
    });
  } else if (!hasUrlLikeValue(meta.designLink)) {
    findings.push({
      severity: "warning",
      title: "Design link may not be clickable",
      detail: "Use a full URL, root-relative path, or anchor link.",
    });
  }

  for (const banner of activeBanners) {
    const slot = findSlot(banner.slotKey);
    const label = bannerDisplayName(banner);
    const isImageSlot = Boolean(slot?.image || banner.page === "UPDATE_CENTER");
    const enUsText = plainText(banner.content["en-US"]);
    const currentLocalesWithText = GROW_LOCALES.filter((localeItem) =>
      plainText(banner.content[localeItem.code])
    );

    if (banner.page === "HOME" && banner.slotKey === "top-banner" && currentLocalesWithText.length === 0) {
      findings.push({
        severity: "info",
        title: "Top banner is empty",
        detail: "The preview will show the placeholder top banner slot until copy is added.",
        page: "HOME",
        slotKey: banner.slotKey,
        locale: "en-US",
      });
      continue;
    }

    if (currentLocalesWithText.length === 0) {
      findings.push({
        severity: "warning",
        title: `${label} has no copy`,
        detail: "Add copy or remove the block if it should not be part of this update.",
        page: banner.page ?? slot?.page,
        slotKey: banner.slotKey,
        locale: "en-US",
      });
    }

    if (enUsText) {
      const missingLocales = GROW_LOCALES.filter((localeItem) => {
        if (localeItem.code === "en-US") return false;
        return !plainText(banner.content[localeItem.code]);
      });
      if (missingLocales.length > 0) {
        findings.push({
          severity: "warning",
          title: `${label} is missing translations`,
          detail: `Missing ${missingLocales.map((localeItem) => localeItem.short).join(", ")}.`,
          page: banner.page ?? slot?.page,
          slotKey: banner.slotKey,
          locale: missingLocales[0]?.code,
        });
      }
    }

    if (isImageSlot && !hasValue(banner.imageInfo) && !hasValue(banner.imagePath)) {
      findings.push({
        severity: "info",
        title: `${label} is using placeholder artwork`,
        detail: "Add an image path or confirm the existing fallback artwork is acceptable.",
        page: banner.page ?? slot?.page,
        slotKey: banner.slotKey,
      });
    }

    if (hasValue(banner.ctaLabel) && !hasValue(banner.linkDirection)) {
      findings.push({
        severity: "warning",
        title: `${label} has CTA text without a link`,
        detail: "Add the destination path or remove the CTA label.",
        page: banner.page ?? slot?.page,
        slotKey: banner.slotKey,
      });
    }

    if (hasValue(banner.linkDirection) && !hasUrlLikeValue(banner.linkDirection)) {
      findings.push({
        severity: "warning",
        title: `${label} link may not be clickable`,
        detail: "Use a full URL, root-relative path, or anchor link.",
        page: banner.page ?? slot?.page,
        slotKey: banner.slotKey,
      });
    }

    if (banner.page === "UPDATE_CENTER") {
      const split = splitDetailsContent(banner.content["en-US"] ?? "");
      const hasDetails = Boolean(plainText(split.details));
      if (hasDetails && !hasValue(banner.ctaLabel)) {
        findings.push({
          severity: "warning",
          title: `${label} has expanded Details content without button text`,
          detail: "Add a Details button label so users know the card expands.",
          page: "UPDATE_CENTER",
          slotKey: banner.slotKey,
        });
      }
    }
  }

  for (const section of GROW_UPDATE_CENTER_SECTIONS) {
    const blockCount = sortedUpdateCenterBlocks(activeBanners).filter(
      (banner) => sectionForBanner(banner) === section.id
    ).length;
    if (blockCount === 0) {
      findings.push({
        severity: "info",
        title: `${section.label} has no blocks`,
        detail: "This section will be omitted from the Update Center preview unless a block is added.",
        page: "UPDATE_CENTER",
      });
    }
  }

  return {
    findings,
    counts: {
      error: findings.filter((finding) => finding.severity === "error").length,
      warning: findings.filter((finding) => finding.severity === "warning").length,
      info: findings.filter((finding) => finding.severity === "info").length,
    },
  };
}

export default function GrowEditor({
  initial,
  requestId,
}: {
  initial: GrowUpdateDTO;
  requestId: number;
}) {
  const router = useRouter();
  const [banners, setBanners] = useState<GrowBannerDTO[]>(initial.banners);
  const [meta, setMeta] = useState({
    goLiveStart: initial.goLiveStart?.slice(0, 10) ?? "",
    goLiveEnd: initial.goLiveEnd?.slice(0, 10) ?? "",
    designLink: initial.designLink ?? "",
    notes: initial.notes ?? "",
  });
  const [page, setPage] = useState<GrowPageKey>("HOME");
  const [locale, setLocale] = useState<string>(GROW_LOCALES[0].code);
  const [focusedSlotKey, setFocusedSlotKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const pageBanners = slotsForPage(page).map((slot) => ({
    slot,
    banner: banners.find((b) => b.slotKey === slot.slotKey),
  }));

  const updateCenterHero = banners.find((banner) => banner.slotKey === UPDATE_CENTER_HERO_SLOT);

  const updateBlocksBySection = useMemo(() => {
    const grouped = new Map<GrowUpdateCenterSection, GrowBannerDTO[]>();
    for (const section of GROW_UPDATE_CENTER_SECTIONS) {
      grouped.set(section.id, []);
    }

    for (const banner of sortedUpdateCenterBlocks(banners)) {
      grouped.get(sectionForBanner(banner))?.push(banner);
    }

    return grouped;
  }, [banners]);

  const pageCounts = useMemo(
    () => ({
      HOME: slotsForPage("HOME").length,
      UPDATE_CENTER:
        1 + sortedUpdateCenterBlocks(banners).length,
    }),
    [banners]
  );

  const currentPageDetails = PAGE_DETAILS[page];
  const CurrentPageIcon = currentPageDetails.icon;
  const currentLocale = GROW_LOCALES.find((l) => l.code === locale) ?? GROW_LOCALES[0];
  const qaResult = useMemo(() => evaluateGrowQa({ banners, meta }), [banners, meta]);

  function focusQaFinding(finding: GrowQaFinding) {
    if (finding.page) setPage(finding.page);
    if (finding.locale) setLocale(finding.locale);
    if (finding.slotKey) {
      setFocusedSlotKey(finding.slotKey);
      window.setTimeout(() => {
        const slotControl = document.querySelector(`[data-grow-editor-slot="${finding.slotKey}"]`);
        slotControl?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 50);
    }
  }

  function qaSummaryText() {
    if (qaResult.findings.length === 0) return "All checks passed.";
    const parts = [];
    if (qaResult.counts.error) parts.push(`${qaResult.counts.error} error${qaResult.counts.error === 1 ? "" : "s"}`);
    if (qaResult.counts.warning) parts.push(`${qaResult.counts.warning} warning${qaResult.counts.warning === 1 ? "" : "s"}`);
    if (qaResult.counts.info) parts.push(`${qaResult.counts.info} note${qaResult.counts.info === 1 ? "" : "s"}`);
    return parts.join(", ");
  }

  function patchBanner(slotKey: string, patch: Partial<GrowBannerDTO>) {
    setSaved(false);
    setBanners((prev) =>
      prev.map((banner) => (banner.slotKey === slotKey ? { ...banner, ...patch } : banner))
    );
  }

  function patchText(slotKey: string, text: string) {
    setSaved(false);
    setBanners((prev) =>
      prev.map((banner) =>
        banner.slotKey === slotKey
          ? { ...banner, content: { ...banner.content, [locale]: text } }
          : banner
      )
    );
  }

  function patchSplitText(slotKey: string, patch: { summary?: string; details?: string }) {
    setSaved(false);
    setBanners((prev) =>
      prev.map((banner) => {
        if (banner.slotKey !== slotKey) return banner;
        const current = splitDetailsContent(banner.content[locale] ?? "");
        return {
          ...banner,
          content: {
            ...banner.content,
            [locale]: joinDetailsContent(
              patch.summary ?? current.summary,
              patch.details ?? current.details
            ),
          },
        };
      })
    );
  }

  function normalizeSectionOrders(sectionId: GrowUpdateCenterSection, source: GrowBannerDTO[]) {
    const sectionBlocks = sortedUpdateCenterBlocks(source).filter(
      (banner) => sectionForBanner(banner) === sectionId
    );
    const orderMap = new Map(sectionBlocks.map((banner, index) => [banner.slotKey, index + 1]));

    return source.map((banner) =>
      orderMap.has(banner.slotKey) ? { ...banner, displayOrder: orderMap.get(banner.slotKey)! } : banner
    );
  }

  function moveBlock(slotKey: string, direction: -1 | 1) {
    setSaved(false);
    setBanners((prev) => {
      const current = prev.find((banner) => banner.slotKey === slotKey);
      if (!current) return prev;

      const sectionId = sectionForBanner(current);
      const ordered = sortedUpdateCenterBlocks(prev).filter(
        (banner) => sectionForBanner(banner) === sectionId
      );
      const index = ordered.findIndex((banner) => banner.slotKey === slotKey);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= ordered.length) return prev;

      const reordered = [...ordered];
      [reordered[index], reordered[nextIndex]] = [reordered[nextIndex], reordered[index]];
      const orderMap = new Map(reordered.map((banner, order) => [banner.slotKey, order + 1]));

      return prev.map((banner) =>
        orderMap.has(banner.slotKey) ? { ...banner, displayOrder: orderMap.get(banner.slotKey)! } : banner
      );
    });
  }

  function moveBlockToSection(slotKey: string, sectionId: GrowUpdateCenterSection) {
    setSaved(false);
    setBanners((prev) => {
      const nextOrder =
        Math.max(
          0,
          ...sortedUpdateCenterBlocks(prev)
            .filter((banner) => sectionForBanner(banner) === sectionId)
            .map(orderForBanner)
        ) + 1;
      const moved = prev.map((banner) =>
        banner.slotKey === slotKey ? { ...banner, section: sectionId, displayOrder: nextOrder } : banner
      );

      return normalizeSectionOrders(sectionId, moved);
    });
  }

  function removeBlock(slotKey: string) {
    setSaved(false);
    setBanners((prev) => {
      const current = prev.find((banner) => banner.slotKey === slotKey);
      if (!current) return prev;

      if (current.id < 0) {
        return prev.filter((banner) => banner.slotKey !== slotKey);
      }

      return prev.map((banner) =>
        banner.slotKey === slotKey ? { ...banner, isVisible: false } : banner
      );
    });
    if (focusedSlotKey === slotKey) setFocusedSlotKey(null);
  }

  function addBlock(sectionId: GrowUpdateCenterSection) {
    setSaved(false);
    const timestamp = Date.now();
    const sectionBlocks = sortedUpdateCenterBlocks(banners).filter(
      (banner) => sectionForBanner(banner) === sectionId
    );
    const nextPosition =
      Math.max(1000, ...banners.filter((banner) => banner.page === "UPDATE_CENTER").map((banner) => banner.position)) +
      1;
    const nextOrder = Math.max(0, ...sectionBlocks.map(orderForBanner)) + 1;

    setBanners((prev) => [
      ...prev,
      {
        id: -timestamp,
        page: "UPDATE_CENTER",
        slotKey: `custom-${sectionId.toLowerCase()}-${timestamp}`,
        position: nextPosition,
        section: sectionId,
        displayOrder: nextOrder,
        isVisible: true,
        size: null,
        ctaLabel: null,
        linkDirection: null,
        imageInfo: null,
        imagePath: null,
        content: Object.fromEntries(GROW_LOCALE_CODES.map((code) => [code, ""])),
      },
    ]);
  }

  function clearFocusedSlotIfLeavingCard(event: FocusEvent<HTMLDivElement>) {
    const nextFocusedElement = event.relatedTarget;
    if (!nextFocusedElement || !event.currentTarget.contains(nextFocusedElement as Node)) {
      setFocusedSlotKey(null);
    }
  }

  async function save() {
    setSaving(true);
    try {
      const res = await fetch(`/api/workRequest/${requestId}/growUpdate/${initial.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          meta,
          banners: banners.map((banner) => ({
            id: banner.id,
            page: banner.page,
            slotKey: banner.slotKey,
            position: banner.position,
            section: banner.section,
            displayOrder: banner.displayOrder,
            isVisible: banner.isVisible,
            size: banner.size,
            ctaLabel: banner.ctaLabel,
            linkDirection: banner.linkDirection,
            imageInfo: banner.imageInfo,
            content: banner.content,
          })),
        }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      const next = (await res.json()) as GrowUpdateDTO;
      setBanners(next.banners);
      setSaved(true);
      toast.success("GROW update saved.");
    } catch (e) {
      toast.error((e as Error)?.message || "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  function renderHomeSlotEditor({ slot, banner }: { slot: GrowSlot; banner?: GrowBannerDTO }) {
      if (!banner) return null;

      return (
        <div
          key={slot.slotKey}
          data-grow-editor-slot={slot.slotKey}
          className="rounded-lg border bg-background p-4 shadow-sm"
          onFocus={() => setFocusedSlotKey(slot.slotKey)}
          onBlur={clearFocusedSlotIfLeavingCard}
        >
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <span className="text-sm font-semibold">{slot.label}</span>
              {slot.hint && <p className="mt-0.5 text-xs text-muted-foreground">{slot.hint}</p>}
            </div>
            <span className="rounded-full border bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
              Pos {slot.position + 1}
            </span>
          </div>
          <div className="mb-1 flex items-center justify-between gap-3">
            <label className="text-xs font-medium uppercase text-muted-foreground">
              Banner copy
            </label>
            <span className="text-xs text-muted-foreground">
              {currentLocale.label}
            </span>
          </div>
          <Textarea
            value={banner.content[locale] ?? ""}
            onChange={(e) => patchText(slot.slotKey, e.target.value)}
            placeholder="Enter copy shown in this slot"
            className="min-h-16 text-sm"
          />
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <Input
              value={banner.size ?? ""}
              onChange={(e) => patchBanner(slot.slotKey, { size: e.target.value })}
              placeholder="Size"
              className="text-sm"
            />
            <Input
              value={banner.ctaLabel ?? ""}
              onChange={(e) => patchBanner(slot.slotKey, { ctaLabel: e.target.value })}
              placeholder="CTA"
              className="text-sm"
            />
            <Input
              value={banner.linkDirection ?? ""}
              onChange={(e) => patchBanner(slot.slotKey, { linkDirection: e.target.value })}
              placeholder="Link direction"
              className="col-span-2 text-sm"
            />
            {slot.image && (
              <Input
                value={banner.imageInfo ?? ""}
                onChange={(e) => patchBanner(slot.slotKey, { imageInfo: e.target.value })}
                placeholder="Image info / path"
                className="col-span-2 text-sm"
              />
            )}
          </div>
        </div>
      );
  }

  function renderHomeEditor() {
    return HOME_EDITOR_SECTIONS.map((section) => {
      const sectionSlots = pageBanners.filter(({ slot }) => section.matches(slot));
      if (sectionSlots.length === 0) return null;
      const SectionIcon = section.icon;

      return (
        <section key={section.id} className="rounded-xl border bg-muted/20 p-3">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primaryCol/10 text-primaryCol">
                <SectionIcon className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-semibold">{section.title}</h2>
                <p className="text-xs text-muted-foreground">{section.description}</p>
              </div>
            </div>
            <span className="rounded-full border bg-background px-2.5 py-1 text-xs font-medium text-muted-foreground">
              {sectionSlots.length} {sectionSlots.length === 1 ? "slot" : "slots"}
            </span>
          </div>
          <div className="flex flex-col gap-3">
            {sectionSlots.map((slotEntry) => renderHomeSlotEditor(slotEntry))}
          </div>
        </section>
      );
    });
  }

  function renderUpdateCenterBlock(banner: GrowBannerDTO, index: number, total: number) {
    const split = splitDetailsContent(banner.content[locale] ?? "");

    return (
      <div
        key={banner.slotKey}
        data-grow-editor-slot={banner.slotKey}
        className="rounded-lg border bg-background p-4"
        onFocus={() => setFocusedSlotKey(banner.slotKey)}
        onBlur={clearFocusedSlotIfLeavingCard}
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-sm font-semibold">
              {banner.slotKey.startsWith("custom-") ? "Custom block" : banner.slotKey}
            </span>
            <p className="text-xs text-muted-foreground">Position {index + 1}</p>
          </div>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Move block up"
              disabled={index === 0}
              onClick={() => moveBlock(banner.slotKey, -1)}
            >
              <ArrowUp className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Move block down"
              disabled={index === total - 1}
              onClick={() => moveBlock(banner.slotKey, 1)}
            >
              <ArrowDown className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Remove block"
              onClick={() => removeBlock(banner.slotKey)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="mb-3 grid gap-2 sm:grid-cols-2">
          <label className="text-xs font-medium text-muted-foreground">
            Section
            <select
              value={sectionForBanner(banner)}
              onChange={(e) =>
                moveBlockToSection(banner.slotKey, e.target.value as GrowUpdateCenterSection)
              }
              className="mt-1 h-9 w-full rounded-md border bg-background px-3 text-sm text-foreground"
            >
              {GROW_UPDATE_CENTER_SECTIONS.map((section) => (
                <option key={section.id} value={section.id}>
                  {section.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Thumbnail image / path
            <Input
              value={banner.imageInfo ?? ""}
              onChange={(e) => patchBanner(banner.slotKey, { imageInfo: e.target.value })}
              placeholder="https://..."
              className="mt-1 text-sm"
            />
          </label>
        </div>

        <div className="space-y-3">
          <div>
            <div className="mb-1 flex items-center justify-between gap-3">
              <label className="text-xs font-medium uppercase text-muted-foreground">
                Visible before Details
              </label>
              <span className="text-xs text-muted-foreground">Shown immediately on the card</span>
            </div>
            <RichTextEditor
              value={split.summary}
              onChange={(value) => patchSplitText(banner.slotKey, { summary: value })}
              placeholder={`Card content (${currentLocale.label})`}
              className="text-sm"
            />
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <Input
              value={banner.ctaLabel ?? ""}
              onChange={(e) => patchBanner(banner.slotKey, { ctaLabel: e.target.value })}
              placeholder="Details button label"
              className="text-sm"
            />
            <Input
              value={banner.linkDirection ?? ""}
              onChange={(e) => patchBanner(banner.slotKey, { linkDirection: e.target.value })}
              placeholder="Link direction"
              className="text-sm"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-3">
              <label className="text-xs font-medium uppercase text-muted-foreground">
                After Details button
              </label>
              <span className="text-xs text-muted-foreground">Leave blank if no accordion is needed</span>
            </div>
            <RichTextEditor
              value={split.details}
              onChange={(value) => patchSplitText(banner.slotKey, { details: value })}
              placeholder="Expanded Details content"
              className="text-sm"
            />
          </div>
        </div>
      </div>
    );
  }

  function renderUpdateCenterEditor() {
    return (
      <>
        {updateCenterHero && (
          <div
            data-grow-editor-slot={updateCenterHero.slotKey}
            className="rounded-lg border bg-background p-4"
            onFocus={() => setFocusedSlotKey(updateCenterHero.slotKey)}
            onBlur={clearFocusedSlotIfLeavingCard}
          >
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="text-sm font-semibold">Header Video Banner</span>
              <span className="text-xs text-muted-foreground">Full-width monthly banner</span>
            </div>
            <RichTextEditor
              value={updateCenterHero.content[locale] ?? ""}
              onChange={(value) => patchText(updateCenterHero.slotKey, value)}
              placeholder={`Hero content (${currentLocale.label})`}
              className="text-sm"
            />
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Input
                value={updateCenterHero.linkDirection ?? ""}
                onChange={(e) => patchBanner(updateCenterHero.slotKey, { linkDirection: e.target.value })}
                placeholder="Video link direction"
                className="text-sm"
              />
              <Input
                value={updateCenterHero.imageInfo ?? ""}
                onChange={(e) => patchBanner(updateCenterHero.slotKey, { imageInfo: e.target.value })}
                placeholder="Header image / path"
                className="text-sm"
              />
            </div>
          </div>
        )}

        {GROW_UPDATE_CENTER_SECTIONS.map((section) => {
          const blocks = updateBlocksBySection.get(section.id) ?? [];
          return (
            <section key={section.id} className="rounded-lg border bg-muted/20 p-3">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold">{section.label}</h2>
                  <p className="text-xs text-muted-foreground">
                    Add, remove, and reorder cards shown in this Update Center section.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-2"
                  onClick={() => addBlock(section.id)}
                >
                  <Plus className="h-4 w-4" />
                  Add block
                </Button>
              </div>
              <div className="flex flex-col gap-3">
                {blocks.length > 0 ? (
                  blocks.map((banner, index) => renderUpdateCenterBlock(banner, index, blocks.length))
                ) : (
                  <div className="rounded-md border border-dashed bg-background p-6 text-center text-sm text-muted-foreground">
                    No blocks in this section.
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </>
    );
  }

  function renderQaPanel() {
    const severityMeta: Record<
      GrowQaSeverity,
      { label: string; icon: typeof AlertCircle; className: string; badgeClassName: string }
    > = {
      error: {
        label: "Errors",
        icon: AlertCircle,
        className: "text-destructive",
        badgeClassName: "border-destructive/20 bg-destructive/10 text-destructive",
      },
      warning: {
        label: "Warnings",
        icon: AlertTriangle,
        className: "text-amber-700",
        badgeClassName: "border-amber-200 bg-amber-50 text-amber-800",
      },
      info: {
        label: "Notes",
        icon: Link2,
        className: "text-muted-foreground",
        badgeClassName: "border-muted bg-muted/40 text-muted-foreground",
      },
    };

    return (
      <section className="mb-4 rounded-xl border bg-background p-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
                qaResult.counts.error
                  ? "bg-destructive/10 text-destructive"
                  : qaResult.counts.warning
                  ? "bg-amber-50 text-amber-700"
                  : "bg-primaryCol/10 text-primaryCol"
              )}
            >
              {qaResult.findings.length === 0 ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : (
                <ShieldCheck className="h-5 w-5" />
              )}
            </span>
            <div>
              <p className="text-xs font-semibold uppercase text-muted-foreground">Quality review</p>
              <h2 className="text-base font-semibold">{qaSummaryText()}</h2>
              <p className="text-xs text-muted-foreground">
                Checks cover schedule, copy, translations, images, links, and Update Center details.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {(["error", "warning", "info"] as GrowQaSeverity[]).map((severity) => {
              const meta = severityMeta[severity];
              const Icon = meta.icon;
              return (
                <span
                  key={severity}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
                    meta.badgeClassName
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {qaResult.counts[severity]} {meta.label}
                </span>
              );
            })}
          </div>
        </div>

        {qaResult.findings.length > 0 ? (
          <div className="mt-3 grid gap-2 lg:grid-cols-2">
            {qaResult.findings.slice(0, 8).map((finding, index) => {
              const meta = severityMeta[finding.severity];
              const Icon = meta.icon;
              const target = finding.slotKey ? bannerDisplayName({ slotKey: finding.slotKey } as GrowBannerDTO) : finding.page;

              return (
                <button
                  key={`${finding.title}-${index}`}
                  type="button"
                  onClick={() => focusQaFinding(finding)}
                  className="flex min-w-0 items-start gap-2 rounded-lg border bg-muted/20 p-3 text-left transition-colors hover:border-primaryCol/50 hover:bg-primaryCol/5"
                >
                  <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", meta.className)} />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{finding.title}</span>
                    <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">{finding.detail}</span>
                    {(target || finding.locale) && (
                      <span className="mt-2 inline-flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        {finding.slotKey && <ImageIcon className="h-3.5 w-3.5" />}
                        {target && <span>{target}</span>}
                        {finding.locale && <span className="rounded-full border bg-background px-1.5 py-0.5">{finding.locale}</span>}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="mt-3 rounded-lg border border-dashed bg-primaryCol/5 p-4 text-sm text-primaryCol">
            No QA issues found for the current GROW request.
          </div>
        )}

        {qaResult.findings.length > 8 && (
          <p className="mt-2 text-xs text-muted-foreground">
            Showing the first 8 findings. Address these and the list will update automatically.
          </p>
        )}
      </section>
    );
  }

  return (
    <main className="mx-auto grid min-h-[calc(100vh-57px)] gap-6 px-4 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(380px,1fr)]">
      <div className="flex min-w-0 flex-col">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold">GROW Update</h1>
            <p className="text-sm text-muted-foreground">
              Choose a content area, edit localized copy, and check the live preview as you work.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => router.push(`/workRequest/${requestId}`)}>
            Return to Request
          </Button>
        </div>

        <div className="mb-4 grid gap-3 rounded-xl border bg-muted/20 p-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Go-live start</label>
            <Input
              type="date"
              value={meta.goLiveStart}
              onChange={(e) => {
                setSaved(false);
                setMeta((m) => ({ ...m, goLiveStart: e.target.value }));
              }}
              className="text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Go-live end</label>
            <Input
              type="date"
              value={meta.goLiveEnd}
              onChange={(e) => {
                setSaved(false);
                setMeta((m) => ({ ...m, goLiveEnd: e.target.value }));
              }}
              className="text-sm"
            />
          </div>
          <div className="col-span-2">
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Design link</label>
            <Input
              value={meta.designLink}
              onChange={(e) => {
                setSaved(false);
                setMeta((m) => ({ ...m, designLink: e.target.value }));
              }}
              placeholder="https://..."
              className="text-sm"
            />
          </div>
        </div>

        {renderQaPanel()}

        <section className="mb-4 rounded-xl border bg-background p-3">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase text-muted-foreground">
            <LayoutDashboard className="h-4 w-4" />
            Content area
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {GROW_PAGES.map((p) => {
              const pageDetails = PAGE_DETAILS[p.key];
              const PageIcon = pageDetails.icon;
              const selected = page === p.key;

              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setPage(p.key)}
                  className={cn(
                    "flex min-h-28 items-start gap-3 rounded-lg border p-4 text-left transition-colors",
                    selected
                      ? "border-primaryCol bg-primaryCol/5 shadow-sm ring-1 ring-primaryCol"
                      : "bg-muted/20 hover:border-primaryCol/50 hover:bg-muted/30"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
                      selected ? "bg-primaryCol text-white" : "bg-background text-primaryCol"
                    )}
                  >
                    <PageIcon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-foreground">{pageDetails.eyebrow}</span>
                    <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                      {pageDetails.description}
                    </span>
                    <span className="mt-2 inline-flex rounded-full border bg-background px-2 py-0.5 text-xs font-medium text-muted-foreground">
                      {pageCounts[p.key]} editable {p.key === "HOME" ? "slots" : "blocks"}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <div className="mb-4 rounded-xl border bg-background p-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primaryCol/10 text-primaryCol">
                <CurrentPageIcon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-semibold uppercase text-primaryCol">{currentPageDetails.eyebrow}</p>
                <h2 className="text-lg font-semibold">{currentPageDetails.title}</h2>
                <p className="text-xs text-muted-foreground">{currentPageDetails.description}</p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase text-muted-foreground">
                <Languages className="h-4 w-4" />
                Locale
              </span>
              <div className="flex rounded-lg border bg-background p-1 text-xs">
            {GROW_LOCALES.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => setLocale(l.code)}
                className={cn(
                  "rounded-md px-2.5 py-1.5 font-medium transition-colors",
                  locale === l.code ? "bg-primaryCol text-white" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {l.short}
              </button>
            ))}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          {page === "UPDATE_CENTER" ? renderUpdateCenterEditor() : renderHomeEditor()}
        </div>

        <div className="sticky bottom-4 z-10 mt-4 flex items-center justify-between gap-3 rounded-xl bg-primaryCol px-4 py-3 shadow-lg">
          <span className="text-xs text-white/80">{saved ? "All changes saved" : "Unsaved changes"}</span>
          <Button
            onClick={save}
            disabled={saving}
            className="gap-2 bg-white font-semibold text-primaryCol hover:bg-white/90"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : saved ? <Check className="h-4 w-4" /> : null}
            {saving ? "Saving..." : "Save GROW Update"}
          </Button>
        </div>
      </div>

      <GrowPreviewPane
        page={page}
        locale={locale}
        banners={banners}
        highlightSlotKey={focusedSlotKey}
        pauseHeroAutoplay={page === "HOME" && Boolean(focusedSlotKey?.startsWith("hero-"))}
      />
    </main>
  );
}
