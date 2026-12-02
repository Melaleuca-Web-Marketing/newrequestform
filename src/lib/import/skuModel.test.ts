import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeSkuBatch, describeSkuChanges, diffSkuRequests, marketOfCulture, validateSkuRequest, type SkuRequest, type SkuVariant } from "./skuModel";

/** A small US/Canada-style request, built by hand to show the model and its rules are not EU-specific. */
function variant(overrides: Partial<SkuVariant> = {}): SkuVariant {
  return {
    id: "enUS",
    label: "US English",
    cultures: ["enUS", "enCA"],
    productName: "Coco & Lala Soft Chews",
    shortDescription: "Daily support for dogs.",
    longDescriptionHtml: "<p>Long copy</p>",
    unit: { title: "Soft Chew", value: "30" },
    ...overrides,
  };
}
function request(overrides: Partial<SkuRequest> = {}): SkuRequest {
  return {
    schemaVersion: 1,
    format: "SKU_WORD_PARAGRAPHS",
    sku: "60292",
    title: "Soft Chews",
    launchDate: "2027-01-02",
    markets: ["US", "CA"],
    savings: [
      { market: "US", currency: "USD", amount: 3 },
      { market: "CA", currency: "CAD", amount: 3.69 },
    ],
    variants: [variant()],
    categories: [],
    categoriesRaw: "",
    facets: [],
    recommended: Array.from({ length: 12 }, (_, i) => String(1000 + i)),
    accessories: [],
    stamps: [],
    assetUpdates: [],
    images: { note: "" },
    offSale: { kind: "Sold Out", messages: {} },
    comments: [],
    highlights: {},
    ...overrides,
  };
}
const fields = (issues: { field: string }[]) => issues.map((i) => i.field);

test("a complete US/CA request passes the shared rules", () => {
  assert.deepEqual(validateSkuRequest(request()), []);
});

test("flags the mistakes the team sees, for any format: missing SKU, self-recommendation, no recommended products", () => {
  assert.deepEqual(fields(validateSkuRequest(request({ sku: "" }))), ["sku"]);
  assert.equal(validateSkuRequest(request({ sku: "Unknown" }))[0].severity, "error");
  const selfRef = validateSkuRequest(request({ recommended: [...request().recommended.slice(1), "60292"] }));
  assert.deepEqual(selfRef.map((i) => [i.severity, i.message]), [["error", "SKU recommends itself."]]);
  const none = validateSkuRequest(request({ recommended: [] }));
  assert.match(none[0].message, /Only 0 recommended/);
});

test("a market with copy but no savings is an error once any market has savings", () => {
  const issues = validateSkuRequest(request({ savings: [{ market: "US", currency: "USD", amount: 3 }] }));
  assert.deepEqual(issues.map((i) => [i.severity, i.field]), [["error", "savings.CA"]]);
  assert.deepEqual(validateSkuRequest(request({ savings: [] })).map((i) => i.field), ["savings"], "no savings at all is reported once, not per market");
});

test("prose savings that could not be read as an amount are surfaced for review", () => {
  const issues = validateSkuRequest(request({ savings: [{ market: "US", currency: "USD", amount: null, text: "Save Up To $2.50" }, { market: "CA", currency: "CAD", amount: 3.69 }] }));
  assert.match(issues[0].message, /Save Up To \$2.50/);
});

test("a second savings figure must exist for every market and be above the amount it explains", () => {
  const issues = validateSkuRequest(request({ savings: [{ market: "US", currency: "USD", amount: 5, reference: 4 }, { market: "CA", currency: "CAD", amount: 3.69 }] }));
  assert.deepEqual(issues.map((i) => [i.severity, i.field]), [["warning", "savings.US"], ["error", "savings.CA"]]);
});

test("copy checks run per variant: missing copy is an error, long copy and long mini titles are soft flags", () => {
  const issues = validateSkuRequest(request({ variants: [variant({ productName: "", shortDescription: "x".repeat(200), longDescriptionHtml: "", miniTitle: "y".repeat(40) })] }));
  assert.deepEqual(issues.map((i) => [i.severity, i.field]).sort(), [["error", "longDescription.enUS"], ["error", "productName.enUS"], ["info", "miniTitle.enUS"], ["info", "shortDescription.enUS"]]);
});

test("copy left identical across languages is flagged, but US and Canada English sharing copy is fine", () => {
  const dutch = variant({ id: "nlNL", label: "Dutch", cultures: ["nlNL"] });
  const issues = validateSkuRequest(request({ markets: ["US", "CA", "EU"], savings: [...request().savings, { market: "EU", currency: "EUR", amount: 2 }], variants: [variant(), dutch] }));
  assert.deepEqual(fields(issues).sort(), ["longDescription.nlNL", "shortDescription.nlNL"]);
  assert.deepEqual(validateSkuRequest(request({ variants: [variant(), variant({ id: "enCA", label: "Canada English", cultures: ["enCA"] })] })), []);
});

test("stamps are checked against the team's list plus any the format supplies", () => {
  assert.deepEqual(validateSkuRequest(request({ stamps: ["Black Week", "New", "Limited Shelf Life", "Limited Time Offer"] })), []);
  assert.deepEqual(fields(validateSkuRequest(request({ stamps: ["Mystery"] }))), ["stamps"]);
  assert.deepEqual(validateSkuRequest(request({ stamps: ["Mystery"] }), { knownStamps: ["mystery"] }), []);
});

test("cultures map to their pricing market", () => {
  assert.deepEqual((["enUS", "enCA", "esMX", "enGB", "nlNL", "plPL"] as const).map(marketOfCulture), ["US", "CA", "MX", "UK", "EU", "PL"]);
});

test("a re-filed SKU lists what changed, comparing only markets and languages both requests have", () => {
  const a = request();
  const b = request({
    launchDate: "2027-02-01",
    markets: ["US", "CA", "MX"],
    savings: [...request().savings, { market: "MX", currency: "MXN", amount: 50 }],
    variants: [variant(), variant({ id: "esMX", label: "Spanish", cultures: ["esMX"], productName: "Suave" })],
  });
  assert.deepEqual(describeSkuChanges(a, b), ["added market MX", "launchDate"]);
  assert.equal(diffSkuRequests(a, b).covered, true);
  assert.deepEqual(describeSkuChanges(a, request({ recommended: ["1"] })), ["recommended"]);
});

test("batch analysis flags the same SKU in two files, stale launch dates, and a copied product name", () => {
  const entries = [
    { fileName: "v2.docx", folder: "", request: request({ launchDate: "2025-04-01" }) },
    { fileName: "v3.docx", folder: "", request: request({ markets: ["US", "CA", "MX"], savings: [...request().savings, { market: "MX", currency: "MXN", amount: 50 }] }) },
    { fileName: "other.docx", folder: "", request: request({ sku: "60293" }) },
    { fileName: "late.docx", folder: "", request: request({ sku: "70000", variants: [variant({ productName: "Something else" })] }) },
  ];
  const result = analyzeSkuBatch(entries);
  assert.match(result.get(0)!.map((i) => i.message).join("\n"), /SKU 60292 is also requested/);
  assert.match(result.get(0)!.map((i) => i.message).join("\n"), /supersede/);
  assert.match(result.get(0)!.map((i) => i.message).join("\n"), /2025-04-01 differs/);
  assert.match(result.get(2)!.map((i) => i.message).join("\n"), /Same product name as SKU/);
  assert.equal(result.get(3), undefined, "a distinct request has nothing to flag");
});
