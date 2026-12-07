import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { clearSmartlingCache, getTranslationJobs } from "./smartling.server";

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; clearSmartlingCache(); });

const record = (over: Record<string, unknown> = {}) => ({
  id: "tr_a", createdAt: "2026-12-07T18:15:16.536Z", status: "submitted_to_smartling", sku: "60291", sourceLocale: "en-US", targetLocale: "es-US",
  jobName: "20261207-SKU60291-skutranslations-JT", jobDueDate: "2026-12-11T00:00:00Z", fields: [], smartling: { translationJobUid: "ubmxrv9ngkmo" }, ...over,
});
function connector(respond: () => Response) {
  const urls: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => { urls.push(String(input)); return respond(); }) as typeof fetch;
  return urls;
}

test("a SKU's jobs are read from the connector's request list for that SKU, and kept for a couple of minutes", async () => {
  const urls = connector(() => new Response(JSON.stringify({ requests: [record(), record({ id: "tr_b", sku: "1" })] }), { status: 200 }));
  const jobs = await getTranslationJobs("60291");
  assert.deepEqual(urls, ["https://usifhqtsagrqt01.melaleuca.net/cms-smartling/api/translation-requests?sku=60291"]);
  assert.deepEqual(jobs.map((j) => [j.locale, j.jobUid, j.state]), [["es-US", "ubmxrv9ngkmo", "in_progress"]]);
  await getTranslationJobs("60291");
  assert.equal(urls.length, 1, "a second look inside the cache window makes no call");
  await getTranslationJobs("60291", { fresh: true });
  assert.equal(urls.length, 2, "asking for a fresh read goes back to the connector");
});

test("a connector that cannot be reached, or answers with an error, is an error to the caller and is tried again next time", async () => {
  connector(() => new Response("nope", { status: 503 }));
  await assert.rejects(getTranslationJobs("60291"), /returned 503/);
  globalThis.fetch = (async () => { throw new Error("connect ETIMEDOUT"); }) as typeof fetch;
  await assert.rejects(getTranslationJobs("60291"), /could not be reached: connect ETIMEDOUT/);
  const urls = connector(() => new Response(JSON.stringify({ requests: [] }), { status: 200 }));
  assert.deepEqual(await getTranslationJobs("60291"), []);
  assert.equal(urls.length, 1, "the failures were not cached");
});
