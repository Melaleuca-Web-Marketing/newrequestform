import { sanitizeRichTextHtml } from "@/lib/richText";
import { formatProductFacetSelections } from "@/lib/openStock/categoryFacets";

export type AdoWorkItemSummary = {
  type: string;
  summary: string;
  data: unknown;
};

type Row = [label: string, value: unknown];

export function renderSubmittedWorkItemsHtml(workItems: AdoWorkItemSummary[]) {
  if (workItems.length === 0) {
    return "<p>No work items were included with this request.</p>";
  }

  return [
    "<h3>Submitted Work Items</h3>",
    "<ol>",
    ...workItems.map((item) => [
      "<li>",
      `<p><strong>${escapeHtml(item.summary)}</strong></p>`,
      renderWorkItemDataHtml(item.type, item.data),
      "</li>",
    ].join("")),
    "</ol>",
  ].join("");
}

export function renderRevisionSnapshotHtml(entityType: string, snapshot: unknown) {
  const title = formatEntityType(entityType);
  return [
    `<p><strong>${escapeHtml(title)} details</strong></p>`,
    renderWorkItemDataHtml(entityType, snapshot),
  ].join("");
}

function renderWorkItemDataHtml(type: string, data: unknown): string {
  const record = asRecord(data);
  if (!record) return "";

  switch (type) {
    case "open-stock-sku":
      return renderOpenStockHtml(record);
    case "email-campaign":
      return renderEmailCampaignHtml(record);
    case "sms-notification":
      return renderSmsNotificationHtml(record);
    case "whatsapp-request":
      return renderWhatsappRequestHtml(record);
    case "general-web-request":
      return renderGeneralWebHtml(record);
    case "pdp-request":
      return renderPdpRequestHtml(record);
    case "grow-update":
      return renderGrowUpdateHtml(record);
    case "coupon-promo":
    case "coupon-promo-workbook":
    case "upload-promo":
      return renderPromoHtml(record);
    case "request-details":
      return renderRequestDetailsHtml(record);
    default:
      return renderGenericRecordHtml(record);
  }
}

function renderOpenStockHtml(data: Record<string, unknown>) {
  const content = asArray(data.content);
  const rows = renderRows([
    ["SKU", data.sku],
    ["Stamp", data.stamp],
    ["Off Sale Messaging", data.offSaleMessage],
    ["Detail Page Requested", data.isPdpRequested],
    ["Detail Page Work Request", data.pdpWorkRequest],
    ["Recommended SKUs", listText(data.recommendedProducts)],
    ["Accessory SKUs", listText(data.accessories)],
    ["Suggested Categories", listText(data.categorySuggestions)],
    ["Product Facets", formatProductFacetSelections(listValues(data.dietaryNeedFacets))],
    ["Notes", data.notes],
  ]);

  const markets = content.length
    ? [
        "<p><strong>Market content</strong></p>",
        "<ul>",
        ...content.map((entry) => {
          const market = asRecord(entry) ?? {};
          const longDescription = htmlText(market.longDescription);
          return [
            "<li>",
            `<p><strong>${escapeHtml(readString(market.culture) || "Market")}</strong></p>`,
            renderRows([
              ["Product Title", market.productName],
              ["Short Description", market.shortDescription],
              ["Savings Amount", market.savingsAmount],
              ["On Sale Start", dateText(market.onSaleDate)],
              ["On Sale End", dateText(market.offSaleDate)],
              ["Unit of Measure", joinText([market.unitOfMeasureValue, market.unitOfMeasureTitle], " ")],
            ]),
            longDescription
              ? `<p><strong>Text Long Description:</strong></p><div>${longDescription}</div>`
              : "",
            "</li>",
          ].join("");
        }),
        "</ul>",
      ].join("")
    : "";

  return rows + markets;
}

