import type { TrackedSku } from "./data.server";
import type { OpenStockSKUFormData } from "@/components/openStock/OpenStockTypes";
import { buildQaContext } from "@/lib/qa/context";
import { globalProductSetup } from "@/lib/qa/checks/skuSetup";
import { getSkuSetup } from "@/lib/qa/skuSetup.server";
import type { SkuPrecheck } from "./precheck";

// Include request dates: changing go-live invalidates a saved API result too.
export function precheckFingerprint(item: TrackedSku) {
  return JSON.stringify([item.sku, item.updatedAt.toISOString(), item.workRequestItem!.workRequest.dueDate?.toISOString() ?? null,
    item.content.map((c) => [c.culture, c.onSaleDate?.toISOString() ?? null, c.offSaleDate?.toISOString() ?? null]).sort()]);
}

/** The market the product API is asked about: a Spanish US or French Canadian row is the same offer as its English market. */
export const apiCulture = (culture: string) => ({ esUS: "enUS", frCA: "enCA" }[culture] ?? culture);

/** What the check needs to know about a SKU, wherever it came from: the SKU, its go-live date, and the sale dates per culture. */
export interface PrecheckInput {
  sku: string;
  goLive: Date | string | null;
  dates: { culture: string; onSale: string | null; offSale: string | null }[];
}

/**
 * Ask the product system whether a SKU is set up for the dates the request gives: web availability, pricing and points that cover
 * the launch window, in each market the API knows. Anything it cannot check (an error, a market it does not cover, no dates) is
 * INCOMPLETE and never a pass.
 */
export async function runPrecheck(input: PrecheckInput, actorEmail: string, fingerprint: string, lookup = getSkuSetup): Promise<SkuPrecheck> {
  const cultures = [...new Set(input.dates.map((d) => apiCulture(d.culture)))];
  const setup = cultures.length ? await lookup(input.sku, cultures, input.goLive) : { sku: input.sku, goLiveDate: null, countries: [] };
  const data = { skuNumber: input.sku } as OpenStockSKUFormData;
  for (const culture of cultures) {
    const dates = input.dates.find((d) => d.culture === culture) ?? input.dates.find((d) => apiCulture(d.culture) === culture)!;
    Object.assign(data, { [`onSaleDate${culture}`]: dates.onSale ?? "", [`offSaleDate${culture}`]: dates.offSale ?? "" });
  }
  const findings = await globalProductSetup.run(buildQaContext(data, {
    cultures: [], recommendedProducts: [], accessories: [], existingSkus: new Set(), ongoingByCulture: {},
    separateCAShortDescription: false, separateCAImages: false,
    checkSkuSetup: async () => setup, checkSpelling: async () => ({ results: {} }),
  }));
  const unsupported = cultures.filter((culture) => !setup.countries.some((c) => c.culture === culture));
  if (!cultures.length || unsupported.length) findings.push({ checkId: "contentAdmin.precheckScope", severity: "info", message: cultures.length ? `API validation is not available for: ${unsupported.join(", ")}.` : "No SKU markets were supplied." });
  const incomplete = !cultures.length || unsupported.length > 0 || findings.some((f) => f.outcome !== "pass" && f.severity === "info");
  const conflict = findings.some((f) => f.outcome !== "pass" && f.severity !== "info");
  // Kept so the dashboard can say when each market's Web channel opens (advice only; the Live SKU step stays a manual check).
  const web = Object.fromEntries(setup.countries.filter((c) => c.found).map((c) => [c.label, c.webChannelAvailability
    .filter((row) => (row.salesChannel ?? "").toLowerCase().includes("web"))
    .map((row) => ({ startDate: row.startDate, endDate: row.endDate, available: row.available }))]));
  return { status: conflict ? "CONFLICT" : incomplete ? "INCOMPLETE" : "PASSED", checkedAt: new Date().toISOString(), actorEmail, fingerprint, findings, web };
}

const day = (date: Date | null | undefined) => date?.toISOString().slice(0, 10) ?? null;

/** A request-form SKU: its dates come from the request and the SKU form. */
export async function precheckSku(item: TrackedSku, actorEmail: string, lookup = getSkuSetup): Promise<SkuPrecheck> {
  return runPrecheck(
    { sku: item.sku, goLive: item.workRequestItem!.workRequest.dueDate, dates: item.content.map((c) => ({ culture: c.culture, onSale: day(c.onSaleDate), offSale: day(c.offSaleDate) })) },
    actorEmail,
    precheckFingerprint(item),
    lookup
  );
}
