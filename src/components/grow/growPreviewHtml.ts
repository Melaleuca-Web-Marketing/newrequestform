import {
  GROW_UPDATE_CENTER_SECTIONS,
  updateCenterSectionForSlot,
  type GrowPageKey,
  type GrowUpdateCenterSection,
} from "@/lib/grow/slotTemplate";
import { sanitizeRichTextHtml } from "@/lib/richText";

export interface GrowPreviewBanner {
  slotKey: string;
  page?: GrowPageKey;
  position?: number;
  section?: string | null;
  displayOrder?: number | null;
  isVisible?: boolean | null;
  size: string | null;
  ctaLabel: string | null;
  linkDirection: string | null;
  imageInfo: string | null;
  imagePath?: string | null;
  content: Record<string, string>;
}

const CDN = "https://cdnsc1.melaleuca.com";

const HOME_ASSETS = {
  headerBg: `${CDN}/cdn-cgi/image/quality=85/na/images/grow-homepage/header/header-bkgd.png`,
  melaleucaLogo: `${CDN}/na/images/header/melaleuca-logo-reverse.svg`,
  growLogo: `${CDN}/na/images/grow-homepage/header/grow-nav-logo.png`,
  searchIcon: "/grow-search-icon3.png",
  bellIcon: "/grow-bell-icon.png",
  accountIcon: "/grow-account-icon.png",
  enrollIcon: "/grow-enroll-icon.png",
  hero: [
    `${CDN}/cdn-cgi/image/quality=85/na/images/grow-homepage/home/growintro.png`,
    `${CDN}/na/images/grow-homepage/home/202606/carousel-2.jpg`,
    `${CDN}/na/images/grow-homepage/home/carousel-4.jpg`,
    `${CDN}/na/images/grow-homepage/home/carousel-5.jpg`,
    `${CDN}/na/images/grow-homepage/home/carousel-success-1.jpg`,
    `${CDN}/na/images/grow-homepage/home/202606/carousel-2.jpg`,
  ],
  dashboards: [
    `${CDN}/cdn-cgi/image/quality=85/na/images/grow-homepage/home/hp-enrollcenter-trd.png`,
    `${CDN}/cdn-cgi/image/quality=85/na/images/grow-homepage/home/hp-teams-dashboard-trd.png`,
    `${CDN}/cdn-cgi/image/quality=85/na/images/grow-homepage/home/hp-mycustomers-dashboard-trd.png`,
  ],
  promos: [
    `${CDN}/na/images/grow-homepage/home/202606/promo-1.jpg`,
    `${CDN}/na/images/grow-homepage/home/202606/promo-2.jpg`,
    `${CDN}/na/images/grow-homepage/home/202606/promo-3.jpg`,
  ],
  resources: [
    `${CDN}/cdn-cgi/image/quality=85/na/images/grow-homepage/home/hp-todo-trd.png`,
    `${CDN}/cdn-cgi/image/quality=85/na/images/grow-homepage/home/hp-bizreports-trd.png`,
    `${CDN}/cdn-cgi/image/quality=85/na/images/grow-homepage/home/hp-contacts-trd.png`,
    `${CDN}/na/images/grow-homepage/home/hp-best-m.jpg`,
    `${CDN}/na/images/grow-homepage/home/hp-leadercast-m.jpg`,
    `${CDN}/na/images/grow-homepage/home/hp-riverbend-m.jpg`,
  ],
  quickLinks: [
    `${CDN}/na/images/grow-homepage/home/circle-events.png`,
    `${CDN}/na/images/grow-homepage/home/circle-update-center.png`,
    `${CDN}/na/images/grow-homepage/home/celebration.png`,
    `${CDN}/na/images/grow-homepage/home/circle-digital-library.png`,
    `${CDN}/na/images/grow-homepage/home/circle-foundation.png`,
  ],
};

const UPDATE_CENTER_ASSETS = {
  hero: `${CDN}/na/images/grow-homepage/additional-resources/update-center/2026/202604/main-header--en-us.jpg`,
  heroMobile: `${CDN}/na/images/grow-homepage/additional-resources/update-center/2026/202604/main-header-m--en-us.jpg`,
  play: `${CDN}/na/images/grow-homepage/additional-resources/update-center/video-button-overlay.png`,
  thumbnails: {
    "flash-promo-1": `${CDN}/na/images/grow-homepage/additional-resources/update-center/2026/202606/enroll-2--enus.jpg`,
    "flash-promo-2": `${CDN}/na/images/grow-homepage/additional-resources/update-center/2026/202606/enroll-6--enus.jpg`,
    "dollar-membership": `${CDN}/na/images/grow-homepage/additional-resources/update-center/2026/202606/enroll-8--enus.jpg`,
    "new-customer-gift": `${CDN}/na/images/grow-homepage/additional-resources/update-center/2026/202605/pacesetter-reset--enus.jpg`,
    "director-guarantee": `${CDN}/na/images/grow-homepage/additional-resources/update-center/2026/202605/double-pacesetter--enus.jpg`,
    "enroll-2": `${CDN}/na/images/grow-homepage/additional-resources/update-center/2026/202606/grow-enus.jpg`,
    "enroll-4": `${CDN}/na/images/grow-homepage/additional-resources/update-center/2026/202604/logo-gear-sale--en-us.jpg`,
  } satisfies Record<string, string>,
};

