"use client";

import * as React from "react";
import { buildGrowPreviewHtml, type GrowPreviewBanner } from "./growPreviewHtml";
import { findSlot, type GrowPageKey } from "@/lib/grow/slotTemplate";

export default function GrowPreviewPane({
  page,
  locale,
  banners,
  highlightSlotKey,
  pauseHeroAutoplay,
}: {
  page: GrowPageKey;
  locale: string;
  banners: GrowPreviewBanner[];
  highlightSlotKey: string | null;
  pauseHeroAutoplay?: boolean;
}) {
  const iframeRef = React.useRef<HTMLIFrameElement>(null);

  const html = React.useMemo(
    () => buildGrowPreviewHtml({ page, locale, banners }),
    [page, locale, banners]
  );

  const selector = React.useMemo(() => {
    if (!highlightSlotKey) return null;
    const slot = findSlot(highlightSlotKey);
    return slot && slot.page === page ? slot.selector : null;
  }, [highlightSlotKey, page]);

  function postHighlight(sel: string | null) {
    try {
      iframeRef.current?.contentWindow?.postMessage({ type: "highlight", selector: sel }, "*");
    } catch {
      // srcDoc is same-origin; ignore
    }
  }

  function postHeroAutoplayPause(paused: boolean) {
    try {
      iframeRef.current?.contentWindow?.postMessage({ type: "heroAutoplayEditFocus", paused }, "*");
    } catch {
      // srcDoc is same-origin; ignore
    }
  }

  React.useEffect(() => {
    postHighlight(selector);
  }, [selector]);

  React.useEffect(() => {
    postHeroAutoplayPause(Boolean(pauseHeroAutoplay));
  }, [pauseHeroAutoplay]);

  return (
    <aside className="mt-2 min-w-0 lg:sticky lg:top-4 lg:mt-0 lg:self-start">
      <div className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Live Preview
      </div>
      <iframe
        ref={iframeRef}
        title="GROW Live Preview"
        srcDoc={html}
        onLoad={() => {
          postHighlight(selector);
          postHeroAutoplayPause(Boolean(pauseHeroAutoplay));
        }}
        className="h-[520px] w-full rounded-md border border-gray-200 bg-white shadow-sm sm:h-[640px] lg:h-[calc(100vh-140px)]"
      />
    </aside>
  );
}
