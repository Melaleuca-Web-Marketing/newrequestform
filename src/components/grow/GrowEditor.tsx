"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FocusEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  CheckCircle2,
  Download,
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { richTextToPlainText } from "@/lib/richText";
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
import type { GrowLiveImportBanner, GrowLiveImportResult, GrowLiveImportUnmapped } from "@/lib/liveImport/growTypes";
import GrowPreviewPane from "./GrowPreviewPane";

const DETAILS_MARKER = "<!-- GROW_DETAILS -->";
const UPDATE_CENTER_HERO_SLOT = "video-player";
const ENGLISH_LOCALE = "en-US";
const HERO_SLOT_KEYS = ["hero-1", "hero-2", "hero-3", "hero-4", "hero-5", "hero-6"];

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

type SpellCheckState = {
  loading: boolean;
  findings: GrowQaFinding[];
  error: string | null;
};

type GrowImportStep =
  | "idle"
  | "signing-in"
  | "clearing-prompts"
  | "opening-home"
  | "reading-home"
  | "opening-update-center"
  | "reading-update-center"
  | "ready"
  | "error";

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
    title: "Quick Links / Static Tiles",
    description: "General request notes for rarely changed homepage resources and quick links.",
    icon: LayoutDashboard,
    matches: (slot: GrowSlot) =>
      slot.slotKey !== "top-banner" &&
      !slot.slotKey.startsWith("hero-") &&
      !slot.slotKey.startsWith("monthly-incentives"),
  },
];

