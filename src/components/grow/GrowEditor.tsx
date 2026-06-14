"use client";

import { useMemo, useState, type FocusEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Check, Loader2, Plus, Trash2 } from "lucide-react";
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
  slotsForPage,
  updateCenterSectionForSlot,
  type GrowPageKey,
  type GrowUpdateCenterSection,
} from "@/lib/grow/slotTemplate";
import type { GrowUpdateDTO, GrowBannerDTO } from "@/lib/grow/growUpdateData";
import GrowPreviewPane from "./GrowPreviewPane";

const DETAILS_MARKER = "<!-- GROW_DETAILS -->";
const UPDATE_CENTER_HERO_SLOT = "video-player";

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

  function renderHomeEditor() {
    return pageBanners.map(({ slot, banner }) => {
      if (!banner) return null;

      return (
        <div
          key={slot.slotKey}
          className="rounded-lg border bg-background p-4"
          onFocus={() => setFocusedSlotKey(slot.slotKey)}
          onBlur={clearFocusedSlotIfLeavingCard}
        >
          <div className="mb-2 flex items-center justify-between gap-3">
            <span className="text-sm font-semibold">{slot.label}</span>
            {slot.hint && <span className="text-xs text-muted-foreground">{slot.hint}</span>}
          </div>
          <Textarea
            value={banner.content[locale] ?? ""}
            onChange={(e) => patchText(slot.slotKey, e.target.value)}
            placeholder={`Text (${GROW_LOCALES.find((l) => l.code === locale)?.label})`}
            className="min-h-16 text-sm"
          />
          <div className="mt-2 grid grid-cols-2 gap-2">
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
    });
  }

  function renderUpdateCenterBlock(banner: GrowBannerDTO, index: number, total: number) {
    const split = splitDetailsContent(banner.content[locale] ?? "");

    return (
      <div
        key={banner.slotKey}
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
              placeholder={`Card content (${GROW_LOCALES.find((l) => l.code === locale)?.label})`}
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
              placeholder={`Hero content (${GROW_LOCALES.find((l) => l.code === locale)?.label})`}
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

  return (
    <main className="mx-auto grid min-h-[calc(100vh-57px)] gap-6 px-4 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(380px,1fr)]">
      <div className="flex min-w-0 flex-col">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold">GROW Update</h1>
            <p className="text-sm text-muted-foreground">
              Fill in each banner slot. Switch locale to edit translations.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => router.push(`/workRequest/${requestId}`)}>
            Return to Request
          </Button>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-3 rounded-lg border bg-muted/20 p-3">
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

        <div className="mb-3 flex flex-wrap items-center gap-3">
          <div className="flex rounded-lg border bg-background p-1 text-sm">
            {GROW_PAGES.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setPage(p.key)}
                className={cn(
                  "rounded-md px-3 py-1.5 font-medium transition-colors",
                  page === p.key ? "bg-primaryCol text-white" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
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
