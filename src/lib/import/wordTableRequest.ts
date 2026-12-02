import { paragraphsToHtml, tablesOf, type DocxCell, type DocxTable } from "./docx";
import { answerOf, canonicalStamp, parseFormDate, parseSavingsText, splitList, splitUnit } from "./fieldParsers";
import { MARKET_INFO, MARKET_ORDER, marketFromHeading, type Culture, type MarketCode, type MarketSavings, type ParseIssue, type SkuRequest, type SkuVariant } from "./skuModel";

/**
 * Parser for the table-style Word "SKU Request Form": one table, labels down the first column, one column per market
 * (United States, Canada, Mexico). Rows are found by label, not position, and form prompts ("Click or tap here to enter
 * text.", "Choose an item.") are treated as blank.
 */

export const WORD_TABLE_FORMAT_ID = "SKU_WORD_TABLE";

const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();
const labelOf = (cell: DocxCell | undefined) => oneLine(cell?.paragraphs.find((p) => p.text.trim())?.text ?? "");

type Column = { index: number; market: MarketCode };

const CULTURE: Partial<Record<MarketCode, Culture>> = { US: "enUS", CA: "enCA", MX: "esMX" };
const VARIANT_LABEL: Partial<Record<MarketCode, string>> = { US: "English (US)", CA: "English (Canada)", MX: "Spanish (Mexico)" };

function findTable(documentXml: string): DocxTable | undefined {
  return tablesOf(documentXml).find((table) => (table[0] ?? []).slice(1).some((cell) => marketFromHeading(oneLine(cell.text))));
}

