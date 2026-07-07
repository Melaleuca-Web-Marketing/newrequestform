import DOMPurify from "isomorphic-dompurify";

const HTML_TAG_PATTERN = /<[a-z][\s\S]*>/i;

const ALLOWED_TAGS = [
  "a",
  "blockquote",
  "br",
  "code",
  "em",
  "h1",
  "h2",
  "h3",
  "h4",
  "hr",
  "i",
  "img",
  "li",
  "ol",
  "p",
  "pre",
  "s",
  "strong",
  "u",
  "ul",
];

const ALLOWED_ATTR = ["alt", "height", "href", "rel", "src", "target", "title", "width"];

export type RichTextImage = {
  src: string;
  alt: string | null;
  mimeType: string | null;
};

export function sanitizeRichTextHtml(value: string | null | undefined) {
  const source = value?.trim();
  if (!source) return "";

  const html = HTML_TAG_PATTERN.test(source) ? source : textToHtml(source);

  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ADD_DATA_URI_TAGS: ["img"],
  });
}

export function richTextToPlainText(value: string | null | undefined) {
  const html = sanitizeRichTextHtml(value);
  if (!html) return "";

  const stripped = html
    .replace(/<img\b[^>]*alt="([^"]*)"[^>]*>/gi, " [Image: $1] ")
    .replace(/<img\b[^>]*>/gi, " [Image] ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|blockquote)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\n{3,}/g, "\n\n");

  return decodeHtmlEntities(decodeHtmlEntities(stripped))
    .replace(/[ \t\u00A0]+/g, " ")
    .replace(/\s+\n/g, "\n")
    .replace(/\n\s+/g, "\n")
    .trim();
}

export function extractRichTextImages(value: string | null | undefined): RichTextImage[] {
  const html = sanitizeRichTextHtml(value);
  if (!html) return [];

  return Array.from(html.matchAll(/<img\b([^>]*)>/gi)).map((match) => {
    const attrs = match[1] ?? "";
    const src = readHtmlAttribute(attrs, "src") ?? "";
    const alt = readHtmlAttribute(attrs, "alt");
    const mimeType = src.startsWith("data:")
      ? src.slice(5, src.indexOf(";")).trim() || null
      : null;

    return { src, alt, mimeType };
  }).filter((image) => image.src);
}

function textToHtml(value: string) {
  return value
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function decodeHtmlEntities(value: string) {
  const namedEntities: Record<string, string> = {
    amp: "&",
    apos: "'",
    copy: "©",
    gt: ">",
    hellip: "…",
    ldquo: "“",
    lsquo: "‘",
    lt: "<",
    mdash: "—",
    nbsp: " ",
    ndash: "–",
    quot: '"',
    rdquo: "”",
    reg: "®",
    rsquo: "’",
    trade: "™",
  };

  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (entity, code: string) => {
    if (code.startsWith("#x") || code.startsWith("#X")) {
      const parsed = Number.parseInt(code.slice(2), 16);
      return Number.isFinite(parsed) ? String.fromCodePoint(parsed) : entity;
    }
    if (code.startsWith("#")) {
      const parsed = Number.parseInt(code.slice(1), 10);
      return Number.isFinite(parsed) ? String.fromCodePoint(parsed) : entity;
    }
    return namedEntities[code.toLowerCase()] ?? entity;
  });
}

function readHtmlAttribute(attrs: string, name: string) {
  const quoted = new RegExp(`${name}="([^"]*)"`, "i").exec(attrs);
  if (quoted?.[1]) return quoted[1];

  const singleQuoted = new RegExp(`${name}='([^']*)'`, "i").exec(attrs);
  if (singleQuoted?.[1]) return singleQuoted[1];

  return null;
}
