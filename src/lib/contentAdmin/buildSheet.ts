import { z } from "zod";

export const COPY_LOCALES = {
  enUS: "US English", esUS: "US Spanish", enCA: "CDN English", frCA: "CDN French",
  enGB: "UK English", enIE: "IE English", nlNL: "Dutch", deDE: "German", ltLT: "Lithuanian", plPL: "Polish", esMX: "MX Spanish",
} as const;
export const BUILD_STEPS = {
  stamp: "Stamp", productImage: "Product image", familyImage: "Family image",
  facets: "Facets/refiners", configurable: "Configurable options", defaultCategory: "Default category",
  categoryList: "Category list", sortOrder: "Sort order", longDescription: "Long description / PDP",
  ingredientLabel: "Ingredient label", liveSku: "Live SKU",
} as const;
export const MARKET_DESCRIPTION_STEPS = {
  "pdp.us": "US designed PDP",
  "tld.enCA": "en-CA text long description",
  "tld.frCA": "fr-CA text long description",
} as const;
export const DESCRIPTION_MODES = {
  REQUEST: "From request", TEXT: "Text / HTML", PDP: "Designed PDP", US_PDP_CA_TLD: "US PDP / CA TLD",
} as const;
/**
 * The checklist for an Incremental (a hidden promo SKU shown in the cart). The product title in each language reuses the
 * copy.<culture> steps, and the last step reuses liveSku; these two are the steps unique to Incrementals.
 */
