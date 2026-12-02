import JSZip from "jszip";
import { rowToImportPayload, toDateString, type ImportPayload } from "./excelTemplate";

export interface WordSkuImport {
  items: ImportPayload[];
  warnings: string[];
}

type Paragraph = { text: string; html: string };

function decodeXml(text: string) {
  return text.replace(/&#(x[0-9a-f]+|\d+);|&(lt|gt|quot|apos|amp);/gi, (_, numeric, named) => {
    if (numeric) {
      const code = numeric[0].toLowerCase() === "x" ? parseInt(numeric.slice(1), 16) : Number(numeric);
      return code <= 0x10ffff ? String.fromCodePoint(code) : "";
    }
    return ({ lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" } as Record<string, string>)[named.toLowerCase()];
  });
}

function escapeHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function clean(text: string) {
  return text.replace(/Click (?:or tap )?here to enter text\.?/gi, "").replace(/\u00a0/g, " ").trim();
}

function paragraphsFromXml(xml: string): Paragraph[] {
  // Read text runs only: no embedded objects, links, or document instructions are executed.
  return Array.from(xml.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g), ([, paragraph]) => {
    let text = "";
    let html = "";
    for (const [, run] of paragraph.matchAll(/<w:r(?:\s[^>]*)?>([\s\S]*?)<\/w:r>/g)) {
      const value = Array.from(run.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:(br|cr|tab)\b[^>]*\/>/g),
        (match) => match[2] ? (match[2] === "tab" ? "\t" : "\n") : decodeXml(match[1])).join("");
      text += value;
      let formatted = escapeHtml(value).replace(/\n/g, "<br>");
      if (/<w:b(?:\s[^>]*)?\s*\/>/.test(run) && !/<w:b\b[^>]*w:val="(?:0|false|off)"/.test(run)) formatted = `<strong>${formatted}</strong>`;
      if (/<w:i(?:\s[^>]*)?\s*\/>/.test(run) && !/<w:i\b[^>]*w:val="(?:0|false|off)"/.test(run)) formatted = `<em>${formatted}</em>`;
      html += formatted;
    }
    return { text: clean(text), html };
  }).filter((paragraph) => paragraph.text);
}

const SECTION = /^(?:Product Name|SKU Number|Off Sale Messaging|On sale date|Off sale date|Recommended Products|Accessories|Unit of Measure[–-]Title|Unit of Measure[–-]Value|Savings Call Out|Short Description|Long Description|Product Images|Labels)(?:\s*\([^)]*\))?\s*:/i;

function sections(paragraphs: Paragraph[], label: RegExp) {
  return paragraphs.flatMap((paragraph, index) => {
    if (!label.test(paragraph.text)) return [];
    let end = index + 1;
    while (end < paragraphs.length && !SECTION.test(paragraphs[end].text)) end++;
    return [paragraphs.slice(index, end)];
  });
}

function localize(section: Paragraph[], market: "US" | "CA") {
  const result: Paragraph[] = [];
  let active = false;
  const label = market === "US" ? /\bUS(?: English)?\s*:/i : /\b(?:CDN|Canada|CA)(?: English)?\s*:/i;
  const otherLabel = /\b(?:US|CDN|Canada|CA)(?: English)?\s*:/i;
  for (const paragraph of section) {
    const match = label.exec(paragraph.text);
    if (match) {
      active = true;
      const text = clean(paragraph.text.slice(match.index + match[0].length)).replace(/^:\s*/, "");
      // Labels can share a paragraph with template instructions. Keep just the answer.
      if (text) result.push({ text, html: escapeHtml(text) });
    } else if (otherLabel.test(paragraph.text)) {
      active = false;
    } else if (active) {
      result.push(paragraph);
    }
  }
  return result;
}

function plain(paragraphs: Paragraph[]) {
  return clean(paragraphs.map((p) => p.text).join("\n"));
}

function rich(paragraphs: Paragraph[]) {
  return paragraphs.map((p) => {
    if (/^_+$/.test(p.text)) return "<hr>";
    // The supplied template also uses separators attached to the preceding paragraph.
    return `<p>${p.html.replace(/_{2,}/g, "").trim()}</p>${/_{2,}$/.test(p.text) ? "<hr>" : ""}`;
  }).join("");
}

