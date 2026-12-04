import { test } from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { detectFormat } from "./detect";
import { parseImportFile } from "./parseFile";
import { parseEuIncrementalDocument, titleAmounts } from "./euIncrementalRequest";
import { describeIncrementalChanges } from "./incrementalRequest";
import { euIncrementalDocx, skuTableDocx, type EuDocOptions } from "./testDocx";

const parse = async (options: EuDocOptions = {}) => {
  const xml = await (await JSZip.loadAsync(await euIncrementalDocx(options))).file("word/document.xml")!.async("string");
  return parseEuIncrementalDocument(xml);
};
const issuesOf = async (options: EuDocOptions) => (await parse(options)).requests[0].issues.map((i) => [i.severity, i.field]);

test("the EU promotion form is recognised by its structure and not mistaken for a US/Canada SKU form", async () => {
  const eu = await detectFormat(await euIncrementalDocx());
  assert.equal(eu.format, "INCREMENTAL_EU_DOCX");
  assert.equal(eu.ambiguous, false);
  const sku = await detectFormat(await skuTableDocx({ markets: ["United States", "Canada"], rows: { sku: "700" } }));
  assert.equal(sku.format, "SKU_WORD_TABLE");
});

test("a product is its Hidden SKU, a title in every language, and the price and savings per market", async () => {
  const { promotion, requests } = await parse({ products: [{ sku: 5798, points: 10, image: "2 x 1235" }] });
  const { request, issues } = requests[0];
  assert.deepEqual(issues, []);
  assert.equal(request.sku, "5798");
  assert.deepEqual(request.markets, ["UK", "EU", "PL"]);
  assert.deepEqual(request.titles, {
    enGB: "Buy 1 Item 5798 and save £4.00!", enIE: "Buy 1 Item 5798 and save €5.00!", nlNL: "Koop 1 Item 5798 en bespaar € 5,00!",
    deDE: "Kaufen Sie 1 Item 5798 und sparen Sie 5,00 €!", ltLT: "Pirkite 1 Item 5798 ir sutaupykite 5,00 €!", plPL: "Kup 1 Item 5798 i zaoszczędź 20,00 zł!",
  });
  assert.deepEqual([request.savings, request.prices, request.titleSavings], [{ UK: 4, EU: 5, PL: 20 }, { UK: 12, EU: 15, PL: 60 }, { UK: 4, EU: 5, PL: 20 }]);
  assert.deepEqual([request.points, request.imageSkus, request.quantity, request.configurable], [10, ["1235"], 2, "NO"]);
  assert.equal(request.units?.nlNL, "2 producten");
  assert.deepEqual([promotion.name, promotion.startDate, promotion.endDate, promotion.type, promotion.location], ["EU December 2026", "2026-12-01", "2026-12-31", "Extravaganza/BOGO", "Web Checkout"]);
  assert.equal(JSON.stringify(request).includes("Short copy"), false, "the short description is never shown, so it is not kept");
});

test("a form lists several products, and special requests are kept", async () => {
  const { promotion, requests } = await parse({ products: [{ sku: 1 }, { sku: 2 }, { sku: 3 }], specialRequests: ["Web Content:", "Please use the mini title rather than the product title."] });
  assert.deepEqual(requests.map((r) => r.request.sku), ["1", "2", "3"]);
  assert.deepEqual(promotion.specialRequests, ["Web Content:", "Please use the mini title rather than the product title."]);
  assert.equal(requests[1].request.promotion?.name, "EU December 2026");
});

test("typos in the form's labels are tolerated, and an unreadable amount is flagged and not lost silently", async () => {
  // "PC Saving:" and "LT Liithuanian" are real typos from the forms.
  const { requests } = await parse({ products: [{ uk: { savingsLabel: "PC Saving:" } }] });
  assert.deepEqual(requests[0].issues, []);
  assert.equal(requests[0].request.savings.UK, 4);
  assert.deepEqual(requests[0].request.markets, ["UK", "EU", "PL"]);
  assert.deepEqual(await issuesOf({ products: [{ uk: { savings: "n/a" } }] }), [["warning", "savings.UK"]], "no readable savings: said so once, and the title and percentage are not checked against a made-up number");
});

test("a title that states a different amount than PC Savings is flagged", async () => {
  assert.deepEqual(await issuesOf({ products: [{ uk: { title: "Buy 1 Item and save £4.50!" } }] }), [["warning", "title.enGB"]]);
  assert.deepEqual(await issuesOf({ products: [{ pl: { title: "Kup 1 Item i zaoszczędź 25,00 zł!" } }] }), [["warning", "title.plPL"]]);
  // Rounding between the savings column and the title (3.89 vs 3.90) is fine.
  assert.deepEqual(await issuesOf({ products: [{ ie: { title: "Buy 1 Item and save €5.01!" } }] }), []);
  assert.deepEqual(await issuesOf({ products: [{ nl: { title: "Koop 1 Item en bespaar!" } }] }), [["warning", "title.nlNL"]]);
});

test("a title in the wrong currency is flagged", async () => {
  assert.deepEqual(await issuesOf({ products: [{ nl: { title: "Koop 1 Item en bespaar £5,00!" } }] }), [["warning", "title.nlNL"]], "the amount is right but the pound sign is not");
  assert.deepEqual(await issuesOf({ products: [{ uk: { title: "Buy 1 Item and save €4.00!" } }] }), [["warning", "title.enGB"]]);
});

