import "server-only";

import JSZip from "jszip";
import {
  GROW_LOCALE_CODES,
  GROW_SLOTS,
  GROW_UPDATE_CENTER_SECTIONS,
  findSlot,
  updateCenterSectionForSlot,
  type GrowLocale,
  type GrowPageKey,
  type GrowUpdateCenterSection,
} from "@/lib/grow/slotTemplate";
import type { GrowImportMeta, GrowLiveImportBanner, GrowLiveImportResult, GrowLiveImportUnmapped } from "@/lib/liveImport/growTypes";

const HOME_PAGE: GrowPageKey = "HOME";
const UPDATE_CENTER_PAGE: GrowPageKey = "UPDATE_CENTER";
const DEFAULT_LOCALE: GrowLocale = "en-US";

type WordTable = string[][];

type ParsedRow = {
  page: GrowPageKey;
  label: string;
  locale: string | null;
  details: string;
  section: GrowUpdateCenterSection | null;
};

type ParsedFields = {
  size: string | null;
  text: string;
  ctaLabel: string | null;
  linkDirection: string | null;
  imageInfo: string | null;
  notes: string | null;
};

function decodeXml(value: string) {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function stripBrackets(value: string | null | undefined) {
  return (value ?? "")
    .replace(/^\s*\[/, "")
    .replace(/\]\s*$/, "")
    .trim();
}

function joinLines(...values: Array<string | null | undefined>) {
  return values
    .map((value) => value?.trim())
    .filter(Boolean)
    .join("\n");
}

function normalizeKey(value: string | null | undefined) {
  return (value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/\$/g, " dollar ")
    .replace(/[^a-z0-9]+/gi, " ")
    .trim()
    .toLowerCase();
}

function compactKey(value: string | null | undefined) {
  return normalizeKey(value).replace(/\s+/g, "");
}

function textFromParagraphXml(xml: string) {
  const prepared = xml
    .replace(/<w:(?:br|cr)[^>]*\/>/g, "\n")
    .replace(/<w:tab[^>]*\/>/g, "\t");
  return Array.from(prepared.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g))
    .map((match) => decodeXml(match[1]))
    .join("")
    .replace(/\u00a0/g, " ")
    .trim();
}

function textFromCellXml(xml: string) {
  return Array.from(xml.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g))
    .map((match) => textFromParagraphXml(match[1]))
    .filter(Boolean)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function parseTables(documentXml: string): WordTable[] {
  return Array.from(documentXml.matchAll(/<w:tbl(?:\s[^>]*)?>([\s\S]*?)<\/w:tbl>/g)).map((tableMatch) =>
    Array.from(tableMatch[1].matchAll(/<w:tr(?:\s[^>]*)?>([\s\S]*?)<\/w:tr>/g)).map((rowMatch) =>
      Array.from(rowMatch[1].matchAll(/<w:tc(?:\s[^>]*)?>([\s\S]*?)<\/w:tc>/g)).map((cellMatch) =>
        textFromCellXml(cellMatch[1])
      )
    )
  );
}

function parseParagraphs(documentXml: string) {
  return Array.from(documentXml.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g))
    .map((match) => textFromParagraphXml(match[1]))
    .filter(Boolean);
}

function columnIndex(headers: string[], candidates: string[]) {
  const candidateKeys = candidates.map(compactKey);
  return headers.findIndex((header) => candidateKeys.includes(compactKey(header)));
}

function inferPage(value: string, fallback: GrowPageKey = UPDATE_CENTER_PAGE): GrowPageKey {
  const key = normalizeKey(value);
  if (key.includes("home") || key.includes("landing")) return HOME_PAGE;
  if (key.includes("update center") || key.includes("news task") || key.includes("grow app")) {
    return UPDATE_CENTER_PAGE;
  }
  return fallback;
}

function inferSection(label: string, fallback: GrowUpdateCenterSection | null = null): GrowUpdateCenterSection | null {
  const key = normalizeKey(label);
  if (key.includes("promo") || key.includes("membership") || key.includes("customer gift") || key.includes("guarantee")) {
    return "PROMOTIONS";
  }
  if (key.includes("business") || key.includes("enroll") || key.includes("director")) {
    return "BUSINESSUPDATES";
  }
  if (key.includes("product")) return "PRODUCTUPDATES";
  return fallback;
}