function renderSmsNotificationHtml(data: Record<string, unknown>) {
  return [
    renderRows([
      ["Campaign Name", data.campaignName],
      ["Delivery Method", data.deliveryMethod],
      ["Requestor", data.requestorName],
      ["Send Date", dateText(data.sendDate)],
      ["Send List", data.sendList],
      ["Markets", listText(data.markets)],
      ["Cultures", listText(data.cultures)],
      ["Title", data.title],
      ["Subtitle", data.subtitle],
      ["Character Count", data.characterCount],
      ["CTA / Link / Open Behavior", data.ctaLink],
      ["Push Title", data.pushTitle],
      ["Push Subtitle", data.pushSubtitle],
      ["Push Character Count", data.pushBodyCopy ? `${readString(data.pushBodyCopy).length}/160` : null],
      ["Push Deep Link / Open Behavior", data.pushCtaLink],
    ]),
    data.bodyCopy
      ? `<p><strong>Body Copy:</strong></p><p>${escapeHtml(readString(data.bodyCopy))}</p>`
      : "",
    data.pushBodyCopy
      ? `<p><strong>Push Body Copy:</strong></p><p>${escapeHtml(readString(data.pushBodyCopy))}</p>`
      : "",
    renderSmsMessageVariants(data.messageVariants),
    renderAttachments(data.sendListAttachments),
  ].join("");
}

function renderSmsMessageVariants(value: unknown) {
  const variants = asArray(value);
  if (!variants.length) return "";

  return [
    "<p><strong>Market-Specific Message Content</strong></p>",
    "<ul>",
    ...variants.map((variant) => {
      const record = asRecord(variant) ?? {};
      return [
        "<li>",
        `<strong>${escapeHtml(readString(record.market) || "Market")}</strong>`,
        renderRows([
          ["Title", record.title],
          ["Subtitle", record.subtitle],
          ["Body Copy", record.bodyCopy],
          ["Character Count", readString(record.bodyCopy) ? `${readString(record.bodyCopy).length}/160` : null],
          ["CTA / Link / Open Behavior", record.ctaLink],
          ["Push Title", record.pushTitle],
          ["Push Subtitle", record.pushSubtitle],
          ["Push Body Copy", record.pushBodyCopy],
          ["Push Character Count", readString(record.pushBodyCopy) ? `${readString(record.pushBodyCopy).length}/160` : null],
          ["Push Deep Link / Open Behavior", record.pushCtaLink],
        ]),
        "</li>",
      ].join("");
    }),
    "</ul>",
  ].join("");
}

function renderWhatsappRequestHtml(data: Record<string, unknown>) {
  return [
    renderRows([
      ["Name of Message", data.messageName],
      ["Message Title", data.messageTitle],
      ["Requestor", data.requestorName],
      ["Send Date", dateText(data.sendDate)],
      ["Country", data.country],
      ["Language", data.language],
      ["Department Billed", data.departmentBilled],
      ["Send List", data.sendList],
      ["Attributes", data.attributes],
      ["Markets", listText(data.markets)],
      ["Cultures", listText(data.cultures)],
      ["Image Headline", data.imageHeadline],
      ["Image Path", data.imagePath],
      ["CTA", data.cta],
      ["Link To", data.linkTo],
      ["Accepted Keywords", data.acceptedKeywords],
    ]),
    data.bodyCopy
      ? `<p><strong>Body Copy:</strong></p><p>${escapeHtml(readString(data.bodyCopy))}</p>`
      : "",
    data.autoReplyMessage
      ? `<p><strong>Auto-Reply Message:</strong></p><p>${escapeHtml(readString(data.autoReplyMessage))}</p>`
      : "",
    data.imageInstructions
      ? `<p><strong>Image Instructions:</strong></p><p>${escapeHtml(readString(data.imageInstructions))}</p>`
      : "",
    data.internalNotes
      ? `<p><strong>Internal Notes:</strong></p><p>${escapeHtml(readString(data.internalNotes))}</p>`
      : "",
    renderAttachments(data.sendListAttachments),
  ].join("");
}