test("the percentage, the four EU languages and the UK mobile description are checked against each other", async () => {
  assert.deepEqual(await issuesOf({ products: [{ uk: { savings: 5 } }] }), [["warning", "savings.UK"], ["warning", "title.enGB"]], "5 on a price of 12 is 29%, not 25%, and the title still says £4.00");
  const disagree = (await parse({ products: [{ de: { price: 16, savings: 5.33 } }] })).requests[0].issues;
  assert.deepEqual(disagree.map((i) => i.field), ["title.deDE", "savings.EU", "savings.EU"], "the German title still says 5,00 while its savings column says 5.33");
  assert.match(disagree[1].message, /PC Price: enIE 15.00, nlNL 15.00, deDE 16.00/);
  assert.deepEqual(await issuesOf({ products: [{ uk: { mobile: "Buy 1 Item and save £4.99!" } }] }), [["warning", "title.enGB"]]);
});

test("a missing language block, title or Hidden SKU is an error; a missing market is only noted", async () => {
  assert.deepEqual(await issuesOf({ products: [{ omit: ["de"] }] }), [["error", "title.deDE"]]);
  assert.deepEqual(await issuesOf({ products: [{ ie: { title: "" } }] }), [["error", "title.enIE"]]);
  assert.deepEqual(await issuesOf({ products: [{ noSku: true }] }), [["error", "sku"]]);
  assert.deepEqual(await issuesOf({ products: [{ omit: ["pl"] }] }), [["info", "markets"]], "an EU promotion without Poland is a decision, not a mistake");
  assert.deepEqual(await issuesOf({ products: [{ omit: ["uk"] }] }), [["error", "sku"], ["info", "markets"]], "the Hidden SKU row lives in the UK block");
});

test("a struck-through product is cancelled and is not held to the build rules", async () => {
  const [kept, cancelled] = (await parse({ products: [{ sku: 1 }, { sku: 2, struck: true, omit: ["de"] }] })).requests;
  assert.equal(kept.request.cancelled, false);
  assert.equal(cancelled.request.cancelled, true);
  assert.deepEqual(cancelled.issues.map((i) => [i.severity, i.field]), [["info", "cancelled"]]);
});

test("the image row's quantities are not SKUs", async () => {
  const [one, two, three] = (await parse({ products: [{ image: "1x 3124 + 1x 499" }, { image: "70084" }, { image: "2 x 1235" }] })).requests;
  assert.deepEqual([one.request.imageSkus, one.request.quantity], [["3124", "499"], 2]);
  assert.deepEqual([two.request.imageSkus, two.request.quantity], [["70084"], null]);
  assert.deepEqual([three.request.imageSkus, three.request.quantity], [["1235"], 2]);
});

test("promotion dates must make sense, and the start date is the go-live date", async () => {
  assert.deepEqual(await issuesOf({ start: "December 31, 2026", end: "December 1, 2026" }), [["error", "promotion.dates"]]);
  assert.deepEqual(await issuesOf({ start: "sometime soon" }), [["warning", "promotion.dates"]]);
  const parsed = await parseImportFile(await euIncrementalDocx({ start: "January 1, 2027", end: "January 31, 2027", products: [{ sku: 1 }, { sku: 2 }] }), "IT_EU_Promo_Request_Form_010127_vs1.docx", "");
  assert.ok(parsed.ok);
  if (!parsed.ok) return;
  assert.deepEqual([parsed.profile.entityType, parsed.entities.length, parsed.entities[0].launchDate, parsed.entities[0].entityKey], ["INCREMENTAL_EU", 2, "2027-01-01", "1"]);
  assert.deepEqual(parsed.entities[0].summary, { "savings.UK": 4, "savings.EU": 5, "savings.PL": 20, status: "Build" });
  assert.equal(parsed.entities[0].label, "Buy 1 Item 1 and save £4.00!");
});

test("currency amounts are read in each market's style", () => {
  assert.deepEqual(titleAmounts("Buy 1 X and save £3.75!"), [3.75]);
  assert.deepEqual(titleAmounts("Koop 1 X en bespaar € 10,62!"), [10.62]);
  assert.deepEqual(titleAmounts("Kaufen Sie 1 X und sparen Sie 10,62 €!"), [10.62]);
  assert.deepEqual(titleAmounts("Kup 1 X i zaoszczędź 17,50 zł!"), [17.5]);
  assert.deepEqual(titleAmounts("Buy 1 X and save €1,234.50!"), [1234.5]);
  assert.deepEqual(titleAmounts("Buy 1 X, get 1 for £3.15!"), [3.15]);
  assert.deepEqual(titleAmounts("Buy 2 X and get the third free"), []);
});

test("a repeated SKU or a copied UK title across the products of an upload is flagged", async () => {
  const parsed = await parseImportFile(await euIncrementalDocx({ products: [{ sku: 7 }, { sku: 7, group: "Again" }, { sku: 8, uk: { title: "Buy 1 Item 7 and save £4.00!" } }] }), "form.docx", "");
  assert.ok(parsed.ok);
  if (!parsed.ok) return;
  const analysis = parsed.profile.analyzeBatch(parsed.entities.map((entity) => ({ fileName: "form.docx", folder: "", entity })));
  assert.deepEqual([...analysis.keys()], [1, 2]);
  assert.deepEqual(analysis.get(1)!.map((i) => [i.severity, i.field]), [["error", "sku"]], "a repeat of the same SKU is one problem, not two");
  assert.deepEqual(analysis.get(2)!.map((i) => [i.severity, i.field]), [["warning", "title.enGB"]]);
});

test("changes between versions include prices, points and the promotion's dates", async () => {
  const [{ request: a }] = (await parse({ products: [{ sku: 1 }] })).requests;
  const [{ request: b }] = (await parse({ products: [{ sku: 1, points: 9, ie: { price: 16 } }], end: "January 5, 2027" })).requests;
  assert.deepEqual(describeIncrementalChanges(a, b).sort(), ["points", "price.EU", "promotion.dates"]);
  assert.deepEqual(describeIncrementalChanges(a, a), []);
});
