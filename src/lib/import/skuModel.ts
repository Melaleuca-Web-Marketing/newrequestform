/**
 * The shared SKU request model. Every request format (EU Excel, US/CA Word, Mexico Word, ...) is parsed into this
 * one shape, so staging, versioning, validation and the review screen never depend on which template a request
 * arrived in. A parser's only job is reading its own format into a SkuRequest; the rules below then apply to all of them.
 */

export type IssueSeverity = "error" | "warning" | "info";
export interface ParseIssue {
  severity: IssueSeverity;
  field: string;
  message: string;
}

/** Culture codes, matching the database's Culture enum. */
export type Culture = "enUS" | "esUS" | "enCA" | "frCA" | "esMX" | "enGB" | "enIE" | "nlNL" | "deDE" | "plPL" | "ltLT";

/** A pricing market: where one savings amount, in one currency, applies. */
export type MarketCode = "US" | "CA" | "MX" | "UK" | "EU" | "PL";
export const MARKET_ORDER: MarketCode[] = ["US", "CA", "MX", "UK", "EU", "PL"];
export const MARKET_INFO: Record<MarketCode, { label: string; currency: string; cultures: Culture[] }> = {
  US: { label: "US", currency: "USD", cultures: ["enUS", "esUS"] },
  CA: { label: "Canada", currency: "CAD", cultures: ["enCA", "frCA"] },
  MX: { label: "Mexico", currency: "MXN", cultures: ["esMX"] },
  UK: { label: "UK", currency: "GBP", cultures: ["enGB"] },
  EU: { label: "IE · NL · DE · LT", currency: "EUR", cultures: ["enIE", "nlNL", "deDE", "ltLT"] },
  PL: { label: "Poland", currency: "PLN", cultures: ["plPL"] },
};
export const marketOfCulture = (culture: Culture): MarketCode => MARKET_ORDER.find((m) => MARKET_INFO[m].cultures.includes(culture))!;
export const ALL_CULTURES: Culture[] = MARKET_ORDER.flatMap((m) => MARKET_INFO[m].cultures);
/** The market a table column heading names ("United States", "Canada", "Mexico"), or null. */
const HEADINGS: [RegExp, MarketCode][] = [
  [/^(united states|usa?)$/i, "US"],
  [/^(canada|cdn|ca)$/i, "CA"],
  [/^(mexico|méxico|mx)$/i, "MX"],
];
export const marketFromHeading = (text: string): MarketCode | null => HEADINGS.find(([re]) => re.test(text.trim()))?.[1] ?? null;
const languageOf = (culture: Culture) => culture.slice(0, 2);

export interface CategoryGroup {
  group: string;
  path: string[];
}
export interface Facet {
  name: string;
  values: string[];
}
export interface OffSale {
  kind: string;
  /** Message per market or region where the request gives one (e.g. NL: "Uitverkocht"). */
  messages: Record<string, string>;
}

/** One block of copy, and the cultures it is used for. EU's English column is one variant covering enGB and enIE. */
export interface SkuVariant {
  /** Stable key, used for highlights and issue fields (e.g. "en", "nlNL", "enUS"). */
  id: string;
  label: string;
  cultures: Culture[];
  productName: string;
  /** The most recent correction to this imported name. The uploaded file and original name are retained. */
  productNameCorrection?: { original: string; updatedBy: string; updatedAt: string };
  /** The abbreviated description shown near the top of the product page. */
  shortDescription: string;
  longDescriptionHtml: string;
  unit: { title: string; value: string } | null;
  miniTitle?: string;
  optionName?: string;
}

export interface MarketSavings {
  market: MarketCode;
  currency: string;
  /** The amount shown on the product page. */
  amount: number | null;
  /** A second figure kept for reference (EU: the direct-customer amount). */
  reference?: number | null;
  /** The original wording when the request gave prose rather than a number (e.g. "Save up to $2.50"). */
  text?: string;
}

