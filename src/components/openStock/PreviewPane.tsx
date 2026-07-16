"use client";

import * as React from "react";
import DOMPurify from "isomorphic-dompurify";
import { useCatalogPreview } from "@/lib/useCatalogPreview";
import { catalogImageUrl } from "@/lib/catalogImages";
import { richTextToPlainText } from "@/lib/richText";

// Maps form field names → CSS selectors inside the preview iframe
const FIELD_HIGHLIGHT_MAP: Record<string, string> = {
  productName:               ".o-productDetails__heading",
  skuNumber:                 ".o-productDetails__details",
  shortDescriptionenUS:      ".o-productDetails__desc",
  shortDescriptionenCA:      ".o-productDetails__desc",
  longDescription:           "#textLongDescription",
  longDescriptionenCA:       "#textLongDescription",
  longDescriptionesMX:       "#textLongDescription",
  stamp:                     ".a-stamp",
  offSaleMessage:            ".o-productDetails__heading", // no direct preview element; fallback
  unitOfMeasureValueenUS:    ".o-productDetails__details",
  unitOfMeasureTitleenUS:    ".o-productDetails__details",
  unitOfMeasureValueenCA:    ".o-productDetails__details",
  unitOfMeasureTitleenCA:    ".o-productDetails__details",
  unitOfMeasureValueesMX:    ".o-productDetails__details",
  unitOfMeasureTitleesMX:    ".o-productDetails__details",
  savingsAmountenUS:         ".preview-pack-savings",
  savingsAmountenCA:         ".preview-pack-savings",
  savingsAmountesMX:         ".preview-pack-savings",
  recommendedProducts:       ".o-productCarouselVue",
  accessories:               ".o-productDetails__accessories",
  // Pseudo-field used only by the full-page scroll-follow (no form input has
  // this name), so the Savings & Availability section can track the savings
  // area without tying it to any focusable field.
  __pricingSection:          ".preview-savings-anchor",
};

function cdnUrl(path?: string | null) {
  return catalogImageUrl(path);
}

type CultureRow = {
  cultureCode?: string;
  translatedName?: string;
  translatedShort?: string;
  translatedLong?: string;
};
type AccessoryRow = { accessorySku?: string; accessoryLabel?: string };
type RecommendationRow = { sku: string };
type DisplayItem = { sku: string; title: string; img: string };
type PreviewMediaItem = {
  label: string;
  src: string;
  tooltip: string;
};

const FPO_MEDIA_NOTE =
  "FPO means For Placement Only. These are example images to show where product media appears; final assets come from the image and label paths submitted with the request.";

const PREVIEW_MEDIA_ITEMS: PreviewMediaItem[] = [
  {
    label: "Glamour Image",
    src: "/6969h-02-enus.png",
    tooltip:
      "Glamour Image: the product-page image shown first in the carousel to present the product in a polished context.",
  },
  {
    label: "Hero Image",
    src: "/6969h-01-enus.png",
    tooltip:
      "Hero Image: the clean catalog image customers see from category and product listing pages.",
  },
  {
    label: "Label Image",
    src: "/6969_enUs.gif",
    tooltip:
      "Label Image: close-up label or packaging artwork shown when shoppers need to inspect product details.",
  },
];

export type ProductForm = {
  sku: string;
  productName: string;
  shortDescription?: string;
  longDescription?: string;
  longDescriptionenCA?: string;
  longDescriptionesMX?: string;
  stamp?: string | null;
  offSaleMessage?: string | null;
  onSaleDate?: string | null;
  offSaleDate?: string | null;
  uomTitleUS?: string;
  uomValueUS?: string;
  uomTitleCA?: string;
  uomValueCA?: string;
  savingsUS?: string | null;
  savingsCA?: string | null;
  savingsMX?: string | null;
  imageUrl?: string;
  memberPrice?: string;
  nonMemberPrice?: string;
  points?: number;
  recommendations?: RecommendationRow[];
  accessories: AccessoryRow[];
  cultures: CultureRow[];
};