function parseStructuredTable(table: WordTable): ParsedRow[] {
  const header = table[0] ?? [];
  const slotIndex = columnIndex(header, ["Slot", "Item", "Placement", "Request Item"]);
  const requestedTextIndex = columnIndex(header, ["Requested Update", "Requested Text", "New Content", "New Text"]);
  const textIndex = requestedTextIndex >= 0 ? requestedTextIndex : columnIndex(header, ["Text", "Copy", "Body Copy", "Description"]);
  if (slotIndex < 0 || textIndex < 0) return [];

  const pageIndex = columnIndex(header, ["Page", "Content Area", "Area"]);
  const localeIndex = columnIndex(header, ["Locale", "Language", "Market"]);
  const requestedCtaIndex = columnIndex(header, ["Requested CTA"]);
  const currentCtaIndex = columnIndex(header, ["Current CTA"]);
  const requestedLinkIndex = columnIndex(header, ["Requested Link", "Requested Link Direction"]);
  const currentLinkIndex = columnIndex(header, ["Current Link", "Current Link Direction"]);
  const requestedImageIndex = columnIndex(header, [
    "Requested Image / Placement Notes",
    "Requested Image Reference",
    "Requested Image",
  ]);
  const currentImageIndex = columnIndex(header, [
    "Current Image / Placement Notes",
    "Current Image Reference",
    "Current Image",
  ]);
  const ctaIndex = requestedCtaIndex >= 0 ? requestedCtaIndex : columnIndex(header, ["CTA", "CTA Label", "Button Text"]);
  const linkIndex = requestedLinkIndex >= 0 ? requestedLinkIndex : columnIndex(header, ["Link Direction", "Link", "URL", "Destination"]);
  const imageIndex =
    requestedImageIndex >= 0
      ? requestedImageIndex
      : columnIndex(header, [
          "Image / Placement Notes",
          "Image Reference / Placement Notes",
          "Image Reference",
          "Image Reference / Notes",
          "Image Information",
          "Image",
          "Image Notes",
        ]);
  const placementIndex = columnIndex(header, ["Placement Notes", "Placement", "Image Placement Notes"]);
  const sizeIndex = columnIndex(header, ["Size"]);
  const notesIndex = columnIndex(header, ["Notes", "Implementation Notes"]);
  const sectionIndex = columnIndex(header, ["Section", "Update Center Section"]);

  return table.slice(1).flatMap((row) => {
    const label = row[slotIndex]?.trim();
    if (!label) return [];
    const hasRequestedColumns = requestedTextIndex >= 0 || requestedCtaIndex >= 0 || requestedLinkIndex >= 0 || requestedImageIndex >= 0;
    const hasRequestedValue = [requestedTextIndex, requestedCtaIndex, requestedLinkIndex, requestedImageIndex, notesIndex]
      .filter((index) => index >= 0)
      .some((index) => row[index]?.trim());
    if (hasRequestedColumns && !hasRequestedValue) return [];

    const ctaValue =
      (ctaIndex >= 0 ? row[ctaIndex]?.trim() : "") ||
      (hasRequestedValue && currentCtaIndex >= 0 ? row[currentCtaIndex]?.trim() : "");
    const linkValue =
      (linkIndex >= 0 ? row[linkIndex]?.trim() : "") ||
      (hasRequestedValue && currentLinkIndex >= 0 ? row[currentLinkIndex]?.trim() : "");
    const imageValue =
      (imageIndex >= 0 ? row[imageIndex]?.trim() : "") ||
      (hasRequestedValue && currentImageIndex >= 0 ? row[currentImageIndex]?.trim() : "");
    const placementValue = placementIndex >= 0 && placementIndex !== imageIndex ? row[placementIndex]?.trim() : "";

    const details = [
      sizeIndex >= 0 && row[sizeIndex] ? `Size: ${row[sizeIndex]}` : "",
      textIndex >= 0 && row[textIndex] ? `Text: ${row[textIndex]}` : "",
      ctaValue ? `CTA: ${ctaValue}` : "",
      linkValue ? `Link Direction: ${linkValue}` : "",
      joinLines(imageValue, placementValue) ? `Image / Placement Notes: ${joinLines(imageValue, placementValue)}` : "",
      notesIndex >= 0 && row[notesIndex] ? `Notes: ${row[notesIndex]}` : "",
    ].filter(Boolean);
    const section = sectionIndex >= 0 ? sectionFromValue(row[sectionIndex]) : null;
    return [
      {
        page: inferPage(pageIndex >= 0 ? row[pageIndex] : "", section ? UPDATE_CENTER_PAGE : HOME_PAGE),
        label,
        locale: localeIndex >= 0 ? row[localeIndex] || null : null,
        details: details.join("\n"),
        section,
      },
    ];
  });
}