export interface SkuRequest {
  schemaVersion: 1;
  /** Which template this came from (an ImportProfile id). */
  format: string;
  /** SKU number; empty when the request does not have one yet. */
  sku: string;
  title: string;
  launchDate: string | null;
  /** The launch wording as written, for display. */
  launchText?: string;
  offSaleDate?: string | null;
  /** On-sale and off-sale dates per market, for requests that give them separately. */
  marketDates?: Partial<Record<MarketCode, { onSale: string | null; offSale: string | null }>>;
  /** Markets the request covers, in MARKET_ORDER. */
  markets: MarketCode[];
  savings: MarketSavings[];
  /** Column headings for the two savings figures; defaults are used when absent. */
  savingsLabels?: { amount: string; reference: string };
  variants: SkuVariant[];
  categories: CategoryGroup[];
  categoriesRaw: string;
  facets: Facet[];
  recommended: string[];
  accessories: string[];
  stamps: string[];
  /** Image/asset update markers that sit beside the stamps (e.g. "Image hero"); not stamps. */
  assetUpdates: string[];
  images: { note: string; /** The label to feature, when the request describes one. */ labelNote?: string };
  /** Search key words, when the request lists them. */
  keywords?: string[];
  /** Set when an AI assistant, not a parser, read the source document into this request, so a person should check it. */
  aiExtracted?: { sourceDocument: string };
  offSale: OffSale | null;
  comments: string[];
  /** Cell colours the requester used, keyed by field (e.g. "savings", "productName.nlNL"). */
  highlights: Record<string, string>;
}

/**
 * A request with no SKU number yet (new products are often requested before the number exists) is tracked under a
 * provisional key made from its product name, so a revised file for the same request still becomes a new version.
 */
export const PROVISIONAL_PREFIX = "NEW-";
export const isProvisionalKey = (key: string) => key.startsWith(PROVISIONAL_PREFIX);
export function provisionalKey(request: Pick<SkuRequest, "title" | "variants">): string {
  const name = request.variants[0]?.productName || request.title || "untitled";
  const slug = name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return `${PROVISIONAL_PREFIX}${slug || "untitled"}`;
}

export const MIN_RECOMMENDED = 12;
export const SHORT_DESCRIPTION_GUIDELINE = 180;
export const MINI_TITLE_GUIDELINE = 35;
/** Stamps the team uses (the app's stamp list); a format's own reference list can add more. */
export const KNOWN_STAMPS = ["New", "Limited Time", "Limited Time Offer", "Savings Pack", "While Supplies Last", "Special Offer", "Black Week", "Limited Shelf Life", "VIP"];

const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();

/**
 * The rules every request is held to, whatever format it came in. These flag likely mistakes (a SKU number copied from
 * another request, missing recommended products, a market with copy but no savings); guidelines are soft flags ("info").
 */
export interface ValidationOptions {
  /** Stamp names a format adds to the team's list. */
  knownStamps?: string[];
  /** False for hidden SKUs (Incrementals, VIP specials), which are never shown on a product page and so have no descriptions. Default true. */
  descriptionsRequired?: boolean;
  /** EU requests always carry savings; US/CA/MX singles often have none. Default true. */
  savingsRequired?: boolean;
  /** Whether the format has off-sale messaging at all. Default true. */
  offSaleRequired?: boolean;
  /**
   * The EU form's image note names the *source* SKU, so seeing the request's own SKU there means the number was likely
   * copied from another request. Other forms list the SKUs shown in the image, which includes their own. Default true.
   */
  imageReferenceCheck?: boolean;
  /** Whether a bundle or pack must say which SKUs to picture (the US/CA/MX forms have an image section for it). Default false. */
  bundleImageSkus?: boolean;
}

/**
 * Text a requester forgot to replace. Template fill-ins ("XX%", "$XX.XX"), "TBD", Word's untouched content-control prompt and
 * bracketed instructions all end up on the product page if they reach the CMS. "XXL" and similar words are not placeholders.
 */
const PLACEHOLDER_PATTERNS = [/(?<![A-Za-z])X{2,}%?(?![A-Za-z])/, /\b(?:TBD|TBC|TBA)\b/, /click here to enter text/i, /\[(?:insert|enter|add|your)[^\]]*\]/i, /lorem ipsum/i];
export function findPlaceholders(text: string | null | undefined): string[] {
  const plain = (text ?? "").replace(/<[^>]*>/g, " ");
  return [...new Set(PLACEHOLDER_PATTERNS.flatMap((pattern) => plain.match(pattern)?.[0] ?? []))];
}

/** Canadian dollars are worth less than US dollars, so a Canadian savings amount below the US one is almost always a typo or a stale number. */
export const canadaBelowUs = (us: number | null | undefined, ca: number | null | undefined) => typeof us === "number" && typeof ca === "number" && ca < us;

/** A product named like a bundle, pack or set is shown with a picture of what is in it, so the request should say which SKUs to picture. */
const BUNDLE_WORDS = /\b(?:bundle|\d+[- ]?packs?|packs?|set|kit|duo|trio|combo|collection)\b/i;

