import { z } from "zod";

/**
 * Checking the built content in the CMS against the request. The CMS is read through the product service's content endpoint
 * (/v1/products/<sku>/content, the same call the CMS pages make) into a CmsSnapshot; what the request says should be there is a
 * CmsExpectation; verifyCms compares the two, step by step, using the build checklist's own step keys so the result can sit next to
 * the author's initials. Dates and availability are not read here: the SKU API precheck covers them.
 */

/** A market is keyed by its main language: enUS (United States), enCA (Canada), esMX (Mexico). */
export type CmsMarket = "enUS" | "enCA" | "esMX";
/** One value per language (enUS, esUS, enCA, frCA, esMX). */
export type CmsByCulture<T> = Partial<Record<string, T>>;

export interface CmsMarketFlags {
  hidden: boolean | null;
  /** The Force Product Detail Page Flag: lets a hidden SKU still generate its detail page item after a push. */
  force: boolean;
  isCoupon: boolean;
}
export interface CmsMediaItem {
  /** ProductHeroImage, ProductGlamourImage, ProductNutritionalFactsImage, ... */
  type: string;
  path: string;
  sortOrder: number;
}
const cmsFacetEntry = z.object({ id: z.number().nullable(), name: z.string(), label: z.string().optional() });
const cmsFacetSchema = cmsFacetEntry.extend({ refiners: z.array(cmsFacetEntry) });
export type CmsFacet = z.infer<typeof cmsFacetSchema>;
const cmsFamilyCategorySchema = z.object({
  id: z.number().int(), name: z.string(), sortOrder: z.number().int().nullable(), isDefault: z.boolean(),
});
const cmsMarketCategoriesSchema = z.object({
  categories: z.array(cmsFamilyCategorySchema).nullable(), message: z.string().optional(),
});
export type CmsFamilyCategory = z.infer<typeof cmsFamilyCategorySchema>;
export type CmsFamilyCategories = Partial<Record<CmsMarket, z.infer<typeof cmsMarketCategoriesSchema>>>;
/** What the CMS holds for a SKU, as the content endpoint returns it. */
export interface CmsContent {
  names: CmsByCulture<string>;
  optionNames: CmsByCulture<string>;
  analytics: CmsByCulture<string>;
  short: CmsByCulture<string>;
  tips: CmsByCulture<string>;
  unitTitles: CmsByCulture<string>;
  packSavings: CmsByCulture<number>;
  percentSavings: CmsByCulture<number>;
  /** Per market; a market missing here has no record at all. */
  flags: Partial<Record<CmsMarket, CmsMarketFlags>>;
  stamps: Partial<Record<CmsMarket, string[]>>;
  facets: Partial<Record<CmsMarket, CmsFacet[]>>;
  /** The SKU's own pictures per language. */
  media: CmsByCulture<CmsMediaItem[]>;
}
export interface CmsFamily {
  /** The family has a hero image. */
  heroImage: boolean;
  /** The family's images, with their kind (ProductHeroImage, ...). */
  images: { type: string; path: string }[];
  /** The image path attached to each SKU in the family. */
  skuImages: Record<string, string>;
  categories?: CmsFamilyCategory[];
}
export interface CmsSnapshot {
  sku: string;
  /** The SKU's content; null when the CMS has no such SKU. */
  content: CmsContent | null;
  /** The family the SKU belongs to; null when it has none (or the SKU does not exist). */
  family: CmsFamily | null;
  /** The ids of the families the SKU is in (a SKU is in at most one); empty when it has none or the family was not asked for. */
  familyIds: number[];
  /** Family category assignments read separately in each country. */
  familyCategories?: CmsFamilyCategories;
  /** What could not be read, keyed "content" / "family": a step that depends on it is not checked, rather than called a mismatch. */
  errors: Record<string, string>;
}

/** What the request says the CMS should hold. Kept small and plain so it can be fingerprinted: a changed request makes a saved result stale. */
export interface CmsExpectation {
  sku: string;
  kind: "sku" | "incremental" | "coupon";
  /** The markets the request covers (enUS, enCA, esMX): each has its own country page in the CMS. */
  markets: string[];
  /** Per culture: the title, and the short description where the request has one. */
  copy: Record<string, { title: string; description?: string }>;
  /** Languages the SKU is built in that the request does not write (US Spanish, CDN French): they come from the translation, so the CMS is only checked for them being there. */
  translated?: string[];
  /** Per savings step key: the language to read it from and the amount the request gives. */
  savings: Record<string, { from: string; amount: number | null }>;
  stamps?: string[];
  stampMarkets?: string[];
  facets?: { name: string; values: string[] }[];
  /** The SKU must be hidden in each market (Incrementals and Coupons). */
  hidden?: boolean;
  /** The coupon code, which goes in Tips & Tricks in every language (Coupons). */
  couponCode?: string;
  /** The SKU needs a hero image and its family one (full SKUs). */
  images?: boolean;
  /** The request describes a label to feature, so the SKU needs a Nutritional Facts image. */
  label?: boolean;
}

