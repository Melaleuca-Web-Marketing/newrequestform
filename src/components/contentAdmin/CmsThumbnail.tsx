"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cmsImageUrl, type CmsImage } from "@/lib/contentAdmin/cmsCheck";

/**
 * A small picture of the SKU as it is built in the CMS, from the last CMS check. When the SKU has several (its hero images, its
 * family's image, a glamour shot) the arrows step through them. A picture the image host will not serve is skipped, and nothing
 * shows when none loads, so a row never carries a broken-image icon.
 */
export default function CmsThumbnail({ images, size = 56, label, quietPager = false }: { images: CmsImage[]; size?: number; label: string; quietPager?: boolean }) {
  const [at, setAt] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);
  const shown = images.filter((image) => !failed.includes(image.path));
  if (!shown.length) return null;
  const index = Math.min(at, shown.length - 1);
  const image = shown[index];
  const step = (by: number) => setAt((index + by + shown.length) % shown.length);
  return <div className="group flex flex-col items-center gap-1" role="group" aria-label={`${label} pictures`}>
    <a href={cmsImageUrl(image.path)} target="_blank" rel="noreferrer" title={`${image.label}. Open full size.`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- the CMS image host is not one of the app's configured image domains */}
      <img key={image.path} src={cmsImageUrl(image.path)} alt={`${label}: ${image.label}`} width={size} height={size} loading="lazy" referrerPolicy="no-referrer"
        className="rounded border bg-white object-contain" style={{ width: size, height: size }}
        onError={() => setFailed((list) => [...list, image.path])} />
    </a>
    {shown.length > 1 && <div className={`flex items-center gap-0.5 text-[10px] text-muted-foreground ${quietPager ? "opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100" : ""}`}>
      <button type="button" className="rounded p-0.5 hover:bg-muted hover:text-foreground" aria-label={`Previous picture of ${label}`} onClick={() => step(-1)}><ChevronLeft className="h-3 w-3" /></button>
      <span className="tabular-nums" title={image.label}>{index + 1}/{shown.length}</span>
      <button type="button" className="rounded p-0.5 hover:bg-muted hover:text-foreground" aria-label={`Next picture of ${label}`} onClick={() => step(1)}><ChevronRight className="h-3 w-3" /></button>
    </div>}
  </div>;
}