const GROW_IMPORT_STEPS: Array<{ key: GrowImportStep; label: string }> = [
  { key: "signing-in", label: "Signing in" },
  { key: "clearing-prompts", label: "Clearing prompts" },
  { key: "opening-home", label: "Opening GROW Home" },
  { key: "reading-home", label: "Reading Home" },
  { key: "opening-update-center", label: "Opening Update Center" },
  { key: "reading-update-center", label: "Reading Update Center" },
  { key: "ready", label: "Ready to review" },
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

  if (hasValue(meta.designLink) && !hasUrlLikeValue(meta.designLink)) {
    findings.push({
      severity: "warning",
      title: "Design link may not be clickable",
      detail: "Use a full URL, root-relative path, or anchor link.",
    });
  }

  for (const banner of activeBanners) {
    const slot = findSlot(banner.slotKey);
    const label = bannerDisplayName(banner);
    const isGeneralHomeNotes = banner.page === "HOME" && banner.slotKey === "upcoming-events";
    const isImageSlot = Boolean(slot?.image || banner.page === "UPDATE_CENTER");
    const englishText = plainText(banner.content[ENGLISH_LOCALE]);

    if (isGeneralHomeNotes) {
      continue;
    }

    if (banner.page === "HOME" && banner.slotKey === "top-banner" && !englishText) {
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

    if (!englishText) {
      findings.push({
        severity: "warning",
        title: `${label} has no copy`,
        detail: "Add copy or remove the block if it should not be part of this update.",
        page: banner.page ?? slot?.page,
        slotKey: banner.slotKey,
        locale: "en-US",
      });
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
      const split = splitDetailsContent(banner.content[ENGLISH_LOCALE] ?? "");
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
  const [saved, setSaved] = useState(true); // clean until the first edit
  const [confirm, setConfirm] = useState<
    null | { kind: "leave" } | { kind: "removeBlock"; slotKey: string; label: string }
  >(null);
  const [showQaDetails, setShowQaDetails] = useState(false);
  const [spellCheck, setSpellCheck] = useState<SpellCheckState>({
    loading: false,
    findings: [],
    error: null,
  });
  const [importCredentials, setImportCredentials] = useState({ username: "", password: "" });
  const [importingGrow, setImportingGrow] = useState(false);
  const [importingWord, setImportingWord] = useState(false);
  const [downloadingWordBaseline, setDownloadingWordBaseline] = useState(false);
  const [growImportStep, setGrowImportStep] = useState<GrowImportStep>("idle");
  const [growImportResult, setGrowImportResult] = useState<GrowLiveImportResult | null>(null);
  const [growImportPanelOpen, setGrowImportPanelOpen] = useState(true);
  const [setupPanelOpen, setSetupPanelOpen] = useState(!initial.goLiveStart || !initial.goLiveEnd);
  const wordImportInputRef = useRef<HTMLInputElement | null>(null);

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
  const currentLocale = GROW_LOCALES.find((l) => l.code === locale) ?? GROW_LOCALES[0];
  const heroSlideCount = useMemo(() => {
    const visibleCount = HERO_SLOT_KEYS.filter((slotKey) => {
      const banner = banners.find((item) => item.slotKey === slotKey);
      return banner?.isVisible !== false;
    }).length;

    return Math.max(1, visibleCount || HERO_SLOT_KEYS.length);
  }, [banners]);
  const baseQaResult = useMemo(() => evaluateGrowQa({ banners, meta }), [banners, meta]);
  const qaResult = useMemo(() => {
    const findings = [...baseQaResult.findings, ...spellCheck.findings];
    if (spellCheck.error) {
      findings.push({
        severity: "info",
        title: "Spell check unavailable",
        detail: spellCheck.error,
      });
    }

    return {
      findings,
      counts: {
        error: findings.filter((finding) => finding.severity === "error").length,
        warning: findings.filter((finding) => finding.severity === "warning").length,
        info: findings.filter((finding) => finding.severity === "info").length,
      },
    };
  }, [baseQaResult, spellCheck]);

  useEffect(() => {
    const activeBanners = banners.filter((banner) => banner.isVisible !== false);
    const fields = activeBanners
      .map((banner) => {
        const text = richTextToPlainText(banner.content[ENGLISH_LOCALE] ?? "");
        return {
          key: banner.slotKey,
          text,
          banner,
        };
      })
      .filter((field) => field.text.trim());

    if (fields.length === 0) {
      setSpellCheck({ loading: false, findings: [], error: null });
      return;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(async () => {
      setSpellCheck((current) => ({ ...current, loading: true, error: null }));

      try {
        const chunks = [];
        for (let index = 0; index < fields.length; index += 20) {
          chunks.push(fields.slice(index, index + 20));
        }

        const results: Record<string, string[]> = {};
        for (const chunk of chunks) {
          const response = await fetch("/api/qa/spellcheck", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              fields: chunk.map((field) => ({ key: field.key, text: field.text })),
            }),
            signal: controller.signal,
          });
          const json = await response.json().catch(() => ({}));
          if (!response.ok) {
            throw new Error(
              typeof json.error === "string" ? json.error : "Unable to run spell check."
            );
          }
          Object.assign(results, json.results ?? {});
        }

        const findings = fields.flatMap((field) => {
          const words = results[field.key] ?? [];
          if (words.length === 0) return [];

          return [
            {
              severity: "warning" as const,
              title: `${bannerDisplayName(field.banner)} has possible misspellings`,
              detail: words.slice(0, 8).join(", "),
              page: field.banner.page,
              slotKey: field.banner.slotKey,
              locale: ENGLISH_LOCALE,
            },
          ];
        });

        setSpellCheck({ loading: false, findings, error: null });
      } catch (error) {
        if (controller.signal.aborted) return;
        setSpellCheck({
          loading: false,
          findings: [],
          error: error instanceof Error ? error.message : "Unable to run spell check.",
        });
      }
    }, 600);

    return () => {
      controller.abort();
      window.clearTimeout(timeoutId);
    };
  }, [banners]);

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

  function imagePlacementText(banner: Pick<GrowBannerDTO, "imageInfo" | "size">) {
    return [banner.imageInfo, banner.size ? `Placement notes: ${banner.size}` : ""]
      .filter((value) => value?.trim())
      .join("\n");
  }

  function patchImagePlacementText(slotKey: string, value: string) {
    patchBanner(slotKey, { imageInfo: value, size: null });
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

  function doRemoveBlock(slotKey: string) {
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

  function addImportedUnmappedBlock(
    item: GrowLiveImportUnmapped,
    itemIndex: number,
    sectionId: GrowUpdateCenterSection
  ) {
    const timestamp = Date.now();
    const sectionBlocks = sortedUpdateCenterBlocks(banners).filter(
      (banner) => sectionForBanner(banner) === sectionId
    );
    const nextPosition =
      Math.max(1000, ...banners.filter((banner) => banner.page === "UPDATE_CENTER").map((banner) => banner.position)) +
      1;
    const nextOrder = Math.max(0, ...sectionBlocks.map(orderForBanner)) + 1;
    const slotKey = `imported-${sectionId.toLowerCase()}-${timestamp}`;

    setBanners((prev) => [
      ...prev,
      {
        id: -timestamp,
        page: "UPDATE_CENTER",
        slotKey,
        position: nextPosition,
        section: sectionId,
        displayOrder: nextOrder,
        isVisible: true,
        size: null,
        ctaLabel: item.ctaLabel,
        linkDirection: item.linkDirection,
        imageInfo: item.imageInfo,
        imagePath: null,
        content: {
          ...Object.fromEntries(GROW_LOCALE_CODES.map((code) => [code, ""])),
          ...importedContentPatch(item.content ?? {}),
          [ENGLISH_LOCALE]: item.content?.[ENGLISH_LOCALE] || item.preview || "",
        },
      },
    ]);
    setGrowImportResult((current) =>
      current
        ? {
            ...current,
            unmapped: current.unmapped.filter((_, index) => index !== itemIndex),
          }
        : current
    );
    setSaved(false);
    setPage("UPDATE_CENTER");
    setFocusedSlotKey(slotKey);
    toast.success(`${item.label} added to ${GROW_UPDATE_CENTER_SECTIONS.find((section) => section.id === sectionId)?.label}.`);
  }

  function clearFocusedSlotIfLeavingCard(event: FocusEvent<HTMLDivElement>) {
    const nextFocusedElement = event.relatedTarget;
    if (!nextFocusedElement || !event.currentTarget.contains(nextFocusedElement as Node)) {
      setFocusedSlotKey(null);
    }
  }

  function setHeroSlideCount(count: number) {
    setSaved(false);
    setBanners((prev) =>
      prev.map((banner) =>
        HERO_SLOT_KEYS.includes(banner.slotKey)
          ? { ...banner, isVisible: HERO_SLOT_KEYS.indexOf(banner.slotKey) < count }
          : banner
      )
    );
    if (focusedSlotKey && HERO_SLOT_KEYS.indexOf(focusedSlotKey) >= count) {
      setFocusedSlotKey(null);
    }
  }

  const dirty = !saved;

  // Warn before a full page unload (refresh/close/browser nav) with unsaved work.
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  function leaveToRequest() {
    if (dirty) {
      setConfirm({ kind: "leave" });
      return;
    }
    router.push(`/workRequest/${requestId}`);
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

  function importedPreviewText(banner: Pick<GrowLiveImportBanner, "content">) {
    const firstValue =
      banner.content[locale] ||
      banner.content[ENGLISH_LOCALE] ||
      Object.values(banner.content).find((value) => value.trim()) ||
      "";
    return richTextToPlainText(firstValue).slice(0, 180);
  }

  function importedContentPatch(content: Record<string, string>) {
    return Object.fromEntries(
      Object.entries(content).filter(([, value]) => typeof value === "string" && value.trim())
    );
  }

  function applyImportedMeta(result: GrowLiveImportResult) {
    if (!result.meta) return;
    setMeta((current) => {
      const nextNotes = result.meta?.notes?.trim()
        ? current.notes.includes(result.meta.notes)
          ? current.notes
          : [current.notes, result.meta.notes].filter(Boolean).join("\n\n")
        : current.notes;
      return {
        goLiveStart: result.meta?.goLiveStart ?? current.goLiveStart,
        goLiveEnd: result.meta?.goLiveEnd ?? current.goLiveEnd,
        designLink: result.meta?.designLink ?? current.designLink,
        notes: nextNotes,
      };
    });
  }

  function applyImportedBanner(imported: GrowLiveImportBanner) {
    let applied = false;
    setBanners((prev) =>
      prev.map((banner) => {
        if (banner.slotKey !== imported.slotKey) return banner;
        applied = true;
        return {
          ...banner,
          page: imported.page as GrowBannerDTO["page"],
          section: imported.section ?? banner.section,
          displayOrder: imported.displayOrder ?? banner.displayOrder,
          isVisible: imported.isVisible,
          size: imported.size,
          ctaLabel: imported.ctaLabel,
          linkDirection: imported.linkDirection,
          imageInfo: imported.imageInfo,
          imagePath: imported.imagePath,
          content: {
            ...banner.content,
            ...importedContentPatch(imported.content),
          },
        };
      })
    );

    if (applied) {
      setSaved(false);
      setPage(imported.page);
      setFocusedSlotKey(imported.slotKey);
      toast.success(`${imported.label} applied to draft.`);
    } else {
      toast.error(`${imported.label} could not be applied because the slot no longer exists.`);
    }
  }

  function applyImportedPage(pageKey: GrowPageKey) {
    const imports = growImportResult?.pages[pageKey] ?? [];
    if (!imports.length) return;
    const importMap = new Map(imports.map((item) => [item.slotKey, item]));
    setBanners((prev) =>
      prev.map((banner) => {
        const imported = importMap.get(banner.slotKey);
        if (!imported) return banner;
        return {
          ...banner,
          page: imported.page as GrowBannerDTO["page"],
          section: imported.section ?? banner.section,
          displayOrder: imported.displayOrder ?? banner.displayOrder,
          isVisible: imported.isVisible,
          size: imported.size,
          ctaLabel: imported.ctaLabel,
          linkDirection: imported.linkDirection,
          imageInfo: imported.imageInfo,
          imagePath: imported.imagePath,
          content: {
            ...banner.content,
            ...importedContentPatch(imported.content),
          },
        };
      })
    );
    setSaved(false);
    setPage(pageKey);
    setGrowImportPanelOpen(false);
    toast.success(`${pageKey === "HOME" ? "GROW Home Page" : "Update Center"} import applied to draft.`);
  }

  function applyAllImported() {
    if (!growImportResult) return;
    const imports = [...growImportResult.pages.HOME, ...growImportResult.pages.UPDATE_CENTER];
    if (!imports.length) return;
    const importMap = new Map(imports.map((item) => [item.slotKey, item]));
    setBanners((prev) =>
      prev.map((banner) => {
        const imported = importMap.get(banner.slotKey);
        if (!imported) return banner;
        return {
          ...banner,
          page: imported.page as GrowBannerDTO["page"],
          section: imported.section ?? banner.section,
          displayOrder: imported.displayOrder ?? banner.displayOrder,
          isVisible: imported.isVisible,
          size: imported.size,
          ctaLabel: imported.ctaLabel,
          linkDirection: imported.linkDirection,
          imageInfo: imported.imageInfo,
          imagePath: imported.imagePath,
          content: {
            ...banner.content,
            ...importedContentPatch(imported.content),
          },
        };
      })
    );
    applyImportedMeta(growImportResult);
    setSaved(false);
    setGrowImportPanelOpen(false);
    toast.success(
      growImportResult.source === "word"
        ? "Word template content applied to draft."
        : "Live GROW baseline applied to draft."
    );
  }

  async function importGrowWordTemplate(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setImportingWord(true);
    setGrowImportPanelOpen(true);
    setGrowImportStep("idle");

    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch(`/api/workRequest/${requestId}/growUpdate/${initial.id}/import-word`, {
        method: "POST",
        body,
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(json.error || `Import failed with HTTP ${response.status}.`);
      }
      setGrowImportResult(json as GrowLiveImportResult);
      setGrowImportStep("ready");
      toast.success("Word template is ready to review.");
    } catch (error) {
      setGrowImportStep("error");
      toast.error(error instanceof Error ? error.message : "Unable to import the Word template.");
    } finally {
      setImportingWord(false);
    }
  }

  async function downloadGrowWordBaseline() {
    const username = importCredentials.username.trim();
    const password = importCredentials.password;

    setDownloadingWordBaseline(true);
    try {
      const response = await fetch("/api/liveImport/grow/baseline-word", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(username || password ? { username, password } : {}),
      });
      if (!response.ok) {
        const json = await response.json().catch(() => ({}));
        throw new Error(json.error || `Download failed with HTTP ${response.status}.`);
      }

      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition") ?? "";
      const fileName =
        /filename="([^"]+)"/i.exec(disposition)?.[1] ??
        `grow-live-baseline-${new Date().toISOString().slice(0, 10)}.docx`;
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setImportCredentials((current) => ({ ...current, password: "" }));
      toast.success("GROW Word baseline downloaded.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to download the GROW Word baseline.");
    } finally {
      setDownloadingWordBaseline(false);
    }
  }

  async function pullGrowBaseline() {
    const username = importCredentials.username.trim();
    const password = importCredentials.password;

    setImportingGrow(true);
    setGrowImportPanelOpen(true);
    setGrowImportStep("signing-in");
    setGrowImportResult(null);

    const timers = [
      window.setTimeout(() => setGrowImportStep("clearing-prompts"), 2200),
      window.setTimeout(() => setGrowImportStep("opening-home"), 4800),
      window.setTimeout(() => setGrowImportStep("reading-home"), 7200),
      window.setTimeout(() => setGrowImportStep("opening-update-center"), 10600),
      window.setTimeout(() => setGrowImportStep("reading-update-center"), 13200),
    ];

    try {
      const response = await fetch("/api/liveImport/grow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(username || password ? { username, password } : {}),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(json.error || `Import failed with HTTP ${response.status}.`);
      }
      setGrowImportResult(json as GrowLiveImportResult);
      setImportCredentials((current) => ({ ...current, password: "" }));
      setGrowImportStep("ready");
      toast.success("Live GROW baseline is ready to review.");
    } catch (error) {
      setGrowImportStep("error");
      toast.error(error instanceof Error ? error.message : "Unable to pull the live GROW baseline.");
    } finally {
      timers.forEach((timer) => window.clearTimeout(timer));
      setImportingGrow(false);
    }
  }

  function renderImportedGroup(pageKey: GrowPageKey, title: string) {
    const items = growImportResult?.pages[pageKey] ?? [];
    return (
      <div className="rounded-lg border bg-background p-3">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">{title}</h3>
            <p className="text-xs text-muted-foreground">
              {items.length ? `${items.length} mapped item${items.length === 1 ? "" : "s"}` : "No mapped items found."}
            </p>
          </div>
          <Button size="sm" variant="outline" disabled={!items.length} onClick={() => applyImportedPage(pageKey)}>
            Apply page
          </Button>
        </div>
        <div className="grid gap-2">
          {items.map((item) => (
            <div key={`${pageKey}-${item.slotKey}`} className="rounded-lg border bg-muted/20 p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{item.label}</p>
                  <p className="text-xs text-muted-foreground">{item.slotKey}</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => applyImportedBanner(item)}>
                  Apply slot
                </Button>
              </div>
              <p className="mt-2 line-clamp-3 text-xs leading-5 text-muted-foreground">
                {importedPreviewText(item) || "No text content detected."}
              </p>
              {(item.imageInfo || item.ctaLabel || item.linkDirection) && (
                <div className="mt-2 grid gap-1 text-xs text-muted-foreground">
                  {item.imageInfo && <span className="truncate">Image: {item.imageInfo}</span>}
                  {item.ctaLabel && <span>CTA: {item.ctaLabel}</span>}
                  {item.linkDirection && <span className="truncate">Link: {item.linkDirection}</span>}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  function renderLiveImportPanel() {
    const stepIndex = GROW_IMPORT_STEPS.findIndex((step) => step.key === growImportStep);
    const importedCount = growImportResult
      ? growImportResult.pages.HOME.length + growImportResult.pages.UPDATE_CENTER.length
      : 0;
    const importSourceLabel = growImportResult?.source === "word" ? "Word template" : "live GROW baseline";
    return (
      <div className="border-t pt-3">
        <input
          ref={wordImportInputRef}
          type="file"
          accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="hidden"
          onChange={importGrowWordTemplate}
        />
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <button
              type="button"
              onClick={() => setGrowImportPanelOpen((current) => !current)}
              className="mb-1 flex items-center gap-2 text-left text-sm font-semibold"
              aria-expanded={growImportPanelOpen}
            >
              <Download className="h-4 w-4 text-primaryCol" />
              Source import
              <ChevronDown
                className={cn("h-4 w-4 text-muted-foreground transition-transform", growImportPanelOpen && "rotate-180")}
              />
            </button>
            <p className="max-w-2xl text-xs leading-5 text-muted-foreground">
              {growImportResult && !growImportPanelOpen
                ? `${importedCount} mapped items imported from ${importSourceLabel}. Reopen to review or apply more slots.`
                : "Import a Sales Word template or a live baseline into a review panel before applying changes to this draft."}
            </p>
            {growImportResult?.source === "word" && growImportResult.fileName && (
              <p className="mt-1 text-xs text-muted-foreground">Source file: {growImportResult.fileName}</p>
            )}
          </div>
          {growImportResult && growImportPanelOpen && (
            <Button size="sm" className="gap-2" onClick={applyAllImported}>
              <Check className="h-4 w-4" />
              Apply all
            </Button>
          )}
        </div>

        {!growImportPanelOpen && growImportResult && (
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setGrowImportPanelOpen(true)}>
              Review import
            </Button>
            <Button size="sm" variant="outline" onClick={pullGrowBaseline} disabled={importingGrow} className="gap-2">
              {importingGrow ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              Refresh baseline
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => wordImportInputRef.current?.click()}
              disabled={importingWord}
              className="gap-2"
            >
              {importingWord ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
              Import Word template
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={downloadGrowWordBaseline}
              disabled={downloadingWordBaseline}
              className="gap-2"
            >
              {downloadingWordBaseline ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              Download Word baseline
            </Button>
          </div>
        )}

        {growImportPanelOpen && (
          <>
            <div className="mt-3 grid gap-3 xl:grid-cols-[minmax(0,1fr)_auto]">
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                <Input
                  value={importCredentials.username}
                  onChange={(e) => setImportCredentials((current) => ({ ...current, username: e.target.value }))}
                  placeholder="Melaleuca username"
                  autoComplete="username"
                  className="text-sm"
                />
                <Input
                  type="password"
                  value={importCredentials.password}
                  onChange={(e) => setImportCredentials((current) => ({ ...current, password: e.target.value }))}
                  placeholder="Password"
                  autoComplete="current-password"
                  className="text-sm"
                />
                <Button onClick={pullGrowBaseline} disabled={importingGrow} className="gap-2">
                  {importingGrow ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  {importingGrow ? "Importing..." : "Import live baseline"}
                </Button>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => wordImportInputRef.current?.click()}
                disabled={importingWord}
                className="gap-2"
              >
                {importingWord ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
                {importingWord ? "Importing..." : "Import Word template"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={downloadGrowWordBaseline}
                disabled={downloadingWordBaseline}
                className="gap-2 xl:col-start-2"
              >
                {downloadingWordBaseline ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                {downloadingWordBaseline ? "Downloading..." : "Download Word baseline"}
              </Button>
            </div>

            {(importingGrow || growImportStep === "ready" || growImportStep === "error") && (
              <div className="mt-3 flex flex-wrap gap-2">
                {GROW_IMPORT_STEPS.map((step, index) => {
                  const active = step.key === growImportStep;
                  const complete = stepIndex > index || growImportStep === "ready";
                  return (
                    <span
                      key={step.key}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
                        active && "border-primaryCol bg-primaryCol/10 text-primaryCol",
                        complete && !active && "border-green-200 bg-green-50 text-green-700"
                      )}
                    >
                      {complete && !active ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
                      {active && importingGrow ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                      {step.label}
                    </span>
                  );
                })}
                {growImportStep === "error" && (
                  <span className="inline-flex rounded-full border border-destructive/30 bg-destructive/10 px-2.5 py-1 text-xs font-medium text-destructive">
                    Import failed
                  </span>
                )}
              </div>
            )}

            {growImportResult && (
              <div className="mt-4 grid gap-3 xl:grid-cols-2">
                {renderImportedGroup("HOME", "GROW Home Page")}
                {renderImportedGroup("UPDATE_CENTER", "Update Center")}
                {growImportResult.unmapped.length > 0 && (
                  <div className="rounded-lg border bg-muted/20 p-3 xl:col-span-2">
                    <h3 className="text-sm font-semibold">Unmapped / needs review</h3>
                    <p className="mb-3 text-xs text-muted-foreground">
                      These items were detected but not applied to a known editable slot.
                    </p>
                    <div className="grid gap-2 md:grid-cols-2">
                      {growImportResult.unmapped.map((item, index) => (
                        <div key={`${item.page}-${item.label}-${index}`} className="rounded-lg border bg-background p-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold">
                                  {item.page === "HOME" ? "Home" : "Update Center"}
                                </span>
                                {item.section && (
                                  <span className="rounded-full bg-primaryCol/10 px-2 py-0.5 text-xs font-semibold text-primaryCol">
                                    {GROW_UPDATE_CENTER_SECTIONS.find((section) => section.id === item.section)?.label}
                                  </span>
                                )}
                              </div>
                              <p className="mt-2 text-sm font-semibold">{item.label}</p>
                            </div>
                            {item.page === "UPDATE_CENTER" && (
                              <div className="flex flex-wrap gap-1.5">
                                {(item.section
                                  ? [
                                      item.section,
                                      ...GROW_UPDATE_CENTER_SECTIONS.map((section) => section.id).filter(
                                        (sectionId) => sectionId !== item.section
                                      ),
                                    ]
                                  : GROW_UPDATE_CENTER_SECTIONS.map((section) => section.id)
                                ).map((sectionId, buttonIndex) => {
                                  const sectionLabel =
                                    GROW_UPDATE_CENTER_SECTIONS.find((section) => section.id === sectionId)?.label ??
                                    "section";
                                  return (
                                    <Button
                                      key={`${item.label}-${sectionId}`}
                                      size="sm"
                                      variant={buttonIndex === 0 ? "default" : "outline"}
                                      onClick={() => addImportedUnmappedBlock(item, index, sectionId)}
                                      className="gap-1.5"
                                    >
                                      <Plus className="h-3.5 w-3.5" />
                                      {buttonIndex === 0 ? `Add to ${sectionLabel}` : sectionLabel}
                                    </Button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">{item.reason}</p>
                          <p className="mt-2 line-clamp-3 text-xs leading-5 text-muted-foreground">
                            {item.preview || "No preview text detected."}
                          </p>
                          {(item.imageInfo || item.ctaLabel || item.linkDirection) && (
                            <div className="mt-2 grid gap-1 text-xs text-muted-foreground">
                              {item.imageInfo && <span className="truncate">Image: {item.imageInfo}</span>}
                              {item.ctaLabel && <span>CTA: {item.ctaLabel}</span>}
                              {item.linkDirection && <span className="truncate">Link: {item.linkDirection}</span>}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  function renderHomeSlotEditor({ slot, banner }: { slot: GrowSlot; banner?: GrowBannerDTO }) {
      if (!banner) return null;
      const isGeneralHomeNotes = slot.slotKey === "upcoming-events";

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
              {slot.slotKey.startsWith("hero-") ? `Slide ${HERO_SLOT_KEYS.indexOf(slot.slotKey) + 1}` : `Pos ${slot.position + 1}`}
            </span>
          </div>
          <div className="mb-1 flex items-center justify-between gap-3">
            <label className="text-xs font-medium uppercase text-muted-foreground">
              {isGeneralHomeNotes ? "Request notes" : "Banner copy"}
            </label>
            <span className="text-xs text-muted-foreground">
              {currentLocale.label}
            </span>
          </div>
          <Textarea
            value={banner.content[locale] ?? ""}
            onChange={(e) => patchText(slot.slotKey, e.target.value)}
            placeholder={
              isGeneralHomeNotes
                ? "Describe any requested changes to Quick Links or static homepage tiles."
                : "Enter copy shown in this slot"
            }
            className={cn("text-sm", isGeneralHomeNotes ? "min-h-28" : "min-h-16")}
          />
          {!isGeneralHomeNotes && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <Input
                value={banner.ctaLabel ?? ""}
                onChange={(e) => patchBanner(slot.slotKey, { ctaLabel: e.target.value })}
                placeholder="CTA"
                className="sm:col-span-2 text-sm"
              />
              <Input
                value={banner.linkDirection ?? ""}
                onChange={(e) => patchBanner(slot.slotKey, { linkDirection: e.target.value })}
                placeholder="Link direction"
                className="sm:col-span-2 text-sm"
              />
              <Textarea
                value={imagePlacementText(banner)}
                onChange={(e) => patchImagePlacementText(slot.slotKey, e.target.value)}
                placeholder={
                  slot.image
                    ? "Image reference, path, or placement notes"
                    : "Placement notes or supporting image reference"
                }
                className="min-h-16 sm:col-span-2 text-sm"
              />
            </div>
          )}
        </div>
      );
  }

  function renderHomeEditor() {
    return HOME_EDITOR_SECTIONS.map((section) => {
      const sectionSlots = pageBanners
        .filter(({ slot }) => section.matches(slot))
        .filter(({ banner }) => section.id !== "hero" || banner?.isVisible !== false);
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
          {section.id === "hero" && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background px-3 py-2">
              <div>
                <p className="text-sm font-medium">Hero slides in this request</p>
                <p className="text-xs text-muted-foreground">Choose how many slide positions are part of this update.</p>
              </div>
              <div className="flex rounded-lg border bg-muted/30 p-1 text-xs">
                {HERO_SLOT_KEYS.map((slotKey, index) => {
                  const count = index + 1;
                  return (
                    <button
                      key={slotKey}
                      type="button"
                      onClick={() => setHeroSlideCount(count)}
                      className={cn(
                        "h-8 min-w-8 rounded-md px-2 font-semibold transition-colors",
                        heroSlideCount === count
                          ? "bg-primaryCol text-white"
                          : "text-muted-foreground hover:bg-background hover:text-foreground"
                      )}
                      aria-pressed={heroSlideCount === count}
                    >
                      {count}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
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
              onClick={() => setConfirm({ kind: "removeBlock", slotKey: banner.slotKey, label: bannerDisplayName(banner) })}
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
            Image / placement notes
            <Textarea
              value={imagePlacementText(banner)}
              onChange={(e) => patchImagePlacementText(banner.slotKey, e.target.value)}
              placeholder="Image reference, path, thumbnail note, or placement guidance"
              className="mt-1 min-h-20 text-sm"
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
              <Textarea
                value={imagePlacementText(updateCenterHero)}
                onChange={(e) => patchImagePlacementText(updateCenterHero.slotKey, e.target.value)}
                placeholder="Header image reference, path, or placement notes"
                className="min-h-11 text-sm"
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
      <section className="rounded-xl border bg-background p-3 text-foreground shadow-xl">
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
                Checks cover schedule, English copy, spelling, images, links, and Update Center details.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {spellCheck.loading && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-primaryCol/20 bg-primaryCol/10 px-2.5 py-1 text-xs font-medium text-primaryCol">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Spell check
              </span>
            )}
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
              Choose a content area, edit English copy, and check the live preview as you work.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={leaveToRequest}>
            Return to Request
          </Button>
        </div>

        <section className="mb-4 rounded-xl border bg-background p-3">
          <button
            type="button"
            onClick={() => setSetupPanelOpen((current) => !current)}
            className="flex w-full items-start justify-between gap-3 text-left"
            aria-expanded={setupPanelOpen}
          >
            <span>
              <span className="block text-sm font-semibold">Request setup</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Dates, design reference, and optional source import.
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
              {meta.goLiveStart || meta.goLiveEnd ? (
                <span>
                  {meta.goLiveStart || "No start"} {meta.goLiveEnd ? `to ${meta.goLiveEnd}` : ""}
                </span>
              ) : (
                <span>No dates set</span>
              )}
              <ChevronDown className={cn("h-4 w-4 transition-transform", setupPanelOpen && "rotate-180")} />
            </span>
          </button>

          {setupPanelOpen && (
            <div className="mt-3 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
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
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    Design reference link <span className="font-normal">(optional)</span>
                  </label>
                  <Input
                    value={meta.designLink}
                    onChange={(e) => {
                      setSaved(false);
                      setMeta((m) => ({ ...m, designLink: e.target.value }));
                    }}
                    placeholder="Paste the approved design or reference link"
                    className="text-sm"
                  />
                </div>
              </div>
              {renderLiveImportPanel()}
            </div>
          )}
        </section>

        <section className="mb-4 rounded-xl border bg-background p-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 flex-wrap gap-2">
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
                      "inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors",
                      selected
                        ? "border-primaryCol bg-primaryCol text-white shadow-sm"
                        : "bg-muted/20 text-foreground hover:border-primaryCol/50 hover:bg-muted/30"
                    )}
                    aria-pressed={selected}
                  >
                    <PageIcon className="h-4 w-4" />
                    {pageDetails.eyebrow}
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs font-semibold",
                        selected ? "bg-white/20 text-white" : "bg-background text-muted-foreground"
                      )}
                    >
                      {pageCounts[p.key]}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between lg:justify-end">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold">{currentPageDetails.title}</h2>
                <p className="text-xs text-muted-foreground">{currentPageDetails.description}</p>
              </div>
              <label className="inline-flex shrink-0 items-center gap-2 rounded-full border bg-background px-2.5 py-1 text-xs font-semibold uppercase text-muted-foreground">
                <Languages className="h-4 w-4" />
                Locale
                <select
                  value={locale}
                  onChange={(event) => setLocale(event.target.value)}
                  className="bg-transparent text-xs font-semibold normal-case text-foreground outline-none"
                >
                  {GROW_LOCALES.map((growLocale) => (
                    <option key={growLocale.code} value={growLocale.code}>
                      {growLocale.short}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        </section>

        <div className="flex flex-col gap-3">
          {page === "UPDATE_CENTER" ? renderUpdateCenterEditor() : renderHomeEditor()}
        </div>

        <div className="sticky bottom-4 z-10 mt-4 flex items-center justify-between gap-3 rounded-xl bg-primaryCol px-4 py-3 shadow-lg">
          {showQaDetails && (
            <div className="absolute bottom-full left-0 right-0 mb-3 max-h-[460px] overflow-y-auto">
              {renderQaPanel()}
            </div>
          )}
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <span className="text-xs text-white/80">{saved ? "All changes saved" : "Unsaved changes"}</span>
            <button
              type="button"
              onClick={() => setShowQaDetails((current) => !current)}
              aria-expanded={showQaDetails}
              className={cn(
                "inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                qaResult.counts.error
                  ? "bg-white text-destructive hover:bg-white/90"
                  : "bg-white/15 text-white hover:bg-white/25"
              )}
            >
              {spellCheck.loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : qaResult.counts.error ? (
                <AlertCircle className="h-3.5 w-3.5" />
              ) : qaResult.counts.warning ? (
                <AlertTriangle className="h-3.5 w-3.5" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              QA: {qaSummaryText()}
              <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", showQaDetails && "rotate-180")} />
            </button>
          </div>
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

      <AlertDialog open={confirm !== null} onOpenChange={(open) => { if (!open) setConfirm(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm?.kind === "leave" ? "Discard unsaved changes?" : "Remove this block?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.kind === "leave"
                ? "This GROW update has unsaved changes. If you leave now, they will be lost."
                : confirm?.kind === "removeBlock"
                ? `"${confirm.label}" will be removed from the update. You can re-add it before saving if this was a mistake.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{confirm?.kind === "leave" ? "Keep editing" : "Cancel"}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const c = confirm;
                setConfirm(null);
                if (c?.kind === "leave") {
                  router.push(`/workRequest/${requestId}`);
                } else if (c?.kind === "removeBlock") {
                  doRemoveBlock(c.slotKey);
                }
              }}
            >
              {confirm?.kind === "leave" ? "Discard changes" : "Remove"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