function renderEmailCampaignHtml(data: Record<string, unknown>) {
  const body = htmlText(data.bodyCopy) || escapeHtml(readString(data.bodyText) || "");
  return [
    renderRows([
      ["Email Name", data.emailName],
      ["Requestor", data.requestorName],
      ["Subject", data.subject],
      ["Send Date", dateText(data.sendDate)],
      ["Department Billed", data.deptBilled],
      ["Send List", data.sendList],
      ["Send From", data.sendFrom],
      ["Audience Rule", data.sendBasedOnCustomerPreferences ? "Send based on customer preferences" : null],
      ["Markets", listText(data.markets)],
      ["Cultures", listText(data.cultures)],
      ["Preheader", data.preheader],
    ]),
    body ? `<p><strong>Body Copy:</strong></p><div>${body}</div>` : "",
    renderAttachments(data.sendListAttachments),
    renderAssets(data.assets),
  ].join("");
}

function renderGeneralWebHtml(data: Record<string, unknown>) {
  const details = htmlText(data.detailsHtml) || escapeHtml(readString(data.detailsText) || "");
  return [
    renderRows([
      ["Title", data.title],
      ["Image Paths", listText(data.imagePaths)],
    ]),
    details ? `<p><strong>Details:</strong></p><div>${details}</div>` : "",
    renderAttachments(data.attachments),
  ].join("");
}

function renderPdpRequestHtml(data: Record<string, unknown>) {
  const sections = htmlText(data.pageSectionsHtml) || escapeHtml(readString(data.pageSectionsText) || "");
  return [
    renderRows([
      ["Title", data.title],
      ["SKU", data.sku],
      ["Product Name", data.productName],
      ["Request Type", data.requestType],
      ["Markets", listText(data.markets)],
      ["Cultures", listText(data.cultures)],
      ["Same as US Layout", data.useSameAsUs],
      ["Existing Detail Page URL", data.existingPdpUrl],
      ["Reference URL", data.referenceUrl],
      ["Supporting Link", data.designLink],
      ["Notes", data.notes],
    ]),
    sections ? `<p><strong>Detail Page Brief:</strong></p><div>${sections}</div>` : "",
    renderAttachments(data.attachments),
  ].join("");
}

function renderGrowUpdateHtml(data: Record<string, unknown>) {
  const banners = asArray(data.banners);
  return [
    renderRows([
      ["Go-live Start", dateText(data.goLiveStart)],
      ["Go-live End", dateText(data.goLiveEnd)],
      ["Design Link", linkHtml(data.designLink)],
      ["Notes", data.notes],
      ["Banner Slots", banners.length ? String(banners.length) : null],
    ]),
    banners.length
      ? [
          "<p><strong>Banner slots</strong></p>",
          "<ul>",
          ...banners.map((entry) => {
            const banner = asRecord(entry) ?? {};
            const text = asRecord(banner.text);
            return [
              "<li>",
              `<strong>${escapeHtml(readString(banner.slotKey) || "Banner")}</strong>`,
              renderRows([
                ["Page", banner.page],
                ["Position", banner.position],
                ["CTA", banner.ctaLabel],
                ["Link", linkHtml(banner.linkDirection)],
                ["Image", banner.imageInfo || banner.imagePath],
                ["Text", text ? Object.entries(text).map(([locale, value]) => `${locale}: ${readString(value) || ""}`).join("; ") : null],
              ]),
              "</li>",
            ].join("");
          }),
          "</ul>",
        ].join("")
      : "",
  ].join("");
}

function renderPromoHtml(data: Record<string, unknown>) {
  return renderRows([
    ["Coupon Code", data.couponCode],
    ["File", data.fileName],
    ["Kind", data.kind],
    ["Download", linkHtml(data.downloadUrl)],
    ["Markets", summarizeArray(data.markets)],
    ["Cultures", summarizeArray(data.cultures)],
    ["Uploaded", dateText(data.uploadedAt)],
  ]);
}

