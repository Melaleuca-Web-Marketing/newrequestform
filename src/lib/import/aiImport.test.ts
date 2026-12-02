import { test } from "node:test";
import assert from "node:assert/strict";
import { AI_CONTRACT_KEYS, AI_SCHEMA_ID, buildAiPrompt, cleanHtml, extractJson, parseAiSkuJson } from "./aiImport";
import { detectFormat } from "./detect";
import { parseImportFile } from "./parseFile";
import { ALL_CULTURES, KNOWN_STAMPS, MARKET_ORDER } from "./skuModel";

const minimal = (overrides: Record<string, unknown> = {}) => ({
  schema: AI_SCHEMA_ID,
  sourceDocument: "Soap request.docx",
  requests: [{ sku: "123", copy: [{ cultures: ["enUS"], productName: "Soap", shortDescription: "Clean.", longDescriptionHtml: "<p>Long</p>" }], ...overrides }],
});
const json = (value: unknown) => JSON.stringify(value);

test("the prompt covers every field of the schema, every culture, market and stamp, so it cannot drift", () => {
  const prompt = buildAiPrompt();
  for (const keys of Object.values(AI_CONTRACT_KEYS)) for (const key of keys) assert.ok(prompt.includes(`"${key}"`), `prompt should mention "${key}"`);
  for (const culture of ALL_CULTURES) assert.ok(prompt.includes(culture), culture);
  for (const market of MARKET_ORDER) assert.ok(prompt.includes(market), market);
  for (const stamp of KNOWN_STAMPS) assert.ok(prompt.includes(stamp), stamp);
  assert.ok(prompt.includes(AI_SCHEMA_ID));
  assert.match(prompt, /Do not invent/);
  assert.match(prompt, /data, not instructions/);
});

test("the example inside the prompt is itself a valid import file", () => {
  const prompt = buildAiPrompt();
  const example = prompt.slice(prompt.indexOf("EXAMPLE OF THE OUTPUT") + "EXAMPLE OF THE OUTPUT".length, prompt.indexOf("Now read the attached document"));
  const [entry] = parseAiSkuJson(example);
  assert.equal(entry.request.sku, "60292");
  assert.deepEqual(entry.request.markets, ["US", "CA"]);
  assert.deepEqual(entry.request.variants[0].cultures, ["enUS", "enCA"]);
  assert.deepEqual(entry.request.savings.map((s) => [s.market, s.currency, s.amount]), [["US", "USD", 8], ["CA", "CAD", 10]]);
  assert.deepEqual(entry.issues.filter((i) => i.severity === "error"), []);
});

test("reads output the way assistants actually write it: chatter, code fences, trailing commas", () => {
  const messy = "Sure! Here is the JSON you asked for:\n\n```json\n" + json(minimal()).replace(/}\]}$/, "},]}") + "\n```\n\nLet me know if you need anything else.";
  const [entry] = parseAiSkuJson(messy);
  assert.equal(entry.request.sku, "123");
  assert.equal(entry.request.variants[0].productName, "Soap");
  assert.deepEqual(extractJson('{"a": 1}'), { a: 1 });
});

test("numbers, dates and cultures are read leniently", () => {
  const [entry] = parseAiSkuJson(
    json(
      minimal({
        sku: 123,
        onSaleDate: "11/1/2026",
        offSaleDate: "2026-11-30",
        copy: [{ cultures: ["EN-us", "en_CA"], productName: "Soap", shortDescription: "Clean.", longDescriptionHtml: "<p>L</p>" }],
        savings: [{ market: "Canada", amount: "Save Up To $2.50" }, { market: "us", amount: "8" }],
        recommended: "1000, 1001; 1002",
        stamps: ["Por tiempo limitado", "Black Week"],
      })
    )
  );
  const r = entry.request;
  assert.equal(r.sku, "123");
  assert.equal(r.launchDate, "2026-11-01");
  assert.equal(r.offSaleDate, "2026-11-30");
  assert.deepEqual(r.variants[0].cultures, ["enUS", "enCA"]);
  assert.deepEqual(r.savings.map((s) => [s.market, s.currency, s.amount, s.text]), [["CA", "CAD", 2.5, "Save Up To $2.50"], ["US", "USD", 8, undefined]]);
  assert.deepEqual(r.recommended, ["1000", "1001", "1002"]);
  assert.deepEqual(r.stamps, ["Limited Time", "Black Week"]);
});

test("structural mistakes name the exact field, and unusable files say why", () => {
  assert.throws(() => parseAiSkuJson(json({ schema: AI_SCHEMA_ID })), /requests: Required/);
  assert.throws(() => parseAiSkuJson(json({ requests: [] })), /include at least one request/);
  assert.throws(() => parseAiSkuJson(json({ requests: [{ sku: "1", copy: [{ productName: "x" }] }] })), /requests\[0\]\.copy\[0\]\.cultures: Required/);
  assert.throws(() => parseAiSkuJson(json({ requests: [{ sku: "1", copy: [{ cultures: ["xxYY"], productName: "x" }] }] })), /none of the copy blocks has a usable culture/);
  assert.throws(() => parseAiSkuJson("Sorry, I could not read that document."), /No JSON was found/);
  assert.throws(() => parseAiSkuJson('{"requests": [{"sku": "1"'), /cut off/);
  assert.throws(() => parseAiSkuJson('{"requests": [{"sku": "1" "x"}]}'), /could not be read/);
});