function sectionFromValue(value: string | null | undefined): GrowUpdateCenterSection | null {
  const key = compactKey(value);
  return GROW_UPDATE_CENTER_SECTIONS.find((section) => compactKey(section.label) === key || compactKey(section.id) === key)?.id ?? null;
}

function parseLegacyTable(table: WordTable, tableIndex: number): ParsedRow[] {
  const headingText = table
    .slice(0, 2)
    .flat()
    .join(" ");
  const page = inferPage(headingText, tableIndex === 1 ? HOME_PAGE : UPDATE_CENTER_PAGE);
  const section = sectionFromValue(headingText);

  return table.slice(1).flatMap((row) => {
    const label = row[0]?.trim();
    const details = row.slice(1).filter(Boolean).join("\n").trim();
    if (!label || !details || compactKey(label) === "date") return [];
    if (compactKey(label).includes("visibilitybystatus")) return [];
    return [{ page, label, locale: null, details, section }];
  });
}

function parseRows(tables: WordTable[]) {
  return tables.flatMap((table, index) => {
    const structured = parseStructuredTable(table);
    return structured.length ? structured : parseLegacyTable(table, index);
  });
}

function parseFields(details: string): ParsedFields {
  const labels = new Set([
    "size",
    "text",
    "cta",
    "linkdirection",
    "link",
    "image",
    "imageinformation",
    "imagereference",
    "imageplacementnotes",
    "placementnotes",
    "title",
    "notes",
  ]);
  const values: Record<string, string[]> = {};
  let currentKey: string | null = null;

  for (const rawLine of details.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = /^([A-Za-z /]{2,40}):\s*(.*)$/.exec(line);
    const candidate = match ? compactKey(match[1]) : "";
    if (match && labels.has(candidate)) {
      currentKey = candidate;
      if (match[2].trim()) values[currentKey] = [...(values[currentKey] ?? []), match[2].trim()];
      continue;
    }
    if (currentKey) {
      values[currentKey] = [...(values[currentKey] ?? []), line];
    } else {
      values.text = [...(values.text ?? []), line];
    }
  }

  const text = [...(values.text ?? []), ...(values.title && !values.text ? values.title : [])].join("\n").trim();
  const linkDirection = stripBrackets([...(values.linkdirection ?? []), ...(values.link ?? [])].join("\n"));
  const imageInfo = stripBrackets(
    [
      ...(values.imageplacementnotes ?? []),
      ...(values.imageinformation ?? []),
      ...(values.imagereference ?? []),
      ...(values.image ?? []),
      ...(values.placementnotes ?? []),
    ].join("\n")
  );

  return {
    size: (values.size ?? []).join("\n").trim() || null,
    text,
    ctaLabel: stripBrackets((values.cta ?? []).join("\n")) || null,
    linkDirection: linkDirection || null,
    imageInfo: imageInfo || null,
    notes: (values.notes ?? []).join("\n").trim() || null,
  };
}

