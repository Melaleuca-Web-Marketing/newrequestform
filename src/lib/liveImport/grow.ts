import "server-only";

import type { Page } from "playwright";
import { sanitizeRichTextHtml } from "@/lib/richText";
import {
  GROW_SLOTS,
  GROW_UPDATE_CENTER_SECTIONS,
  findSlot,
  updateCenterSectionForSlot,
  type GrowPageKey,
  type GrowUpdateCenterSection,
} from "@/lib/grow/slotTemplate";
import { gotoLivePage } from "./browser";
import type { GrowLiveImportBanner, GrowLiveImportResult, GrowLiveImportUnmapped } from "./growTypes";

const DETAILS_MARKER = "<!-- GROW_DETAILS -->";
const ENGLISH_LOCALE = "en-US";
const HOME_PAGE: GrowPageKey = "HOME";
const UPDATE_CENTER_PAGE: GrowPageKey = "UPDATE_CENTER";
const HERO_SLOT_KEYS = ["hero-1", "hero-2", "hero-3", "hero-4", "hero-5", "hero-6"];
const MONTHLY_SLOT_KEYS = ["monthly-incentives", "monthly-incentives-2", "monthly-incentives-3"];

type ExtractedCard = {
  title: string;
  html: string;
  detailsHtml: string;
  ctaLabel: string | null;
  linkDirection: string | null;
  imageInfo: string | null;
  slotHint: string | null;
};

type HomeExtraction = {
  topBanner: ExtractedCard | null;
  heroSlides: ExtractedCard[];
  monthlyIncentives: ExtractedCard[];
  unmapped: ExtractedCard[];
};

type UpdateCenterExtraction = {
  hero: ExtractedCard | null;
  sections: Record<string, ExtractedCard[]>;
  unmapped: ExtractedCard[];
};

function plainTextFromHtml(value: string) {
  return sanitizeRichTextHtml(value)
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#039;/gi, "'")
    .replace(/&apos;/gi, "'")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6])>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeContent(summaryHtml: string, detailsHtml = "") {
  const normalize = (value: string) =>
    sanitizeRichTextHtml(value)
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&quot;/gi, '"')
      .replace(/&#039;/gi, "'")
      .replace(/&apos;/gi, "'");
  const summary = normalize(summaryHtml);
  const details = normalize(detailsHtml);
  return details ? `${summary}${DETAILS_MARKER}${details}` : summary;
}

function normalizeHomeContent(summaryHtml: string) {
  return plainTextFromHtml(summaryHtml);
}

function buildBanner({
  page,
  slotKey,
  card,
  displayOrder,
}: {
  page: GrowPageKey;
  slotKey: string;
  card: ExtractedCard;
  displayOrder?: number | null;
}): GrowLiveImportBanner | null {
  const slot = findSlot(slotKey);
  if (!slot) return null;

  const section = page === UPDATE_CENTER_PAGE ? updateCenterSectionForSlot(slotKey) : null;

  return {
    page,
    slotKey,
    label: slot.label,
    section,
    position: slot.position,
    displayOrder: displayOrder ?? (page === UPDATE_CENTER_PAGE ? slot.position : null),
    isVisible: true,
    size: null,
    ctaLabel: card.ctaLabel,
    linkDirection: card.linkDirection,
    imageInfo: card.imageInfo,
    imagePath: null,
    content: {
      [ENGLISH_LOCALE]:
        page === HOME_PAGE ? normalizeHomeContent(card.html) : normalizeContent(card.html, card.detailsHtml),
    },
  };
}

function toUnmapped(
  page: GrowPageKey,
  card: ExtractedCard,
  reason: string,
  section: GrowUpdateCenterSection | null = null
): GrowLiveImportUnmapped {
  return {
    page,
    label: card.title || card.slotHint || "Unmapped content",
    reason,
    preview: plainTextFromHtml(card.html || card.title).slice(0, 260),
    imageInfo: card.imageInfo,
    section,
    ctaLabel: card.ctaLabel,
    linkDirection: card.linkDirection,
    content: {
      [ENGLISH_LOCALE]:
        page === HOME_PAGE ? normalizeHomeContent(card.html) : normalizeContent(card.html, card.detailsHtml),
    },
  };
}