export const INCREMENTAL_STEPS = { incrementalSku: "SKU entered", hidden: "Hidden toggle on" } as const;
/** The step unique to a Coupon: its code, which goes in the CMS's legacy "Tips & Tricks" field. */
export const COUPON_STEPS = { couponCode: "Coupon code" } as const;
export const STEP_KEYS = [
  ...Object.keys(COPY_LOCALES).map((locale) => `copy.${locale}`),
  ...["enUS", "enCA", "esMX", "enGB", "enIE", "nlNL", "deDE", "ltLT", "plPL"].map((locale) => `savings.${locale}`),
  ...Object.keys(BUILD_STEPS),
  ...Object.keys(MARKET_DESCRIPTION_STEPS),
  ...Object.keys(INCREMENTAL_STEPS),
  ...Object.keys(COUPON_STEPS),
] as [string, ...string[]];
export const ISSUE_TYPES = ["Web Sales Channels", "Price", "Points", "Kit Details", "Other"] as const;
const day = z.string().refine((value) => !value || (/^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value), "Enter a valid date.");
const ids = z.string().trim().max(2000).refine((v) => !v || /^\d+(?:[\s,;]+\d+)*$/.test(v), "Use numeric IDs separated by commas.");
export const BuildDetailsInput = z.object({
  issueStatus: z.enum(["UNCHECKED", "PASSED", "CONFLICT"]).default("UNCHECKED"),
  issueTypes: z.array(z.enum(ISSUE_TYPES)).max(5).default([]),
  adoStory: z.string().trim().max(500).default(""),
  stampOverride: z.string().trim().max(100).regex(/^[^\r\n]*$/, "Enter a single CMS stamp.").default(""),
  familyId: z.string().trim().max(50).regex(/^\d*$/, "Use a numeric family ID.").default(""),
  configurable: z.enum(["UNKNOWN", "YES", "NO"]).default("UNKNOWN"),
  fskus: z.string().trim().max(2000).default(""),
  defaultCategory: z.string().trim().max(50).regex(/^\d*$/, "Use a numeric category ID.").default(""),
  categoryList: ids.default(""),
  descriptionMode: z.enum(["REQUEST", "TEXT", "PDP", "US_PDP_CA_TLD"]).default("REQUEST"),
  pdpStory: z.string().trim().max(500).default(""),
  pdpDesignUrl: z.string().trim().max(2000).refine((value) => {
    if (!value) return true;
    try { return /^https?:\/\//i.test(value) && Boolean(new URL(value).hostname); } catch { return false; }
  }, "Enter a full http or https design link.").default(""),
  translationJob: z.string().trim().max(500).default(""),
  translationSubmitted: day.default(""),
  translationDeadline: day.default(""),
  translationReceived: day.default(""),
  urlPath: z.string().trim().max(2000).refine((v) => !v || (/^\/(?!\/)/.test(v) && !/[\r\n]/.test(v)), "Enter a Sitecore path beginning with a single /.").default(""),
});
export type BuildDetails = z.infer<typeof BuildDetailsInput>;

export function descriptionSteps(mode: BuildDetails["descriptionMode"], cultures: readonly string[]): string[] {
  if (mode !== "US_PDP_CA_TLD") return ["longDescription"];
  const us = cultures.some((culture) => culture === "enUS" || culture === "esUS");
  const ca = cultures.some((culture) => culture === "enCA" || culture === "frCA");
  const other = cultures.some((culture) => !["enUS", "esUS", "enCA", "frCA"].includes(culture));
  return [
    ...(us ? ["pdp.us"] : []), ...(ca ? ["tld.enCA", "tld.frCA"] : []),
    ...(other || (!us && !ca) ? ["longDescription"] : []),
  ];
}

export function changedDescriptionCheckoffs(previous: BuildDetails, next: BuildDetails): string[] {
  if (previous.pdpDesignUrl === next.pdpDesignUrl) return [];
  return next.descriptionMode === "TEXT" || next.descriptionMode === "US_PDP_CA_TLD" ? ["pdp.us"] : ["pdp.us", "longDescription"];
}

export const effectiveStamps = (requested: string[], override: string) => override ? [override] : requested;
export type Checkoff = {
  status: "DONE" | "NA"; initials: string; actorEmail: string; at: string; sourceUpdatedAt: string;
  /** For imported requests: a fingerprint of the request data this step depends on when it was checked off. */
  fingerprint?: string;
  /** Ticked by the CMS check rather than by a person: a person's tick or clear always replaces it. */
  auto?: boolean;
};
export const CheckoffInput = z.object({
  action: z.literal("checkoff"), version: z.number().int().nonnegative(),
  key: z.enum(STEP_KEYS), status: z.enum(["DONE", "NA", "TODO"]),
  initials: z.string().trim().min(1).max(16).regex(/^[\p{L}\p{N}/ .-]+$/u),
  sourceUpdatedAt: z.string().datetime(),
});
const CheckoffSchema = z.object({
  status: z.enum(["DONE", "NA"]), initials: z.string(), actorEmail: z.string(),
  at: z.string().datetime(), sourceUpdatedAt: z.string().datetime(), fingerprint: z.string().optional(), auto: z.boolean().optional(),
});
export function readBuildDetails(json?: string | null): BuildDetails {
  try { return BuildDetailsInput.parse(JSON.parse(json || "{}")); }
  catch { return BuildDetailsInput.parse({}); }
}
export function readCheckoffs(json?: string | null): Record<string, Checkoff> {
  try {
    const raw = JSON.parse(json || "{}");
    return Object.fromEntries(STEP_KEYS.flatMap((key) => {
      const parsed = CheckoffSchema.safeParse(raw?.[key]);
      return parsed.success ? [[key, parsed.data]] : [];
    }));
  } catch { return {}; }
}
export function applyCheckoff(current: Record<string, Checkoff>, input: z.infer<typeof CheckoffInput>, actorEmail: string, sourceUpdatedAt: string, now = new Date()) {
  const next = { ...current };
  if (input.status === "TODO") delete next[input.key];
  else next[input.key] = { status: input.status, initials: input.initials, actorEmail, at: now.toISOString(), sourceUpdatedAt };
  return next;
}
export function categoryWarning(details: BuildDetails) {
  return details.defaultCategory && details.categoryList && !details.categoryList.split(/[\s,;]+/).includes(details.defaultCategory)
    ? "The category list does not include the default category." : "";
}
export type BuildSource = {
  adoStory: string; adoUrl: string; stamp: string;
  savings: Record<string, string>; isPdpRequested: boolean; pdpStory: string;
};
export type CheckoffAction = z.infer<typeof CheckoffInput>;
