import { COPY_LOCALES } from "./buildSheet";
import { COUPON_ENTITIES, INCREMENTAL_ENTITIES, offeredCultures, type IncrementalRequest } from "@/lib/import/incrementalRequest";
import { EU_VIP_ENTITY } from "@/lib/import/euVipRequest";
import { marketOfCulture, type SkuRequest } from "@/lib/import/skuModel";
import { richTextToPlainText } from "@/lib/richText";
import { heroFileName, type BuildPacket, type PacketRow, type PacketSection } from "./buildPacket";
import { jobSummary, type TranslationJob } from "./translation";

const withoutTrademark = (text: string) => text.replace(/[®™℠]/g, "").replace(/\s+/g, " ").trim();
const trademarkConflict = (heading: string, localized: string) =>
  heading !== localized && /[®™℠]/.test(heading + localized) && withoutTrademark(heading) === withoutTrademark(localized);
const trademarkNote = (heading: string, localized: string) => trademarkConflict(heading, localized)
  ? `The request heading says "${heading}" and the localized field says "${localized}". Confirm the trademark symbols before saving.`
  : undefined;
const langCode = (culture: string) => `${culture.slice(0, 2)}-${culture.slice(2).toUpperCase()}`;
const COUNTRY: Record<string, string> = {
  enUS: "United States", esUS: "United States", enCA: "Canada", frCA: "Canada", esMX: "Mexico",
  enGB: "United Kingdom", enIE: "Ireland", nlNL: "Netherlands", deDE: "Germany", ltLT: "Lithuania", plPL: "Poland",
};
const NA_CULTURES = ["enUS", "esUS", "enCA", "frCA", "esMX"];
const softwareSystem = (cultures: string[]) => (cultures.some((c) => NA_CULTURES.includes(c)) ? "NorthAmerica" : "Europe");
const label = (culture: string) => COPY_LOCALES[culture as keyof typeof COPY_LOCALES] ?? culture;

/** The wording the CMS uses for a sold-out Limited Time SKU, as it is built today (observed on SKUs 44113 and 78940). */
const LIMITED_TIME_OFF_SALE: Record<string, { title: string; message: string }> = {
  enUS: { title: "Sold Out", message: "This product was a Limited Time item." },
  esUS: { title: "Agotado", message: "Este producto estaba disponible por tiempo limitado." },
  enCA: { title: "Sold Out", message: "This product was a Limited Time item." },
  frCA: { title: "Stock épuisé", message: "Ce produit était disponible pour une durée limitée." },
};
const UNIT_WORDS: Record<string, [string, string]> = { en: ["product", "products"], es: ["producto", "productos"], fr: ["produit", "produits"] };

const row = (field: string, value: string, extra: Partial<PacketRow> = {}): PacketRow => ({ field, value, ...extra });

function infoSection(rows: PacketRow[]): PacketSection {
  return { id: "start", title: "Before you start", where: "Set the Software System and Country first", rows };
}