export async function importWordSku(buffer: ArrayBuffer): Promise<WordSkuImport> {
  let xml: string;
  try {
    const zip = await JSZip.loadAsync(buffer);
    const document = zip.file("word/document.xml");
    if (!document) throw new Error("Missing Word document");
    xml = await document.async("string");
  } catch {
    throw new Error("That file isn't a readable Word document. Choose a .docx SKU Request Form.");
  }
  if (xml.length > 2_000_000) throw new Error("This Word document is too large to import.");
  const paragraphs = paragraphsFromXml(xml);
  const section = (label: RegExp) => sections(paragraphs, label)[0] ?? [];
  const firstValue = (label: RegExp) => clean(section(label)[0]?.text.replace(label, "") ?? "");
  const skuText = firstValue(/^SKU Number\s*:\s*/i);
  const skus = [...new Set(skuText.split(/[,;\s]+/).filter(Boolean))];
  const shortSection = section(/^Short Description\s*:/i);
  const longSection = section(/^Long Description\s*:/i);
  if (!paragraphs.some((p) => /^SKU Request Form$/i.test(p.text)) ||
      !sections(paragraphs, /^Product Name\s*:/i).length || !shortSection.length || !longSection.length) {
    throw new Error("This doesn't look like a SKU Request Form. Use the Word SKU request template.");
  }
  if (skus.some((sku) => !/^\d+$/.test(sku))) throw new Error("The SKU Number field must contain SKU numbers separated by commas or spaces.");
  const values = new Map<string, unknown>();
  const warnings: string[] = [];
  const unitTitles = section(/^Unit of Measure[–-]Title\s*:/i);
  const unitValues = section(/^Unit of Measure[–-]Value\s*:/i);
  const savings = section(/^Savings Call Out(?:\s*\([^)]*\))?\s*:/i);
  const names = sections(paragraphs, /^Product Name\s*:/i);
  const name = plain(localize(names[names.length - 1] ?? [], "US")) || firstValue(/^Product Name\s*:\s*/i);
  values.set("Product Name", name);
  const hasCanada = [shortSection, longSection, unitTitles, unitValues, ...names]
    .some((s) => plain(localize(s, "CA")));
  values.set("Markets", hasCanada ? "US, CA" : "US");
  const usShort = plain(localize(shortSection, "US"));
  const caShort = plain(localize(shortSection, "CA"));
  values.set("Short Description (US)", usShort);
  values.set("Short Description (Canada)", caShort);
  values.set("Long Description", rich(localize(longSection, "US")));
  values.set("Long Description (Canada)", rich(localize(longSection, "CA")));
  for (const [market, title] of [["US", "US"], ["CA", "Canada"]] as const) {
    values.set(`Unit (${title})`, plain(localize(unitTitles, market)));
    values.set(`Unit Value (${title})`, plain(localize(unitValues, market)));
    // The legacy form omits the colon after "US English" for savings.
    const savingsText = savings.map((p) => ({ ...p, text: p.text.replace(/^US English\s*:?\s*/i, "US English: ") }));
    const amountText = plain(localize(savingsText, market));
    const amount = amountText.match(/^\$?\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:Savings)?$/i);
    if (amount) values.set(`Savings (${title})`, amount[1].replace(/,/g, ""));
    else if (amountText) warnings.push(`Review the ${title} savings amount: ${amountText}`);
    for (const [field, label] of [["On Sale Start", /^On sale date\s*:\s*/i], ["On Sale End", /^Off sale date\s*:\s*/i]] as const) {
      const original = firstValue(label);
      const date = original ? toDateString(original) : "";
      if (original && !date && market === "US") warnings.push(`Review the date that could not be imported: ${original}`);
      values.set(`${field} (${title})`, date);
    }
  }
  const offSale = paragraphs.find((p) => /^Standard off sale messaging\s*:/i.test(p.text));
  values.set("Off Sale Messaging", clean(offSale?.text.replace(/^Standard off sale messaging\s*:/i, "") ?? ""));
  const customOffSale = paragraphs.findIndex((p) => /^Custom off sale messaging/i.test(p.text));
  const customText = customOffSale >= 0 && paragraphs[customOffSale + 1] && !SECTION.test(paragraphs[customOffSale + 1].text)
    ? paragraphs[customOffSale + 1].text : "";
  values.set("Recommended Products", firstValue(/^Recommended Products[^:]*:\s*/i));
  values.set("Accessories", firstValue(/^Accessories\s*:\s*/i));
  const images = section(/^Product Images\s*:/i);
  const imageValue = (label: RegExp) => clean(images.find((p) => label.test(p.text))?.text.replace(label, "") ?? "");
  values.set("Image SKUs (US)", imageValue(/^US SKU\s*:\s*/i));
  values.set("Hero Image Path (US)", imageValue(/^US Image path(?: if applicable)?\s*:\s*/i));
  values.set("Image SKUs (Canada)", imageValue(/^(?:CDN|Canada) SKU\s*:\s*/i));
  values.set("Hero Image Path (Canada)", imageValue(/^(?:CDN|Canada) Image path(?: if applicable)?\s*:\s*/i));
  const labels = section(/^Labels\s*:/i);
  values.set("Label", plain(localize(labels.filter((p) => !/Packaging file path/i.test(p.text)), "US")));
  for (const [prefix, market] of [["US", "US"], ["CDN|Canada", "Canada"]]) {
    const label = new RegExp(`^(?:${prefix}) Packaging file path\\s*:\\s*`, "i");
    values.set(`Packaging File Path (${market})`, clean(labels.find((p) => label.test(p.text))?.text.replace(label, "") ?? ""));
  }
  if (!usShort) warnings.push("The US short description is missing.");
  for (const [market, text] of [["US", usShort], ["Canada", caShort]] as const) {
    if (text.length > 180) warnings.push(`The ${market} short description is ${text.length} characters (limit 180). Original copy preserved.`);
  }
  if (!values.get("Recommended Products")) warnings.push("Recommended product SKUs were not supplied.");
  if (skus.length > 1) warnings.push("This document lists multiple SKUs. Import each as a separate request. Confirm which size or variant belongs to each SKU.");
  const caName = plain(localize(names[names.length - 1] ?? [], "CA"));
  const notes = [customText ? `Custom off-sale messaging from source: ${customText}` : "",
    caName && caName !== name ? `Canada product name from source: ${caName}` : "", ...warnings].filter(Boolean).join("\n");
  values.set("Additional Details", notes);
  return {
    warnings,
    items: (skus.length ? skus : [""]).map((sku) => rowToImportPayload((header) => header === "SKU Number" ? sku : values.get(header))),
  };
}