export function validateSkuRequest(request: SkuRequest, options: ValidationOptions = {}): ParseIssue[] {
  const issues: ParseIssue[] = [];
  const add = (severity: IssueSeverity, field: string, message: string) => issues.push({ severity, field, message });
  const { sku } = request;

  if (!sku) add("error", "sku", "SKU number is missing.");
  else if (!/^\d+$/.test(sku)) add("error", "sku", `SKU number "${sku}" is not numeric.`);

  if (request.recommended.length < MIN_RECOMMENDED) add("warning", "recommended", `Only ${request.recommended.length} recommended SKUs (minimum ${MIN_RECOMMENDED}).`);
  if (new Set(request.recommended).size !== request.recommended.length) add("warning", "recommended", "Recommended Products contains duplicates.");
  if (sku && request.recommended.includes(sku)) add("error", "recommended", "SKU recommends itself.");

  // Savings.
  if (!request.savings.length) {
    if (options.savingsRequired === false) add("info", "savings", "No savings amount (only needed for bundles, packs and savings offers).");
    else add("error", "savings", "No savings amount was found.");
  }
  const hasReference = request.savings.some((s) => s.reference != null);
  for (const s of request.savings) {
    const label = MARKET_INFO[s.market].label;
    if (s.currency !== MARKET_INFO[s.market].currency) add("warning", `savings.${s.market}`, `${label} savings is in ${s.currency}; expected ${MARKET_INFO[s.market].currency}.`);
    if (s.amount === null && s.text) add("warning", `savings.${s.market}`, `Review the ${label} savings: "${s.text}" could not be read as an amount.`);
    if (s.amount !== null && s.amount <= 0) add("warning", `savings.${s.market}`, `${label} savings is zero.`);
    if (hasReference && (s.amount === null) !== (s.reference == null)) add("error", `savings.${s.market}`, `${label} (${s.currency}) has only one of the two savings figures.`);
    if (s.amount !== null && s.reference != null && s.amount >= s.reference) add("warning", `savings.${s.market}`, `${label} savings (${s.amount}) is not lower than the reference (${s.reference}); check for a typo.`);
  }
  const usSavings = request.savings.find((s) => s.market === "US")?.amount;
  const caSavings = request.savings.find((s) => s.market === "CA")?.amount;
  if (canadaBelowUs(usSavings, caSavings)) add("warning", "savings.CA", `Canada savings (${caSavings}) is lower than US savings (${usSavings}); Canadian dollar amounts are normally higher, so check for a typo or a stale number.`);
  // Every market that has copy needs savings, once any market has them.
  if (request.savings.length) {
    const covered = new Set(request.savings.map((s) => s.market));
    const wanted = new Set(request.variants.flatMap((v) => v.cultures.map(marketOfCulture)));
    for (const market of MARKET_ORDER.filter((m) => wanted.has(m) && !covered.has(m))) {
      add("error", `savings.${market}`, `No ${MARKET_INFO[market].currency} savings for ${MARKET_INFO[market].label}, but the request has ${MARKET_INFO[market].label} content.`);
    }
  }

  // Copy, per variant.
  const first = request.variants[0];
  for (const v of request.variants) {
    if (!v.productName) add("error", `productName.${v.id}`, `Product name is missing for ${v.label}.`);
    if (options.descriptionsRequired !== false && !v.shortDescription) add("error", `shortDescription.${v.id}`, `Short description is missing for ${v.label}.`);
    if (options.descriptionsRequired !== false && !v.longDescriptionHtml) add("error", `longDescription.${v.id}`, `Long description is missing for ${v.label}.`);
    const fillIns: [string, string, string | undefined][] = [
      ["productName", "Product name", v.productName], ["shortDescription", "Short description", v.shortDescription],
      ["longDescription", "Long description", v.longDescriptionHtml], ["miniTitle", "Mini title", v.miniTitle], ["optionName", "Option name", v.optionName],
    ];
    for (const [field, name, text] of fillIns) {
      const found = findPlaceholders(text);
      if (found.length) add("warning", `${field}.${v.id}`, `${name} for ${v.label} still has placeholder text: ${found.map((p) => `"${p}"`).join(", ")}.`);
    }
    if (v.unit && (!v.unit.title || !v.unit.value)) add("warning", `unitOfMeasure.${v.id}`, `Unit of measure is incomplete for ${v.label}.`);
    if (v.shortDescription.length > SHORT_DESCRIPTION_GUIDELINE) add("info", `shortDescription.${v.id}`, `Short description is ${v.shortDescription.length} characters (guideline is ${SHORT_DESCRIPTION_GUIDELINE}; not enforced).`);
    if (v.miniTitle && v.miniTitle.length > MINI_TITLE_GUIDELINE) add("info", `miniTitle.${v.id}`, `Mini title is ${v.miniTitle.length} characters (guideline is ${MINI_TITLE_GUIDELINE}).`);
    // Copy in another language that is identical to the first variant was almost certainly left untranslated.
    if (first && v !== first && v.cultures[0] && first.cultures[0] && languageOf(v.cultures[0]) !== languageOf(first.cultures[0])) {
      if (v.shortDescription && v.shortDescription === first.shortDescription) add("warning", `shortDescription.${v.id}`, `Short description for ${v.label} is identical to ${first.label} (not translated?).`);
      if (v.longDescriptionHtml && v.longDescriptionHtml === first.longDescriptionHtml) add("warning", `longDescription.${v.id}`, `Long description for ${v.label} is identical to ${first.label} (not translated?).`);
    }
  }

  if (!request.offSale) {
    if (options.offSaleRequired !== false) add("warning", "offSale", "Off-sale messaging is missing.");
  } else if (!request.offSale.kind) add("warning", "offSale", "Off-sale kind (Limited time offer / Permanent item) not found.");

  const known = new Set([...KNOWN_STAMPS, ...(options.knownStamps ?? [])].map((s) => s.toLowerCase()));
  for (const stamp of request.stamps) if (!known.has(stamp.toLowerCase())) add("warning", "stamps", `"${stamp}" is not a recognised stamp.`);
  if (request.stamps.length > 4) add("warning", "stamps", "More than four stamps selected.");

  const orderedDates: [string, string | null | undefined, string | null | undefined][] = [
    ["", request.launchDate, request.offSaleDate],
    ...Object.entries(request.marketDates ?? {}).map(([m, d]): [string, string | null, string | null] => [` (${MARKET_INFO[m as MarketCode].label})`, d?.onSale ?? null, d?.offSale ?? null]),
  ];
  for (const [suffix, on, off] of orderedDates) {
    if (on && off && off < on) add("error", "offSaleDate", `Off-sale date ${off} is before the on-sale date ${on}${suffix}.`);
  }

  // A bundle or pack is shown with a picture of its contents; without image SKUs nobody knows what to picture.
  const bundleName = request.variants[0]?.productName || request.title;
  if (options.bundleImageSkus && options.descriptionsRequired !== false && BUNDLE_WORDS.test(bundleName) && !/\d{3,}/.test(request.images.note)) {
    add("warning", "images", `"${oneLine(bundleName)}" looks like a bundle or pack, but the request lists no image SKUs.`);
  }
  // The image note names the source SKU; a request whose own SKU equals it was usually filled with the wrong number.
  if (options.imageReferenceCheck !== false && sku && new RegExp(`\\b${sku}\\b`).test(request.images.note)) {
    add("warning", "sku", `SKU ${sku} also appears in the image reference ("${request.images.note}"); the SKU number may be the source SKU rather than this request's SKU.`);
  }
  return issues;
}

