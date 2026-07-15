/**
 * GROW Update slot template: the single source of truth for which banner
 * slots exist on each GROW page, their order, and the replica element they map
 * to. Used server-side to seed banners on create, and client-side to render the
 * editor rail and drive the preview highlight bridge. Keep in sync with the
 * replica layout in src/components/grow/growPreviewHtml.ts.
 */

export type GrowPageKey = "HOME" | "UPDATE_CENTER";
export type GrowUpdateCenterSection = "PROMOTIONS" | "BUSINESSUPDATES" | "PRODUCTUPDATES";

export interface GrowSlot {
  page: GrowPageKey;
  slotKey: string;
  label: string;
  position: number;
  /** CSS selector of the matching region in the replica for focus highlight. */
  selector: string;
  /** Whether this slot typically carries an image asset. */
  image: boolean;
  /** Short hint shown under the slot in the editor. */
  hint?: string;
  /** Update Center section where this block appears by default. */
  section?: GrowUpdateCenterSection;
}

export const GROW_PAGES: { key: GrowPageKey; label: string }[] = [
  { key: "HOME", label: "GROW Home Page" },
  { key: "UPDATE_CENTER", label: "Update Center" },
];

export const GROW_LOCALES = [
  { code: "en-US", label: "US - English", short: "US-EN" },
  { code: "es-US", label: "US - Spanish", short: "US-ES" },
  { code: "en-CA", label: "Canada - English", short: "CA-EN" },
  { code: "fr-CA", label: "Canada - French", short: "CA-FR" },
  { code: "es-MX", label: "Mexico - Spanish", short: "MX-ES" },
] as const;

export type GrowLocale = (typeof GROW_LOCALES)[number]["code"];

export const GROW_LOCALE_CODES = GROW_LOCALES.map((l) => l.code) as GrowLocale[];

export const GROW_UPDATE_CENTER_SECTIONS: {
  id: GrowUpdateCenterSection;
  label: string;
}[] = [
  { id: "PROMOTIONS", label: "Promotions" },
  { id: "BUSINESSUPDATES", label: "Business Updates" },
  { id: "PRODUCTUPDATES", label: "Product Updates" },
];