export function parseWordTableRequest(documentXml: string): { request: SkuRequest; issues: ParseIssue[] } {
  const issues: ParseIssue[] = [];
  const add = (severity: ParseIssue["severity"], field: string, message: string) => issues.push({ severity, field, message });

  const table = findTable(documentXml);
  if (!table) throw new Error("This does not look like a SKU Request Form table (no market columns such as United States, Canada, Mexico).");
  const columns: Column[] = (table[0] ?? []).flatMap((cell, index) => {
    const market = index > 0 ? marketFromHeading(oneLine(cell.text)) : null;
    return market ? [{ index, market }] : [];
  });
  const rowFor = (label: RegExp) => table.find((row) => label.test(labelOf(row[0])));
  const cellOf = (row: DocxCell[] | undefined, column: Column) => row?.[column.index];
  /** One line of text from a cell, with prompts and "N/A" removed. */
  const line = (label: RegExp, column: Column) => answerOf(oneLine(cellOf(rowFor(label), column)?.text ?? ""));
  /** Several lines of text from a cell (for notes and file paths), with prompts and "N/A" removed. */
  const block = (label: RegExp, column: Column) => answerOf(cellOf(rowFor(label), column)?.text ?? "");

  for (const [label, name] of [[/^SKU Number/i, "SKU Number"], [/^Product Name/i, "Product Name"], [/^Short Description/i, "Short Description"], [/^Long Description/i, "Long Description"]] as const) {
    if (!rowFor(label)) add("warning", "template", `The "${name}" row was not found; this form may use a newer version of the template.`);
  }

  // Per-market answers.
  const perMarket = columns.map((column) => {
    const sku = line(/^SKU Number/i, column);
    const on = parseFormDate(line(/^On Sale Date/i, column));
    const off = parseFormDate(line(/^Off Sale Date/i, column));
    const unit = splitUnit(line(/^Unit of Measure\s*[–-]\s*Title/i, column), line(/^Unit of Measure\s*[–-]\s*Value/i, column));
    const longCell = cellOf(rowFor(/^Long Description/i), column);
    const recommendedTokens = splitList(line(/^Recommended Products/i, column));
    return {
      column,
      skus: splitList(sku),
      productName: line(/^Product Name/i, column),
      on,
      off,
      recommendedTokens,
      accessories: splitList(block(/^Accessories/i, column)),
      stamp: canonicalStamp(line(/^Product Tag/i, column)),
      unit,
      shortDescription: line(/^Short Description/i, column),
      longHtml: longCell ? paragraphsToHtml(longCell.paragraphs.filter((p) => !/^(?:click|tap)/i.test(p.text.trim()))) : "",
      image: block(/^Product Image/i, column),
      label: block(/^Product Label/i, column),
      savings: parseSavingsText(line(/^Savings/i, column)),
      keywords: splitList(line(/^Key Words/i, column)),
    };
  });
  const first = perMarket[0];
  const label = (m: MarketCode) => MARKET_INFO[m].label;

  // SKU number(s).
  const skuOf = (m: (typeof perMarket)[number]) => m.skus[0] ?? "";
  const sku = perMarket.map(skuOf).find(Boolean) ?? "";
  if (first.skus.length > 1) add("warning", "sku", `This form lists several SKU numbers (${first.skus.join(", ")}); import each as its own request.`);
  const differing = perMarket.filter((m) => skuOf(m) && skuOf(m) !== sku);
  if (differing.length) add("warning", "sku", `SKU numbers differ between markets (${perMarket.map((m) => `${label(m.column.market)}: ${skuOf(m) || "none"}`).join(", ")}).`);

  // Dates.
  for (const m of perMarket) {
    if (m.on.unreadable) add("warning", "onSaleDate", `The ${label(m.column.market)} on-sale date could not be read as a date.`);
    if (m.off.unreadable) add("warning", "offSaleDate", `The ${label(m.column.market)} off-sale date could not be read as a date.`);
  }
  const launchDate = perMarket.map((m) => m.on.date).find(Boolean) ?? null;
  const offSaleDate = perMarket.map((m) => m.off.date).find(Boolean) ?? null;
  if (!launchDate && !perMarket.some((m) => m.on.unreadable)) add("warning", "onSaleDate", "The on-sale date is missing.");
  if (new Set(perMarket.map((m) => m.on.date).filter(Boolean)).size > 1) add("info", "onSaleDate", "On-sale dates differ by market.");

  // Recommended products: the first market's list; a different list for another market is noted, not dropped.
  const numeric = (tokens: string[]) => tokens.filter((t) => /^\d+$/.test(t));
  const recommended = numeric(first.recommendedTokens);
  for (const m of perMarket) {
    const bad = m.recommendedTokens.filter((t) => !/^\d+$/.test(t));
    if (bad.length) add("warning", "recommended", `${label(m.column.market)} recommended products has non-numeric entries: ${bad.slice(0, 5).join(", ")}.`);
  }
  const comments: string[] = [];
  for (const m of perMarket.slice(1)) {
    const list = numeric(m.recommendedTokens);
    if (list.length && list.join(",") !== recommended.join(",")) {
      add("warning", "recommended", `${label(m.column.market)} recommended products differ from ${label(first.column.market)}; only the ${label(first.column.market)} list is staged.`);
      comments.push(`${label(m.column.market)} recommended products: ${list.join(", ")}`);
    }
  }

  // Copy: Canada shares the US variant when its copy is identical; every other market has its own.
  const copyOf = (m: (typeof perMarket)[number]): SkuVariant => {
    const culture = CULTURE[m.column.market]!;
    return {
      id: culture,
      label: VARIANT_LABEL[m.column.market] ?? label(m.column.market),
      cultures: [culture],
      productName: m.productName,
      shortDescription: m.shortDescription,
      longDescriptionHtml: m.longHtml,
      unit: m.unit,
    };
  };
  const variants: SkuVariant[] = [];
  for (const m of perMarket) {
    const v = copyOf(m);
    const twin = variants.find((x) => x.productName === v.productName && x.shortDescription === v.shortDescription && x.longDescriptionHtml === v.longDescriptionHtml && JSON.stringify(x.unit) === JSON.stringify(v.unit) && x.cultures[0].startsWith(v.cultures[0].slice(0, 2)));
    if (twin) {
      twin.cultures.push(...v.cultures);
      twin.label = `English (${MARKET_ORDER.filter((mk) => twin.cultures.some((c) => MARKET_INFO[mk].cultures.includes(c))).map(label).join(" · ")})`;
    } else variants.push(v);
  }

  const savings: MarketSavings[] = [];
  for (const m of perMarket) {
    if (m.savings.empty) continue;
    savings.push({ market: m.column.market, currency: MARKET_INFO[m.column.market].currency, amount: m.savings.amount, text: m.savings.text });
  }

  const stamps = [...new Set(perMarket.map((m) => m.stamp).filter(Boolean))];

  const request: SkuRequest = {
    schemaVersion: 1,
    format: WORD_TABLE_FORMAT_ID,
    sku,
    title: first.productName,
    launchDate,
    offSaleDate,
    marketDates: Object.fromEntries(perMarket.map((m) => [m.column.market, { onSale: m.on.date, offSale: m.off.date }])),
    markets: columns.map((c) => c.market),
    savings,
    variants,
    categories: [],
    categoriesRaw: "",
    facets: [],
    recommended,
    accessories: [...new Set(perMarket.flatMap((m) => m.accessories))],
    stamps,
    assetUpdates: [],
    images: { note: perMarket.map((m) => m.image).find(Boolean) ?? "", labelNote: perMarket.map((m) => m.label).find(Boolean) },
    keywords: [...new Set(perMarket.flatMap((m) => m.keywords))],
    offSale: null,
    comments,
    highlights: {},
  };
  return { request, issues };
}