export interface RequestDiff {
  addedMarkets: MarketCode[];
  removedMarkets: MarketCode[];
  /** Field names whose values differ (savings only for markets both requests cover). */
  changed: string[];
  /** True when every market in `a` is also in `b`. */
  covered: boolean;
}

/** The fields compared when the same SKU is submitted again. */
function comparable(request: SkuRequest, sharedMarkets: MarketCode[], sharedVariants: Set<string>) {
  const primary = request.variants[0];
  return {
    launchDate: request.launchDate ?? "",
    offSaleDate: request.offSaleDate ?? "",
    productName: primary?.productName ?? "",
    shortDescription: primary?.shortDescription ?? "",
    longDescription: primary?.longDescriptionHtml ?? "",
    unitOfMeasure: JSON.stringify(primary?.unit ?? null),
    // Every language both requests have, together, so a change in any of them shows up as one field.
    translatedCopy: JSON.stringify(request.variants.filter((v) => sharedVariants.has(v.id)).map((v) => [v.id, v.productName, v.shortDescription, v.longDescriptionHtml])),
    recommended: [...request.recommended].sort().join(","),
    accessories: [...request.accessories].sort().join(","),
    stamps: [...request.stamps].sort().join(","),
    keywords: [...(request.keywords ?? [])].sort().join(","),
    assetUpdates: [...request.assetUpdates].sort().join(","),
    // Only markets both requests cover can differ; a UK-only request has no EU savings to compare.
    ...Object.fromEntries(
      sharedMarkets.map((m) => {
        const s = request.savings.find((x) => x.market === m);
        return [`savings.${m}`, JSON.stringify(s ? [s.amount, s.reference ?? null] : null)];
      })
    ),
  };
}