export async function scrapeGrowLiveBaseline(): Promise<GrowLiveImportResult> {
  const homePage = await gotoLivePage("/grow");
  const home = await extractGrowHome(homePage);

  const updateCenterPage = await gotoLivePage("/grow/additional-resources/update-center");
  const updateCenter = await extractUpdateCenter(updateCenterPage);

  const homeMapped = [
    home.topBanner ? buildBanner({ page: HOME_PAGE, slotKey: "top-banner", card: home.topBanner }) : null,
    ...home.heroSlides.slice(0, HERO_SLOT_KEYS.length).map((card, index) =>
      buildBanner({ page: HOME_PAGE, slotKey: HERO_SLOT_KEYS[index], card })
    ),
    ...home.monthlyIncentives.slice(0, MONTHLY_SLOT_KEYS.length).map((card, index) =>
      buildBanner({ page: HOME_PAGE, slotKey: MONTHLY_SLOT_KEYS[index], card })
    ),
  ].filter(Boolean) as GrowLiveImportBanner[];

  const updateSlotsBySection = new Map<GrowUpdateCenterSection, string[]>();
  for (const section of GROW_UPDATE_CENTER_SECTIONS) {
    updateSlotsBySection.set(
      section.id,
      GROW_SLOTS.filter((slot) => slot.page === UPDATE_CENTER_PAGE && slot.section === section.id)
        .filter((slot) => slot.slotKey !== "video-player")
        .sort((a, b) => a.position - b.position)
        .map((slot) => slot.slotKey)
    );
  }

  const updateMapped: GrowLiveImportBanner[] = [];
  if (updateCenter.hero) {
    const heroBanner = buildBanner({
      page: UPDATE_CENTER_PAGE,
      slotKey: "video-player",
      card: updateCenter.hero,
      displayOrder: null,
    });
    if (heroBanner) updateMapped.push(heroBanner);
  }

  const unmapped: GrowLiveImportUnmapped[] = [
    ...home.unmapped.map((card) => toUnmapped(HOME_PAGE, card, "No confident GROW Home slot match.")),
    ...home.heroSlides
      .slice(HERO_SLOT_KEYS.length)
      .map((card) => toUnmapped(HOME_PAGE, card, "More than six hero slides were detected.")),
    ...home.monthlyIncentives
      .slice(MONTHLY_SLOT_KEYS.length)
      .map((card) => toUnmapped(HOME_PAGE, card, "More than three monthly incentive cards were detected.")),
    ...updateCenter.unmapped.map((card) =>
      toUnmapped(UPDATE_CENTER_PAGE, card, "No confident Update Center block match.")
    ),
  ];

  for (const section of GROW_UPDATE_CENTER_SECTIONS) {
    const cards = updateCenter.sections[section.id] ?? [];
    const slotKeys = updateSlotsBySection.get(section.id) ?? [];

    cards.forEach((card, index) => {
      const slotKey = slotKeys[index];
      if (!slotKey) {
        unmapped.push(
          toUnmapped(UPDATE_CENTER_PAGE, card, `No available ${section.label} slot for this live card.`, section.id)
        );
        return;
      }

      const banner = buildBanner({
        page: UPDATE_CENTER_PAGE,
        slotKey,
        card,
        displayOrder: index + 1,
      });
      if (banner) updateMapped.push(banner);
    });
  }

  return {
    importedAt: new Date().toISOString(),
    source: "live",
    pages: {
      HOME: homeMapped,
      UPDATE_CENTER: updateMapped,
    },
    unmapped,
  };
}