export const GROW_SLOTS: GrowSlot[] = [
  // GROW Home Page
  { page: "HOME", slotKey: "top-banner", label: "Top Banner", position: 0, selector: '[data-slot="top-banner"]', image: false, hint: "Slim banner above the hero carousel." },
  { page: "HOME", slotKey: "hero-1", label: "Hero Carousel - Slide 1", position: 1, selector: '[data-slot="hero-1"]', image: true },
  { page: "HOME", slotKey: "hero-2", label: "Hero Carousel - Slide 2", position: 2, selector: '[data-slot="hero-2"]', image: true },
  { page: "HOME", slotKey: "hero-3", label: "Hero Carousel - Slide 3", position: 3, selector: '[data-slot="hero-3"]', image: true },
  { page: "HOME", slotKey: "hero-4", label: "Hero Carousel - Slide 4", position: 4, selector: '[data-slot="hero-4"]', image: true },
  { page: "HOME", slotKey: "hero-5", label: "Hero Carousel - Slide 5", position: 5, selector: '[data-slot="hero-5"]', image: true },
  { page: "HOME", slotKey: "hero-6", label: "Hero Carousel - Slide 6", position: 6, selector: '[data-slot="hero-6"]', image: true },
  { page: "HOME", slotKey: "monthly-incentives", label: "Monthly Incentive - Pos 1", position: 7, selector: '[data-slot="monthly-incentives"]', image: true, hint: "First monthly incentive card." },
  { page: "HOME", slotKey: "monthly-incentives-2", label: "Monthly Incentive - Pos 2", position: 8, selector: '[data-slot="monthly-incentives-2"]', image: true, hint: "Second monthly incentive card." },
  { page: "HOME", slotKey: "monthly-incentives-3", label: "Monthly Incentive - Pos 3", position: 9, selector: '[data-slot="monthly-incentives-3"]', image: true, hint: "Third monthly incentive card." },
  { page: "HOME", slotKey: "upcoming-events", label: "Quick Links / Static Tiles", position: 10, selector: '[data-slot="upcoming-events"]', image: false, hint: "General notes for Quick Links and other rarely changed static homepage tiles." },

  // Update Center
  { page: "UPDATE_CENTER", slotKey: "video-player", label: "Header Video Banner", position: 0, selector: '[data-slot="video-player"]', image: true, hint: "Full-width monthly video banner." },
  { page: "UPDATE_CENTER", slotKey: "flash-promo-1", label: "Promotion - Pos 1", position: 1, selector: '[data-slot="flash-promo-1"]', image: true, section: "PROMOTIONS" },
  { page: "UPDATE_CENTER", slotKey: "flash-promo-2", label: "Promotion - Pos 2", position: 2, selector: '[data-slot="flash-promo-2"]', image: true, section: "PROMOTIONS" },
  { page: "UPDATE_CENTER", slotKey: "dollar-membership", label: "Promotion - Pos 3", position: 3, selector: '[data-slot="dollar-membership"]', image: true, section: "PROMOTIONS" },
  { page: "UPDATE_CENTER", slotKey: "new-customer-gift", label: "Promotion - Pos 4", position: 4, selector: '[data-slot="new-customer-gift"]', image: true, hint: "Use CTA text for a Details button when needed.", section: "PROMOTIONS" },
  { page: "UPDATE_CENTER", slotKey: "director-guarantee", label: "Promotion - Pos 5", position: 5, selector: '[data-slot="director-guarantee"]', image: true, hint: "Use CTA text for a Details button when needed.", section: "PROMOTIONS" },
  { page: "UPDATE_CENTER", slotKey: "enroll-2", label: "Business Update - Pos 1", position: 6, selector: '[data-slot="enroll-2"]', image: true, section: "BUSINESSUPDATES" },
  { page: "UPDATE_CENTER", slotKey: "enroll-4", label: "Business Update - Pos 2", position: 7, selector: '[data-slot="enroll-4"]', image: true, section: "BUSINESSUPDATES" },
  { page: "UPDATE_CENTER", slotKey: "enroll-6", label: "Business Update - Pos 3", position: 8, selector: '[data-slot="enroll-6"]', image: true, hint: "Use CTA text for a Details button when needed.", section: "BUSINESSUPDATES" },
  { page: "UPDATE_CENTER", slotKey: "enroll-8", label: "Business Update - Pos 4", position: 9, selector: '[data-slot="enroll-8"]', image: true, section: "BUSINESSUPDATES" },
  { page: "UPDATE_CENTER", slotKey: "business-update-5", label: "Business Update - Pos 5", position: 10, selector: '[data-slot="business-update-5"]', image: true, section: "BUSINESSUPDATES" },
  { page: "UPDATE_CENTER", slotKey: "business-update-6", label: "Business Update - Pos 6", position: 11, selector: '[data-slot="business-update-6"]', image: true, section: "BUSINESSUPDATES" },
  { page: "UPDATE_CENTER", slotKey: "director-3-guarantee", label: "Product Update - Pos 1", position: 12, selector: '[data-slot="director-3-guarantee"]', image: true, section: "PRODUCTUPDATES" },
  { page: "UPDATE_CENTER", slotKey: "product-update-2", label: "Product Update - Pos 2", position: 13, selector: '[data-slot="product-update-2"]', image: true, section: "PRODUCTUPDATES" },
];

export function slotsForPage(page: GrowPageKey): GrowSlot[] {
  return GROW_SLOTS.filter((s) => s.page === page).sort((a, b) => a.position - b.position);
}

export function findSlot(slotKey: string): GrowSlot | undefined {
  return GROW_SLOTS.find((s) => s.slotKey === slotKey);
}

export function updateCenterSectionForSlot(slotKey: string): GrowUpdateCenterSection | null {
  return findSlot(slotKey)?.section ?? null;
}