export function diffSkuRequests(a: SkuRequest, b: SkuRequest): RequestDiff {
  const shared = a.markets.filter((m) => b.markets.includes(m));
  const sharedVariants = new Set(a.variants.map((v) => v.id).filter((id) => b.variants.some((v) => v.id === id)));
  const left: Record<string, string> = comparable(a, shared, sharedVariants);
  const right: Record<string, string> = comparable(b, shared, sharedVariants);
  return {
    addedMarkets: b.markets.filter((m) => !a.markets.includes(m)),
    removedMarkets: a.markets.filter((m) => !b.markets.includes(m)),
    changed: Object.keys(left).filter((key) => left[key] !== right[key]),
    covered: a.markets.every((m) => b.markets.includes(m)),
  };
}

/** Human-readable change list for a new version, e.g. ["added market UK", "launchDate"]. */
export function describeSkuChanges(previous: SkuRequest, next: SkuRequest): string[] {
  const d = diffSkuRequests(previous, next);
  return [...d.addedMarkets.map((m) => `added market ${m}`), ...d.removedMarkets.map((m) => `removed market ${m}`), ...d.changed];
}

export interface SkuBatchItem {
  fileName: string;
  folder: string;
  request: SkuRequest;
  modifiedAt?: Date;
}

/**
 * Checks across the requests in one upload (e.g. one sprint's folder). Returns issues keyed by item index.
 * The same SKU filed twice usually means a request was widened (EU, then all markets); the issue says which markets each
 * one covers and which shared fields differ, so the newer one can supersede the older.
 */
export function analyzeSkuBatch(items: SkuBatchItem[]): Map<number, ParseIssue[]> {
  const out = new Map<number, ParseIssue[]>();
  const add = (index: number, issue: ParseIssue) => out.set(index, [...(out.get(index) ?? []), issue]);

  const bySku = new Map<string, number[]>();
  items.forEach((item, i) => item.request.sku && bySku.set(item.request.sku, [...(bySku.get(item.request.sku) ?? []), i]));
  for (const [sku, indexes] of bySku) {
    if (indexes.length < 2) continue;
    for (const i of indexes) {
      for (const j of indexes.filter((x) => x !== i)) {
        const a = items[i].request;
        const b = items[j].request;
        const { covered, changed } = diffSkuRequests(a, b);
        add(i, {
          severity: "warning",
          field: "sku",
          message:
            `SKU ${sku} is also requested in "${items[j].folder || items[j].fileName}" (${b.markets.join("+") || "no markets"}); this one covers ${a.markets.join("+") || "no markets"}.` +
            (covered && a.markets.length < b.markets.length ? " The other request covers all of these markets, so one may supersede the other (check which is current)." : "") +
            (changed.length ? ` Differs in: ${changed.join(", ")}.` : " Shared fields are identical."),
        });
      }
    }
  }

  const launches = new Map<string, number>();
  items.forEach((item) => item.request.launchDate && launches.set(item.request.launchDate, (launches.get(item.request.launchDate) ?? 0) + 1));
  const common = [...launches.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  items.forEach((item, i) => {
    if (common && item.request.launchDate && item.request.launchDate !== common) {
      add(i, { severity: "warning", field: "launch", message: `Launch ${item.request.launchDate} differs from the batch's most common date (${common}).` });
    }
  });

  // Two different SKUs with the same product name usually means a form was copied and not updated.
  const normName = (value: string) => oneLine(value.replace(/[®™]/g, "")).toLowerCase();
  const byName = new Map<string, number[]>();
  items.forEach((item, i) => {
    const name = normName(item.request.variants[0]?.productName ?? "");
    if (name) byName.set(name, [...(byName.get(name) ?? []), i]);
  });
  for (const indexes of byName.values()) {
    for (const i of indexes) {
      // A form that lists several SKUs shares one name across them by design, so only other files count.
      const others = [...new Set(indexes.filter((j) => items[j].fileName !== items[i].fileName && items[j].request.sku !== items[i].request.sku).map((j) => items[j].request.sku))];
      if (others.length) add(i, { severity: "warning", field: "productName", message: `Same product name as SKU ${others.join(", ")}; was this form copied and not updated?` });
    }
  }
  return out;
}

/** An EU VIP special is tracked as its own kind of SKU (hidden, VIP stamp, no descriptions). Here so the browser can use it without the parsers. */
export const EU_VIP_ENTITY = "SKU_VIP_EU";
export const isVipEntity = (entityType: string) => entityType === EU_VIP_ENTITY;