function renderRequestDetailsHtml(data: Record<string, unknown>) {
  const notesHtml = htmlText(data.notesHtml) || htmlText(data.notes);
  return [
    renderRows([
      ["Title", data.title],
      ["Requester", joinText([data.requesterName, data.requesterEmail], " ")],
      ["Country", data.country],
      ["Department", data.department],
      ["Channel", data.channel],
      ["Due Date", dateText(data.dueDate)],
    ]),
    notesHtml ? `<p><strong>Description:</strong></p><div>${notesHtml}</div>` : "",
  ].join("");
}

function renderGenericRecordHtml(data: Record<string, unknown>) {
  return renderRows(
    Object.entries(data)
      .filter(([, value]) => value !== null && value !== undefined && typeof value !== "object")
      .slice(0, 12) as Row[]
  );
}

function renderRows(rows: Row[]) {
  const items = rows
    .map(([label, rawValue]) => {
      const value = renderValue(rawValue);
      if (!value) return "";
      return `<li><strong>${escapeHtml(label)}:</strong> ${value}</li>`;
    })
    .filter(Boolean);

  return items.length ? `<ul>${items.join("")}</ul>` : "";
}

function renderAssets(value: unknown) {
  const assets = asArray(value);
  if (!assets.length) return "";
  return [
    "<p><strong>Assets</strong></p>",
    "<ul>",
    ...assets.map((asset) => {
      const record = asRecord(asset) ?? {};
      return `<li>${escapeHtml(joinText([record.imagePath, record.linkTo], " | ") || "Asset")}</li>`;
    }),
    "</ul>",
  ].join("");
}

function renderAttachments(value: unknown) {
  const attachments = asArray(value);
  if (!attachments.length) return "";
  return [
    "<p><strong>Attachments</strong></p>",
    "<ul>",
    ...attachments.map((attachment) => {
      const record = asRecord(attachment) ?? {};
      const fileName = readString(record.fileName) || "Attachment";
      const downloadUrl = readString(record.downloadUrl);
      return `<li>${downloadUrl ? `<a href="${escapeHtml(downloadUrl)}">${escapeHtml(fileName)}</a>` : escapeHtml(fileName)}</li>`;
    }),
    "</ul>",
  ].join("");
}

function renderValue(value: unknown) {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return "";
    if (/^https?:\/\//i.test(trimmed)) return linkHtml(trimmed);
    return escapeHtml(trimmed);
  }
  if (typeof value === "number" || typeof value === "boolean") return escapeHtml(String(value));
  return "";
}

function htmlText(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return "";
  return sanitizeRichTextHtml(value);
}

function linkHtml(value: unknown) {
  const href = readString(value);
  if (!href) return "";
  if (!/^https?:\/\//i.test(href)) return escapeHtml(href);
  return `<a href="${escapeHtml(href)}">${escapeHtml(href)}</a>`;
}

function listText(value: unknown) {
  return listValues(value).join(", ");
}

function listValues(value: unknown) {
  if (typeof value === "string") {
    return value
      .split(/\r?\n|,/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return asArray(value)
    .map((item) => readString(item))
    .filter((item): item is string => Boolean(item));
}

function summarizeArray(value: unknown) {
  const values = asArray(value);
  if (!values.length) return "";
  return values
    .map((item) => {
      if (typeof item === "string") return item;
      const record = asRecord(item);
      if (!record) return "";
      return Object.values(record)
        .map((entry) => readString(entry))
        .filter(Boolean)
        .join(" - ");
    })
    .filter(Boolean)
    .join("; ");
}

function dateText(value: unknown) {
  const text = readString(value);
  if (!text) return "";
  return text.slice(0, 10);
}

function joinText(values: unknown[], separator: string) {
  return values
    .map((value) => readString(value))
    .filter(Boolean)
    .join(separator);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function readString(value: unknown) {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "";
}

function formatEntityType(entityType: string) {
  return entityType
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