function normalizeLocale(value: string | null | undefined): GrowLocale[] {
  const key = normalizeKey(value);
  if (!key || key === "all" || key === "all locales" || key === "all markets") return [...GROW_LOCALE_CODES];
  if (key.includes("us") && key.includes("spanish")) return ["es-US"];
  if (key.includes("us") && key.includes("english")) return ["en-US"];
  if (key.includes("canada") && key.includes("french")) return ["fr-CA"];
  if (key.includes("ca") && key.includes("french")) return ["fr-CA"];
  if (key.includes("canada") && key.includes("english")) return ["en-CA"];
  if (key.includes("ca") && key.includes("english")) return ["en-CA"];
  if (key.includes("mexico") || key === "mx" || key.includes("mx spanish")) return ["es-MX"];
  if (key === "en us" || key === "enus") return ["en-US"];
  if (key === "es us" || key === "esus") return ["es-US"];
  if (key === "en ca" || key === "enca") return ["en-CA"];
  if (key === "fr ca" || key === "frca") return ["fr-CA"];
  if (key === "es mx" || key === "esmx") return ["es-MX"];
  return [DEFAULT_LOCALE];
}

function contentByLocale(text: string, locale: string | null): Record<string, string> {
  if (locale) {
    return Object.fromEntries(normalizeLocale(locale).map((code) => [code, text]));
  }

  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const localized: Record<string, string> = {};
  const unlocalized: string[] = [];

  for (const line of lines) {
    const match = /^(US\s*\/\s*CA English|US English|US Spanish|CA English|CA French|MX|Mexico|US\s*\/\s*EN|US\s*\/\s*SP|CA\s*\/\s*FR)\s+(.+)$/i.exec(line);
    if (!match) {
      unlocalized.push(line);
      continue;
    }

    const value = match[2].trim();
    const label = normalizeKey(match[1]);
    if (label.includes("us") && label.includes("ca") && label.includes("english")) {
      localized["en-US"] = value;
      localized["en-CA"] = value;
    } else {
      for (const code of normalizeLocale(match[1])) localized[code] = value;
    }
  }

  if (Object.keys(localized).length) {
    if (unlocalized.length) localized[DEFAULT_LOCALE] = [localized[DEFAULT_LOCALE], ...unlocalized].filter(Boolean).join("\n");
    return localized;
  }

  return { [DEFAULT_LOCALE]: text };
}

function slotKeyForLabel(label: string, page: GrowPageKey) {
  const key = normalizeKey(label);
  const exact = GROW_SLOTS.find((slot) => slot.page === page && normalizeKey(slot.label) === key);
  if (exact) return exact.slotKey;

  const heroMatch = /hero\s+carou?s?el?\s+(?:pos|position|slide)?\s*(\d+)/i.exec(key);
  if (page === HOME_PAGE && heroMatch) return `hero-${Number(heroMatch[1])}`;

  const monthlyMatch = /monthly\s+incentives?\s+(?:tile|pos|position)?\s*(\d+)/i.exec(key);
  if (page === HOME_PAGE && monthlyMatch) {
    const position = Number(monthlyMatch[1]);
    return position === 1 ? "monthly-incentives" : `monthly-incentives-${position}`;
  }

  const promotionMatch = /(?:flash\s+promo|promotion)\s+(?:pos|position)?\s*(\d+)/i.exec(key);
  if (page === UPDATE_CENTER_PAGE && promotionMatch) return `flash-promo-${Number(promotionMatch[1])}`;

  if (page === HOME_PAGE && key === "banner") return "top-banner";
  if (page === HOME_PAGE && key.includes("upcoming events")) return "upcoming-events";
  if (page === UPDATE_CENTER_PAGE && key.includes("video player")) return "video-player";
  if (page === UPDATE_CENTER_PAGE && key.includes("dollar memberships")) return "dollar-membership";
  if (page === UPDATE_CENTER_PAGE && key.includes("new customer gift")) return "new-customer-gift";
  if (page === UPDATE_CENTER_PAGE && key === "director guarantee") return "director-guarantee";
  if (page === UPDATE_CENTER_PAGE && key.includes("monthly incentive enroll 2")) return "enroll-2";
  if (page === UPDATE_CENTER_PAGE && key.includes("monthly incentive enroll 4")) return "enroll-4";
  if (page === UPDATE_CENTER_PAGE && key.includes("monthly incentive enroll 6")) return "enroll-6";
  if (page === UPDATE_CENTER_PAGE && key.includes("monthly incentive enroll 8")) return "enroll-8";
  if (page === UPDATE_CENTER_PAGE && key.includes("director 3 guarantee")) return "director-3-guarantee";
  if (page === UPDATE_CENTER_PAGE && key.includes("product updates")) return "product-update-2";

  return null;
}