/** Facets, stamp and image rows shared by full SKUs. */
function mediaSection(sku: string, imageNote: string, stampRows: PacketRow[], cultures: string[]): PacketSection {
  const na = cultures.some((c) => NA_CULTURES.includes(c));
  const rows: PacketRow[] = [
    row("Hero Image", heroFileName(sku), { step: "productImage", note: `Design supplies the file${imageNote ? `. The request's image note: "${imageNote}"` : ""}. Alt text = the product name for that market.` }),
    row("Glamour Image(s)", heroFileName(sku, "enus", 2, "jpg"), { optional: true, note: "If Design supplied more pictures: h-02, h-03 and so on, in order." }),
  ];
  if (na) rows.push(row("Canada image", "", { note: "Canada uses the US image unless the request says its packaging is different. Mexico may use the es-US image or its own, SKU by SKU." }));
  return { id: "media", title: "SKU page · media and stamp", where: "Product Media Items and Stamps (SKU page), then the family's Family Images and Product Stamps", rows: [...rows, ...stampRows] };
}

function languageRows(culture: string, data: {
  name: string; short: string; long?: string; unit?: { title: string; value: string } | null; analytics: string; savings?: { amount: number | null; step: boolean } | null;
  offSale?: PacketRow[]; coupon?: string; shortNote?: string; productNameNote?: string;
}): PacketRow[] {
  const step = `copy.${culture}`;
  const out: PacketRow[] = [];
  if (data.unit) out.push(row("Unit of Measure Title", data.unit.title), row("Unit of Measure Value", data.unit.value));
  out.push(row("Analytics Tracking Name", data.analytics, { note: "Legacy field, not customer facing. Always the English (US) title, never translated." }));
  out.push(row("Product Name", data.name, { step, ...(data.productNameNote ? { confirm: true, note: data.productNameNote } : {}) }));
  out.push(row("Product Option Name", data.name, { step, note: "Same value as Product Name." }));
  out.push(row("Description (Short)", data.short, { step, note: data.shortNote }));
  out.push(row("Detail Description", data.short, { step, note: "Same text as Description (Short)." }));
  if (data.long) out.push(row("Description (Long)", data.long, { optional: true, note: "Not required: the customer-facing long text is built in Sitecore. Keeping it here is a backup." }));
  if (data.offSale) out.push(...data.offSale);
  if (data.savings && data.savings.amount !== null) out.push(row("Pack Savings", String(data.savings.amount), { step: data.savings.step ? `savings.${culture}` : undefined, note: "Local currency, as a number. Leave Pack Savings Percent empty." }));
  if (data.coupon) out.push(row("Tips & Tricks", data.coupon, { step: "couponCode", note: "The coupon code, the same in every language." }));
  out.push(row("Product Mini Title", "", { note: "Not used. Leave blank." }));
  return out;
}

function offSaleRows(culture: string, request: SkuRequest): PacketRow[] {
  const kind = (request.offSale?.kind ?? "").toLowerCase();
  const limited = /sold out|limited/.test(kind);
  const ongoing = /temporar|ongoing|permanent/.test(kind);
  const europe = !NA_CULTURES.includes(culture);
  const market = marketOfCulture(culture as never);
  const given = request.offSale?.messages?.[market] ?? request.offSale?.messages?.[culture] ?? "";
  const noDate = !request.offSaleDate && !Object.keys(request.marketDates ?? {}).length;
  if (europe) return [row("Item Off-Sale Title", given, { note: given ? "From the request." : "Not given for this market: take it from the request form.", confirm: !given }), row("Item Off-Sale Message", "", { note: "Leave blank unless the request gives one." })];
  if (limited) {
    const text = LIMITED_TIME_OFF_SALE[culture];
    const confirm = noDate && /sold out/.test(kind);
    const note = confirm ? "The request says Sold Out but gives no off-sale date. Confirm with the requester whether this is Limited Time (Title and Message) or ongoing (Title only: Temporarily Unavailable)." : "Limited Time SKUs use both the Title and the Message.";
    return [row("Item Off-Sale Title", text?.title ?? given, { note, confirm }), row("Item Off-Sale Message", text?.message ?? "", { note: text ? undefined : "Use the localized \"This product was a Limited Time item.\"", confirm })];
  }
  if (ongoing) return [row("Item Off-Sale Title", culture.startsWith("en") ? "Temporarily Unavailable" : given, { note: "Ongoing SKUs use only the Title (localized \"Temporarily Unavailable\") and leave the Message blank." }), row("Item Off-Sale Message", "", { note: "Leave blank for an ongoing SKU." })];
  return [row("Item Off-Sale Title", given, { note: "The request does not say Limited Time or ongoing. Confirm: Limited Time uses Title and Message, ongoing uses the Title only.", confirm: true })];
}

function skuPacket(request: SkuRequest, translation: boolean, jobs: TranslationJob[], stampOverride: string): BuildPacket {
  const cultures = [...new Set(request.variants.flatMap((v) => v.cultures))];
  const primary = request.variants[0];
  const familyName = primary?.productName ?? "";
  const familyNameNote = trademarkNote(request.title, familyName);
  const stamp = stampOverride || request.stamps[0];
  const categories = request.categories.map((c) => c.path.join(" > ")).join("; ") || request.categoriesRaw;
  const sections: PacketSection[] = [
    infoSection([
      row("Software System", softwareSystem(cultures)),
      row("Countries", [...new Set(cultures.map((c) => COUNTRY[c]))].join(", ")),
      row("Go-live", request.launchDate ?? "Not supplied"),
      row("SKU type", /sold out|limited/i.test(request.offSale?.kind ?? "") ? "Open Stock or Limited Time (the request says Sold Out)" : "Open Stock (ongoing)", { confirm: /sold out/i.test(request.offSale?.kind ?? "") && !request.offSaleDate }),
    ]),
    {
      id: "family", title: "Product Family", where: "Product Families page: build the family first if it is new", rows: [
        row("Family Name", familyName, { confirm: Boolean(familyNameNote), note: familyNameNote ?? "Use the full product name for the internal name. Use each market’s product name for its localized Family Name." }),
        row("Family Description", primary?.shortDescription ?? "", { note: "Same text as the SKU's Description (Short)." }),
        row("SKUs in Family", request.sku),
        row("Family Categories", categories, { confirm: !categories, note: categories ? "Map these to the CMS categories; keep any the family already has and add the campaign category." : "The request lists no categories: confirm with the requester." }),
        row("Default Category / URL", "", { confirm: true, note: "Not in the request. Choose from the family categories." }),
        row("Family Images (hero)", heroFileName(request.sku), { step: "familyImage", note: "Same hero path as the SKU. Alt text = the family name." }),
      ],
    },
    {
      id: "country", title: "SKU page · country-wide", where: "Country-Wide Product Information, one save per country", rows: [
        row("Hidden", "Off", { note: "Only Incrementals, Coupons and VIP SKUs are hidden." }),
        row("Is Coupon and the other flags", "Off", { note: "Is Coupon is not used. Leave Standalone, Marketplace, Force Product Detail Page and the savings-display flags off unless the request says otherwise." }),
        row("Use Off-Sale Message", "Off", { note: "Fill the Conditional Off Sale Message start and end dates (YYYY-MM-DD) for a Limited Time SKU." }),
        row("Recommended Products", request.recommended.join(", "), { confirm: !request.recommended.length, note: request.recommended.length ? "The order does not matter." : "None in the request. The importer warns when there are fewer than 12." }),
        ...(request.accessories.length ? [row("Accessories", request.accessories.join(", "))] : []),
      ],
    },
  ];
  for (const variant of request.variants) {
    for (const culture of variant.cultures) {
      const market = marketOfCulture(culture);
      const savings = request.savings.find((s) => s.market === market);
      const unit = variant.unit ? { title: variant.unit.title, value: variant.unit.value } : null;
      sections.push({
        id: `lang-${culture}`, title: `SKU page · ${label(culture)} (${langCode(culture)})`,
        where: `Localized Product Information → ${COUNTRY[culture]} → language ${langCode(culture)}${culture === "enCA" || culture === "frCA" ? ". Canada may have its own short description if the request calls for it, and uses Canadian spelling (favourite, colour)." : ""}`,
        rows: languageRows(culture, {
          name: variant.productName, productNameNote: trademarkNote(request.title, variant.productName), short: variant.shortDescription, long: richTextToPlainText(variant.longDescriptionHtml) || undefined, unit,
          analytics: request.variants.find((v) => v.cultures.includes("enUS"))?.productName ?? variant.productName,
          savings: savings ? { amount: savings.amount, step: true } : null, offSale: offSaleRows(culture, request),
        }),
      });
    }
  }
  // US Spanish and CDN French come from the translation job, not from the request.
  const translatedTo = ([["enUS", "esUS"], ["enCA", "frCA"]] as const).filter(([source, target]) => cultures.includes(source) && !cultures.includes(target)).map(([, target]) => target);
  if (translation && translatedTo.length) {
    sections.push({
      id: "translation", title: "Translation", where: "The Smartling panel on the SKU page (CMS Smartling Connector), once the English copy is saved",
      rows: [
        row("Strings to send", "Product Name, Description (Short), Unit of Measure Title", { note: "The panel sends these three from the English page, for both languages in one go. Its job name starts with <date>-SKU<number>-skutranslations; your initials are added." }),
        ...translatedTo.flatMap((target) => {
          const job = jobs.find((j) => j.locale === langCode(target));
          const note = !job ? "Not submitted yet. It arrives in the CMS when the job completes, and the step ticks itself once the CMS has the translated title, short description and unit."
            : job.state === "ready" ? "Delivered. Insert it with the Smartling panel on the CMS page and save, or copy the strings below."
            : job.state === "error" ? job.message ?? "Smartling reported an error: submit it again from the Smartling panel."
            : "The step ticks itself once the CMS has the translated title, short description and unit.";
          const ready = job?.state === "ready" ? job.fields.filter((f) => f.translated).map((f) => row(`${f.label} (${langCode(target)})`, f.translated!, {})) : [];
          return [row(`${label(target)} (${langCode(target)})`, job ? jobSummary(job) : "", { step: `copy.${target}`, note }), ...ready];
        }),
      ],
    });
  }
  sections.push({
    id: "facets", title: "Facets & Refiners", where: "Facets & Refiners section of the SKU page, per country", rows: request.facets.length
      ? [...request.facets.map((f) => row(f.name, f.values.join(", "), { step: "facets" })), row("Required", "Product Type, Category, Brand", { note: "Every SKU needs at least these three. IDs differ by country: match by name." })]
      : [row("Facets and refiners", "", { step: "facets", confirm: true, note: "None in the request. Set up Product Type, Category and Brand (for a bundle, copy them from the component SKUs). Configurable options are also set here, as a manual build." })],
  });
  sections.push(mediaSection(request.sku, request.images.note, [
    row("Stamp", stamp ?? "", { step: "stamp", confirm: !stamp, note: stampOverride ? "Stamp override. Use this stamp in each requested market." : stamp ? "Exactly one stamp, in English. Remove any old one." : "The request lists no stamp. A new product uses NEW! (not \"New\"); confirm with the requester. Exactly one stamp, in English." }),
  ], cultures));
  return {
    typeLabel: "Full SKU",
    rules: [
      "Use the full requested name, including trademark symbols, for Product Name, Product Option Name, and both family names.",
      "Pack Savings is the market's own amount, in local currency. Never fill Pack Savings Percent.",
      "Hidden stays off. Exactly one stamp (NEW! for a new product).",
      "Categories and default category are set on the Product Family, not the SKU page.",
    ],
    sections,
  };
}

function hiddenPacket(request: IncrementalRequest, coupon: boolean): BuildPacket {
  const cultures = offeredCultures(request);
  const english = request.titles.enUS ?? request.sourceTitle ?? request.titles.enCA ?? Object.values(request.titles)[0] ?? "";
  const quantity = request.quantity ?? 1;
  const title = request.titles.enUS ?? request.titles.esMX ?? Object.values(request.titles)[0] ?? "";
  const prefix = coupon ? "cp" : "cop";
  const sections: PacketSection[] = [
    infoSection([
      row("Software System", softwareSystem(cultures)),
      row("Countries", [...new Set(cultures.map((c) => COUNTRY[c]))].join(", ")),
      row("Go-live", request.coupon?.startDate ?? "Not supplied"),
      row("SKU type", coupon ? "Coupon (hidden)" : "Incremental (hidden)"),
    ]),
    {
      id: "family", title: "Product Family", where: "Product Families page", rows: [
        row("Family Name", `${prefix}-${request.sku}-${title}`, { note: `Internal name for a ${coupon ? "coupon" : "checkout promo"}: ${prefix}-<SKU>-<name>. Keep requested trademark symbols in both family names.` }),
        row("SKUs in Family", request.sku),
        row("Family Images (hero)", heroFileName(request.sku), { step: "familyImage", note: "Hidden SKUs still have a hero image on the family (from Design)." }),
        row("Family Categories", "", { note: "None observed on a coupon family (4365). Leave as is." }),
      ],
    },
    {
      id: "country", title: "SKU page · country-wide", where: "Country-Wide Product Information, one save per country", rows: [
        row("Hidden", "ON", { step: "hidden", note: "Hidden SKUs have no detail page." }),
        row("Is Coupon and the other flags", "Off", { note: "Is Coupon is not used, even for coupons." }),
        row("Off-sale message and dates", "", { note: "Not used for Incrementals and Coupons. Leave blank." }),
        row("Recommended Products and Accessories", "", { note: "None." }),
      ],
    },
  ];
  for (const culture of cultures) {
    const [one, many] = UNIT_WORDS[culture.slice(0, 2)] ?? UNIT_WORDS.en;
    const market = marketOfCulture(culture);
    const amount = coupon ? (request.savings[market as "US" | "CA" | "MX"] ?? null) : null;
    sections.push({
      id: `lang-${culture}`, title: `SKU page · ${label(culture)} (${langCode(culture)})`,
      where: `Localized Product Information → ${COUNTRY[culture]} → language ${langCode(culture)}`,
      rows: languageRows(culture, {
        name: request.titles[culture] ?? "", short: "", unit: { title: quantity > 1 ? many : one, value: String(quantity) },
        analytics: english, savings: amount === null ? null : { amount, step: true }, coupon: coupon ? request.coupon?.code : undefined,
        shortNote: "Not in the request (never shown to customers). The CMS requires one to save: use the product's own description.",
      }),
    });
  }
  sections.push(mediaSection(request.sku, "", [
    row("Stamp", coupon ? "COUPON" : "SPECIAL OFFER", { step: "stamp", note: "One stamp, in English. Hidden SKUs carry a stamp too." }),
  ], cultures));
  sections.push({ id: "facets", title: "Facets & Refiners", where: "SKU page", rows: [row("Facets and refiners", "", { note: "None for Incrementals and Coupons." })] });
  return {
    typeLabel: coupon ? "Coupon" : "Incremental",
    rules: [
      "Hidden ON. Is Coupon stays off.",
      "The title in each language is both Product Name and Product Option Name; it usually states the saving.",
      coupon ? "Pack Savings is the market's amount. The coupon code goes in Tips & Tricks, the same in every language." : "No Pack Savings: the amount is in the title.",
      `Family named ${prefix}-<SKU>-<name>. One stamp: ${coupon ? "COUPON" : "SPECIAL OFFER"}. No facets.`,
    ],
    sections,
  };
}

function vipPacket(request: SkuRequest): BuildPacket {
  const cultures = [...new Set(request.variants.flatMap((v) => v.cultures))];
  const english = request.variants.find((v) => v.cultures.includes("enGB") || v.cultures.includes("enIE")) ?? request.variants[0];
  const sections: PacketSection[] = [
    infoSection([row("Software System", "Europe"), row("Countries", [...new Set(cultures.map((c) => COUNTRY[c]))].join(", ")), row("Go-live", request.launchDate ?? "Not supplied"), row("SKU type", "EU VIP SKU (hidden)")]),
    {
      id: "family", title: "Product Family", where: "Product Families page", rows: [
        row("Family Name", english?.productName ?? "", { note: "Keep the full product name, including its trademark symbols, in both family names." }),
        row("SKUs in Family", request.sku),
        row("Family Categories", "VIP", { confirm: true, note: "Only the VIP category, also as the Default Category and URL. Confirm the category's name and ID." }),
        row("Family Images (hero)", heroFileName(request.sku, "engb"), { step: "productImage", note: request.images.note ? `The request's image note: "${request.images.note}"` : undefined }),
      ],
    },
    { id: "country", title: "SKU page · country-wide", where: "Country-Wide Product Information, one save per country", rows: [row("Hidden", "ON", { step: "hidden", note: "No detail page." }), row("Other flags", "Off")] },
  ];
  for (const variant of request.variants) {
    for (const culture of variant.cultures) {
      const savings = request.savings.find((s) => s.market === marketOfCulture(culture));
      sections.push({
        id: `lang-${culture}`, title: `SKU page · ${label(culture)} (${langCode(culture)})`,
        where: `Localized Product Information → ${COUNTRY[culture]} → language ${langCode(culture)}`,
        rows: languageRows(culture, {
          name: variant.productName, short: variant.shortDescription || variant.productName, unit: variant.unit,
          analytics: english?.productName ?? variant.productName, savings: savings ? { amount: savings.amount, step: true } : null,
          shortNote: variant.shortDescription ? undefined : "No short description in the request: the product title is used.",
        }),
      });
    }
  }
  sections.push(mediaSection(request.sku, request.images.note, [row("Stamp", "VIP", { step: "stamp", confirm: true, note: "One stamp. Confirm the exact name in the Europe stamp list." })], cultures));
  return { typeLabel: "EU VIP SKU", rules: ["Hidden ON, no detail page.", "Short description from the request, or the product title.", "Mini title is not used. Pack Savings per market.", "Family only in the VIP category."], sections };
}

/** The packet for one accepted import, or null for a request it cannot describe. */
export function buildPacket(entityType: string, parsed: SkuRequest | IncrementalRequest, { translation = true, translations = [], stampOverride = "" }: { translation?: boolean; translations?: TranslationJob[]; stampOverride?: string } = {}): BuildPacket | null {
  if (entityType === EU_VIP_ENTITY) return vipPacket(parsed as SkuRequest);
  if (COUPON_ENTITIES.includes(entityType)) return (parsed as IncrementalRequest).cancelled ? null : hiddenPacket(parsed as IncrementalRequest, true);
  if (INCREMENTAL_ENTITIES.includes(entityType)) return (parsed as IncrementalRequest).cancelled ? null : hiddenPacket(parsed as IncrementalRequest, false);
  return skuPacket(parsed as SkuRequest, translation, translations, stampOverride);
}

/** The copy the request gives, per culture, for the SKU sheet's copy cells. */
export function copyBlocks(request: SkuRequest): Record<string, { name: string; short: string; long: string; unit: string }> {
  const out: Record<string, { name: string; short: string; long: string; unit: string }> = {};
  for (const v of request.variants) {
    for (const culture of v.cultures) out[culture] = { name: v.productName, short: v.shortDescription, long: richTextToPlainText(v.longDescriptionHtml), unit: [v.unit?.value, v.unit?.title].filter(Boolean).join(" ") };
  }
  return out;
}