function escapeHtml(s: string) {
  return (s || "").replace(/[&<>"']/g, (ch) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]!)
  );
}

function catalogTitle(value: string | null | undefined, fallback: string) {
  return richTextToPlainText(value).replace(/\s+/g, " ").trim() || fallback;
}

function toDateSpan(on?: string | null, off?: string | null) {
  if (!on && !off) return "";
  const fmt = (d?: string | null) => (d ? new Date(d).toLocaleDateString() : "—");
  return `${fmt(on)} – ${fmt(off)}`;
}

function pickCulture(product: ProductForm, culture: string) {
  const row = product.cultures?.find(
    (c) => (c.cultureCode || "").toLowerCase() === culture.toLowerCase()
  );
  const normalizedCulture = culture.replace("-", "").toLowerCase();
  const marketLong =
    normalizedCulture === "enca"
      ? product.longDescriptionenCA
      : normalizedCulture === "esmx"
        ? product.longDescriptionesMX
        : "";
  return {
    title: row?.translatedName || product.productName || "Untitled Product",
    short: row?.translatedShort || product.shortDescription || "",
    long: row?.translatedLong || marketLong || product.longDescription || "",
  };
}

function savingsForCulture(product: ProductForm, culture: string) {
  const normalizedCulture = culture.replace("-", "").toLowerCase();
  if (normalizedCulture === "enca") return product.savingsCA;
  if (normalizedCulture === "esmx") return product.savingsMX;
  return product.savingsUS;
}

function formatSavingsAmount(value?: string | null) {
  const cleaned = String(value ?? "").replace(/[$,\s]/g, "");
  if (!cleaned) return "";
  const amount = Number(cleaned);
  if (!Number.isFinite(amount) || amount <= 0) return "";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function renderSavingsBlock(amount: string, variant: "desktop" | "mobile") {
  if (!amount) return "";
  const visibilityClass = variant === "desktop" ? "hidden md:block" : "md:hidden";
  return `
<div class="preview-pack-savings ${visibilityClass}">
  <p class="pb-20">
    <span class="text-sm pt-10">
      <svg aria-hidden="true" focusable="false" data-prefix="fas" data-icon="tags" class="inline mr-5 w-15 svg-inline--fa fa-tags fa-w-20" role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 512">
        <path fill="#E01010" d="M497.941 225.941L286.059 14.059A48 48 0 0 0 252.118 0H48C21.49 0 0 21.49 0 48v204.118a48 48 0 0 0 14.059 33.941l211.882 211.882c18.744 18.745 49.136 18.746 67.882 0l204.118-204.118c18.745-18.745 18.745-49.137 0-67.882zM112 160c-26.51 0-48-21.49-48-48s21.49-48 48-48 48 21.49 48 48-21.49 48-48 48zm513.941 133.823L421.823 497.941c-18.745 18.745-49.137 18.745-67.882 0l-.36-.36L527.64 323.522c16.999-16.999 26.36-39.6 26.36-63.64s-9.362-46.641-26.36-63.64L331.397 0h48.721a48 48 0 0 1 33.941 14.059l211.882 211.882c18.745 18.745 18.745 49.137 0 67.882z"></path>
      </svg>
      <span class="text-red"><strong>Save ${escapeHtml(amount)}</strong></span> vs buying individual products
    </span>
  </p>
</div>`;
}

function renderCartAddConfig() {
  return `
<div class="m-cartAddConfig preview-cart-add-config">
  <div class="m-cartAddConfig__quantity">
    <div class="a-quantity">
      <button class="a-quantity__btn" type="button" tabindex="-1" aria-disabled="false" aria-label="Decrease">
        <span class="a-icon material-icons -inherit" aria-hidden="true">remove</span>
      </button>
      <input role="spinbutton" class="a-quantity__input" aria-label="Quantity" aria-valuenow="1" aria-valuetext="1" aria-valuemin="1" aria-valuemax="99" aria-disabled="false" maxlength="2" value="1" readonly>
      <button class="a-quantity__btn" type="button" tabindex="-1" aria-label="Increase" aria-disabled="false">
        <span class="a-icon material-icons -inherit" aria-hidden="true">add</span>
      </button>
    </div>
  </div>
  <div class="m-cartAddConfig__btn">
    <button class="a-button h-full w-full justify-center" type="button">ADD TO CART</button>
  </div>
  <div class="m-cartAddConfig__loading" role="alert">
    <div class="a-loadingSpinner -sm" aria-atomic="true" aria-live="assertive"></div>
  </div>
</div>`;
}

function renderMediaTooltip(item: PreviewMediaItem, index: number) {
  const tooltipText = `${item.tooltip} ${FPO_MEDIA_NOTE}`;
  return `
<span class="preview-media-tooltip" id="preview-media-tip-${index}" role="tooltip">
  <span class="preview-media-tooltip__title">${escapeHtml(item.label)}</span>
  <span>${escapeHtml(tooltipText)}</span>
</span>`;
}

function renderPreviewMediaGallery(title: string) {
  const selected = PREVIEW_MEDIA_ITEMS[0];
  return `
<div aria-label="${escapeHtml(title)} Media Gallery" class="m-prodMedia preview-media-gallery">
  <div aria-hidden="false" class="m-prodMedia__wrapper -thumbs">
    <nav class="m-prodMedia__actions -thumbs">
      <div class="m-prodMedia__arrows"></div>
    </nav>
    <div class="m-prodMedia__list -thumbs slick-vertical slick-initialized slick-slider">
      <div class="slick-list" style="height: 258px;">
        <div class="slick-track" style="opacity:1;height:${PREVIEW_MEDIA_ITEMS.length * 86}px;transform:translate3d(0px,0px,0px);">
          ${PREVIEW_MEDIA_ITEMS.map(
            (item, index) => `
          <div class="slick-slide slick-active${index === 0 ? " slick-current active" : ""}" data-slick-index="${index}" aria-hidden="false" style="width:90px;">
            <div>
              <button class="m-prodMedia__thumb preview-media-help" type="button" aria-label="${escapeHtml(`${item.label} FPO example`)}" aria-describedby="preview-media-tip-${index}" style="width:100%;display:inline-block;">
                <img src="${escapeHtml(item.src)}" alt="${escapeHtml(`${item.label} example`)}" class="noLazy">
                <span class="preview-media-badge">FPO</span>
                ${renderMediaTooltip(item, index)}
              </button>
            </div>
          </div>`
          ).join("")}
        </div>
      </div>
    </div>
  </div>

  <div id="m-prodMedia" aria-label="${escapeHtml(title)} Media Gallery" class="m-prodMedia__wrapper -images">
    <nav class="m-prodMedia__actions -images">
      <div class="m-prodMedia__counter">
        <span class="sr-only">Media </span>1 Of ${PREVIEW_MEDIA_ITEMS.length}
      </div>
      <div class="m-prodMedia__arrows"></div>
    </nav>
    <div class="m-prodMedia__zoom"></div>
    <div class="m-prodMedia__list -images slick-initialized slick-slider">
      <div class="slick-list">
        <div class="slick-track">
          <div class="slick-slide slick-current slick-active" data-slick-index="0" aria-hidden="false" style="width:436px;">
            <div>
              <div data-zoom="${escapeHtml(selected.src)}" class="m-prodMedia__mediaItem preview-media-help preview-media-main" style="width:100%;display:inline-block;" tabindex="0" aria-describedby="preview-media-tip-main">
                <div class="m-prodMedia__mediaItem__contain">
                  <img src="${escapeHtml(selected.src)}" class="m-prodMedia__image" alt="${escapeHtml(`${selected.label} example for ${title}`)}" />
                  <span class="preview-media-main-badge">FPO</span>
                  <span class="preview-media-tooltip" id="preview-media-tip-main" role="tooltip">
                    <span class="preview-media-tooltip__title">For Placement Only</span>
                    <span>${escapeHtml(FPO_MEDIA_NOTE)} Hover the thumbnails to see what a Hero, Glamour, or Label image represents.</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div role="dialog" class="m-prodMedia__wrapper -lightbox">
      <div aria-hidden="true" class="m-prodMedia__lightbox"></div>
    </div>
  </div>
</div>`;
}

function renderAccessoriesSection(items: DisplayItem[]) {
  if (!items.length) return `<div class="o-productDetails__accessories mb-30 inline-block"><!----></div>`;
  const id = `acc-${Math.random().toString(36).slice(2)}`;
  const count = items.length;
  return `
<div class="o-productDetails__accessories">
  <div class="m-accessoriesAcc" button-label="Add To Cart">
    <div class="w-full md:flex">
      <button type="button" aria-label="Accessories (${count})" aria-expanded="true" aria-controls="${id}" class="m-accessoriesAcc__button">
        <span aria-hidden="true" class="m-accessoriesAcc__icon -opened">−</span>
        <span class="m-accessoriesAcc__textWrapper">
          <span class="m-accessoriesAcc__text -button">Accessories</span> (${count})
        </span>
      </button>
    </div>
    <div id="${id}" aria-hidden="false" class="m-accessoriesAcc__content">
      <ul>
        ${items
          .map(
            (x) => `
          <li class="m-accessoriesAcc__item">
            <div class="m-accessoriesAcc__media">
              <img src="${escapeHtml(x.img)}" aria-hidden="true" alt="${escapeHtml(x.title)}" class="m-accessoriesAcc__image">
            </div>
            <div class="m-accessoriesAcc__text -content">
              <span class="m-accessoriesAcc__link">${escapeHtml(x.title)}</span>
            </div>
          </li>`
          )
          .join("")}
      </ul>
    </div>
  </div>
</div>`;
}

function renderRecommendedSection(items: DisplayItem[]) {
  if (!items.length) return "";
  const total = items.length;
  const cols = Math.min(5, total);
  return `
<div class="preComponentLoader -productCarousel -preComponentLoaded">
  <div class="o-productCarouselVue preview-recommendations" data-testid="container-productCarousel" style="--preview-visible:${cols};">
    <div class="o-productCarouselVue__header">
      <h3 class="o-productCarouselVue__title">RECOMMENDED JUST FOR YOU</h3>
    </div>
    <div role="region" class="o-productCarouselVue__wrapper" aria-label="RECOMMENDED JUST FOR YOU" aria-roledescription="carousel">
      <div class="slick-initialized slick-slider slick-start${total <= cols ? " slick-end" : ""}" currentslide="0" slidecount="${total}" data-preview-carousel data-total="${total}">
        <div class="slick-list draggable">
          <div class="slick-track preview-recommendations__track" style="opacity:1;transform:translate3d(0px,0px,0px);" data-preview-carousel-track>
      ${items
        .map(
          (x) => `
            <div class="slick-slide slick-active preview-recommendations__slide" aria-hidden="false" aria-roledescription="slide" aria-label="Item ${escapeHtml(x.sku)}">
              <div>
                <article class="m-prodCard -carousel" data-productid="${escapeHtml(x.sku)}" style="width:100%;display:inline-block;">
                  <div class="m-prodCard__row -content">
                    <div class="m-prodCard__header">
                      <div class="m-prodCard__media">
                        <img src="${escapeHtml(x.img)}" alt="${escapeHtml(x.title)}" aria-hidden="true" class="m-prodCard__hero" />
                      </div>
                      <div class="m-prodCard__heading">
                        <em class="m-prodCard__title">${escapeHtml(x.title)}</em>
                      </div>
                    </div>
                    <div class="m-prodCard__body">
                      <div class="m-prodCard__content -bottom">
                        <div class="m-prodCard__pricing">
                          <span class="m-prodCard__text -price -mdBold"><span>$00.00</span></span>
                        </div>
                        <div class="m-prodCard__points">
                          <span class="m-prodCard__text -points">0 Points</span>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div class="m-prodCard__row -actions">
                    <div class="m-prodCard__button -shelfToggle">
                      <button type="button" aria-label="Select ${escapeHtml(x.title)}" aria-disabled="false" class="a-button justify-center -shelfToggle w-auto">
                        <span class="sr-only md:not-sr-only md:block">SELECT</span>
                      </button>
                    </div>
                  </div>
                </article>
              </div>
            </div>`
        )
        .join("")}
          </div>
        </div>
      </div>
      <nav class="o-productCarouselVue__actions">
        <div class="o-productCarouselVue__arrows">
          <button aria-label="Previous recommended products" class="o-productCarouselVue__button slick-prev slick-disabled" type="button" data-preview-carousel-prev>
            <span aria-hidden="true" class="slick-arrow-icon a-arrow -lg -left ml-12 mt-12 -thin">
              <span class="a-arrow__icon border-white">Previous</span>
            </span>
          </button>
          <button aria-label="Next recommended products" class="o-productCarouselVue__button slick-next${total <= cols ? " slick-disabled" : ""}" type="button" data-preview-carousel-next>
            <span aria-hidden="true" class="slick-arrow-icon a-arrow -lg -right ml-12 mt-12 -thin">
              <span class="a-arrow__icon border-white">Next</span>
            </span>
          </button>
        </div>
      </nav>
    </div>
  </div>
</div>`;
}

function buildPreviewHtml(product: ProductForm, culture: string, extras: { accessories?: DisplayItem[]; recommendations?: DisplayItem[] } = {}) {
  const { title, short, long } = pickCulture(product, culture);
  const uomUS = [product.uomValueUS, product.uomTitleUS].filter(Boolean).join(" ");
  const uomCA = [product.uomValueCA, product.uomTitleCA].filter(Boolean).join(" ");
  const uom = [uomUS, uomCA].filter(Boolean).join(" | ");
  const accessoriesHtml = renderAccessoriesSection(extras.accessories ?? []);
  const recommendedHtml = renderRecommendedSection(extras.recommendations ?? []);
  const savingsAmount = formatSavingsAmount(savingsForCulture(product, culture));
  const desktopSavingsHtml = renderSavingsBlock(savingsAmount, "desktop");
  const mobileSavingsHtml = renderSavingsBlock(savingsAmount, "mobile");
  const cartAddHtml = renderCartAddConfig();

  const stampHtml = (() => {
    if (!product.stamp || product.stamp === "NONE" || product.stamp === "") return "";
    const stampClassMap: Record<string, string> = {
      NEW: "-blueSolid",
      LIMITED_TIME: "-grayOutlined",
    };
    const cls = stampClassMap[product.stamp] || "-grayOutlined";
    const label = product.stamp.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    return `<em class="a-stamp hidden md:inline-flex ${cls}">${escapeHtml(label)}</em>`;
  })();

  const longSanitized = DOMPurify.sanitize(long ?? "", {
    ALLOWED_TAGS: ["p", "strong", "b", "em", "i", "u", "ul", "ol", "li", "br", "a"],
    ALLOWED_ATTR: ["href", "target", "rel"],
  });

  return `<!doctype html>
<html lang="en"><head>
  <link href="https://fonts.googleapis.com/css?family=Roboto:300,300i,400,400i,500,700,700i,900|Material+Icons&display=swap" rel="stylesheet">
  <link href="/live.css" rel="stylesheet">
  <link href="/live-preview-tweaks.css" rel="stylesheet">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/slick-carousel@1.8.1/slick/slick.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/slick-carousel@1.8.1/slick/slick-theme.css">
  <script src="https://cdn.jsdelivr.net/npm/jquery@3.7.1/dist/jquery.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/slick-carousel@1.8.1/slick/slick.min.js"></script>
  <style>
    #textLongDescription ul { list-style: disc; padding-left: 1.5rem; margin: 0.5rem 0; }
    #textLongDescription ol { list-style: decimal; padding-left: 1.5rem; margin: 0.5rem 0; }
    #textLongDescription li { margin-top: 0.25rem; }
    #textLongDescription strong { font-weight: 700; }
    #textLongDescription em { font-style: italic; }
    #textLongDescription a { color: #30862d; text-decoration: underline; }
    #textLongDescription p + p { margin-top: 0.5rem; }
    .preview-highlight {
      outline: 2px solid #30862d !important;
      outline-offset: 4px;
      border-radius: 4px;
      background-color: rgba(48, 134, 45, 0.08) !important;
      transition: outline 0.15s, background-color 0.15s;
    }
    .preview-media-gallery .m-prodMedia__thumb,
    .preview-media-main {
      position: relative;
    }
    .preview-media-gallery .m-prodMedia__thumb {
      border: 1px solid transparent;
      padding: 2px;
    }
    .preview-media-gallery .m-prodMedia__thumb:hover,
    .preview-media-gallery .m-prodMedia__thumb:focus,
    .preview-media-gallery .m-prodMedia__thumb.active {
      border-color: #30862d;
      outline: none;
    }
    .preview-media-gallery .m-prodMedia__thumb img {
      display: block;
      height: 70px;
      object-fit: contain;
      width: 70px;
    }
    .preview-media-gallery {
      display: grid;
      gap: 20px;
      grid-template-columns: 90px minmax(0, 1fr);
      max-width: 100%;
      overflow: visible;
      width: 100%;
    }
    .preview-media-gallery .m-prodMedia__wrapper,
    .preview-media-gallery .m-prodMedia__list.-thumbs,
    .preview-media-gallery .m-prodMedia__list.-thumbs .slick-list {
      overflow: visible;
    }
    .preview-media-gallery .m-prodMedia__wrapper.-thumbs {
      display: block !important;
      height: auto;
      min-width: 90px;
      width: 90px;
    }
    .preview-media-gallery .m-prodMedia__list.-thumbs,
    .preview-media-gallery .m-prodMedia__list.-thumbs .slick-list,
    .preview-media-gallery .m-prodMedia__list.-thumbs .slick-track {
      display: block !important;
      height: auto !important;
      transform: none !important;
      width: 90px !important;
    }
    .preview-media-gallery .m-prodMedia__list.-thumbs .slick-slide,
    .preview-media-gallery .m-prodMedia__list.-thumbs .slick-slide > div {
      display: block !important;
      height: 80px;
      width: 90px !important;
    }
    .preview-media-gallery .m-prodMedia__wrapper.-images {
      display: block !important;
      min-width: 0;
      width: 100% !important;
    }
    .preview-media-gallery .m-prodMedia__list.-images,
    .preview-media-gallery .m-prodMedia__list.-images .slick-list,
    .preview-media-gallery .m-prodMedia__list.-images .slick-track,
    .preview-media-gallery .m-prodMedia__list.-images .slick-slide,
    .preview-media-gallery .m-prodMedia__list.-images .slick-slide > div {
      display: block !important;
      min-width: 0;
      width: 100% !important;
    }
    .preview-media-main {
      display: block !important;
      width: 100% !important;
    }
    .preview-media-main .m-prodMedia__mediaItem__contain {
      align-items: center;
      aspect-ratio: 1 / 1;
      display: flex;
      justify-content: center;
      width: 100%;
    }
    .preview-media-gallery .m-prodMedia__mediaItem__contain img,
    .preview-media-gallery .m-prodMedia__image {
      height: 100%;
      margin-left: 0;
      max-height: none;
      max-width: 100%;
      object-fit: contain;
      width: 100%;
    }
    .preview-media-badge,
    .preview-media-main-badge {
      background: rgba(37, 37, 37, 0.78);
      border-radius: 3px;
      color: #fff;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0;
      line-height: 1;
      padding: 3px 4px;
      position: absolute;
      z-index: 4;
    }
    .preview-media-badge {
      bottom: 4px;
      right: 4px;
    }
    .preview-media-main-badge {
      border-radius: 5px;
      font-size: 16px;
      left: 14px;
      padding: 7px 10px;
      top: 14px;
    }
    .preview-media-tooltip {
      background: #252525;
      border-radius: 4px;
      box-shadow: 0 10px 30px rgba(0,0,0,0.22);
      color: #fff;
      display: block;
      font-size: 12px;
      font-weight: 400;
      left: 100%;
      line-height: 1.35;
      margin-left: 10px;
      max-width: 250px;
      opacity: 0;
      overflow-wrap: break-word;
      padding: 10px 12px;
      pointer-events: none;
      position: absolute;
      text-align: left;
      top: 50%;
      transform: translateY(-50%);
      transition: opacity 120ms ease, visibility 120ms ease;
      visibility: hidden;
      white-space: normal;
      width: max-content;
      z-index: 20;
    }
    .preview-media-tooltip__title {
      display: block;
      font-weight: 700;
      margin-bottom: 4px;
    }
    .preview-media-help:hover .preview-media-tooltip,
    .preview-media-help:focus .preview-media-tooltip,
    .preview-media-help:focus-within .preview-media-tooltip,
    .preview-media-help--open .preview-media-tooltip {
      opacity: 1;
      visibility: visible;
    }
    .preview-media-main .preview-media-tooltip {
      left: 18px;
      margin-left: 0;
      max-width: none;
      right: 18px;
      top: 18px;
      transform: none;
      width: auto;
    }
    @media (max-width: 767px) {
      .preview-media-gallery {
        grid-template-columns: minmax(0, 1fr);
      }
      .preview-media-gallery .m-prodMedia__wrapper.-thumbs,
      .preview-media-gallery .m-prodMedia__list.-thumbs,
      .preview-media-gallery .m-prodMedia__list.-thumbs .slick-list,
      .preview-media-gallery .m-prodMedia__list.-thumbs .slick-track {
        width: 100% !important;
      }
      .preview-media-gallery .m-prodMedia__list.-thumbs .slick-track {
        display: flex !important;
        gap: 8px;
      }
      .preview-media-tooltip {
        left: 0;
        margin-left: 0;
        top: 100%;
        transform: none;
      }
    }
  </style>
</head>
<body>
  <div class="right">
    <main id="mainContent" role="main" class="relative">
      <div><div></div></div>
      <div class="w-full max-w-xl px-8 mb-40 mx-auto md:mt-30 lg:px-20">
        <div class="preComponentLoader -productDetails -preComponentLoaded">
          <section id="section-pdp-top" class="o-productDetails">
            <div class="md:hidden">
              <h1 class="o-productDetails__heading">${escapeHtml(title)}</h1>
              <p class="o-productDetails__details">
                <span>Item: ${escapeHtml(product.sku || "")}</span>
                <span class="px-3"> | </span>
                <span>Size: <span class="font-bold">${escapeHtml(uom)}</span></span>
              </p>
            </div>

            <div class="w-full mt-20 mb-15 md:block md:w-1_2 md:my-0 md:pr-20 lg:pr-40">
              <div>
                <div>
                  ${renderPreviewMediaGallery(title)}
                </div>
              </div>
            </div>

            <div category="" class="o-productDetails__info">
              <div class="hidden md:block">
                <h1 class="o-productDetails__heading">${escapeHtml(title)}</h1>
                <p class="o-productDetails__details">
                  Item: ${escapeHtml(product.sku || "")}
                  <span class="px-3"> | </span>
                  Size: <span class="font-bold">${escapeHtml(uom)}</span>
                </p>
                ${stampHtml}
              </div>

              <div class="o-productDetails__desc -desktop">${escapeHtml(short)}</div>
              <div class="preview-savings-anchor">
                ${desktopSavingsHtml}
              </div>

              <div class="o-productDetails__price -desktop">
                <div class="m-productDetailPrice">
                  <div>
                    <p><span class="sr-only">Preferred value at </span>
                      <span class="m-productDetailPrice__primaryPrice">$00.00</span>
                      <span aria-hidden="true" class="m-productDetailPrice__primaryLabel">Member</span>
                    </p>
                  </div>
                  <div>
                    <p class="m-productDetailPrice__secondaryPriceAndLabel">
                      <span class="sr-only">Non-Member </span>$00.00
                      <span aria-hidden="true"> Non-Member</span>
                    </p>
                  </div>
                </div>
                <p class="o-productDetails__points"><span class="sr-only">Earn</span>0<span class="sr-only"> points with this purchase</span> Points</p>
              </div>

              <hr class="o-productDetails__divider">

              <div class="o-productDetails__price -mobile">
                <div class="m-productDetailPrice">
                  <div>
                    <p><span class="sr-only">Preferred value at </span>
                      <span class="m-productDetailPrice__primaryPrice">$00.00</span>
                      <span aria-hidden="true" class="m-productDetailPrice__primaryLabel">Member</span>
                    </p>
                  </div>
                  <div>
                    <p class="m-productDetailPrice__secondaryPriceAndLabel">
                      <span class="sr-only">Non-Member </span>$00.00
                      <span aria-hidden="true"> Non-Member</span>
                    </p>
                  </div>
                </div>
                <p class="o-productDetails__points"><span class="sr-only">Earn</span>0<span class="sr-only"> points with this purchase</span> Points</p>
              </div>

              ${cartAddHtml}

              <div class="relative">
                ${accessoriesHtml}
                <div class="o-productDetails__addList"></div>
              </div>

              <div class="o-productDetails__desc -mobile">${escapeHtml(short)}</div>
              ${mobileSavingsHtml}
            </div>
          </section>
        </div>
      </div>

      <nav class="m-jumpLinks">
        <ul class="m-jumpLinks__list">
          <li class="m-jumpLinks__item"><a href="#section-pdp-about" class="m-jumpLinks__link"><span class="m-jumpLinks__title -mobile">About</span><span class="m-jumpLinks__title -standard">About this product</span></a></li>
        </ul>
      </nav>

      <section id="section-pdp-about" class="w-full max-w-contain mx-auto">
        <header class="pb-40 sr-only">
          <h2 class="text-3xl text-gray-150 uppercase font-bold leading-base"><span class="block">About</span></h2>
        </header>
        <div id="textLongDescription">
          <div class="font-light px-10">
            ${longSanitized}
          </div>
        </div>
      </section>

      ${recommendedHtml}
    </main>
  </div>
  <script>
    (function() {
      function setupPreviewCarousel(root) {
        var track = root.querySelector('[data-preview-carousel-track]');
        var carousel = root.querySelector('[data-preview-carousel]');
        var prev = root.querySelector('[data-preview-carousel-prev]');
        var next = root.querySelector('[data-preview-carousel-next]');
        if (!track || !carousel || !prev || !next) return;

        var total = Number(carousel.getAttribute('data-total') || 0);
        var current = 0;

        function visibleCount() {
          var list = carousel.querySelector('.slick-list');
          var slide = track.querySelector('.slick-slide');
          var listWidth = list ? list.getBoundingClientRect().width : carousel.getBoundingClientRect().width;
          var slideWidth = slide ? slide.getBoundingClientRect().width : 170;
          return Math.max(1, Math.min(total, Math.floor(listWidth / Math.max(1, slideWidth))));
        }

        function update() {
          var visible = Math.max(1, visibleCount());
          var max = Math.max(0, total - visible);
          current = Math.min(current, max);
          root.style.setProperty('--preview-visible', String(visible));
          var slide = track.querySelector('.slick-slide');
          var slideWidth = slide ? slide.getBoundingClientRect().width : 170;
          track.style.transform = 'translate3d(-' + (current * slideWidth) + 'px, 0, 0)';
          prev.classList.toggle('slick-disabled', current === 0);
          next.classList.toggle('slick-disabled', current >= max);
          carousel.classList.toggle('slick-start', current === 0);
          carousel.classList.toggle('slick-end', current >= max);
        }

        prev.addEventListener('click', function() {
          current = Math.max(0, current - visibleCount());
          update();
        });
        next.addEventListener('click', function() {
          current = current + visibleCount();
          update();
        });
        window.addEventListener('resize', update);
        update();
      }

      document.querySelectorAll('.preview-recommendations').forEach(setupPreviewCarousel);

      document.querySelectorAll('.preview-media-help').forEach(function(el) {
        el.addEventListener('focusin', function() {
          el.classList.add('preview-media-help--open');
        });
        el.addEventListener('focusout', function() {
          el.classList.remove('preview-media-help--open');
        });
        el.addEventListener('click', function(event) {
          document.querySelectorAll('.preview-media-help--open').forEach(function(openEl) {
            if (openEl !== el) {
              openEl.classList.remove('preview-media-help--open');
            }
          });
          el.classList.add('preview-media-help--open');
          event.stopPropagation();
        });
      });

      document.addEventListener('click', function() {
        document.querySelectorAll('.preview-media-help--open').forEach(function(el) {
          el.classList.remove('preview-media-help--open');
        });
      });
    })();

    window.addEventListener('message', function(e) {
      if (!e.data || e.data.type !== 'highlight') return;
      document.querySelectorAll('.preview-highlight').forEach(function(el) {
        el.classList.remove('preview-highlight');
      });
      if (e.data.selector) {
        var els = document.querySelectorAll(e.data.selector);
        els.forEach(function(el) { el.classList.add('preview-highlight'); });
        if (els[0]) {
          // Scroll only this document. scrollIntoView would also scroll the
          // parent page (same-origin iframes propagate it to ancestor frames),
          // which yanks the form while the user is scrolling it.
          var rect = els[0].getBoundingClientRect();
          var top = rect.top + window.pageYOffset - Math.max(0, (window.innerHeight - rect.height) / 2);
          window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
        }
      }
    });
  </script>
</body></html>`;
}

export default function PreviewPane({
  product,
  culture = "en-US",
  highlightField,
}: {
  product: ProductForm | null;
  culture?: string;
  highlightField?: string | null;
}) {
  const iframeRef = React.useRef<HTMLIFrameElement>(null);
  const highlightSelector = highlightField ? (FIELD_HIGHLIGHT_MAP[highlightField] ?? null) : null;

  function postHighlight(selector: string | null) {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        { type: "highlight", selector: selector ?? null },
        "*"
      );
    } catch {
      // swallow cross-origin errors (shouldn't occur with srcDoc)
    }
  }

  // Re-send highlight whenever the focused field changes
  React.useEffect(() => {
    postHighlight(highlightSelector);
  }, [highlightSelector]);

  // Re-send highlight after each iframe reload (srcDoc change rebuilds the document)
  function handleLoad() {
    postHighlight(highlightSelector);
  }
  const skusForLookup = React.useMemo(() => {
    if (!product) return [] as string[];
    const acc = (product.accessories ?? []).map((a) => (a.accessorySku || "").toUpperCase());
    const rec = (product.recommendations ?? []).map((r) => (r.sku || "").toUpperCase());
    return Array.from(new Set([...acc, ...rec].filter(Boolean)));
  }, [product]);

  const { bySku: catalog } = useCatalogPreview(skusForLookup);

  const html = React.useMemo(() => {
    if (!product) {
      return `<!doctype html><html><body style="margin:0;font-family:sans-serif;padding:16px;color:#888">
        Fill in the form to see a live preview.
      </body></html>`;
    }

    const accessories: DisplayItem[] = (product.accessories ?? [])
      .map((a) => {
        const sku = (a.accessorySku || "").toUpperCase();
        if (!sku) return null;
        const meta = catalog[sku];
        return {
          sku,
          title: catalogTitle(a.accessoryLabel || meta?.productTitle, sku),
          img: cdnUrl(meta?.imagePath),
        };
      })
      .filter(Boolean) as DisplayItem[];

    const recommendations: DisplayItem[] = (product.recommendations ?? [])
      .map((r) => {
        const sku = (r.sku || "").toUpperCase();
        if (!sku) return null;
        const meta = catalog[sku];
        return { sku, title: catalogTitle(meta?.productTitle, sku), img: cdnUrl(meta?.imagePath) };
      })
      .filter(Boolean) as DisplayItem[];

    return buildPreviewHtml(product, culture, { accessories, recommendations });
  }, [product, culture, catalog]);

  return (
    <aside className="mt-2 min-w-0 lg:sticky lg:top-4 lg:mt-0 lg:self-start">
      <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2 px-1">
        Live Preview
      </div>
      <iframe
        ref={iframeRef}
        title="Live Product Preview"
        srcDoc={html}
        onLoad={handleLoad}
        className="h-[520px] w-full rounded-md border border-gray-200 bg-white shadow-sm sm:h-[640px] lg:h-[calc(100vh-140px)]"
      />
    </aside>
  );
}