export interface CmsImage { label: string; path: string }

const CmsReviewSchema = z.object({
  decision: z.enum(["CONFIRMED", "EXCEPTION"]),
  reason: z.string(), actorEmail: z.string(), at: z.string().datetime(), evidence: z.string(),
});
export const CmsReviewInput = z.object({
  action: z.literal("cms-review"), version: z.number().int().nonnegative(),
  key: z.string().min(1).max(80), evidence: z.string().regex(/^[a-f0-9]{32}$/),
  decision: z.enum(["CONFIRMED", "EXCEPTION", "REOPEN"]), reason: z.string().trim().max(1000),
}).refine((input) => input.decision !== "EXCEPTION" || Boolean(input.reason), { path: ["reason"], message: "Enter a reason for the exception." });
export type CmsReviewAction = z.infer<typeof CmsReviewInput>;

export const CmsCheckSchema = z.object({
  status: z.enum(["MATCH", "MISMATCH", "INCOMPLETE"]),
  checkedAt: z.string().datetime(),
  actorEmail: z.string(),
  fingerprint: z.string(),
  /** The pictures to show beside the row, so a check result carries what the dashboard needs for its thumbnail. */
  images: z.array(z.object({ label: z.string(), path: z.string() })).default([]),
  /** The family the SKU was found in, so the Family ID cell can be filled and checked. */
  familyIds: z.array(z.number()).default([]),
  familyCategories: z.object({ enUS: cmsMarketCategoriesSchema.optional(), enCA: cmsMarketCategoriesSchema.optional(), esMX: cmsMarketCategoriesSchema.optional() }).optional(),
  /** The saved SKU toggle by market. Null means the CMS did not return a boolean. */
  skuHidden: z.object({ enUS: z.boolean().nullable().optional(), enCA: z.boolean().nullable().optional(), esMX: z.boolean().nullable().optional() }).optional(),
  /** Absent on older checks. Null for a market means the service returned no facet data for it. */
  skuFacets: z.object({
    markets: z.object({ enUS: z.array(cmsFacetSchema).nullable().optional(), enCA: z.array(cmsFacetSchema).nullable().optional(), esMX: z.array(cmsFacetSchema).nullable().optional() }),
    message: z.string().optional(),
  }).optional(),
  steps: z.record(z.string(), z.object({ outcome: z.enum(["match", "mismatch", "missing", "unchecked"]), message: z.string(), evidence: z.string().optional() })),
  reviews: z.record(z.string(), CmsReviewSchema).optional(),
});
export type CmsCheck = z.infer<typeof CmsCheckSchema>;
export type CmsStepResult = CmsCheck["steps"][string];

export function readCmsCheck(json?: string | null): CmsCheck | null {
  try { return CmsCheckSchema.parse(JSON.parse(json || "null")); } catch { return null; }
}

export function reviewableCmsFinding(step: CmsStepResult | undefined): boolean {
  return Boolean(step?.evidence && (step.outcome === "mismatch" || step.outcome === "missing"));
}

export function cmsFindingReview(check: CmsCheck | null | undefined, key: string) {
  const review = check?.reviews?.[key];
  return review && reviewableCmsFinding(check?.steps[key]) && review.evidence === check?.steps[key].evidence ? review : undefined;
}