async function extractGrowHome(page: Page): Promise<HomeExtraction> {
  return page.evaluate(() => {
    const clean = (value: string | null | undefined) =>
      (value ?? "")
        .replace(/\u00a0/g, " ")
        .replace(/[❯›]/g, "")
        .replace(/\s+/g, " ")
        .trim();
    const absoluteUrl = (value: string | null | undefined) => {
      const source = clean(value);
      if (!source) return null;
      try {
        return new URL(source, window.location.origin).toString();
      } catch {
        return source;
      }
    };
    const backgroundUrl = (element: Element | null) => {
      if (!element) return null;
      const style = window.getComputedStyle(element);
      const match = /url\(["']?([^"')]+)["']?\)/i.exec(style.backgroundImage || "");
      return absoluteUrl(match?.[1]);
    };
    const backgroundUrlFromTree = (element: Element) => {
      const candidates = [element, ...Array.from(element.querySelectorAll("*"))];
      return candidates.map(backgroundUrl).find(Boolean) ?? null;
    };
    const bestImageSource = (image: HTMLImageElement | null) => {
      if (!image) return null;
      const srcset =
        image
          .closest("picture")
          ?.querySelector<HTMLSourceElement>("source[media*='1024'][srcset], source[srcset]")
          ?.srcset.split(",")[0]
          ?.trim()
          ?.split(/\s+/)[0] ?? "";
      const candidates = [image.dataset.src, srcset, image.currentSrc, image.getAttribute("src"), image.src];
      const currentPath = `${window.location.origin}${window.location.pathname}`.replace(/\/$/, "");
      return (
        candidates
          .map(absoluteUrl)
          .find((candidate) => candidate && candidate.replace(/\/$/, "") !== currentPath) ?? null
      );
    };
    const imageFrom = (element: Element) => {
      const images = Array.from(element.querySelectorAll<HTMLImageElement>("img[src], img[data-src]"));
      return images.map(bestImageSource).find(Boolean) ?? backgroundUrlFromTree(element);
    };
    const linkFrom = (element: Element) => {
      const anchor = element.querySelector<HTMLAnchorElement>("a[href]");
      return absoluteUrl(anchor?.href) ?? (element instanceof HTMLAnchorElement ? absoluteUrl(element.href) : null);
    };
    const ctaFrom = (element: Element) => {
      const normalizeCta = (value: string | null | undefined) => {
        const text = clean(value);
        if (/learn more/i.test(text)) return "Learn More";
        if (/get the tour/i.test(text)) return "Get the Tour";
        if (/watch video/i.test(text)) return "Watch Video";
        if (/shop now/i.test(text)) return "Shop Now";
        if (/view all team tools/i.test(text)) return "View All Team Tools";
        if (/details/i.test(text)) return "Details";
        if (/explore grow/i.test(text)) return "Explore GROW";
        return null;
      };
      const candidate = Array.from(element.querySelectorAll("a, button")).find((item) =>
        /(learn|shop|watch|details|view|explore|read)/i.test(clean(item.textContent))
      );
      if (candidate) return normalizeCta(candidate.textContent);
      const ctaParagraph = Array.from(element.querySelectorAll("p,span")).find((item) =>
        /(learn|shop|watch|details|view|explore|read)/i.test(clean(item.textContent))
      );
      return ctaParagraph ? normalizeCta(ctaParagraph.textContent) : null;
    };
    const titleFrom = (element: Element) => {
      const heading = element.querySelector(".m-rte h1,.m-rte h2,.m-rte h3,h1,h2,h3,h4,strong,b");
      return clean(heading?.textContent) || clean(element.textContent).slice(0, 120);
    };
    const htmlFrom = (element: Element) => {
      const source =
        element.querySelector(".m-fwBanner__rte .m-rte, .m-varWindow__content, .m-rte, [class*='rte']") ??
        element;
      const clone = source.cloneNode(true) as HTMLElement;
      clone.querySelectorAll("script,style,svg,noscript").forEach((node) => node.remove());
      clone.querySelectorAll("img").forEach((node) => node.remove());
      clone.querySelectorAll("[class],[style],[data-testid],[data-gtm-promo],[data-opt-promo],[tabindex]").forEach(
        (node) => {
          node.removeAttribute("class");
          node.removeAttribute("style");
          node.removeAttribute("data-testid");
          node.removeAttribute("data-gtm-promo");
          node.removeAttribute("data-opt-promo");
          node.removeAttribute("tabindex");
        }
      );
      Array.from(clone.querySelectorAll("a,button,p,span")).forEach((node) => {
        const text = clean(node.textContent);
        if (/^(learn more|get the tour|watch video|shop now|details|view all team tools)$/i.test(text)) {
          node.remove();
        }
      });
      return clone.innerHTML.trim() || `<p>${clean(element.textContent)}</p>`;
    };
    const cardFrom = (element: Element): ExtractedCard => ({
      title: titleFrom(element),
      html: htmlFrom(element),
      detailsHtml: "",
      ctaLabel: ctaFrom(element),
      linkDirection: linkFrom(element),
      imageInfo: imageFrom(element),
      slotHint: element.getAttribute("data-slot") || element.getAttribute("data-hero-slide"),
    });
    const isAccountWidget = (element: Element) => {
      const signature = `${element.id} ${element.className} ${element.textContent ?? ""}`;
      return /(standalone-level-widget|rallyware|level-widget|progress:\s*\d|executive director)/i.test(
        signature
      );
    };
    const uniqueByText = (cards: ExtractedCard[]) => {
      const seen = new Set<string>();
      return cards.filter((card) => {
        const key = `${card.title}|${card.imageInfo ?? ""}`;
        if (seen.has(key) || !card.title) return false;
        seen.add(key);
        return true;
      });
    };

    const topBannerElement = document.querySelector(
      "[data-slot='top-banner'], .top-announcement, .announcement, [class*='announcement']"
    );

    const heroCandidates = Array.from(
      document.querySelectorAll(
        ".o-heroCarousel__slider .slick-slide:not(.slick-cloned) [data-testid='link-fullWidthBanner'], .o-heroCarousel__slider .slick-slide:not(.slick-cloned) .m-fwBanner, [data-hero-slide], [data-slot^='hero-'], .hero-slide"
      )
    ).filter((element) => !isAccountWidget(element) && clean(element.textContent).length > 8);

    const variableWindows = Array.from(
      document.querySelectorAll("article[data-testid='article-varWindow'], article.m-varWindow")
    ).filter((element) => !isAccountWidget(element) && clean(element.textContent).length > 10);

    const dashboardTilePattern =
      /^(Enrollment Center|My Team|My Customers|Manage Your To-Dos|Your Business Report|Grow Your Contacts|B\.E\.S\.T\. Series Training|Melaleuca Leadercast|Riverbend Ranch)\b/i;
    const monthlyCandidates = variableWindows.filter((element) => {
      const text = clean(element.textContent);
      if (dashboardTilePattern.test(text)) return false;
      return /(new members|safety bundle|ipad|reward card|qualif|monthly incentive)/i.test(text);
    });

    const quickLinkCandidates = variableWindows.filter((element) =>
      /(quick links|events|update center|digital library|foundation|celebration)/i.test(clean(element.textContent))
    );

    return {
      topBanner: topBannerElement ? cardFrom(topBannerElement) : null,
      heroSlides: uniqueByText(heroCandidates.map(cardFrom)),
      monthlyIncentives: uniqueByText(monthlyCandidates.map(cardFrom)),
      unmapped: uniqueByText(quickLinkCandidates.map(cardFrom)).slice(0, 8),
    };
  });
}

