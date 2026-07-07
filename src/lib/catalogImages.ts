export const CATALOG_IMAGE_CDN_PREFIX =
  "https://cdnsc1.melaleuca.com/cdn-cgi/image/width=200height=200,quality=85/";

export function catalogImageUrl(path?: string | null) {
  const cleaned = (path ?? "").trim();
  if (!cleaned) return "/placeholder.png";
  if (/^https?:\/\//i.test(cleaned)) return cleaned;
  return CATALOG_IMAGE_CDN_PREFIX + cleaned.replace(/^\/+/, "");
}
