import { Agent } from "undici";
import { translationJobsFrom, type TranslationJob } from "@/lib/contentAdmin/translation";
import { createTtlCache } from "./ttlCache.server";

/**
 * Reads the translation jobs for a SKU from the CMS Smartling Connector's backend (the service behind the Smartling panel in the CMS):
 * GET /api/translation-requests?sku=<sku>. It is a read of the connector's own record of what was submitted and what came back; nothing is
 * sent to Smartling from here. Set SMARTLING_CONNECTOR_URL to point at another deployment (or to an empty value to turn the lookup off), and
 * SMARTLING_CONNECTOR_TOKEN if the backend is configured to require a bearer token.
 */
const BASE = (process.env.SMARTLING_CONNECTOR_URL ?? "https://usifhqtsagrqt01.melaleuca.net/cms-smartling").replace(/\/$/, "");
const TOKEN = process.env.SMARTLING_CONNECTOR_TOKEN ?? "";
const INSECURE = process.env.PRODUCT_API_ALLOW_INSECURE_TLS === "true" || process.env.NODE_TLS_REJECT_UNAUTHORIZED === "0";
const dispatcher = INSECURE ? new Agent({ connect: { rejectUnauthorized: false } }) : undefined;
/** A job's progress changes slowly, so a read is kept for a couple of minutes; a person asking for a check reads fresh. */
const cache = createTtlCache(2 * 60_000);
export const clearSmartlingCache = () => cache.clear();

export function getTranslationJobs(sku: string, { fresh = false }: { fresh?: boolean } = {}): Promise<TranslationJob[]> {
  if (!BASE) return Promise.resolve([]);
  return cache.get(`jobs|${sku}`, fresh, async () => {
    let response: Response;
    try {
      response = await fetch(`${BASE}/api/translation-requests?sku=${encodeURIComponent(sku)}`, {
        headers: { accept: "application/json", ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}) },
        cache: "no-store", signal: AbortSignal.timeout(30_000), dispatcher,
      } as RequestInit & { dispatcher?: Agent });
    } catch (error) {
      throw new Error(`The Smartling connector could not be reached: ${error instanceof Error ? error.message : "unknown error"}.`);
    }
    if (!response.ok) throw new Error(`The Smartling connector returned ${response.status}.`);
    const body = (await response.json()) as { requests?: unknown[] };
    return translationJobsFrom(Array.isArray(body.requests) ? body.requests : [], sku);
  });
}