function mergeContent(target: Record<string, string>, incoming: Record<string, string>) {
  for (const [locale, text] of Object.entries(incoming)) {
    if (!text.trim()) continue;
    target[locale] = target[locale] ? `${target[locale]}\n${text}` : text;
  }
}

function buildUnmapped(row: ParsedRow, fields: ParsedFields, reason: string): GrowLiveImportUnmapped {
  return {
    page: row.page,
    label: row.label,
    reason,
    preview: fields.text || row.details.slice(0, 260),
    imageInfo: fields.imageInfo,
    section: row.section ?? inferSection(row.label, null),
    ctaLabel: fields.ctaLabel,
    linkDirection: fields.linkDirection,
    content: contentByLocale(fields.text || row.details, row.locale),
  };
}

function parseMeta(paragraphs: string[], fileName: string): GrowImportMeta {
  const notes: string[] = [`Imported from Word template: ${fileName}`];
  let designLink: string | null = null;

  for (const paragraph of paragraphs.slice(0, 12)) {
    const goLive = /^Go Live Date:\s*(.+)$/i.exec(paragraph);
    if (goLive?.[1]) notes.push(`Source go-live date: ${goLive[1].trim()}`);

    const design = /^Design Link:\s*(.+)$/i.exec(paragraph);
    if (design?.[1]) designLink = design[1].trim();
  }

  return {
    designLink,
    notes: notes.join("\n"),
  };
}

export async function parseGrowWordImport(buffer: Buffer, fileName: string): Promise<GrowLiveImportResult> {
  const zip = await JSZip.loadAsync(buffer);
  const documentXml = await zip.file("word/document.xml")?.async("string");
  if (!documentXml) {
    throw new Error("This Word document does not contain readable document content.");
  }

  const tables = parseTables(documentXml);
  const paragraphs = parseParagraphs(documentXml);
  const rows = parseRows(tables);
  const mapped = new Map<string, GrowLiveImportBanner>();
  const unmapped: GrowLiveImportUnmapped[] = [];

  for (const row of rows) {
    const fields = parseFields(row.details);
    const slotKey = slotKeyForLabel(row.label, row.page);
    if (!slotKey || !findSlot(slotKey)) {
      unmapped.push(buildUnmapped(row, fields, "No confident GROW slot match."));
      continue;
    }

    const slot = findSlot(slotKey)!;
    const key = `${row.page}:${slotKey}`;
    const existing = mapped.get(key);
    const content = contentByLocale(fields.text || row.details, row.locale);

    if (existing) {
      mergeContent(existing.content, content);
      existing.size ||= fields.size;
      existing.ctaLabel ||= fields.ctaLabel;
      existing.linkDirection ||= fields.linkDirection;
      existing.imageInfo ||= fields.imageInfo;
      continue;
    }

    mapped.set(key, {
      page: row.page,
      slotKey,
      label: slot.label,
      section: row.page === UPDATE_CENTER_PAGE ? row.section ?? updateCenterSectionForSlot(slotKey) : null,
      position: slot.position,
      displayOrder: row.page === UPDATE_CENTER_PAGE ? slot.position : null,
      isVisible: true,
      size: fields.size,
      ctaLabel: fields.ctaLabel,
      linkDirection: fields.linkDirection,
      imageInfo: fields.imageInfo ?? fields.notes,
      imagePath: null,
      content: {
        ...Object.fromEntries(GROW_LOCALE_CODES.map((locale) => [locale, ""])),
        ...content,
      },
    });
  }

  return {
    importedAt: new Date().toISOString(),
    source: "word",
    fileName,
    meta: parseMeta(paragraphs, fileName),
    pages: {
      HOME: Array.from(mapped.values()).filter((item) => item.page === HOME_PAGE),
      UPDATE_CENTER: Array.from(mapped.values()).filter((item) => item.page === UPDATE_CENTER_PAGE),
    },
    unmapped,
  };
}
