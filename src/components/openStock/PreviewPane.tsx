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
  recommendedProducts:       ".o-productCarouselVue",
  accessories:               ".o-productDetails__accessories",
  // Pseudo-field used only by the full-page scroll-follow (no form input has
  // this name), so the Savings & Availability section can track the price
  // block without tying it to any focusable field.
  __pricingSection:          ".o-productDetails__price.-desktop",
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
  const img = cdnUrl(product.imageUrl);
  const accessoriesHtml = renderAccessoriesSection(extras.accessories ?? []);
  const recommendedHtml = renderRecommendedSection(extras.recommendations ?? []);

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
                  <div aria-label="Media Gallery" class="m-prodMedia">
                    <div aria-hidden="false" class="m-prodMedia__wrapper -thumbs">
                      <nav class="m-prodMedia__actions -thumbs"><div class="m-prodMedia__arrows"></div></nav>
                      <div class="m-prodMedia__list -thumbs slick-vertical slick-initialized slick-slider">
                        <div class="slick-list" style="height: 430px;">
                          <div class="slick-track" style="opacity:1;height:86px;transform:translate3d(0px,0px,0px);">
                            <div class="slick-slide slick-current slick-active active" data-slick-index="0" aria-hidden="false" style="width:109px;">
                              <div><button class="m-prodMedia__thumb" tabindex="0" style="width:100%;display:inline-block;"><img src="${escapeHtml(img)}" alt="Primary Image" class="noLazy loading"></button></div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div id="m-prodMedia" aria-label="Media Gallery" class="m-prodMedia__wrapper -images">
                      <nav class="m-prodMedia__actions -images">
                        <div class="m-prodMedia__counter"><span class="sr-only">Media </span>1 Of 1</div>
                        <div class="m-prodMedia__arrows"></div>
                      </nav>
                      <div class="m-prodMedia__zoom">
                        <div class="m-prodMedia__zoomImage">
                          <img src="${escapeHtml(img)}" alt="..." class="m-prodMedia__image" />
                        </div>
                      </div>
                      <div class="m-prodMedia__list -images slick-initialized slick-slider">
                        <div class="slick-list">
                          <div class="slick-track">
                            <div class="slick-slide slick-current slick-active" data-slick-index="0" aria-hidden="false" style="width:436px;">
                              <div>
                                <div data-zoom="${escapeHtml(img)}" class="m-prodMedia__mediaItem" style="width:100%;display:inline-block;" tabindex="0">
                                  <div class="m-prodMedia__mediaItem__contain">
                                    <img src="${escapeHtml(img)}" class="m-prodMedia__image" alt="${escapeHtml(title)}" />
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div role="dialog" class="m-prodMedia__wrapper -lightbox">
                        <div aria-hidden="true" class="m-prodMedia__lightbox">
                          <nav class="m-prodMedia__actions -lightbox">
                            <div class="m-prodMedia__counter -lightbox"><span class="sr-only">Media 1 Of 1</span></div>
                            <div class="m-prodMedia__arrows -lightbox"></div>
                            <button class="m-prodMedia__close">Close modal</button>
                          </nav>
                          <div class="m-prodMedia__list -lightbox slick-initialized slick-slider">
                            <div class="slick-list draggable">
                              <div class="slick-track" style="opacity:1;width:0;transform:translate3d(0px,0px,0px);">
                                <div class="slick-slide slick-current slick-active" data-slick-index="0" aria-hidden="false" style="width:0;">
                                  <div>
                                    <div class="m-prodMedia__lightboxImage" style="width:100%;display:inline-block;">
                                      <img src="${escapeHtml(img)}" alt="${escapeHtml(title)}" class="m-prodMedia__lightboxZoom" data-src="${escapeHtml(img)}">
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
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

              <div class="relative">
                ${accessoriesHtml}
                <div class="o-productDetails__addList"></div>
              </div>

              <div class="o-productDetails__desc -mobile">${escapeHtml(short)}</div>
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