/** Normalize layout and punctuation differences. Keep trademark symbols when comparing product names. */
export function normalizeText(value: string | null | undefined, preserveTrademark = false): string {
  const text = value ?? "";
  return (preserveTrademark ? text : text.replace(/[®™℠]/g, ""))
    .normalize("NFC")
    .replace(/[​-‍﻿⁠]/g, "")
    .replace(/[‘’‚′]/g, "'")
    .replace(/[“”„″]/g, '"')
    .replace(/[‐-―]/g, "-")
    .replace(/[   ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** A stamp's identity: the CMS reports the NEW! stamp as "NEW! " on a family and "NEW" elsewhere, so case, a trailing ! and spaces do not count. */
const stampKey = (name: string) => normalizeText(name).toLowerCase().replace(/!+$/, "").trim();
const show = (value: string) => (value.length > 90 ? `${value.slice(0, 87)}…` : value);
const sameAmount = (a: number, b: number) => Math.abs(a - b) < 0.005;
const match = (message = "Matches the CMS."): CmsStepResult => ({ outcome: "match", message });
const mismatch = (message: string): CmsStepResult => ({ outcome: "mismatch", message });
const missing = (message: string): CmsStepResult => ({ outcome: "missing", message });
const unchecked = (message: string): CmsStepResult => ({ outcome: "unchecked", message });

/** The market a language belongs to: Spanish US is the US market, French Canadian the Canadian one. */
export const marketCultureOf = (culture: string): CmsMarket => (({ enUS: "enUS", esUS: "enUS", enCA: "enCA", frCA: "enCA", esMX: "esMX" } as Record<string, CmsMarket>)[culture] ?? "enUS");
const MARKET_NAME: Record<string, string> = { enUS: "the US", enCA: "Canada", esMX: "Mexico" };
/** The English language each translated language is translated from. */
const TRANSLATION_SOURCE: Record<string, string> = { esUS: "enUS", frCA: "enCA" };
const SHOWN_KINDS: Record<string, string> = { ProductHeroImage: "SKU hero image", ProductGlamourImage: "SKU glamour image" };

/** Where the CMS serves its images from (the paths in the content are relative to it). */
export const cmsImageUrl = (path: string) => `${(process.env.NEXT_PUBLIC_CMS_IMAGE_BASE_URL ?? "https://cdnsc1.melaleuca.com").replace(/\/$/, "")}/${path.replace(/^\//, "")}`;

/**
 * The pictures worth showing beside a row, most useful first: the SKU's hero image, its family's hero image, then its glamour shots (the
 * label picture is not one to browse). The first language that has pictures stands for all: Canada reuses the US images. The same path is
 * never listed twice.
 */
export function previewImages(cms: CmsSnapshot): CmsImage[] {
  const out: CmsImage[] = [];
  const add = (label: string, path: string | undefined) => { if (path && !out.some((i) => i.path === path)) out.push({ label, path }); };
  const items = (Object.values(cms.content?.media ?? {}).find((list) => list && list.length) ?? []).slice().sort((a, b) => a.sortOrder - b.sortOrder);
  const labelled = (type: string) => { const list = items.filter((m) => m.type === type); list.forEach((m, i) => add(list.length > 1 ? `${SHOWN_KINDS[type]} ${i + 1}` : SHOWN_KINDS[type], m.path)); };
  labelled("ProductHeroImage");
  for (const image of cms.family?.images ?? []) if (/hero/i.test(image.type)) add("Family image", image.path);
  labelled("ProductGlamourImage");
  return out;
}

/** Compare what the request says with what the CMS holds, per build step. Steps the CMS cannot tell us about are left out. */
export function verifyCms(expected: CmsExpectation, cms: CmsSnapshot): Record<string, CmsStepResult> {
  const steps: Record<string, CmsStepResult> = {};
  const content = cms.content;
  const notFound = "This SKU is not in the CMS yet.";
  const nothing = (): CmsStepResult => (cms.errors.content ? unchecked(cms.errors.content) : missing(notFound));

  if (expected.kind !== "sku") steps.incrementalSku = content ? match("The SKU exists in the CMS.") : nothing();

  if (expected.hidden) {
    if (!content) steps.hidden = nothing();
    else {
      const flags = expected.markets.map((m) => [m, content.flags[m as CmsMarket]] as const);
      const none = flags.filter(([, f]) => f?.hidden == null).map(([m]) => MARKET_NAME[m] ?? m);
      const visible = flags.filter(([, f]) => f?.hidden === false).map(([m]) => MARKET_NAME[m] ?? m);
      steps.hidden = visible.length ? mismatch(`Not hidden in the CMS (${visible.join(", ")}).`) : none.length ? missing(`No Hidden toggle value for ${none.join(", ")} in the CMS.`) : match("Hidden in the CMS.");
    }
  }

  for (const [culture, want] of Object.entries(expected.copy)) {
    const key = `copy.${culture}`;
    if (!content) { steps[key] = nothing(); continue; }
    const name = content.names[culture] ?? "";
    // A SKU record can exist in the CMS with nothing written on it yet: that is not built yet, not a difference.
    if (!normalizeText(name)) { steps[key] = missing("No title in the CMS yet."); continue; }
    const problems: string[] = [];
    if (normalizeText(name, true) !== normalizeText(want.title, true)) problems.push(`Title: CMS "${show(name)}", request "${show(want.title)}".`);
    const option = content.optionNames[culture] ?? "";
    if (normalizeText(option, true) !== normalizeText(name, true)) problems.push(`Product Option Name "${show(option)}" should equal the Product Name.`);
    if (want.description !== undefined) {
      const short = content.short[culture] ?? "";
      if (!normalizeText(short)) problems.push("Short description: not in the CMS yet.");
      else if (normalizeText(short) !== normalizeText(want.description)) problems.push(`Short description: CMS "${show(short)}", request "${show(want.description)}".`);
    }
    steps[key] = problems.length ? mismatch(problems.join(" ")) : match();
  }

  for (const culture of expected.translated ?? []) {
    const key = `copy.${culture}`;
    if (!content) { steps[key] = nothing(); continue; }
    const name = content.names[culture] ?? "";
    if (!normalizeText(name)) { steps[key] = missing("Waiting for the translation: no title in the CMS yet."); continue; }
    // The translation job sends the title, the short description and the Unit of Measure Title; all three have to have come back.
    const waiting: string[] = [];
    if (!normalizeText(content.short[culture])) waiting.push("short description");
    if (normalizeText(content.unitTitles[TRANSLATION_SOURCE[culture] ?? "enUS"]) && !normalizeText(content.unitTitles[culture])) waiting.push("Unit of Measure Title");
    const different = normalizeText(content.optionNames[culture], true) !== normalizeText(name, true) ? `Product Option Name "${show(content.optionNames[culture] ?? "")}" should equal the Product Name.` : "";
    steps[key] = different ? mismatch([different, waiting.length ? `Still waiting for: ${waiting.join(", ")}.` : ""].filter(Boolean).join(" "))
      : waiting.length ? missing(`Waiting for the translation: ${waiting.join(" and ")} not in the CMS yet.`)
      : match("The translated copy is in the CMS. Its wording comes from the translation, so it is not compared with the request.");
  }

  for (const [key, want] of Object.entries(expected.savings)) {
    if (want.amount === null) continue;
    if (!content) { steps[key] = nothing(); continue; }
    const have = content.packSavings[want.from];
    const percent = content.percentSavings[want.from];
    steps[key] = typeof percent === "number" && percent > 0 ? mismatch(`Pack Savings Percent is filled (${percent}); it stays empty. Savings go in Pack Savings.`)
      : typeof have !== "number" || have <= 0 ? missing("No Pack Savings in the CMS yet.")
      : sameAmount(have, want.amount) ? match() : mismatch(`Savings: CMS ${have}, request ${want.amount}.`);
  }

  if (expected.couponCode !== undefined) {
    if (!content) steps.couponCode = nothing();
    else {
      const have = Object.keys(expected.copy).map((c) => [c, normalizeText(content.tips[c])] as const);
      const empty = have.filter(([, v]) => !v).map(([c]) => c);
      const wrong = have.filter(([, v]) => v && v !== normalizeText(expected.couponCode)).map(([c, v]) => `${c} "${v}"`);
      steps.couponCode = wrong.length ? mismatch(`Tips & Tricks: ${wrong.join(", ")}; the request says "${expected.couponCode}".`)
        : empty.length === have.length ? missing("No coupon code in Tips & Tricks yet.")
        : empty.length ? missing(`Tips & Tricks is empty for ${empty.join(", ")}.`) : match();
    }
  }

  if (expected.stamps?.length) {
    if (!content) steps.stamp = nothing();
    else {
      const wanted = expected.stamps;
      const differences: string[] = [];
      const unbuilt: string[] = [];
      for (const market of expected.stampMarkets ?? [expected.markets[0] ?? "enUS"]) {
        const have = content.stamps[market as CmsMarket] ?? [];
        const keys = new Set(have.map(stampKey));
        const name = MARKET_NAME[market] ?? market;
        if (!have.length) unbuilt.push(name);
        else if (wanted.some((stamp) => !keys.has(stampKey(stamp))) || (expected.stampMarkets && have.length !== wanted.length)) {
          differences.push(`${name}: ${have.join(", ")}`);
        }
      }
      const missingMarkets = unbuilt.length ? `No stamp in the CMS for ${unbuilt.join(", ")}.` : "";
      steps.stamp = differences.length ? mismatch(`Expected ${wanted.join(", ")}. CMS stamp: ${differences.join("; ")}. ${missingMarkets}`.trim())
        : missingMarkets ? missing(`Expected ${wanted.join(", ")}. ${missingMarkets}`) : match();
    }
  }

  if (expected.facets?.length) {
    if (!content) steps.facets = nothing();
    else {
      const have = content.facets[(expected.markets[0] ?? "enUS") as CmsMarket] ?? [];
      if (!have.length) steps.facets = missing("No facets set in the CMS yet.");
      else {
        const refiners = new Set(have.flatMap((f) => f.refiners.flatMap((r) => [r.name, r.label].filter(Boolean).map((name) => normalizeText(name).toLowerCase()))));
        const absent = expected.facets.flatMap((f) => f.values.filter((v) => !refiners.has(normalizeText(v).toLowerCase())).map((v) => `${f.name}: ${v}`));
        steps.facets = absent.length ? mismatch(`Not in the CMS: ${absent.join("; ")}.`) : match();
      }
    }
  }

  if (expected.images) {
    // The family's hero image is what a family page shows.
    if (cms.errors.family) steps.familyImage = unchecked(cms.errors.family);
    else if (!cms.family) steps.familyImage = content ? missing("The SKU has no family in the CMS yet.") : nothing();
    else steps.familyImage = cms.family.heroImage ? match("The family has a hero image in the CMS.") : missing("The family has no hero image in the CMS yet.");
    // The SKU's own pictures. Canada reuses the US pictures, so the first language that has any stands for all.
    if (!content) { steps.productImage = nothing(); if (expected.label) steps.ingredientLabel = steps.productImage; }
    else {
      const items = Object.values(content.media).find((list) => list && list.length) ?? [];
      const glamour = items.filter((m) => m.type === "ProductGlamourImage").length;
      steps.productImage = items.some((m) => m.type === "ProductHeroImage") ? match(`The SKU has a hero image and ${glamour} glamour ${glamour === 1 ? "image" : "images"}.`) : missing("The SKU has no hero image in the CMS yet.");
      if (expected.label) steps.ingredientLabel = items.some((m) => m.type === "ProductNutritionalFactsImage") ? match("The SKU has a Nutritional Facts (label) image.") : missing("The SKU has no Nutritional Facts (label) image in the CMS yet.");
    }
  }
  return steps;
}

export function cmsStatus(steps: Record<string, CmsStepResult>): CmsCheck["status"] {
  const outcomes = Object.values(steps).map((s) => s.outcome);
  if (outcomes.includes("mismatch")) return "MISMATCH";
  return outcomes.length && outcomes.every((o) => o === "match") ? "MATCH" : "INCOMPLETE";
}

type CmsItem = { cmsCheck: CmsCheck | null; cmsCheckStale: boolean };
export function cmsCheckCounts(item: CmsItem) {
  const entries = Object.entries(item.cmsCheck?.steps ?? {});
  const results = entries.filter(([key]) => !cmsFindingReview(item.cmsCheck, key)).map(([, result]) => result);
  return {
    differ: results.filter((s) => s.outcome === "mismatch").length,
    pending: results.filter((s) => s.outcome === "missing").length,
    unchecked: results.filter((s) => s.outcome === "unchecked").length,
    total: entries.length,
  };
}
export function cmsCheckLabel(item: CmsItem) {
  if (!item.cmsCheck) return "Not checked against the CMS";
  if (item.cmsCheckStale) return "CMS check out of date";
  const { differ, pending, unchecked } = cmsCheckCounts(item);
  const reviewed = Object.keys(item.cmsCheck.reviews ?? {}).filter((key) => cmsFindingReview(item.cmsCheck, key)).length;
  if (unchecked) return `CMS check incomplete (${unchecked} ${unchecked === 1 ? "step" : "steps"} not checked)`;
  return differ ? `${differ} ${differ === 1 ? "step differs" : "steps differ"} from the CMS`
    : pending ? `${pending} ${pending === 1 ? "step" : "steps"} not built in the CMS yet`
    : reviewed ? `${reviewed} CMS ${reviewed === 1 ? "finding" : "findings"} reviewed` : "Matches the CMS";
}

/** Whether the CMS check applies to a row: an imported request in a market the product service covers (not EU/VIP), not cancelled, with a SKU number. */
export const canCmsCheck = (item: { origin: string; kind: string; cancelled: boolean; sku: string; markets: string[] }) =>
  item.origin === "import" && item.kind !== "vip" && !item.cancelled && /^\d+$/.test(item.sku) && item.markets.some((c) => ["enUS", "esUS", "enCA", "frCA", "esMX"].includes(c));