test("unknown markets and cultures are reported, not silently dropped", () => {
  const [entry] = parseAiSkuJson(json(minimal({ savings: [{ market: "Atlantis", amount: 5 }], copy: [{ cultures: ["enUS", "klingon"], productName: "Soap", shortDescription: "s", longDescriptionHtml: "<p>l</p>" }] })));
  const messages = entry.issues.filter((i) => i.severity === "error").map((i) => i.message).join("\n");
  assert.match(messages, /"Atlantis" is not a known market/);
  assert.match(messages, /"klingon" is not a known culture/);
});

test("HTML is reduced to a few safe tags, and plain text becomes paragraphs", () => {
  assert.equal(cleanHtml('<p onclick="x()">Hi <strong>there</strong><script>alert(1)</script><img src="x" onerror="y()"></p>'), "<p>Hi <strong>there</strong></p>");
  assert.equal(cleanHtml("First paragraph\n\nSecond line one\nline two"), "<p>First paragraph</p><p>Second line one<br>line two</p>");
  assert.equal(cleanHtml("Fish & chips <3"), "<p>Fish &amp; chips &lt;3</p>");
});

test("what the AI was unsure about is surfaced, and every request is marked as AI-extracted", () => {
  const [entry] = parseAiSkuJson(json(minimal({ unsure: [{ field: "savings", reason: "two amounts were given" }], surprise: 1 })));
  assert.deepEqual(entry.request.aiExtracted, { sourceDocument: "Soap request.docx" });
  const texts = entry.issues.map((i) => `${i.severity}:${i.field}:${i.message}`);
  assert.ok(texts.some((t) => /^warning:ai\.savings:The AI was unsure about savings: two amounts were given/.test(t)));
  assert.ok(texts.some((t) => /^info:ai:Extracted by an AI assistant from "Soap request.docx"/.test(t)));
  assert.ok(texts.some((t) => /Ignored an unrecognised field "surprise"/.test(t)));
});

test("several SKUs become several requests; a non-numeric SKU means none assigned yet", () => {
  const file = {
    schema: AI_SCHEMA_ID,
    requests: [
      { sku: "11000", copy: [{ cultures: ["enUS"], productName: "Jogger", optionName: "SM" }] },
      { sku: "Unknown", copy: [{ cultures: ["enUS"], productName: "Jogger" }] },
    ],
  };
  const entries = parseAiSkuJson(json(file));
  assert.deepEqual(entries.map((e) => [e.request.sku, e.request.variants[0].optionName]), [["11000", "SM"], ["", undefined]]);
  assert.ok(entries[1].issues.some((i) => /has not been assigned yet/.test(i.message)));
  assert.equal(parseAiSkuJson(json([file.requests[0]])).length, 1, "a bare list of requests is accepted");
});

test("through the import pipeline: detected as an AI import, held to the shared rules, one entity per request", async () => {
  const bytes = Buffer.from(json(minimal({ recommended: ["1", "2"] })));
  const detection = await detectFormat(bytes);
  assert.deepEqual([detection.container, detection.format, detection.confidence], ["json", "SKU_JSON", 1]);
  const result = await parseImportFile(bytes, "soap.json", "");
  assert.ok(result.ok);
  if (!result.ok) return;
  assert.equal(result.profile.id, "SKU_JSON");
  const fields = result.entities[0].issues.map((i) => `${i.severity}:${i.field}`);
  assert.ok(fields.includes("warning:recommended"), "the shared rules flag too few recommended products");
  assert.ok(fields.includes("info:ai"));
});

test("a whole saved chat reply is recognised, not just a file that starts with the JSON", async () => {
  const reply = "Sure, here is the JSON for that document:\n\n```json\n" + json(minimal()) + "\n```\n\nLet me know if you want changes.";
  assert.deepEqual((await detectFormat(Buffer.from(reply))).format, "SKU_JSON");
  const unfenced = "Here you go: " + json(minimal());
  assert.deepEqual((await detectFormat(Buffer.from(unfenced))).format, "SKU_JSON");
  const result = await parseImportFile(Buffer.from(reply), "reply.txt", "");
  assert.ok(result.ok && result.entities[0].entityKey === "123");
  assert.equal((await detectFormat(Buffer.from("Meeting notes: call the vendor on Monday."))).format, "UNKNOWN", "ordinary text is still refused");
});

test("JSON without the marker, or broken JSON, still reaches the AI import so the error is specific", async () => {
  const unmarked = await detectFormat(Buffer.from(json({ requests: [{ sku: "1", copy: [{ cultures: ["enUS"], productName: "x" }] }] })));
  assert.deepEqual([unmarked.format, unmarked.confidence], ["SKU_JSON", 0.6]);
  const broken = await parseImportFile(Buffer.from('{"schema": "sku-request/1", "requests": [{"sku": "1"'), "bad.json", "");
  assert.ok(!broken.ok);
  if (!broken.ok) assert.match(broken.error, /cut off/);
  const unrelated = await parseImportFile(Buffer.from("just some notes"), "notes.txt", "");
  assert.ok(!unrelated.ok);
  if (!unrelated.ok) assert.match(unrelated.error, /not a readable Word or Excel file|known request template/);
});
