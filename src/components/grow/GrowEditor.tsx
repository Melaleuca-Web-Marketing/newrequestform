"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  GROW_LOCALES,
  GROW_PAGES,
  slotsForPage,
  type GrowPageKey,
} from "@/lib/grow/slotTemplate";
import type { GrowUpdateDTO, GrowBannerDTO } from "@/lib/grow/growUpdateData";
import GrowPreviewPane from "./GrowPreviewPane";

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

  function patchBanner(slotKey: string, patch: Partial<GrowBannerDTO>) {
    setSaved(false);
    setBanners((prev) =>
      prev.map((b) => (b.slotKey === slotKey ? { ...b, ...patch } : b))
    );
  }

  function patchText(slotKey: string, text: string) {
    setSaved(false);
    setBanners((prev) =>
      prev.map((b) =>
        b.slotKey === slotKey ? { ...b, content: { ...b.content, [locale]: text } } : b
      )
    );
  }

  async function save() {
    setSaving(true);
    try {
      const res = await fetch(`/api/workRequest/${requestId}/growUpdate/${initial.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          meta,
          banners: banners.map((b) => ({
            id: b.id,
            size: b.size,
            ctaLabel: b.ctaLabel,
            linkDirection: b.linkDirection,
            imageInfo: b.imageInfo,
            content: b.content,
          })),
        }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      setSaved(true);
      toast.success("GROW update saved.");
    } catch (e) {
      toast.error((e as Error)?.message || "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto grid min-h-[calc(100vh-57px)] gap-6 px-4 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(380px,1fr)]">
      {/* Left — editor rail */}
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

        {/* Meta */}
        <div className="mb-4 grid grid-cols-2 gap-3 rounded-lg border bg-muted/20 p-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Go-live start</label>
            <Input type="date" value={meta.goLiveStart} onChange={(e) => { setSaved(false); setMeta((m) => ({ ...m, goLiveStart: e.target.value })); }} className="text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Go-live end</label>
            <Input type="date" value={meta.goLiveEnd} onChange={(e) => { setSaved(false); setMeta((m) => ({ ...m, goLiveEnd: e.target.value })); }} className="text-sm" />
          </div>
          <div className="col-span-2">
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Design link</label>
            <Input value={meta.designLink} onChange={(e) => { setSaved(false); setMeta((m) => ({ ...m, designLink: e.target.value })); }} placeholder="https://…" className="text-sm" />
          </div>
        </div>

        {/* Page + locale switchers */}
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

        {/* Slot cards */}
        <div className="flex flex-col gap-3">
          {pageBanners.map(({ slot, banner }) => {
            if (!banner) return null;
            return (
              <div
                key={slot.slotKey}
                className="rounded-lg border bg-background p-4"
                onFocus={() => setFocusedSlotKey(slot.slotKey)}
              >
                <div className="mb-2 flex items-center justify-between">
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
                  <Input value={banner.size ?? ""} onChange={(e) => patchBanner(slot.slotKey, { size: e.target.value })} placeholder="Size" className="text-sm" />
                  <Input value={banner.ctaLabel ?? ""} onChange={(e) => patchBanner(slot.slotKey, { ctaLabel: e.target.value })} placeholder="CTA" className="text-sm" />
                  <Input value={banner.linkDirection ?? ""} onChange={(e) => patchBanner(slot.slotKey, { linkDirection: e.target.value })} placeholder="Link direction" className="col-span-2 text-sm" />
                  {slot.image && (
                    <Input value={banner.imageInfo ?? ""} onChange={(e) => patchBanner(slot.slotKey, { imageInfo: e.target.value })} placeholder="Image info / path" className="col-span-2 text-sm" />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="sticky bottom-4 z-10 mt-4 flex items-center justify-between gap-3 rounded-xl bg-primaryCol px-4 py-3 shadow-lg">
          <span className="text-xs text-white/80">
            {saved ? "All changes saved" : "Unsaved changes"}
          </span>
          <Button onClick={save} disabled={saving} className="gap-2 bg-white font-semibold text-primaryCol hover:bg-white/90">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : saved ? <Check className="h-4 w-4" /> : null}
            {saving ? "Saving…" : "Save GROW Update"}
          </Button>
        </div>
      </div>

      {/* Right — live preview */}
      <GrowPreviewPane page={page} locale={locale} banners={banners} highlightSlotKey={focusedSlotKey} />
    </main>
  );
}
