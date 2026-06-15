"use client";

import * as React from "react";
import { ExternalLink, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildGrowPreviewHtml, type GrowPreviewBanner } from "./growPreviewHtml";
import { findSlot, type GrowPageKey } from "@/lib/grow/slotTemplate";

type PreviewLinkClick = {
  href: string;
  label: string;
  isSamePage: boolean;
};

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
  const [previewLink, setPreviewLink] = React.useState<PreviewLinkClick | null>(null);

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

  React.useEffect(() => {
    function handlePreviewMessage(event: MessageEvent) {
      if (event.source !== iframeRef.current?.contentWindow) return;
      if (!event.data || event.data.type !== "previewLinkClick") return;

      const href = typeof event.data.href === "string" ? event.data.href : "";
      if (!href) return;

      setPreviewLink({
        href,
        label: typeof event.data.label === "string" ? event.data.label : "Link",
        isSamePage: Boolean(event.data.isSamePage),
      });
    }

    window.addEventListener("message", handlePreviewMessage);
    return () => window.removeEventListener("message", handlePreviewMessage);
  }, []);

  function openPreviewLink() {
    if (!previewLink || previewLink.isSamePage) return;
    window.open(previewLink.href, "_blank", "noopener,noreferrer");
  }

  return (
    <aside className="mt-2 min-w-0 lg:sticky lg:top-4 lg:mt-0 lg:self-start">
      <div className="mb-2 flex items-center justify-between gap-3 px-1">
        <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Live Preview
        </div>
        {previewLink && (
          <div className="flex min-w-0 items-center gap-2 rounded-md border bg-background px-2 py-1 text-xs shadow-sm">
            <span className="min-w-0 truncate text-muted-foreground">
              {previewLink.isSamePage ? "Jumped to" : "Link"}:{" "}
              <span className="font-medium text-foreground">{previewLink.href}</span>
            </span>
            {!previewLink.isSamePage && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 gap-1 px-2 text-xs"
                onClick={openPreviewLink}
              >
                <ExternalLink className="h-3 w-3" />
                Open
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              aria-label="Dismiss preview link"
              onClick={() => setPreviewLink(null)}
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
        )}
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