async function extractUpdateCenter(page: Page): Promise<UpdateCenterExtraction> {
  return page.evaluate((sectionLabels) => {
    const clean = (value: string | null | undefined) =>
      (value ?? "")
        .replace(/\u00a0/g, " ")
        .replace(/[❯›]/g, "")
        .replace(/\s+/g, " ")
        .trim();
    const absoluteUrl = (value: string | null | undefined) => {
      const source = clean(value);
      if (!source) return null;
      try {
        return new URL(source, window.location.origin).toString();
      } catch {
        return source;
      }
    };
    const backgroundUrl = (element: Element | null) => {
      if (!element) return null;
      const style = window.getComputedStyle(element);
      const match = /url\(["']?([^"')]+)["']?\)/i.exec(style.backgroundImage || "");
      return absoluteUrl(match?.[1]);
    };
    const backgroundUrlFromTree = (element: Element) => {
      const candidates = [element, ...Array.from(element.querySelectorAll("*"))];
      return candidates.map(backgroundUrl).find(Boolean) ?? null;
    };
    const bestImageSource = (image: HTMLImageElement | null) => {
      if (!image) return null;
      const srcset =
        image
          .closest("picture")
          ?.querySelector<HTMLSourceElement>("source[media*='1024'][srcset], source[srcset]")
          ?.srcset.split(",")[0]
          ?.trim()
          ?.split(/\s+/)[0] ?? "";
      const candidates = [image.dataset.src, srcset, image.currentSrc, image.getAttribute("src"), image.src];
      const currentPath = `${window.location.origin}${window.location.pathname}`.replace(/\/$/, "");
      return (
        candidates
          .map(absoluteUrl)
          .find((candidate) => candidate && candidate.replace(/\/$/, "") !== currentPath) ?? null
      );
    };
    const imageFrom = (element: Element) => {
      const images = Array.from(element.querySelectorAll<HTMLImageElement>("img[src], img[data-src]"));
      const resolved = images.map(bestImageSource).find(Boolean) ?? backgroundUrlFromTree(element);
      return resolved && !/\/grow\/additional-resources\/update-center$/i.test(resolved) ? resolved : null;
    };
    const linkFrom = (element: Element) => {
      const anchor = Array.from(element.querySelectorAll<HTMLAnchorElement>("a[href]")).find((item) => {
        const href = item.getAttribute("href") ?? "";
        return href && href !== "#";
      });
      return absoluteUrl(anchor?.href);
    };
    const ctaFrom = (element: Element) => {
      const normalizeCta = (value: string | null | undefined) => {
        const text = clean(value);
        if (/learn more/i.test(text)) return "Learn More";
        if (/shop now/i.test(text)) return "Shop Now";
        if (/watch video/i.test(text)) return "Watch Video";
        if (/details/i.test(text)) return "Details";
        if (/read more/i.test(text)) return "Read More";
        if (/view/i.test(text)) return "View";
        return null;
      };
      const candidate = Array.from(element.querySelectorAll("a, button")).find((item) =>
        /(details|learn|shop|watch|read|view)/i.test(clean(item.textContent))
      );
      return candidate ? normalizeCta(candidate.textContent) : null;
    };
    const titleFrom = (element: Element) => {
      const heading = element.querySelector(".relative h1,.relative h2,.relative h3,h1,h2,h3,h4,strong,b");
      return clean(heading?.textContent) || clean(element.textContent).slice(0, 120);
    };
    const splitDetails = (element: Element) => {
      const summarySource =
        element.querySelector(".relative [class*='text-base'], .relative div:not(.absolute), .w-full [class*='text-base']") ??
        element;
      const detailArea = element.querySelector(".o-accordion__content [class*='text-base'], .o-accordion__content");

      const textWithoutMedia = (source: Element) => {
        const clone = source.cloneNode(true) as HTMLElement;
        clone.querySelectorAll("script,style,svg,noscript,picture,img,source,video,iframe,canvas").forEach((node) => node.remove());
        return clean(clone.textContent);
      };

      const cleanClone = (source: Element) => {
        const clone = source.cloneNode(true) as HTMLElement;
        clone.querySelectorAll("script,style,svg,noscript,picture,img,source,video,iframe,canvas").forEach((node) => node.remove());
        clone.querySelectorAll("button").forEach((node) => node.remove());
        clone.querySelectorAll("[class],[style],[data-testid],[data-gtm-promo],[data-opt-promo],[tabindex]").forEach(
          (node) => {
            node.removeAttribute("class");
            node.removeAttribute("style");
            node.removeAttribute("data-testid");
            node.removeAttribute("data-gtm-promo");
            node.removeAttribute("data-opt-promo");
            node.removeAttribute("tabindex");
          }
        );
        return clone.innerHTML.trim();
      };

      return {
        summaryHtml: cleanClone(summarySource) || `<p>${textWithoutMedia(element)}</p>`,
        detailsHtml: detailArea ? cleanClone(detailArea) : "",
      };
    };
    const cardFrom = (element: Element): ExtractedCard => {
      const split = splitDetails(element);
      return {
        title: titleFrom(element),
        html: split.summaryHtml,
        detailsHtml: split.detailsHtml,
        ctaLabel: ctaFrom(element),
        linkDirection: linkFrom(element),
        imageInfo: imageFrom(element),
        slotHint: element.getAttribute("data-slot"),
      };
    };
    const isAccountWidget = (element: Element) => {
      const signature = `${element.id} ${element.className} ${element.textContent ?? ""}`;
      return /(standalone-level-widget|rallyware|level-widget|progress:\s*\d|executive director)/i.test(
        signature
      );
    };
    const uniqueByTitle = (cards: ExtractedCard[]) => {
      const seen = new Set<string>();
      return cards.filter((card) => {
        const key = `${card.title}|${card.imageInfo ?? ""}`;
        if (seen.has(key) || !card.title) return false;
        seen.add(key);
        return true;
      });
    };

    const heroElement = document.querySelector(
      ".m-fwBanner.-videoToggle, [data-slot='video-player'], [class*='video'], header + section"
    );
    const sections: Record<string, ExtractedCard[]> = {};
    for (const section of sectionLabels) sections[section.id] = [];

    const unmapped: ExtractedCard[] = [];
    for (const section of sectionLabels) {
      const heading = document.getElementById(`accordion-${section.id}`);
      const container = heading?.nextElementSibling ?? heading?.parentElement?.querySelector(":scope > div");
      const cards = Array.from(container?.querySelectorAll(".o-growAccordion") ?? []).filter((element) => {
        if (isAccountWidget(element)) return false;
        return clean(element.textContent).length > 12;
      });

      if (cards.length > 0) {
        sections[section.id] = cards.map(cardFrom);
      }
    }

    if (Object.values(sections).every((cards) => cards.length === 0)) {
      const fallbackCards = Array.from(
        document.querySelectorAll("article, .card, [class*='card'], [class*='update'], [class*='promo']")
      ).filter((element) => {
        if (isAccountWidget(element)) return false;
        const text = clean(element.textContent);
        if (text.length < 12) return false;
        return !/promotions\s+business updates\s+product updates/i.test(text);
      });
      unmapped.push(...fallbackCards.map(cardFrom));
    }

    for (const section of sectionLabels) {
      sections[section.id] = uniqueByTitle(sections[section.id]);
    }

    return {
      hero: heroElement ? cardFrom(heroElement) : null,
      sections,
      unmapped: uniqueByTitle(unmapped).slice(0, 12),
    };
  }, GROW_UPDATE_CENTER_SECTIONS.map((section) => ({ id: section.id, label: section.label })));
}
