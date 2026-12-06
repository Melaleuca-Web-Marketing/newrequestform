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
}
export interface CmsFamily {
  /** Title and description per culture (enUS, esUS, enCA, frCA, esMX), as the CMS family holds them. */
  cultures: Record<string, { title: string; description: string }>;
  /** The image path attached to each SKU in the family. */
  skuImages: Record<string, string>;
  /** The family carries a hero image. */
  heroImage: boolean;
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
  /** The SKU needs its image, and the family a hero image (full SKUs). */
  images?: boolean;
}

export const CmsCheckSchema = z.object({
  status: z.enum(["MATCH", "MISMATCH", "INCOMPLETE"]),
  checkedAt: z.string().datetime(),
  actorEmail: z.string(),
  fingerprint: z.string(),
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
      const have = new Set(reference.stamps.map((s) => normalizeText(s).toLowerCase()));
      const absent = expected.stamps.filter((s) => !have.has(normalizeText(s).toLowerCase()));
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
    if (cms.errors.family) { steps.productImage = unchecked(cms.errors.family); steps.familyImage = unchecked(cms.errors.family); }
    else if (!cms.family) { steps.productImage = missing(found.length ? "The SKU has no family in the CMS yet." : notFound); steps.familyImage = steps.productImage; }
    else {
      steps.productImage = cms.family.skuImages[expected.sku] ? match("The SKU has an image in the CMS.") : missing("The SKU has no image in the CMS yet.");
      steps.familyImage = cms.family.heroImage ? match("The family has a hero image in the CMS.") : missing("The family has no hero image in the CMS yet.");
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