function escapeHtml(value: string) {
  return (value || "").replace(/[&<>"']/g, (ch) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]!)
  );
}

function formatHeroText(value: string) {
  return escapeHtml(value)
    .replace(/\r\n|\r|\n/g, "<br>")
    .replace(/&lt;br\b[\s\S]*?&gt;/gi, "<br>")
    .replace(/&lt;span\b[\s\S]*?font-bold[\s\S]*?&gt;/gi, "<strong>")
    .replace(/&lt;\/span&gt;/gi, "</strong>")
    .replace(/&lt;(\/?)(strong|b|em|i)\b[\s\S]*?&gt;/gi, "<$1$2>");
}

function textFor(banner: GrowPreviewBanner | undefined, locale: string) {
  return (banner?.content?.[locale] ?? "").trim();
}

function firstImageReference(banner: GrowPreviewBanner | undefined) {
  const raw = `${banner?.imagePath ?? ""} ${banner?.imageInfo ?? ""}`.trim();
  if (!raw) return "";
  return raw.match(/https?:\/\/[^\s"'<>]+/)?.[0] ?? raw;
}

function imageSourceFor(banner: GrowPreviewBanner | undefined, fallbackUrl: string) {
  const ref = firstImageReference(banner);
  const source = /^https?:\/\//.test(ref) || ref.startsWith("/") ? ref : fallbackUrl;

  return {
    source,
    reference: ref,
    usesFallback: !ref || source === fallbackUrl,
  };
}

function imageLayer({
  banner,
  fallbackUrl,
  className = "",
}: {
  banner?: GrowPreviewBanner;
  fallbackUrl: string;
  className?: string;
}) {
  const { source, reference, usesFallback } = imageSourceFor(banner, fallbackUrl);
  const label = reference && usesFallback ? `<span>${escapeHtml(reference)}</span>` : "";

  return `
    <div class="image-layer ${className}" style="background-image:url('${escapeHtml(source)}')">
      <img class="image-layer__img" src="${escapeHtml(source)}" alt="" />
      ${label}
    </div>`;
}

function renderGrowHeader() {
  const navItems = [
    "Home",
    "Enrolling",
    "My Customers",
    "My Team",
    "Learning Programs",
    "Digital Library",
    "To Dos",
    "Celebrating Success",
    "Events",
    "Additional Resources",
  ];

  return `
    <header class="o-siteHeaderGrow o-siteHeader grow-header" style="background-image:url('${HOME_ASSETS.headerBg}')">
      <div class="eyebrow">
        <div>
          <span>Product Store</span>
          <span>Our Story</span>
          <span>R3</span>
          <span>Rewards</span>
          <span>Services</span>
          <span>Riverbend Ranch</span>
          <strong>Grow (Business Center)</strong>
        </div>
        <span>jtorresenus test, Executive Director</span>
      </div>
      <div class="main-nav">
        <div class="menu-mark"><span></span><span></span><span></span><small>MENU</small></div>
        <img class="melaleuca-logo" src="${HOME_ASSETS.melaleucaLogo}" alt="Melaleuca" />
        <img class="grow-logo-img" src="${HOME_ASSETS.growLogo}" alt="GROW" />
        <div class="header-actions">
          <img class="header-action-img search" src="${HOME_ASSETS.searchIcon}" alt="Search" />
          <span class="header-icon-wrap bell">
            <img class="header-action-img" src="${HOME_ASSETS.bellIcon}" alt="Notifications" />
          </span>
          <img class="header-action-img account" src="${HOME_ASSETS.accountIcon}" alt="Account" />
          <span class="enroll">
            <img class="enroll-icon-img" src="${HOME_ASSETS.enrollIcon}" alt="" />
            ENROLL
          </span>
        </div>
      </div>
      <nav class="o-topNavigationCarousel category-nav" aria-label="GROW sections">
        ${navItems.map((item, index) => `<span class="${index === 0 ? "active" : ""}">${escapeHtml(item)}</span>`).join("")}
      </nav>
    </header>`;
}

function renderHeroCarousel(banners: Map<string, GrowPreviewBanner>, locale: string) {
  const heroKeys = ["hero-1", "hero-2", "hero-3", "hero-4", "hero-5", "hero-6"];
  const visibleHeroKeys = heroKeys.filter((slotKey) => banners.get(slotKey)?.isVisible !== false);
  const activeHeroKeys = visibleHeroKeys.length > 0 ? visibleHeroKeys : [heroKeys[0]];
  const defaultHeadlines = [
    "If you enrolled in May or June you can qualify for Double Pacesetter Bonuses!",
    "Welcome to the new Grow Home",
    "June Update Center",
    "Business-building resources",
    "Riverbend Ranch",
    "Success stories and resources",
  ];

  const slideData = activeHeroKeys.map((slotKey, index) => {
    const sourceIndex = heroKeys.indexOf(slotKey);
    const banner = banners.get(slotKey);
    const headline = textFor(banner, locale) || defaultHeadlines[sourceIndex] || defaultHeadlines[index];
    const cta = (banner?.ctaLabel ?? "").trim() || "Learn More";
    const link = (banner?.linkDirection ?? "").trim();
    const size = (banner?.size ?? "").trim();
    const image = imageSourceFor(banner, HOME_ASSETS.hero[sourceIndex] || HOME_ASSETS.hero[index]);

    return {
      slotKey,
      index,
      sourceIndex,
      banner,
      headline,
      cta,
      link,
      size,
      imageSource: image.source,
      imageReference: image.reference,
      usesFallbackImage: image.usesFallback,
      hasCustomContent: Boolean(textFor(banner, locale)),
    };
  });

  const slides = slideData
    .map(
      ({ slotKey, index, sourceIndex, banner, headline, cta, link, usesFallbackImage }) => `
        <article class="hero-slide${index === 0 ? " is-active" : ""}${usesFallbackImage ? " is-placeholder-image" : ""}" data-slot="${slotKey}" data-hero-slide="${index}">
          ${imageLayer({ banner, fallbackUrl: HOME_ASSETS.hero[sourceIndex] || HOME_ASSETS.hero[index] })}
          ${usesFallbackImage ? `<span class="hero-placeholder-badge">Placeholder image</span>` : ""}
          <div class="hero-copy">
            <h1>${formatHeroText(headline)}</h1>
            <span class="hero-cta">${escapeHtml(cta)} <b>&rsaquo;</b></span>
            ${link ? `<p class="link-note">${escapeHtml(link)}</p>` : ""}
          </div>
        </article>`
    )
    .join("");

  const dots = slideData
    .map(
      ({ index }) =>
        `<button type="button" class="${index === 0 ? "is-active" : ""}" data-hero-dot="${index}" aria-label="Show hero slide ${index + 1}"></button>`
    )
    .join("");

  const reviewCards = slideData
    .map(
      ({ slotKey, index, headline, cta, link, size, imageSource, imageReference, usesFallbackImage, hasCustomContent }) => `
        <button type="button" class="hero-review-card${index === 0 ? " is-active" : ""}" data-hero-review="${index}">
          <span class="hero-review-thumb" style="background-image:url('${escapeHtml(imageSource)}')" aria-hidden="true"></span>
          <span class="hero-review-card__kicker">Slide ${index + 1}</span>
          <strong>${formatHeroText(headline)}</strong>
          <span>${hasCustomContent ? "Using request copy" : "Using placeholder copy"}</span>
          <dl>
            <div><dt>CTA</dt><dd>${escapeHtml(cta)}</dd></div>
            <div><dt>Link</dt><dd>${link ? escapeHtml(link) : "Not set"}</dd></div>
            <div><dt>Image</dt><dd>${usesFallbackImage ? "Default artwork" : escapeHtml(imageReference)}</dd></div>
            <div><dt>Placement</dt><dd>${size ? escapeHtml(size) : "No notes"}</dd></div>
          </dl>
          <small>${escapeHtml(slotKey)}</small>
        </button>`
    )
    .join("");

  return `
    <section class="hero-zone">
      <div class="hero-mode-tabs" role="tablist" aria-label="Hero carousel preview mode">
        <button type="button" class="is-active" data-hero-mode="visual">Visual Preview</button>
        <button type="button" data-hero-mode="data">Data Review</button>
      </div>
      <div data-hero-mode-panel="visual">
        <div class="hero-visual-layout">
          <div class="hero-shell">
            <div class="hero-track">${slides}</div>
            <button class="hero-arrow left" type="button" data-hero-prev aria-label="Previous hero slide">&lsaquo;</button>
            <button class="hero-arrow right" type="button" data-hero-next aria-label="Next hero slide">&rsaquo;</button>
            <div class="hero-dots">
              <button class="pause" type="button" data-hero-autoplay-toggle aria-label="Pause hero autoplay">II</button>
              ${dots}
            </div>
          </div>
          <aside class="status-widget" aria-label="Status widget placeholder">
            <div class="status-widget__header">
              <h3>Status</h3>
              <span class="premium-pill">Premium</span>
            </div>
            <div class="status-widget__body">
              <div class="status-rank status-rank--done">
                <div class="status-chart">
                  <span class="status-badge">ED</span>
                </div>
                <span class="status-check">&#10003;</span>
                <strong>Executive Director</strong>
              </div>
              <div class="status-connector" aria-hidden="true"></div>
              <div class="status-rank status-rank--next">
                <div class="status-chart">
                  <span class="status-badge">ED2</span>
                </div>
                <span class="status-progress">Progress: 0%</span>
                <strong>Executive Director 2</strong>
              </div>
            </div>
          </aside>
        </div>
      </div>
      <section class="hero-review" data-hero-mode-panel="data" hidden>
        <header>
          <span>Hero Carousel Slides</span>
          <small>Slide content, links, images, and preserved line breaks.</small>
        </header>
        <div class="hero-review-grid">${reviewCards}</div>
      </section>
    </section>`;
}

function renderCard({
  title,
  body,
  imageUrl,
  className = "",
  slot,
  dark = false,
}: {
  title: string;
  body: string;
  imageUrl: string;
  className?: string;
  slot?: string;
  dark?: boolean;
}) {
  return `
    <article class="m-varWindow -md var-window ${className}${dark ? " dark-card" : ""}" ${slot ? `data-slot="${slot}"` : ""}>
      ${imageLayer({ fallbackUrl: imageUrl })}
      <div class="card-copy">
        <h3>${escapeHtml(title).replace(/\n/g, "<br>")}</h3>
        <p>${escapeHtml(body)} <span>&rsaquo;</span></p>
      </div>
    </article>`;
}

function renderDashboardCards() {
  return `
    <section class="home-section">
      <h2>My Dashboards</h2>
      <div class="var-grid">
        ${renderCard({
          title: "Enrollment Center",
          body: "Add people to your organization",
          imageUrl: HOME_ASSETS.dashboards[0],
          className: "dashboard-card",
        })}
        ${renderCard({
          title: "My Team",
          body: "M.O.R.E. Report, NEC Tool, Org Browser, Team Filters",
          imageUrl: HOME_ASSETS.dashboards[1],
          className: "dashboard-card",
        })}
        ${renderCard({
          title: "My Customers",
          body: "Follow-Up Center",
          imageUrl: HOME_ASSETS.dashboards[2],
          className: "dashboard-card",
        })}
      </div>
    </section>`;
}

function renderMonthlyPromos(banners: Map<string, GrowPreviewBanner>, locale: string) {
  const promoSlots = [
    {
      slotKey: "monthly-incentives",
      fallbackTitle: "Enroll 2 new Members in June to earn the Sun & Safety Bundle!",
      fallbackBody: "Learn More",
      imageUrl: HOME_ASSETS.promos[0],
    },
    {
      slotKey: "monthly-incentives-2",
      fallbackTitle: "PLUS Enroll 6 new Members in June and earn an Apple iPad!",
      fallbackBody: "Learn More",
      imageUrl: HOME_ASSETS.promos[1],
    },
    {
      slotKey: "monthly-incentives-3",
      fallbackTitle: "OR enroll 8 new Members in June and earn an Apple iPad Air!",
      fallbackBody: "Learn More",
      imageUrl: HOME_ASSETS.promos[2],
    },
  ];

  return `
    <section class="home-section promo-section">
      <div class="var-grid">
        ${promoSlots
          .map(({ slotKey, fallbackTitle, fallbackBody, imageUrl }) => {
            const banner = banners.get(slotKey);
            const editableText = textFor(banner, locale);
            const cta = (banner?.ctaLabel ?? "").trim() || fallbackBody;
            const link = (banner?.linkDirection ?? "").trim();

            return `
              <article class="m-varWindow -md var-window promo-card" data-slot="${slotKey}">
                ${imageLayer({ banner, fallbackUrl: imageUrl })}
                <div class="card-copy">
                  <h3>${escapeHtml(editableText || fallbackTitle).replace(/\n/g, "<br>")}</h3>
                  <p>${escapeHtml(cta)} <span>&rsaquo;</span></p>
                  ${link ? `<small>${escapeHtml(link)}</small>` : ""}
                </div>
              </article>`;
          })
          .join("")}
      </div>
    </section>`;
}

function renderResourceCards() {
  const cards = [
    ["Manage Your\nTo-Dos", "View Your Checklist", HOME_ASSETS.resources[0], false],
    ["Your Business\nReport", "See Insights", HOME_ASSETS.resources[1], false],
    ["Grow Your\nContacts", "Manage Contacts", HOME_ASSETS.resources[2], false],
    ["B.E.S.T. Series Training", "Listen Now", HOME_ASSETS.resources[3], false],
    ["Melaleuca\nLeadercast", "Learn More", HOME_ASSETS.resources[4], true],
    ["Riverbend Ranch", "Learn More", HOME_ASSETS.resources[5], true],
  ] as const;

  return `
    <section class="home-section resources">
      <div class="var-grid">
        ${cards
          .map(([title, body, imageUrl, dark]) =>
            renderCard({ title, body, imageUrl, className: "resource-card", dark })
          )
          .join("")}
      </div>
    </section>`;
}

function renderQuickLinks() {
  const links = ["Events", "Update Center", "Celebration", "Digital Library", "Melaleuca Foundation"];

  return `
    <section class="quick-links" data-slot="upcoming-events">
      <h2>Quick Links</h2>
      <div>
        ${links
          .map(
            (link, index) => `
          <figure class="m-categoryCard">
            <img class="m-categoryCard__img" src="${HOME_ASSETS.quickLinks[index]}" alt="" />
            <figcaption class="m-categoryCard__title">${escapeHtml(link)}</figcaption>
          </figure>`
          )
          .join("")}
      </div>
    </section>`;
}

function renderFooter() {
  return `
    <footer class="grow-footer">
      <div>
        <img class="footer-brand" src="${HOME_ASSETS.melaleucaLogo}" alt="Melaleuca" />
        <p>Melaleuca, Inc.<br />4609 West 65th South<br />Idaho Falls, ID 83402</p>
      </div>
      <nav>
        <span>Product Store</span>
        <span>Our Story</span>
        <span>Ingredients Philosophy</span>
        <span>Privacy Policy</span>
      </nav>
      <nav>
        <span>Rewards</span>
        <span>Grow</span>
        <span>Services</span>
        <span>Contact Us</span>
      </nav>
    </footer>`;
}

function renderHomePreview(banners: Map<string, GrowPreviewBanner>, locale: string) {
  const topBanner = banners.get("top-banner");
  const topText = textFor(topBanner, locale);

  return `
    ${renderGrowHeader()}
    <main class="grow-home">
      <aside class="top-announcement${topText ? "" : " is-empty"}" data-slot="top-banner">
        ${topText ? escapeHtml(topText) : "Top banner slot"}
        ${topBanner?.ctaLabel ? `<span>${escapeHtml(topBanner.ctaLabel)}</span>` : ""}
      </aside>
      ${renderHeroCarousel(banners, locale)}
      ${renderDashboardCards()}
      ${renderMonthlyPromos(banners, locale)}
      ${renderResourceCards()}
      ${renderQuickLinks()}
    </main>
    ${renderFooter()}`;
}

type UpdateCenterBlock = {
  slotKey: string;
  fallbackHtml: string;
  fallbackDetailHtml?: string;
  fallbackImage?: string;
  defaultButtonText?: string;
  noThumbnail?: boolean;
};

const DETAILS_MARKER = "<!-- GROW_DETAILS -->";

const UPDATE_CENTER_FALLBACK_SECTIONS: { id: GrowUpdateCenterSection; title: string; blocks: UpdateCenterBlock[] }[] = [
  {
    id: "PROMOTIONS",
    title: "Promotions",
    blocks: [
      {
        slotKey: "flash-promo-1",
        fallbackImage: UPDATE_CENTER_ASSETS.thumbnails["flash-promo-1"],
        fallbackHtml: `
          <h2>Enroll 2 new Members in June to earn the Sun and Safety Bundle right in time for Summer!</h2>
          <p>Bundle includes:</p>
          <ul>
            <li>Home First Aid Kit with the MelaGel Tube</li>
            <li>Sunshades Mineral Sunscreen</li>
            <li>Sunshades After Sun Hydrogel E</li>
            <li>Mountain Mint Lip Balm</li>
            <li>Pina Colada Lip Balm</li>
            <li>Vanilla Bean Lip Balm</li>
          </ul>
          <p>Member Value US $63.94</p>`,
      },
      {
        slotKey: "flash-promo-2",
        fallbackImage: UPDATE_CENTER_ASSETS.thumbnails["flash-promo-2"],
        fallbackHtml: `
          <h2>Enroll 6 New Members and Earn an Apple iPad!*</h2>
          <p>Wi-Fi 128 GB Silver (11th Gen)</p>
          <p><strong>Valued at: $349</strong></p>
          <p><em>*To qualify for the June enroller promotion, new Members must be enrolled in the U.S., Canada, or Mexico and have a new Member Date of June 1-30 and remain a Member through June 30, 2026.</em></p>`,
      },
      {
        slotKey: "dollar-membership",
        fallbackImage: UPDATE_CENTER_ASSETS.thumbnails["dollar-membership"],
        fallbackHtml: `
          <h2>Enroll 8 New Members and Earn an Apple iPad Air!*</h2>
          <p>Wi-Fi 128 GB Space Gray (M4, 8th Gen)</p>
          <p><strong>Valued at: $599</strong></p>
          <p><em>*To qualify for the June enroller promotion, new Members must be enrolled in the U.S., Canada, or Mexico and have a new Member Date of June 1-30 and remain a Member through June 30, 2026.</em></p>`,
      },
      {
        slotKey: "new-customer-gift",
        fallbackImage: UPDATE_CENTER_ASSETS.thumbnails["new-customer-gift"],
        fallbackHtml: `
          <h2>Pacesetter Reset</h2>
          <p>Take advantage of this rare and lucrative "Second Chance" to earn Pacesetter Bonuses!</p>`,
        fallbackDetailHtml: `
          <p><strong>RESET!</strong></p>
          <p>For those who participated in Fast Track, you have momentum. If you did not participate in Fast Track, this is your chance to press the reset button.</p>
          <p>Simply enroll 2 new members in May, and your clock is reset.</p>`,
        defaultButtonText: "Details",
      },
      {
        slotKey: "director-guarantee",
        fallbackImage: UPDATE_CENTER_ASSETS.thumbnails["director-guarantee"],
        fallbackHtml: `
          <h2>Double Pacesetter Bonuses</h2>
          <p><strong>NEW!</strong> Marketing Executives who enroll in June can participate in DOUBLE PACESETTER BONUSES for June-August when they enroll 2 new Members in June.</p>
          <p><strong>AND!</strong> If you enrolled in May but did not enroll 2 new Members in May, you can try again in June.</p>`,
        fallbackDetailHtml: `
          <p>There is no limit to the number of Pacesetter Bonuses they can earn between May 2026 and August 2026.</p>
          <p>See Melaleuca's Compensation Plan for full details.</p>`,
        defaultButtonText: "Details",
      },
    ],
  },
  {
    id: "BUSINESSUPDATES",
    title: "Business Updates",
    blocks: [
      {
        slotKey: "enroll-2",
        fallbackImage: UPDATE_CENTER_ASSETS.thumbnails["enroll-2"],
        fallbackHtml: `
          <h2>Grow Home Page is the new evolution of the Business Center!</h2>
          <p><a href="#">Click here</a> for everything you need to know!</p>`,
      },
      {
        slotKey: "enroll-4",
        fallbackImage: UPDATE_CENTER_ASSETS.thumbnails["enroll-4"],
        fallbackHtml: `
          <h2>Exclusive Logo Gear now available!</h2>
          <p>Don't wait, these styles won't last!</p>`,
        defaultButtonText: "Shop Now",
      },
      {
        slotKey: "enroll-6",
        fallbackHtml: `
          <h2>Terminology Updates</h2>
          <p>Melaleuca has made some terminology updates within the Business Report and MORE Tool. These updates are intended to provide greater clarity and reduce potential misinterpretation of the information presented.</p>`,
        fallbackDetailHtml: `
          <ul>
            <li><strong>OPEN</strong> will be replaced by "INHERITABLE" where applicable.</li>
            <li><strong>FMR#</strong> will be replaced with "Paid to Leadership Bonuses."</li>
          </ul>`,
        defaultButtonText: "Details",
        noThumbnail: true,
      },
      {
        slotKey: "enroll-8",
        fallbackHtml: `
          <h2>Effective December 31, 2025</h2>
          <p>The Learn to Earn Program will officially end on December 31, 2025. Once activated, your Loyalty Shopping Dollars will be added to your account and will not expire.</p>`,
        noThumbnail: true,
      },
      {
        slotKey: "business-update-5",
        fallbackHtml: `
          <h2>Earn Riverbend Commissions!</h2>
          <p>Discover the benefits of building a business on top of a business and increasing your monthly Repeat Income.</p>`,
        defaultButtonText: "Learn more",
        noThumbnail: true,
      },
      {
        slotKey: "business-update-6",
        fallbackHtml: `
          <h2>What you can do on Social Media</h2>
          <p><a href="#">Learn more</a> on how you can talk about your business on social media with examples and guiding principles.</p>`,
        noThumbnail: true,
      },
    ],
  },
  {
    id: "PRODUCTUPDATES",
    title: "Product Updates",
    blocks: [
      {
        slotKey: "director-3-guarantee",
        fallbackHtml: `
          <h2>Sharing Riverbend Ranch Black Label has never been easier!</h2>
          <p><a href="#">Learn more</a></p>`,
        noThumbnail: true,
      },
      {
        slotKey: "product-update-2",
        fallbackHtml: `
          <h2>Product Updates</h2>
          <p><a href="#">Products Temporarily Unavailable</a> - A handful of our 400+ wellness products are temporarily unavailable, but we are working on bringing them back on sale as quickly as possible.</p>`,
        noThumbnail: true,
      },
    ],
  },
];

function richHtmlFor(banner: GrowPreviewBanner | undefined, locale: string, fallbackHtml: string) {
  return sanitizeRichTextHtml(textFor(banner, locale) || fallbackHtml);
}

const UPDATE_CENTER_FALLBACK_BLOCKS = new Map(
  UPDATE_CENTER_FALLBACK_SECTIONS.flatMap((section) =>
    section.blocks.map((block) => [block.slotKey, { ...block, section: section.id }])
  )
);

function splitUpdateCenterContent(value: string, fallbackHtml: string, fallbackDetailHtml = "") {
  const raw = value.trim();
  if (!raw) {
    return {
      summary: sanitizeRichTextHtml(fallbackHtml),
      details: fallbackDetailHtml ? sanitizeRichTextHtml(fallbackDetailHtml) : "",
    };
  }

  const markerIndex = raw.indexOf(DETAILS_MARKER);
  if (markerIndex === -1) {
    return {
      summary: sanitizeRichTextHtml(raw),
      details: "",
    };
  }

  return {
    summary: sanitizeRichTextHtml(raw.slice(0, markerIndex)),
    details: sanitizeRichTextHtml(raw.slice(markerIndex + DETAILS_MARKER.length)),
  };
}

function updateCenterSectionForBanner(banner: GrowPreviewBanner): GrowUpdateCenterSection {
  const section = banner.section;
  if (section && GROW_UPDATE_CENTER_SECTIONS.some((item) => item.id === section)) {
    return section as GrowUpdateCenterSection;
  }

  return updateCenterSectionForSlot(banner.slotKey) ?? "PROMOTIONS";
}

function updateCenterOrderForBanner(banner: GrowPreviewBanner) {
  return banner.displayOrder ?? banner.position ?? 1000;
}

function renderUpdateCenterHero(banners: Map<string, GrowPreviewBanner>, locale: string) {
  const banner = banners.get("video-player");
  const heroImage = imageSourceFor(banner, UPDATE_CENTER_ASSETS.hero).source;
  const headline = richHtmlFor(
    banner,
    locale,
    "<h2>Join Darrin and Kevin as they kick-off the month of June!</h2>"
  );

  return `
    <section class="update-hero" data-slot="video-player">
      <picture>
        <source srcset="${UPDATE_CENTER_ASSETS.heroMobile}" media="(max-width: 575px)" />
        <img src="${escapeHtml(heroImage)}" alt="" />
      </picture>
      <div class="update-hero__content">
        <div class="update-rte">${headline}</div>
        <button type="button" class="update-play" aria-label="Play monthly video">
          <img src="${UPDATE_CENTER_ASSETS.play}" alt="" />
        </button>
      </div>
    </section>`;
}

function renderUpdateBlock(banner: GrowPreviewBanner, locale: string) {
  const fallback = UPDATE_CENTER_FALLBACK_BLOCKS.get(banner.slotKey);
  const content = splitUpdateCenterContent(
    textFor(banner, locale),
    fallback?.fallbackHtml ?? "<h2>New update block</h2><p>Add rich content for this card.</p>",
    fallback?.fallbackDetailHtml
  );
  const cta = (banner?.ctaLabel ?? "").trim() || fallback?.defaultButtonText || "";
  const link = (banner?.linkDirection ?? "").trim();
  const thumbnail = fallback?.noThumbnail
    ? ""
    : imageSourceFor(banner, fallback?.fallbackImage ?? "").source;
  const hasThumbnail = Boolean(thumbnail);

  return `
    <article class="update-card${hasThumbnail ? "" : " update-card--text"}" data-slot="${banner.slotKey}">
      ${hasThumbnail ? `<img class="update-card__thumb" src="${escapeHtml(thumbnail)}" alt="" />` : ""}
      <div class="update-card__body">
        <div class="update-rte">${content.summary}</div>
        ${link ? `<a class="update-link" href="${escapeHtml(link)}">Open link</a>` : ""}
        ${
          content.details
            ? `<details class="update-details">
                <summary>${escapeHtml(cta || "Details")}</summary>
                <div class="update-rte update-details__body">${content.details}</div>
              </details>`
            : cta
              ? `<span class="update-cta">${escapeHtml(cta)}</span>`
              : ""
        }
      </div>
    </article>`;
}

function renderUpdateSection(section: { id: GrowUpdateCenterSection; label: string }, blocks: GrowPreviewBanner[], locale: string) {
  if (blocks.length === 0) return "";

  return `
    <section class="update-section" id="accordion-${section.id}">
      <h2>${escapeHtml(section.label)}</h2>
      ${blocks.map((block) => renderUpdateBlock(block, locale)).join("")}
    </section>`;
}

function renderUpdateCenterPreview(banners: Map<string, GrowPreviewBanner>, locale: string) {
  const grouped = new Map<GrowUpdateCenterSection, GrowPreviewBanner[]>();
  for (const section of GROW_UPDATE_CENTER_SECTIONS) {
    grouped.set(section.id, []);
  }

  for (const banner of banners.values()) {
    if (banner.slotKey === "video-player" || banner.page === "HOME" || banner.isVisible === false) continue;
    grouped.get(updateCenterSectionForBanner(banner))?.push(banner);
  }

  for (const [section, blocks] of grouped) {
    grouped.set(
      section,
      blocks.sort((a, b) => updateCenterOrderForBanner(a) - updateCenterOrderForBanner(b))
    );
  }

  const visibleSections = GROW_UPDATE_CENTER_SECTIONS.filter(
    (section) => (grouped.get(section.id)?.length ?? 0) > 0
  );

  return `
    ${renderGrowHeader()}
    <main class="update-center-page">
      <nav class="update-breadcrumb" aria-label="Breadcrumb">
        <span>Grow</span>
        <span>/</span>
        <span>Additional Resources</span>
        <span>/</span>
        <strong>Update Center</strong>
      </nav>
      <header class="update-title-row">
        <h1>Update Center</h1>
        <select aria-label="Month">
          <option>June</option>
          <option>May</option>
        </select>
      </header>
      ${renderUpdateCenterHero(banners, locale)}
      <nav class="update-jump-nav" aria-label="Update Center sections">
        ${visibleSections.map((section) => `<a href="#accordion-${section.id}">${escapeHtml(section.label)}</a>`).join("")}
      </nav>
      <div class="update-content">
        ${visibleSections.map((section) => renderUpdateSection(section, grouped.get(section.id) ?? [], locale)).join("")}
      </div>
    </main>
    ${renderFooter()}`;
}

/** Build a self-contained replica of a GROW page for the given locale. */
export function buildGrowPreviewHtml({
  page,
  locale,
  banners,
}: {
  page: GrowPageKey;
  locale: string;
  banners: GrowPreviewBanner[];
}): string {
  const bySlot = new Map(banners.map((banner) => [banner.slotKey, banner]));
  const body =
    page === "HOME"
      ? renderHomePreview(bySlot, locale)
      : renderUpdateCenterPreview(bySlot, locale);

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
  <link href="https://fonts.googleapis.com/css?family=Roboto:300,300i,400,400i,500,700,700i,900|Material+Icons&display=swap" rel="stylesheet">
  <link href="/live.css" rel="stylesheet">
  <link href="/live-preview-tweaks.css" rel="stylesheet">
<style>
  :root {
    --grow:#2e8b30;
    --grow-dark:#0c4b18;
    --grow-mid:#277b2a;
    --grow-light:#dfffa2;
    --ink:#222;
    --muted:#555;
    --line:#e2e2e2;
    --font-grow:"Roboto", "Helvetica Neue", Helvetica, Arial, sans-serif;
  }
  * { box-sizing: border-box; }
  body {
    margin:0;
    font-family:var(--font-grow);
    color:var(--ink);
    background:#fff;
  }
  button, input, select, textarea { font-family:var(--font-grow); }
  h1, h2, h3, p { margin:0; }
  .topbar {
    background:linear-gradient(90deg,var(--grow),var(--grow-dark));
    color:#fff;
    padding:10px 16px;
    font-weight:700;
    letter-spacing:.5px;
    display:flex;
    align-items:center;
    gap:10px;
  }
  .topbar .pill {
    background:#cde640;
    color:#1f6b22;
    border-radius:4px;
    padding:2px 8px;
    font-size:12px;
  }
  .page-title {
    font-size:13px;
    text-transform:uppercase;
    letter-spacing:.08em;
    color:var(--muted);
    padding:14px 16px 4px;
  }
  .wrap { padding:4px 16px 32px; display:flex; flex-direction:column; gap:12px; }
  .card {
    background:#fff;
    border:1px solid #e5e7eb;
    border-radius:10px;
    padding:12px 14px;
    box-shadow:0 1px 2px rgba(0,0,0,.04);
    transition:outline .15s, background-color .15s;
  }
  .card.empty { background:#fafafa; border-style:dashed; }
  .card__head { display:flex; align-items:center; justify-content:space-between; margin-bottom:8px; }
  .card__label { font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:.06em; color:var(--grow-dark); }
  .card__size { font-size:11px; color:var(--muted); }
  .img {
    height:90px;
    border-radius:8px;
    background:repeating-linear-gradient(45deg,#eef2ee,#eef2ee 10px,#e5ebe5 10px,#e5ebe5 20px);
    display:flex;
    align-items:center;
    justify-content:center;
    color:var(--muted);
    font-size:12px;
    margin-bottom:8px;
    text-align:center;
    padding:6px;
  }
  .card__text { font-size:14px; line-height:1.4; white-space:pre-wrap; }
  .muted { color:#9ca3af; font-style:italic; }
  .cta { display:inline-block; margin-top:10px; background:var(--grow); color:#fff; font-weight:600; font-size:13px; padding:6px 14px; border-radius:6px; }
  .link { margin-top:8px; font-size:12px; color:var(--grow-dark); word-break:break-all; }
  .grow-header {
    color:#fff;
    background-color:#17651f;
    background-size:cover;
    background-position:center;
  }
  .eyebrow {
    display:flex;
    justify-content:space-between;
    align-items:center;
    gap:18px;
    min-height:25px;
    padding:0 92px;
    background:rgba(0,0,0,.72);
    font-size:12px;
    font-weight:700;
    text-transform:uppercase;
    white-space:nowrap;
    overflow:hidden;
  }
  .eyebrow div { display:flex; gap:28px; align-items:center; }
  .eyebrow strong { color:#a4e45a; }
  .main-nav {
    display:flex;
    align-items:center;
    min-height:62px;
    padding:0 92px;
    background:rgba(43,142,55,.9);
    border-bottom:2px solid rgba(255,255,255,.9);
  }
  .menu-mark {
    width:44px;
    margin-right:18px;
    display:flex;
    flex-direction:column;
    align-items:center;
    gap:4px;
    font-size:9px;
    font-weight:700;
  }
  .menu-mark span {
    display:block;
    width:24px;
    height:3px;
    border-radius:99px;
    background:#fff;
  }
  .melaleuca-logo {
    margin-right:18px;
    width:132px;
    height:auto;
    display:block;
  }
  .grow-logo-img {
    width:120px;
    height:auto;
    display:block;
    margin-right:auto;
  }
  .header-actions {
    display:flex;
    align-items:center;
    gap:24px;
  }
  .header-action-img {
    display:block;
    width:34px;
    height:34px;
    object-fit:contain;
    filter:drop-shadow(0 1px 1px rgba(0,0,0,.16));
  }
  .header-action-img.search {
    width:35px;
    height:35px;
  }
  .header-action-img.account {
    width:36px;
    height:36px;
  }
  .header-icon-wrap {
    position:relative;
    display:inline-flex;
    align-items:center;
    justify-content:center;
  }
  .header-icon-wrap.bell:after {
    content:"";
    position:absolute;
    top:1px;
    right:2px;
    width:9px;
    height:9px;
    border-radius:999px;
    background:#e8182f;
    border:2px solid #fff;
  }
  .enroll {
    display:inline-flex;
    align-items:center;
    gap:8px;
    color:#fff;
    font-size:21px;
    font-weight:800;
  }
  .enroll-icon-img {
    display:block;
    width:30px;
    height:30px;
    object-fit:contain;
  }
  .category-nav {
    display:flex;
    justify-content:center;
    gap:0;
    overflow-x:auto;
    min-height:44px;
    padding:0 78px;
    background:#257d2a;
    color:#fff;
  }
  .category-nav span {
    flex:0 0 auto;
    display:flex;
    align-items:center;
    padding:0 14px;
    font-size:13px;
    font-weight:700;
  }
  .category-nav .active { background:rgba(255,255,255,.08); }
  .grow-home {
    max-width:1100px;
    margin:0 auto;
    padding:10px 0 42px;
    background:#fff;
  }
  .top-announcement {
    display:flex;
    justify-content:center;
    align-items:center;
    gap:16px;
    min-height:34px;
    margin:0 0 10px;
    padding:8px 16px;
    color:#fff;
    background:#287f2d;
    font-weight:700;
    text-align:center;
  }
  .top-announcement.is-empty {
    color:#6f806b;
    background:#eef4e7;
    border:1px dashed #bed7a4;
  }
  .top-announcement span { color:#dfffa2; }
  .hero-zone {
    position:relative;
    min-height:330px;
    margin-bottom:26px;
  }
  .hero-mode-tabs {
    display:inline-flex;
    gap:4px;
    margin:0 0 12px;
    padding:3px;
    border:1px solid #d7d7d7;
    border-radius:999px;
    background:#fff;
  }
  .hero-mode-tabs button {
    min-height:30px;
    padding:0 14px;
    border:0;
    border-radius:999px;
    color:#555;
    background:transparent;
    font-size:12px;
    font-weight:700;
    cursor:pointer;
  }
  .hero-mode-tabs button.is-active {
    color:#fff;
    background:#2e8b30;
  }
  .hero-visual-layout {
    display:grid;
    grid-template-columns:552px minmax(360px, 1fr);
    gap:28px;
    align-items:stretch;
  }
  .hero-shell {
    position:relative;
    width:552px;
    max-width:100%;
    margin-left:0;
  }
  .hero-track {
    position:relative;
    display:block;
    height:315px;
    overflow:hidden;
    opacity:1;
  }
  .hero-track::-webkit-scrollbar { display:none; }
  .hero-slide {
    position:absolute;
    inset:0;
    height:315px;
    overflow:hidden;
    background:#e6e6e6;
    opacity:0;
    visibility:hidden;
    transform:translateX(12px);
    pointer-events:none;
    transition:opacity .18s ease, transform .18s ease, visibility .18s ease;
  }
  .hero-slide.is-active {
    opacity:1;
    visibility:visible;
    transform:translateX(0);
    pointer-events:auto;
  }
  .image-layer {
    position:absolute;
    inset:0;
    z-index:0;
    width:100%;
    height:100%;
    background-size:cover;
    background-position:center;
  }
  .image-layer__img {
    position:absolute;
    inset:0;
    display:block;
    width:100%;
    height:100%;
    object-fit:cover;
    object-position:center;
  }
  .image-layer span {
    position:absolute;
    right:10px;
    bottom:10px;
    max-width:58%;
    padding:6px 8px;
    border-radius:2px;
    color:#fff;
    background:rgba(0,0,0,.45);
    font-size:11px;
    font-weight:700;
    word-break:break-word;
  }
  .hero-placeholder-badge {
    position:absolute;
    right:12px;
    bottom:12px;
    z-index:2;
    padding:5px 8px;
    border-radius:999px;
    color:#333;
    background:rgba(255,255,255,.82);
    font-size:11px;
    font-weight:700;
    text-transform:uppercase;
    letter-spacing:.04em;
  }
  .hero-slide:after {
    content:"";
    position:absolute;
    inset:0;
    z-index:1;
    background:linear-gradient(90deg,rgba(0,0,0,.22),rgba(0,0,0,0) 68%);
    pointer-events:none;
  }
  .hero-copy {
    position:absolute;
    z-index:2;
    left:72px;
    top:40px;
    max-width:390px;
    color:#fff;
  }
  .slot-size {
    display:inline-block;
    margin-bottom:8px;
    font-size:11px;
    font-weight:700;
    text-transform:uppercase;
    letter-spacing:.08em;
  }
  .hero-copy h1 {
    font-size:27px;
    line-height:1.03;
    font-weight:400;
    text-transform:uppercase;
    text-shadow:0 1px 2px rgba(0,0,0,.25);
  }
  .hero-copy h1 strong,
  .hero-copy h1 b {
    font-weight:700;
  }
  .hero-cta {
    display:inline-flex;
    align-items:center;
    gap:5px;
    margin-top:20px;
    color:#fff;
    font-size:15px;
    font-weight:700;
  }
  .hero-cta b { font-size:25px; line-height:14px; }
  .link-note {
    margin-top:8px;
    max-width:280px;
    color:#fff;
    font-size:11px;
    word-break:break-word;
  }
  .hero-arrow {
    position:absolute;
    top:48%;
    z-index:2;
    display:flex;
    align-items:center;
    justify-content:center;
    width:28px;
    height:28px;
    border:0;
    border-radius:999px;
    color:#27822d;
    background:rgba(255,255,255,.75);
    font-size:28px;
    font-weight:700;
    line-height:1;
  }
  .hero-arrow.left { left:38px; }
  .hero-arrow.right { right:38px; }
  .hero-dots {
    position:absolute;
    left:50%;
    bottom:10px;
    z-index:2;
    display:flex;
    align-items:center;
    gap:12px;
    padding:8px 13px;
    border-radius:999px;
    background:#050505;
    transform:translateX(-50%);
  }
  .hero-dots button[data-hero-dot] {
    width:6px;
    height:6px;
    padding:0;
    border:0;
    border-radius:999px;
    background:#fff;
    opacity:.85;
    cursor:pointer;
  }
  .hero-dots button[data-hero-dot].is-active {
    width:18px;
    opacity:1;
    background:#d9ff57;
  }
  .hero-dots .pause {
    width:28px;
    min-width:28px;
    height:14px;
    padding:0;
    border:0;
    background:transparent;
    color:#fff;
    font-size:10px;
    font-weight:900;
    letter-spacing:-1px;
    line-height:14px;
    cursor:pointer;
  }
  .premium-pill {
    display:inline-flex;
    align-items:center;
    justify-content:center;
    padding:7px 12px;
    border-radius:999px;
    color:#fff;
    background:#27822d;
    font-size:12px;
    font-weight:700;
  }
  .status-widget {
    min-height:315px;
    padding:24px 28px;
    border:1px solid #e0e0e0;
    border-radius:8px;
    background:#fff;
  }
  .status-widget__header {
    display:flex;
    align-items:center;
    justify-content:space-between;
    gap:18px;
  }
  .status-widget h3 {
    color:#222;
    font-size:18px;
    line-height:1;
    font-weight:700;
    text-transform:uppercase;
  }
  .status-widget__body {
    display:grid;
    grid-template-columns:minmax(120px, 1fr) minmax(64px, 120px) minmax(120px, 1fr);
    align-items:center;
    min-height:230px;
    padding-top:26px;
  }
  .status-rank {
    position:relative;
    z-index:1;
    display:flex;
    align-items:center;
    flex-direction:column;
    text-align:center;
  }
  .status-chart {
    position:relative;
    display:flex;
    align-items:center;
    justify-content:center;
    width:118px;
    height:118px;
    border:8px solid #d8f1ce;
    border-radius:999px;
    background:#fff;
  }
  .status-rank--done .status-chart {
    border-color:#118923;
  }
  .status-rank--next .status-chart:before {
    content:"";
    position:absolute;
    inset:-8px;
    border:8px solid transparent;
    border-top-color:#2f8f2f;
    border-radius:999px;
    transform:rotate(2deg);
  }
  .status-badge {
    display:flex;
    align-items:center;
    justify-content:center;
    width:54px;
    height:62px;
    clip-path:polygon(0 0, 100% 0, 100% 76%, 50% 100%, 0 76%);
    color:#fff;
    background:#b51d2a;
    font-size:25px;
    font-weight:500;
    letter-spacing:.02em;
  }
  .status-check {
    display:flex;
    align-items:center;
    justify-content:center;
    width:18px;
    height:18px;
    margin-top:8px;
    border-radius:999px;
    color:#118923;
    font-size:15px;
    font-weight:700;
  }
  .status-progress {
    margin-top:12px;
    color:#2f8f2f;
    font-size:14px;
    line-height:1;
    font-weight:700;
    text-transform:uppercase;
  }
  .status-rank strong {
    display:block;
    margin-top:8px;
    color:#222;
    font-size:18px;
    line-height:1.1;
    font-weight:700;
  }
  .status-connector {
    height:5px;
    margin:0 -12px;
    background:#d8f1ce;
  }
  .hero-review {
    margin-top:0;
    padding:12px;
    border:1px solid #dedede;
    border-radius:3px;
    background:#fff;
  }
  .hero-review header {
    display:flex;
    align-items:baseline;
    justify-content:space-between;
    gap:18px;
  }
  .hero-review header span {
    color:#222;
    font-size:16px;
    font-weight:700;
  }
  .hero-review header small {
    color:#777;
    font-size:12px;
    font-weight:400;
  }
  .hero-review-grid {
    display:grid;
    grid-template-columns:repeat(3,minmax(0,1fr));
    gap:10px;
    margin-top:12px;
  }
  .hero-review-card {
    display:block;
    width:100%;
    min-height:234px;
    padding:12px;
    border:1px solid #ddd;
    border-radius:3px;
    color:#222;
    background:#fff;
    text-align:left;
    cursor:pointer;
  }
  .hero-review-thumb {
    display:block;
    width:100%;
    aspect-ratio:16 / 7;
    margin-bottom:12px;
    border:1px solid #e4e4e4;
    border-radius:3px;
    background-color:#f2f2f2;
    background-position:center;
    background-size:cover;
  }
  .hero-review-card.is-active {
    border-color:#2e8b30;
    box-shadow:0 0 0 2px rgba(46,139,48,.14);
  }
  .hero-review-card__kicker,
  .hero-review-card small {
    display:block;
    color:#6b6b6b;
    font-size:11px;
    font-weight:700;
    text-transform:uppercase;
    letter-spacing:.04em;
  }
  .hero-review-card strong {
    display:block;
    margin-top:6px;
    color:#222;
    font-size:14px;
    line-height:1.14;
    font-weight:700;
  }
  .hero-review-card > span:not(.hero-review-card__kicker) {
    display:inline-block;
    margin-top:8px;
    color:#2e7d32;
    font-size:12px;
    font-weight:700;
  }
  .hero-review-card dl {
    display:grid;
    gap:5px;
    margin:10px 0 0;
  }
  .hero-review-card div {
    display:grid;
    grid-template-columns:42px minmax(0,1fr);
    gap:8px;
  }
  .hero-review-card dt {
    color:#777;
    font-size:11px;
    font-weight:700;
    text-transform:uppercase;
  }
  .hero-review-card dd {
    margin:0;
    overflow:hidden;
    color:#333;
    font-size:12px;
    line-height:1.2;
    text-overflow:ellipsis;
    white-space:nowrap;
  }
  .hero-review-card small { margin-top:10px; }
  .home-section { margin-top:30px; }
  .home-section h2, .quick-links h2 {
    margin:0 0 14px;
    color:#222;
    font-size:24px;
    line-height:1;
    font-weight:700;
  }
  .var-grid {
    display:grid;
    grid-template-columns:repeat(3,minmax(0,1fr));
    gap:26px;
  }
  .var-window {
    position:relative;
    min-height:145px;
    overflow:hidden;
    background:#e8f8b9;
  }
  .var-window .image-layer {
    background-size:cover;
    background-position:center;
  }
  .var-window:after {
    content:"";
    position:absolute;
    inset:0;
    background:linear-gradient(90deg,rgba(255,255,255,.42),rgba(255,255,255,0) 72%);
    pointer-events:none;
  }
  .card-copy {
    position:relative;
    z-index:1;
    max-width:64%;
    padding:18px 20px;
  }
  .var-window h3 {
    color:#222;
    font-size:18px;
    line-height:1.13;
    font-weight:700;
  }
  .var-window p {
    margin-top:10px;
    color:#222;
    font-size:13px;
    line-height:1.25;
    font-weight:400;
  }
  .var-window small {
    display:block;
    margin-top:8px;
    color:#333;
    font-size:11px;
    line-height:1.2;
    word-break:break-word;
  }
  .dashboard-card {
    min-height:140px;
    border-radius:16px;
  }
  .dashboard-card .card-copy { padding:18px 20px; }
  .promo-section { margin-top:20px; }
  .promo-card {
    min-height:145px;
    background:#eee;
  }
  .resource-card {
    min-height:150px;
    margin-top:14px;
  }
  .dark-card h3,
  .dark-card p { color:#fff; }
  .quick-links {
    margin-top:24px;
    padding:0 0 32px;
  }
  .quick-links h2 {
    text-transform:uppercase;
  }
  .quick-links div {
    display:grid;
    grid-template-columns:repeat(5,minmax(0,1fr));
    gap:36px;
    align-items:start;
    padding:10px 18px 0;
  }
  .quick-links figure {
    margin:0;
    text-align:center;
  }
  .quick-links img {
    width:92px;
    height:92px;
    object-fit:cover;
    border-radius:999px;
    box-shadow:0 1px 4px rgba(0,0,0,.18);
  }
  .quick-links figcaption {
    margin-top:10px;
    color:#222;
    font-size:14px;
    line-height:1.05;
    font-weight:700;
  }
  .grow-footer {
    display:grid;
    grid-template-columns:1.5fr 1fr 1fr;
    gap:42px;
    min-height:220px;
    padding:44px 92px;
    color:#fff;
    background:
      linear-gradient(rgba(7,31,18,.76),rgba(7,31,18,.82)),
      url('${HOME_ASSETS.headerBg}');
    background-size:cover;
  }
  .footer-brand {
    display:block;
    width:182px;
    height:auto;
    margin-bottom:18px;
  }
  .grow-footer p,
  .grow-footer span {
    display:block;
    color:#fff;
    font-size:12px;
    line-height:1.65;
    font-weight:500;
    text-transform:uppercase;
  }
  .update-center-page {
    background:#f3f6f4;
  }
  .update-breadcrumb,
  .update-title-row,
  .update-jump-nav,
  .update-content {
    width:min(100%, 920px);
    margin:0 auto;
  }
  .update-breadcrumb {
    display:flex;
    align-items:center;
    gap:7px;
    padding:14px 10px 0;
    color:#777;
    font-size:10px;
    font-weight:700;
    text-transform:uppercase;
  }
  .update-breadcrumb strong { color:#333; }
  .update-title-row {
    display:flex;
    align-items:center;
    justify-content:space-between;
    gap:18px;
    padding:14px 10px 20px;
  }
  .update-title-row h1 {
    color:#222;
    font-size:24px;
    font-weight:700;
  }
  .update-title-row select {
    min-width:180px;
    height:34px;
    border:1px solid #d9d9d9;
    border-radius:2px;
    background:#fff;
    color:#222;
    font-size:12px;
  }
  .update-hero {
    position:relative;
    min-height:190px;
    overflow:hidden;
    background:#dfeaf7;
  }
  .update-hero picture,
  .update-hero img {
    display:block;
    width:100%;
    height:100%;
  }
  .update-hero > picture {
    position:absolute;
    inset:0;
  }
  .update-hero > picture img {
    object-fit:cover;
    object-position:center;
  }
  .update-hero__content {
    position:relative;
    z-index:1;
    display:grid;
    grid-template-columns:minmax(0, 1fr) 120px;
    align-items:center;
    width:min(100%, 920px);
    min-height:190px;
    margin:0 auto;
    padding:20px 10px;
  }
  .update-hero .update-rte {
    max-width:360px;
    color:#222;
  }
  .update-hero .update-rte h2 {
    font-size:24px;
    line-height:1.02;
    font-weight:500;
  }
  .update-play {
    width:62px;
    height:62px;
    border:0;
    border-radius:999px;
    background:transparent;
  }
  .update-play img {
    width:62px;
    height:62px;
    object-fit:contain;
  }
  .update-jump-nav {
    display:flex;
    flex-wrap:wrap;
    gap:12px;
    padding:28px 10px 18px;
  }
  .update-jump-nav a {
    min-width:130px;
    padding:9px 24px;
    border:1px solid #2f8f2f;
    border-radius:999px;
    color:#2f8f2f;
    background:#fff;
    font-size:11px;
    font-weight:700;
    text-align:center;
    text-transform:uppercase;
    text-decoration:none;
  }
  .update-content {
    padding:0 10px 46px;
  }
  .update-section {
    margin-top:10px;
  }
  .update-section > h2 {
    margin:0 0 12px;
    color:#222;
    font-size:18px;
    line-height:1;
    font-weight:800;
    text-transform:uppercase;
  }
  .update-card {
    display:grid;
    grid-template-columns:150px minmax(0, 1fr);
    gap:32px;
    margin-bottom:16px;
    padding:24px;
    border:1px solid #e6e6e6;
    background:#fff;
  }
  .update-card--text {
    grid-template-columns:1fr;
    padding-left:48px;
  }
  .update-card__thumb {
    width:150px;
    height:120px;
    object-fit:cover;
    background:#f2f2f2;
  }
  .update-card__body {
    min-width:0;
    align-self:center;
  }
  .update-rte {
    color:#222;
    font-size:14px;
    line-height:1.38;
  }
  .update-rte h1,
  .update-rte h2,
  .update-rte h3,
  .update-rte h4 {
    margin:0 0 10px;
    color:#222;
    line-height:1.15;
    font-weight:800;
  }
  .update-rte h1 {
    font-size:30px;
    line-height:1.06;
  }
  .update-rte h2 {
    font-size:24px;
  }
  .update-rte h3 {
    font-size:19px;
  }
  .update-rte h4 {
    font-size:15px;
    line-height:1.25;
  }
  .update-rte p + p,
  .update-rte ul,
  .update-rte ol {
    margin-top:8px;
  }
  .update-rte ul,
  .update-rte ol {
    margin-bottom:0;
    padding-left:22px;
  }
  .update-rte ul {
    list-style:disc outside;
  }
  .update-rte ol {
    list-style:decimal outside;
  }
  .update-rte li {
    display:list-item;
    margin:3px 0;
    padding-left:2px;
  }
  .update-rte li > p {
    display:inline;
    margin:0;
  }
  .update-rte li ul,
  .update-rte li ol {
    margin-top:4px;
  }
  .update-rte a {
    color:#2f8f2f;
    text-decoration:underline;
  }
  .update-rte img {
    display:block;
    max-width:100%;
    height:auto;
    margin:14px 0;
    border-radius:3px;
  }
  .update-link {
    display:inline-block;
    margin-top:12px;
    color:#2f8f2f;
    font-size:13px;
    font-weight:700;
  }
  .update-cta,
  .update-details summary {
    display:inline-flex;
    align-items:center;
    min-height:28px;
    margin-top:14px;
    padding:0 16px;
    border-radius:2px;
    color:#fff;
    background:#2f8f2f;
    font-size:11px;
    font-weight:800;
    text-transform:uppercase;
  }
  .update-details summary {
    cursor:pointer;
    list-style:none;
  }
  .update-details summary::-webkit-details-marker {
    display:none;
  }
  .update-details__body {
    margin-top:16px;
    padding-top:16px;
    border-top:1px solid #e8e8e8;
  }
  .preview-highlight {
    outline:4px solid #d9ff57 !important;
    outline-offset:4px;
    box-shadow:0 0 0 7px rgba(205,230,64,.35), 0 2px 10px rgba(0,0,0,.18) !important;
  }
  .hero-slide.preview-highlight {
    outline:0 !important;
    box-shadow:none !important;
  }
  .hero-slide.preview-highlight.is-active:before {
    content:"";
    position:absolute;
    inset:0;
    z-index:6;
    border:4px solid #d9ff57;
    box-shadow:inset 0 0 0 3px rgba(205,230,64,.35);
    pointer-events:none;
  }
  .hero-slide.preview-highlight:not(.is-active) {
    outline:0 !important;
    box-shadow:none !important;
  }
  @media (max-width: 760px) {
    .eyebrow { display:none; }
    .main-nav { min-height:58px; padding:0 16px; }
    .melaleuca-logo { width:104px; }
    .grow-logo-img { width:92px; }
    .header-actions { display:none; }
    .category-nav {
      justify-content:flex-start;
      padding:0 14px;
    }
    .grow-home { padding:10px 14px 32px; }
    .hero-zone { min-height:250px; }
    .hero-shell {
      width:100%;
      max-width:100%;
    }
    .hero-track { height:245px; }
    .hero-slide { height:245px; }
    .hero-copy {
      left:44px;
      top:34px;
      max-width:72%;
    }
    .hero-copy h1 { font-size:22px; }
    .hero-mode-tabs {
      display:flex;
      width:100%;
    }
    .hero-mode-tabs button { flex:1; }
    .hero-visual-layout { grid-template-columns:1fr; }
    .status-widget {
      min-height:auto;
      padding:18px;
    }
    .status-widget__body {
      grid-template-columns:1fr;
      gap:18px;
      min-height:auto;
      padding-top:20px;
    }
    .status-connector {
      width:5px;
      height:36px;
      margin:0 auto;
    }
    .status-rank strong { font-size:16px; }
    .hero-review header {
      align-items:flex-start;
      flex-direction:column;
      gap:4px;
    }
    .hero-review-grid { grid-template-columns:1fr; }
    .var-grid { grid-template-columns:1fr; gap:16px; }
    .quick-links div {
      grid-template-columns:repeat(2,minmax(0,1fr));
      gap:20px;
    }
    .update-breadcrumb,
    .update-title-row,
    .update-jump-nav,
    .update-content {
      width:100%;
    }
    .update-title-row {
      align-items:flex-start;
      flex-direction:column;
    }
    .update-title-row select {
      width:100%;
    }
    .update-hero__content {
      grid-template-columns:1fr;
      gap:18px;
      min-height:220px;
    }
    .update-hero .update-rte h2 {
      max-width:280px;
      font-size:21px;
    }
    .update-card {
      grid-template-columns:1fr;
      gap:16px;
      padding:18px;
    }
    .update-card--text {
      padding-left:18px;
    }
    .update-card__thumb {
      width:140px;
      height:112px;
    }
    .update-rte h1,
    .update-rte h2,
    .update-rte h3,
    .update-rte h4 {
      font-size:20px;
    }
    .grow-footer { grid-template-columns:1fr; padding:36px 28px; }
  }
</style>
</head><body>
  ${body}
  <script>
    (function(){
      var slides = Array.prototype.slice.call(document.querySelectorAll('[data-hero-slide]'));
      if(!slides.length) return;

      var dots = Array.prototype.slice.call(document.querySelectorAll('[data-hero-dot]'));
      var reviewCards = Array.prototype.slice.call(document.querySelectorAll('[data-hero-review]'));
      var modeButtons = Array.prototype.slice.call(document.querySelectorAll('[data-hero-mode]'));
      var modePanels = Array.prototype.slice.call(document.querySelectorAll('[data-hero-mode-panel]'));
      var heroShell = document.querySelector('.hero-shell');
      var autoplayToggle = document.querySelector('[data-hero-autoplay-toggle]');
      var currentIndex = 0;
      var currentMode = 'visual';
      var userPaused = false;
      var hoverPaused = false;
      var editPaused = false;
      var autoplayTimer = null;
      var autoplayDelay = 4500;

      function normalize(index){
        return (index + slides.length) % slides.length;
      }

      function clearAutoplay(){
        if(autoplayTimer){
          window.clearTimeout(autoplayTimer);
          autoplayTimer = null;
        }
      }

      function shouldAutoplay(){
        return currentMode === 'visual' && !userPaused && !hoverPaused && !editPaused;
      }

      function updateAutoplayControl(){
        if(!autoplayToggle) return;
        autoplayToggle.textContent = userPaused ? 'Play' : 'II';
        autoplayToggle.setAttribute('aria-label', userPaused ? 'Resume hero autoplay' : 'Pause hero autoplay');
        autoplayToggle.classList.toggle('is-paused', userPaused);
      }

      function scheduleAutoplay(){
        clearAutoplay();
        updateAutoplayControl();
        if(!shouldAutoplay()) return;
        autoplayTimer = window.setTimeout(function(){
          setActiveHeroSlide(currentIndex + 1, false);
          scheduleAutoplay();
        }, autoplayDelay);
      }

      function setActiveHeroSlide(index, shouldScroll){
        currentIndex = normalize(index);

        slides.forEach(function(slide, slideIndex){
          var active = slideIndex === currentIndex;
          slide.classList.toggle('is-active', active);
          slide.setAttribute('aria-hidden', active ? 'false' : 'true');
        });

        dots.forEach(function(dot, dotIndex){
          var active = dotIndex === currentIndex;
          dot.classList.toggle('is-active', active);
          dot.setAttribute('aria-current', active ? 'true' : 'false');
        });

        reviewCards.forEach(function(card, cardIndex){
          var active = cardIndex === currentIndex;
          card.classList.toggle('is-active', active);
          card.setAttribute('aria-current', active ? 'true' : 'false');
        });

        if(shouldScroll && slides[currentIndex]){
          slides[currentIndex].scrollIntoView({ block:'center', inline:'center', behavior:'smooth' });
        }
      }

      function setHeroMode(mode){
        currentMode = mode;

        modeButtons.forEach(function(button){
          var active = button.getAttribute('data-hero-mode') === mode;
          button.classList.toggle('is-active', active);
          button.setAttribute('aria-selected', active ? 'true' : 'false');
        });

        modePanels.forEach(function(panel){
          var active = panel.getAttribute('data-hero-mode-panel') === mode;
          panel.hidden = !active;
        });

        scheduleAutoplay();
      }

      function setHeroEditPaused(paused){
        editPaused = paused;
        scheduleAutoplay();
      }

      window.setGrowHeroSlide = setActiveHeroSlide;
      window.setGrowHeroMode = setHeroMode;
      window.setGrowHeroEditPaused = setHeroEditPaused;

      var previous = document.querySelector('[data-hero-prev]');
      var next = document.querySelector('[data-hero-next]');
      if(previous){
        previous.addEventListener('click', function(){
          setActiveHeroSlide(currentIndex - 1, false);
          scheduleAutoplay();
        });
      }
      if(next){
        next.addEventListener('click', function(){
          setActiveHeroSlide(currentIndex + 1, false);
          scheduleAutoplay();
        });
      }

      dots.forEach(function(dot, index){
        dot.addEventListener('click', function(){
          setActiveHeroSlide(index, false);
          scheduleAutoplay();
        });
      });

      reviewCards.forEach(function(card, index){
        card.addEventListener('click', function(){
          setActiveHeroSlide(index, false);
          setHeroMode('visual');
        });
      });

      modeButtons.forEach(function(button){
        button.addEventListener('click', function(){
          setHeroMode(button.getAttribute('data-hero-mode') || 'visual');
        });
      });

      if(autoplayToggle){
        autoplayToggle.addEventListener('click', function(){
          userPaused = !userPaused;
          scheduleAutoplay();
        });
      }

      if(heroShell){
        heroShell.addEventListener('mouseenter', function(){
          hoverPaused = true;
          scheduleAutoplay();
        });
        heroShell.addEventListener('mouseleave', function(){
          hoverPaused = false;
          scheduleAutoplay();
        });
      }

      setActiveHeroSlide(0, false);
      setHeroMode('visual');
    })();

    document.addEventListener('click', function(event){
      var target = event.target;
      if(!target || !target.closest) return;

      var link = target.closest('a[href]');
      if(!link) return;

      var rawHref = link.getAttribute('href') || '';
      if(!rawHref) return;

      var label = (link.textContent || '').replace(/\\s+/g, ' ').trim() || rawHref;
      var isSamePage = rawHref.charAt(0) === '#';

      event.preventDefault();
      event.stopPropagation();

      if(isSamePage){
        var anchorTarget = document.querySelector(rawHref);
        if(anchorTarget){
          anchorTarget.scrollIntoView({ block:'start', behavior:'smooth' });
        }
      }

      if(window.parent){
        window.parent.postMessage({
          type:'previewLinkClick',
          href:rawHref,
          label:label,
          isSamePage:isSamePage
        }, '*');
      }
    }, true);

    window.addEventListener('message', function(e){
      if(!e.data) return;
      if(e.data.type === 'heroAutoplayEditFocus'){
        if(window.setGrowHeroEditPaused){
          window.setGrowHeroEditPaused(Boolean(e.data.paused));
        }
        return;
      }
      if(e.data.type !== 'highlight') return;
      document.querySelectorAll('.preview-highlight').forEach(function(el){ el.classList.remove('preview-highlight'); });
      if(e.data.selector){
        var els = document.querySelectorAll(e.data.selector);
        if(els[0]){
          var slideIndex = els[0].getAttribute('data-hero-slide');
          if(slideIndex !== null && window.setGrowHeroSlide){
            window.setGrowHeroSlide(Number(slideIndex), false);
            if(window.setGrowHeroMode){
              window.setGrowHeroMode('visual');
            }
          }
          window.requestAnimationFrame(function(){
            var highlightTarget = slideIndex !== null
              ? document.querySelector('[data-hero-slide="' + slideIndex + '"].is-active')
              : els[0];
            if(!highlightTarget) highlightTarget = els[0];
            highlightTarget.classList.add('preview-highlight');
          });
        }
      }
    });
  </script>
</body></html>`;
}
