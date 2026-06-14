/**
 * GROW Update slot template — the single source of truth for which banner
 * slots exist on each GROW page, their order, and the replica element they map
 * to. Used server-side to seed banners on create, and client-side to render the
 * editor rail and drive the preview highlight bridge. Keep in sync with the
 * replica layout in src/components/grow/growPreviewHtml.ts.
 */

export type GrowPageKey = "HOME" | "UPDATE_CENTER";

export interface GrowSlot {
  page: GrowPageKey;
  slotKey: string;
  label: string;
  position: number;
  /** CSS selector of the matching region in the replica (for focus highlight). */
  selector: string;
  /** Whether this slot typically carries an image asset. */
  image: boolean;
  /** Short hint shown under the slot in the editor. */
  hint?: string;
}

export const GROW_PAGES: { key: GrowPageKey; label: string }[] = [
  { key: "HOME", label: "GROW Home Page" },
  { key: "UPDATE_CENTER", label: "Update Center" },
];

export const GROW_LOCALES = [
  { code: "en-US", label: "US · English", short: "US-EN" },
  { code: "en-CA", label: "CA · English", short: "CA-EN" },
  { code: "es-US", label: "US · Spanish", short: "US-ES" },
  { code: "fr-CA", label: "CA · French", short: "CA-FR" },
] as const;

export type GrowLocale = (typeof GROW_LOCALES)[number]["code"];

export const GROW_LOCALE_CODES = GROW_LOCALES.map((l) => l.code) as GrowLocale[];

export const GROW_SLOTS: GrowSlot[] = [
  // ── GROW Home Page ──
  { page: "HOME", slotKey: "top-banner", label: "Top Banner", position: 0, selector: '[data-slot="top-banner"]', image: false, hint: "Slim banner above the hero carousel." },
  { page: "HOME", slotKey: "hero-1", label: "Hero Carousel · Pos 1", position: 1, selector: '[data-slot="hero-1"]', image: true },
  { page: "HOME", slotKey: "hero-2", label: "Hero Carousel · Pos 2", position: 2, selector: '[data-slot="hero-2"]', image: true },
  { page: "HOME", slotKey: "hero-3", label: "Hero Carousel · Pos 3", position: 3, selector: '[data-slot="hero-3"]', image: true },
  { page: "HOME", slotKey: "hero-4", label: "Hero Carousel · Pos 4", position: 4, selector: '[data-slot="hero-4"]', image: true },
  { page: "HOME", slotKey: "hero-5", label: "Hero Carousel · Pos 5", position: 5, selector: '[data-slot="hero-5"]', image: true },
  { page: "HOME", slotKey: "hero-6", label: "Hero Carousel · Pos 6", position: 6, selector: '[data-slot="hero-6"]', image: true },
  { page: "HOME", slotKey: "monthly-incentives", label: "Monthly Incentives", position: 7, selector: '[data-slot="monthly-incentives"]', image: true, hint: "Enroll 2 / 6 / 8 reward cards." },
  { page: "HOME", slotKey: "upcoming-events", label: "Upcoming Events", position: 8, selector: '[data-slot="upcoming-events"]', image: true },

  // ── Update Center ──
  { page: "UPDATE_CENTER", slotKey: "video-player", label: "Video Player", position: 0, selector: '[data-slot="video-player"]', image: false, hint: "Monthly promo video." },
  { page: "UPDATE_CENTER", slotKey: "flash-promo-1", label: "Flash Promo 1", position: 1, selector: '[data-slot="flash-promo-1"]', image: true },
  { page: "UPDATE_CENTER", slotKey: "flash-promo-2", label: "Flash Promo 2", position: 2, selector: '[data-slot="flash-promo-2"]', image: true },
  { page: "UPDATE_CENTER", slotKey: "dollar-membership", label: "$1 Memberships", position: 3, selector: '[data-slot="dollar-membership"]', image: true },
  { page: "UPDATE_CENTER", slotKey: "new-customer-gift", label: "New Customer Gift", position: 4, selector: '[data-slot="new-customer-gift"]', image: true },
  { page: "UPDATE_CENTER", slotKey: "director-guarantee", label: "Director Guarantee", position: 5, selector: '[data-slot="director-guarantee"]', image: true },
  { page: "UPDATE_CENTER", slotKey: "enroll-2", label: "Monthly Incentive · Enroll 2", position: 6, selector: '[data-slot="enroll-2"]', image: true },
  { page: "UPDATE_CENTER", slotKey: "enroll-4", label: "Monthly Incentive · Enroll 4", position: 7, selector: '[data-slot="enroll-4"]', image: true },
  { page: "UPDATE_CENTER", slotKey: "enroll-6", label: "Monthly Incentive · Enroll 6", position: 8, selector: '[data-slot="enroll-6"]', image: true },
  { page: "UPDATE_CENTER", slotKey: "enroll-8", label: "Monthly Incentive · Enroll 8", position: 9, selector: '[data-slot="enroll-8"]', image: true },
  { page: "UPDATE_CENTER", slotKey: "director-3-guarantee", label: "Director / 3 Guarantee", position: 10, selector: '[data-slot="director-3-guarantee"]', image: true },
];

export function slotsForPage(page: GrowPageKey): GrowSlot[] {
  return GROW_SLOTS.filter((s) => s.page === page).sort((a, b) => a.position - b.position);
}

export function findSlot(slotKey: string): GrowSlot | undefined {
  return GROW_SLOTS.find((s) => s.slotKey === slotKey);
}
