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
const market = (culture: string) => ({ esUS: "enUS", frCA: "enCA" }[culture] ?? culture);
export async function precheckSku(item: TrackedSku, actorEmail: string, lookup = getSkuSetup): Promise<SkuPrecheck> {
  const cultures = [...new Set(item.content.map((c) => market(c.culture)))];
  const setup = cultures.length ? await lookup(item.sku, cultures, item.workRequestItem!.workRequest.dueDate) : { sku: item.sku, goLiveDate: null, countries: [] };
  const data = { skuNumber: item.sku } as OpenStockSKUFormData;
  for (const culture of cultures) {
    const content = item.content.find((c) => c.culture === culture) ?? item.content.find((c) => market(c.culture) === culture)!;
    Object.assign(data, { [`onSaleDate${culture}`]: content.onSaleDate?.toISOString().slice(0, 10) ?? "", [`offSaleDate${culture}`]: content.offSaleDate?.toISOString().slice(0, 10) ?? "" });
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
  return { status: conflict ? "CONFLICT" : incomplete ? "INCOMPLETE" : "PASSED", checkedAt: new Date().toISOString(), actorEmail, fingerprint: precheckFingerprint(item), findings };
}
