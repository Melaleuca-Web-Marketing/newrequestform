import { z } from "zod";

/**
 * Checking the built content in the CMS against the request. The CMS is read through the product service (see cmsContent.server.ts) into a
 * CmsSnapshot; what the request says should be there is a CmsExpectation; verifyCms compares the two, step by step, using the build
 * checklist's own step keys so the result can sit next to the author's initials.
 */

export interface CmsProduct {
  title: string;
  description: string;
  longDescription: string;
  isHidden: boolean;
  packSavings: number | null;
  percentSavings: number | null;
  /** Stamp names as the CMS shows them in this product's language. */
  stamps: string[];
  facets: { name: string; refiner: string }[];
  familyIds: number[];
  /** The kinds of image the SKU itself has (ProductHeroImage, ProductLabelImage, ...); empty when it has none. */
  imageTypes: string[];
  /** Every image on the SKU: its kind (ProductHeroImage, ...), size (Other, MediumClear, ...) and path. */
  media: { type: string; size: string; path: string }[];
}
export interface CmsFamily {
  /** Title and description per culture (enUS, esUS, enCA, frCA, esMX), as the CMS family holds them. */
  cultures: Record<string, { title: string; description: string }>;
  /** The image path attached to each SKU in the family. */
  skuImages: Record<string, string>;
  /** The family carries a hero image. */
  heroImage: boolean;
  /** The family's images, with their kind (ProductHeroImage, ...). */
  images: { type: string; path: string }[];
}
export interface CmsSnapshot {
  sku: string;
  /** The product record per market, keyed by the culture it was read in (enUS, enCA, esMX); null when the CMS has no such SKU there. */
  products: Record<string, CmsProduct | null>;
  /** The product's family; null when it has none, or the CMS has no such SKU. */
  family: CmsFamily | null;
  /** What could not be read, keyed "product.enUS" / "family": a step that depends on it is not checked, rather than called a mismatch. */
  errors: Record<string, string>;
}

/** What the request says the CMS should hold. Kept small and plain so it can be fingerprinted: a changed request makes a saved result stale. */
export interface CmsExpectation {
  sku: string;
  kind: "sku" | "incremental" | "coupon";
  /** Per culture: the title, and the short description where the request has one. */
  copy: Record<string, { title: string; description?: string }>;
  /** The long description (plain text), read from this culture's product. */
  longDescription?: { culture: string; text: string };
  /** Per savings step key: the market culture to read it from and the amount the request gives. */
  savings: Record<string, { from: string; amount: number | null }>;
  stamps?: string[];
  facets?: { name: string; values: string[] }[];
  /** The SKU must be hidden in the CMS (Incrementals and Coupons). */
  hidden?: boolean;
  /** The SKU needs a hero image and its family one (full SKUs). */
  images?: boolean;
  /** The request describes a label to feature, so the SKU needs a label image. */
  label?: boolean;
}

export interface CmsImage { label: string; path: string }

export const CmsCheckSchema = z.object({
  status: z.enum(["MATCH", "MISMATCH", "INCOMPLETE"]),
  checkedAt: z.string().datetime(),
  actorEmail: z.string(),
  fingerprint: z.string(),
  /** The pictures to show beside the row, so a check result carries what the dashboard needs for its thumbnail. */
  images: z.array(z.object({ label: z.string(), path: z.string() })).default([]),
  steps: z.record(z.string(), z.object({ outcome: z.enum(["match", "mismatch", "missing", "unchecked"]), message: z.string() })),
});
export type CmsCheck = z.infer<typeof CmsCheckSchema>;
export type CmsStepResult = CmsCheck["steps"][string];

export function readCmsCheck(json?: string | null): CmsCheck | null {
  try { return CmsCheckSchema.parse(JSON.parse(json || "null")); } catch { return null; }
}

/** Text as people compare it: quotes, dashes, spaces and the trademark marks the CMS and a Word file often disagree on do not count. */
export function normalizeText(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFC")
    .replace(/[‘’‚′]/g, "'")
    .replace(/[“”„″]/g, '"')
    .replace(/[‐-―]/g, "-")
    .replace(/[®™℠]/g, "")
    .replace(/[   ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** A stamp's identity: the product service reports the NEW! stamp as "NEW" on a SKU and "NEW! " on a family, so case, a trailing ! and spaces do not count. */
const stampKey = (name: string) => normalizeText(name).toLowerCase().replace(/!+$/, "").trim();
const show = (value: string) => (value.length > 90 ? `${value.slice(0, 87)}…` : value);
const sameAmount = (a: number, b: number) => Math.abs(a - b) < 0.005;
const match = (message = "Matches the CMS."): CmsStepResult => ({ outcome: "match", message });
const mismatch = (message: string): CmsStepResult => ({ outcome: "mismatch", message });
const missing = (message: string): CmsStepResult => ({ outcome: "missing", message });
const unchecked = (message: string): CmsStepResult => ({ outcome: "unchecked", message });

/** The market whose product record carries a culture's copy: Spanish US is read from the US product, French Canadian from the Canadian one. */
export const marketCultureOf = (culture: string) => ({ enUS: "enUS", esUS: "enUS", enCA: "enCA", frCA: "enCA", esMX: "esMX" }[culture] ?? culture);

/** Compare what the request says with what the CMS holds, per build step. Steps the CMS cannot tell us about are left out. */
export function verifyCms(expected: CmsExpectation, cms: CmsSnapshot): Record<string, CmsStepResult> {
  const steps: Record<string, CmsStepResult> = {};
  const product = (culture: string) => cms.products[marketCultureOf(culture)];
  const failed = (culture: string) => cms.errors[`product.${marketCultureOf(culture)}`];
  const found = Object.entries(cms.products).filter((e): e is [string, CmsProduct] => e[1] !== null);
  const anyError = Object.values(cms.errors)[0];
  const notFound = "This SKU is not in the CMS yet.";

  if (expected.kind !== "sku") steps.incrementalSku = found.length ? match("The SKU exists in the CMS.") : anyError ? unchecked(anyError) : missing(notFound);

  if (expected.hidden) {
    if (!found.length) steps.hidden = anyError ? unchecked(anyError) : missing(notFound);
    else {
      const visible = found.filter(([, p]) => !p.isHidden).map(([culture]) => culture);
      steps.hidden = visible.length ? mismatch(`Not hidden in the CMS (${visible.join(", ")}).`) : match("Hidden in the CMS.");
    }
  }

  for (const [culture, want] of Object.entries(expected.copy)) {
    const key = `copy.${culture}`;
    const fromFamily = cms.family?.cultures[culture];
    const p = product(culture);
    // The family holds every language at once; a product record is the fallback for the market's own language.
    const have = fromFamily ?? (p && culture === marketCultureOf(culture) ? { title: p.title, description: p.description } : null);
    if (!have) {
      steps[key] = cms.errors.family ?? failed(culture) ? unchecked(cms.errors.family ?? failed(culture)) : missing(cms.family || p ? "No copy for this language in the CMS yet." : notFound);
      continue;
    }
    // A SKU record can exist in the CMS with nothing written on it yet: that is not built yet, not a difference.
    if (!normalizeText(have.title)) { steps[key] = missing("No title in the CMS yet."); continue; }
    const problems: string[] = [];
    if (normalizeText(have.title) !== normalizeText(want.title)) problems.push(`Title: CMS "${show(have.title)}", request "${show(want.title)}".`);
    if (want.description !== undefined && normalizeText(have.description) !== normalizeText(want.description)) problems.push(normalizeText(have.description) ? `Short description: CMS "${show(have.description)}", request "${show(want.description)}".` : "Short description: not in the CMS yet.");
    steps[key] = problems.length ? mismatch(problems.join(" ")) : match();
  }

  if (expected.longDescription) {
    const p = product(expected.longDescription.culture);
    const key = "longDescription";
    if (!p) steps[key] = failed(expected.longDescription.culture) ? unchecked(failed(expected.longDescription.culture)) : missing(notFound);
    else if (!normalizeText(p.longDescription)) steps[key] = missing("The CMS has no long description yet.");
    else steps[key] = normalizeText(p.longDescription) === normalizeText(expected.longDescription.text) ? match() : mismatch("The long description in the CMS differs from the request.");
  }

  for (const [key, want] of Object.entries(expected.savings)) {
    const p = cms.products[want.from];
    if (want.amount === null) continue;
    if (!p) { steps[key] = cms.errors[`product.${want.from}`] ? unchecked(cms.errors[`product.${want.from}`]) : missing(notFound); continue; }
    const have = [p.packSavings, p.percentSavings].filter((n): n is number => typeof n === "number" && n > 0);
    steps[key] = !have.length ? missing("No savings set in the CMS yet.") : have.some((n) => sameAmount(n, want.amount!)) ? match()
      : mismatch(`Savings: CMS ${have[0]}, request ${want.amount}.`);
  }

  const reference = found[0]?.[1];
  if (expected.stamps?.length) {
    if (!reference) steps.stamp = anyError ? unchecked(anyError) : missing(notFound);
    else {
      const have = new Set(reference.stamps.map(stampKey));
      const absent = expected.stamps.filter((s) => !have.has(stampKey(s)));
      steps.stamp = absent.length ? (reference.stamps.length ? mismatch(`CMS stamp: ${reference.stamps.join(", ")}. Request: ${expected.stamps.join(", ")}.`) : missing(`No stamp in the CMS yet (request: ${expected.stamps.join(", ")}).`)) : match();
    }
  }

  if (expected.facets?.length) {
    if (!reference) steps.facets = anyError ? unchecked(anyError) : missing(notFound);
    else if (!reference.facets.length) steps.facets = missing("No facets set in the CMS yet.");
    else {
      const have = new Set(reference.facets.map((f) => normalizeText(f.refiner).toLowerCase()));
      const absent = expected.facets.flatMap((f) => f.values.filter((v) => !have.has(normalizeText(v).toLowerCase())).map((v) => `${f.name}: ${v}`));
      steps.facets = absent.length ? mismatch(`Not in the CMS: ${absent.join("; ")}.`) : match();
    }
  }

  if (expected.images) {
    // The family's hero image is what a family page shows.
    if (cms.errors.family) steps.familyImage = unchecked(cms.errors.family);
    else if (!cms.family) steps.familyImage = missing(found.length ? "The SKU has no family in the CMS yet." : notFound);
    else steps.familyImage = cms.family.heroImage ? match("The family has a hero image in the CMS.") : missing("The family has no hero image in the CMS yet.");
    // The SKU's own images come from its product record. Most SKUs use the US images in Canada, so the US record stands for all.
    const imageProduct = cms.products.enUS ?? found[0]?.[1];
    if (!imageProduct) {
      const why = anyError ? unchecked(anyError) : missing(notFound);
      steps.productImage = why;
      if (expected.label) steps.ingredientLabel = why;
    } else {
      const types = imageProduct.imageTypes;
      const familyImage = cms.family?.skuImages[expected.sku];
      steps.productImage = types.includes("ProductHeroImage") ? match("The SKU has a hero image in the CMS.")
        : missing(`The SKU has no hero image in the CMS yet${familyImage ? " (the family has one attached)" : ""}.`);
      if (expected.label) steps.ingredientLabel = types.includes("ProductLabelImage") ? match("The SKU has a label image in the CMS.") : missing("The SKU has no label image in the CMS yet.");
    }
  }
  return steps;
}

/** Where the CMS images are served from (the paths in the product records are relative to it). */
export const cmsImageUrl = (path: string) => `${(process.env.NEXT_PUBLIC_CMS_IMAGE_BASE_URL ?? "https://cdnsc1.melaleuca.com").replace(/\/$/, "")}/${path.replace(/^\//, "")}`;

const SIZE_PREFERENCE = ["MediumClear", "Large", "ExtraLarge", "SmallClear"];
const SHOWN_KINDS: Record<string, string> = { ProductHeroImage: "SKU image", ProductGlamourImage: "SKU glamour image" };

/**
 * The pictures worth showing beside a row, most useful first: the SKU's own hero images (each "Other" entry is a separate picture;
 * the sized variants are renditions of one older picture, so one of them stands for the set), then its family's hero image, then
 * glamour shots. The same path is never listed twice.
 */
export function previewImages(cms: CmsSnapshot): CmsImage[] {
  const product = cms.products.enUS ?? Object.values(cms.products).find((p): p is CmsProduct => p !== null);
  const out: CmsImage[] = [];
  const add = (label: string, path: string | undefined) => { if (path && !out.some((i) => i.path === path)) out.push({ label, path }); };
  const kind = (type: string) => {
    const media = (product?.media ?? []).filter((m) => m.type === type);
    const others = media.filter((m) => m.size === "Other");
    others.forEach((m, i) => add(others.length > 1 ? `${SHOWN_KINDS[type]} ${i + 1}` : SHOWN_KINDS[type], m.path));
    const sized = media.filter((m) => m.size !== "Other");
    add(SHOWN_KINDS[type], SIZE_PREFERENCE.map((size) => sized.find((m) => m.size === size)).find(Boolean)?.path ?? sized[0]?.path);
  };
  kind("ProductHeroImage");
  for (const image of cms.family?.images ?? []) if (/hero/i.test(image.type)) add("Family image", image.path);
  kind("ProductGlamourImage");
  return out;
}

export function cmsStatus(steps: Record<string, CmsStepResult>): CmsCheck["status"] {
  const outcomes = Object.values(steps).map((s) => s.outcome);
  if (outcomes.includes("mismatch")) return "MISMATCH";
  return outcomes.length && outcomes.every((o) => o === "match") ? "MATCH" : "INCOMPLETE";
}

type CmsItem = { cmsCheck: CmsCheck | null; cmsCheckStale: boolean };
export function cmsCheckCounts(item: CmsItem) {
  const results = Object.values(item.cmsCheck?.steps ?? {});
  return { differ: results.filter((s) => s.outcome === "mismatch").length, pending: results.filter((s) => s.outcome === "missing" || s.outcome === "unchecked").length, total: results.length };
}
export function cmsCheckLabel(item: CmsItem) {
  if (!item.cmsCheck) return "Not checked against the CMS";
  if (item.cmsCheckStale) return "CMS check out of date";
  const { differ, pending } = cmsCheckCounts(item);
  return differ ? `${differ} ${differ === 1 ? "step differs" : "steps differ"} from the CMS` : pending ? `${pending} ${pending === 1 ? "step" : "steps"} not built in the CMS yet` : "Matches the CMS";
}

/** Whether the CMS check applies to a row: an imported request in a market the product service covers (not EU/VIP), not cancelled, with a SKU number. */
export const canCmsCheck = (item: { origin: string; kind: string; cancelled: boolean; sku: string; markets: string[] }) =>
  item.origin === "import" && item.kind !== "vip" && !item.cancelled && /^\d+$/.test(item.sku) && item.markets.some((c) => ["enUS", "esUS", "enCA", "frCA", "esMX"].includes(c));
