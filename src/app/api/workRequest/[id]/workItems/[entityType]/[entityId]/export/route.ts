import { NextResponse } from "next/server";
import prisma from "../../../../../../../../../lib/prisma";
import { CULTURE_LABELS, MARKET_LABELS, type CultureCode } from "@/lib/cultures";
import { formatDate } from "@/lib/dateUtils";
import { GROW_UPDATE_CENTER_SECTIONS, findSlot } from "@/lib/grow/slotTemplate";
import { richTextToPlainText } from "@/lib/richText";
import { parsePdpList } from "@/lib/pdpRequestFiles";
import { formatPrice, toTitleCase } from "@/lib/textUtils";
import { canAccessWorkRequestId } from "@/lib/workRequestAccess.server";
import {
  buildWorkItemExcelExport,
  buildWorkItemPdfExport,
  type ExportRow,
  type WorkItemExportDocument,
} from "@/lib/workItemDocumentExport";

export const runtime = "nodejs";

function fileSafe(value: string) {
  return value.replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 90) || "work-item";
}

function date(value: Date | string | null | undefined) {
  if (!value) return "";
  return formatDate(value instanceof Date ? value.toISOString() : value);
}

function dateTime(value: Date | string | null | undefined) {
  if (!value) return "";
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toLocaleString();
}

function bytes(value: number | null | undefined) {
  if (!value) return "";
  if (value >= 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)} MB`;
  if (value >= 1024) return `${(value / 1024).toFixed(0)} KB`;
  return `${value} B`;
}

function cultureLabel(value: string) {
  return CULTURE_LABELS[value as CultureCode] ?? value;
}

function marketLabel(value: string) {
  return MARKET_LABELS[value] ?? value;
}

function commonRequestRows(request: {
  id: number;
  title: string | null;
  requesterName: string | null;
  requesterEmail: string | null;
  dueDate: Date | null;
}): ExportRow[] {
  return [
    ["Work Request", `#${request.id} - ${request.title || "Untitled request"}`],
    ["Requester", request.requesterName || ""],
    ["Requester Email", request.requesterEmail || ""],
    ["Go-Live Date", date(request.dueDate)],
  ];
}

async function buildCouponDocument(workRequestId: number, entityId: number): Promise<WorkItemExportDocument | null> {
  const item = await prisma.coupon.findFirst({
    where: { id: entityId, workRequestId },
    include: { workRequest: true, cultures: true, markets: true },
  });
  if (!item) return null;

  return {
    title: `Coupon / Promo ${item.couponCode}`,
    subtitle: `Work Request #${item.workRequestId}`,
    sections: [
      {
        title: "Request Context",
        rows: commonRequestRows(item.workRequest),
      },
      {
        title: "Coupon Details",
        rows: [
          ["Coupon Code", item.couponCode],
          ["Created", date(item.createdAt)],
          ["Updated", date(item.updatedAt)],
        ],
        tables: [
          {
            title: "Cultures",
            columns: ["Culture", "Name", "Short Description"],
            rows: item.cultures.map((culture) => [
              cultureLabel(culture.cultureCode),
              culture.name,
              culture.shortDescription ?? "",
            ]),
          },
          {
            title: "Markets",
            columns: ["Market", "Savings", "Currency"],
            rows: item.markets.map((market) => [
              marketLabel(market.market),
              market.savings == null ? "" : formatPrice(Number(market.savings)),
              market.currency ?? "",
            ]),
          },
        ],
      },
    ],
  };
}

async function buildPromotionDocument(workRequestId: number, entityId: number): Promise<WorkItemExportDocument | null> {
  const item = await prisma.promotionUpload.findFirst({
    where: { id: entityId, workRequestId },
    include: { workRequest: true },
  });
  if (!item) return null;

  const label = item.kind === "COUPON_PROMO" ? "Coupon / Promo Workbook" : "Incremental Promo Workbook";
  return {
    title: `${label}: ${item.fileName}`,
    subtitle: `Work Request #${item.workRequestId}`,
    sections: [
      {
        title: "Request Context",
        rows: commonRequestRows(item.workRequest),
      },
      {
        title: "Workbook Upload",
        rows: [
          ["Type", label],
          ["File Name", item.fileName],
          ["Mime Type", item.mimeType],
          ["Size", bytes(item.sizeBytes)],
          ["Uploaded", dateTime(item.uploadedAt)],
        ],
      },
    ],
  };
}

async function buildEmailDocument(workRequestId: number, entityId: number): Promise<WorkItemExportDocument | null> {
  const item = await prisma.emailRequest.findFirst({
    where: { id: entityId, workRequestId },
    include: {
      workRequest: true,
      markets: true,
      cultures: true,
      assets: { orderBy: { orderIndex: "asc" } },
      sendListAttachments: { orderBy: { uploadedAt: "asc" } },
    },
  });
  if (!item) return null;

  return {
    title: `Email Request Form: ${item.emailName}`,
    subtitle: item.subject,
    sections: [
      {
        title: "Request Context",
        rows: commonRequestRows(item.workRequest),
      },
      {
        title: "Email Details",
        rows: [
          ["Email Name", item.emailName],
          ["Subject Line", item.subject],
          ["Send Date", date(item.sendDate)],
          ["Requestor", item.requestorName],
          ["Department Billed", item.deptBilled],
          ["Send List", item.sendList],
          ["Send From", item.sendFrom],
          ["Audience Rule", item.sendBasedOnCustomerPreferences ? "Send based on customer preferences" : ""],
          ["Countries", item.markets.map((market) => marketLabel(market.market)).join(", ")],
          ["Languages", item.cultures.map((culture) => cultureLabel(culture.cultureCode)).join(", ")],
          ["Pre-header", item.preheader],
          ["Body Copy", richTextToPlainText(item.bodyCopy ?? "")],
        ],
        tables: [
          {
            title: "Assets",
            columns: ["Image Path", "Link To"],
            rows: item.assets.map((asset) => [asset.imagePath ?? "", asset.linkTo ?? ""]),
          },
          {
            title: "Send List Attachments",
            columns: ["File Name", "Mime Type", "Size", "Uploaded"],
            rows: item.sendListAttachments.map((attachment) => [
              attachment.fileName,
              attachment.mimeType,
              bytes(attachment.sizeBytes),
              dateTime(attachment.uploadedAt),
            ]),
          },
        ],
      },
    ],
  };
}

async function buildSmsDocument(workRequestId: number, entityId: number): Promise<WorkItemExportDocument | null> {
  const item = await prisma.smsNotification.findFirst({
    where: { id: entityId, workRequestId },
    include: {
      workRequest: true,
      markets: true,
      cultures: true,
      messageVariants: { orderBy: { market: "asc" } },
      sendListAttachments: { orderBy: { uploadedAt: "asc" } },
    },
  });
  if (!item) return null;

  return {
    title: `SMS / Push Campaign: ${item.campaignName}`,
    subtitle: item.title ?? undefined,
    sections: [
      {
        title: "Request Context",
        rows: commonRequestRows(item.workRequest),
      },
      {
        title: "SMS Details",
        rows: [
          ["Campaign Name", item.campaignName],
          ["Delivery Method", item.deliveryMethod],
          ["Send Date / Time", dateTime(item.sendDate)],
          ["Requestor", item.requestorName],
          ["Send List", item.sendList],
          ["Countries", item.markets.map((market) => marketLabel(market.market)).join(", ")],
          ["Languages", item.cultures.map((culture) => cultureLabel(culture.cultureCode)).join(", ")],
          ["Title", item.title],
          ["Subtitle", item.subtitle],
          ["Body Copy", item.bodyCopy],
          ["Character Count", `${item.bodyCopy.length}/160`],
          ["CTA / Link / Open Behavior", item.ctaLink],
          ["Push Title", item.pushTitle],
          ["Push Subtitle", item.pushSubtitle],
          ["Push Body Copy", item.pushBodyCopy],
          ["Push Character Count", item.pushBodyCopy ? `${item.pushBodyCopy.length}/160` : null],
          ["Push Deep Link / Open Behavior", item.pushCtaLink],
        ],
        tables: [
          ...(item.messageVariants.length
            ? [
                {
                  title: "Market-Specific Message Content",
                  columns: ["Market", "SMS Title", "SMS Subtitle", "SMS Body Copy", "SMS Count", "SMS CTA", "Push Title", "Push Subtitle", "Push Body Copy", "Push Count", "Push Link"],
                  rows: item.messageVariants.map((variant) => [
                    marketLabel(variant.market),
                    variant.title,
                    variant.subtitle,
                    variant.bodyCopy,
                    `${variant.bodyCopy.length}/160`,
                    variant.ctaLink,
                    variant.pushTitle,
                    variant.pushSubtitle,
                    variant.pushBodyCopy,
                    variant.pushBodyCopy ? `${variant.pushBodyCopy.length}/160` : "",
                    variant.pushCtaLink,
                  ]),
                },
              ]
            : []),
          {
            title: "Send List Attachments",
            columns: ["File Name", "Mime Type", "Size", "Uploaded"],
            rows: item.sendListAttachments.map((attachment) => [
              attachment.fileName,
              attachment.mimeType,
              bytes(attachment.sizeBytes),
              dateTime(attachment.uploadedAt),
            ]),
          },
        ],
      },
    ],
  };
}

async function buildWhatsappDocument(workRequestId: number, entityId: number): Promise<WorkItemExportDocument | null> {
  const item = await prisma.whatsappRequest.findFirst({
    where: { id: entityId, workRequestId },
    include: {
      workRequest: true,
      markets: true,
      cultures: true,
      sendListAttachments: { orderBy: { uploadedAt: "asc" } },
    },
  });
  if (!item) return null;

  return {
    title: `MX WhatsApp Request Form: ${item.messageName}`,
    subtitle: item.messageTitle ?? undefined,
    sections: [
      {
        title: "Request Context",
        rows: commonRequestRows(item.workRequest),
      },
      {
        title: "Request Details",
        rows: [
          ["Name of Message", item.messageName],
          ["Message Title (Internal)", item.messageTitle],
          ["Send Date", date(item.sendDate)],
          ["Requestor", item.requestorName],
          ["Country", item.country],
          ["Language", item.language],
          ["Department Billed", item.departmentBilled],
          ["Send List", item.sendList],
          ["Attributes", item.attributes],
          ["Countries", item.markets.map((market) => marketLabel(market.market)).join(", ")],
          ["Languages", item.cultures.map((culture) => cultureLabel(culture.cultureCode)).join(", ")],
        ],
      },
      {
        title: "Message Copy",
        rows: [
          ["Body Copy", item.bodyCopy],
          ["Auto-Reply Message", item.autoReplyMessage],
        ],
      },
      {
        title: "Image Instructions",
        rows: [
          ["Image Headline", item.imageHeadline],
          ["Image Instructions", item.imageInstructions],
          ["Image Path", item.imagePath],
        ],
      },
      {
        title: "CTA and Destination",
        rows: [
          ["CTA", item.cta],
          ["Link To", item.linkTo],
          ["Accepted Keywords", item.acceptedKeywords],
          ["Internal Notes", item.internalNotes],
        ],
        tables: [
          {
            title: "Send List Attachments",
            columns: ["File Name", "Mime Type", "Size", "Uploaded"],
            rows: item.sendListAttachments.map((attachment) => [
              attachment.fileName,
              attachment.mimeType,
              bytes(attachment.sizeBytes),
              dateTime(attachment.uploadedAt),
            ]),
          },
        ],
      },
    ],
  };
}

async function buildGeneralWebDocument(workRequestId: number, entityId: number): Promise<WorkItemExportDocument | null> {
  const item = await prisma.generalWebRequest.findFirst({
    where: { id: entityId, workRequestId },
    include: {
      workRequest: true,
      attachments: { orderBy: { uploadedAt: "asc" } },
    },
  });
  if (!item) return null;

  return {
    title: `General Web Request: ${item.title}`,
    subtitle: `Work Request #${item.workRequestId}`,
    sections: [
      {
        title: "Request Context",
        rows: commonRequestRows(item.workRequest),
      },
      {
        title: "Web Request Details",
        rows: [
          ["Title", item.title],
          ["Details", richTextToPlainText(item.detailsHtml ?? "")],
          ["Image Paths", item.imagePaths],
          ["Created", dateTime(item.createdAt)],
          ["Updated", dateTime(item.updatedAt)],
        ],
        tables: [
          {
            title: "Attachments",
            columns: ["File Name", "Mime Type", "Size", "Uploaded"],
            rows: item.attachments.map((attachment) => [
              attachment.fileName,
              attachment.mimeType,
              bytes(attachment.sizeBytes),
              dateTime(attachment.uploadedAt),
            ]),
          },
        ],
      },
    ],
  };
}

async function buildPdpDocument(workRequestId: number, entityId: number): Promise<WorkItemExportDocument | null> {
  const item = await prisma.pdpRequest.findFirst({
    where: { id: entityId, workRequestId },
    include: {
      workRequest: true,
      attachments: { orderBy: { uploadedAt: "asc" } },
    },
  });
  if (!item) return null;

  return {
    title: `Detail Page Request: ${item.title}`,
    subtitle: item.sku ? `SKU ${item.sku}` : `Work Request #${item.workRequestId}`,
    sections: [
      {
        title: "Request Context",
        rows: commonRequestRows(item.workRequest),
      },
      {
        title: "Detail Page Brief",
        rows: [
          ["Title", item.title],
          ["SKU", item.sku],
          ["Product Name", item.productName],
          ["Request Type", item.requestType],
          ["Markets", parsePdpList(item.markets).join(", ")],
          ["Cultures", parsePdpList(item.cultures).join(", ")],
          ["Same as US Layout", item.useSameAsUs ? "Yes" : "No"],
          ["Existing Detail Page URL", item.existingPdpUrl],
          ["Reference URL", item.referenceUrl],
          ["Supporting Link", item.designLink],
          ["Page Brief / Section Notes", richTextToPlainText(item.pageSectionsHtml ?? "")],
          ["Internal Notes", item.notes],
          ["Created", dateTime(item.createdAt)],
          ["Updated", dateTime(item.updatedAt)],
        ],
        tables: [
          {
            title: "Attachments",
            columns: ["File Name", "Mime Type", "Size", "Uploaded"],
            rows: item.attachments.map((attachment) => [
              attachment.fileName,
              attachment.mimeType,
              bytes(attachment.sizeBytes),
              dateTime(attachment.uploadedAt),
            ]),
          },
        ],
      },
    ],
  };
}

async function buildGrowDocument(workRequestId: number, entityId: number): Promise<WorkItemExportDocument | null> {
  const item = await prisma.growUpdate.findFirst({
    where: { id: entityId, workRequestId },
    include: {
      workRequest: true,
      banners: {
        include: { content: true },
        orderBy: [{ page: "asc" }, { displayOrder: "asc" }, { position: "asc" }],
      },
    },
  });
  if (!item) return null;

  const sectionLabels = new Map<string, string>(GROW_UPDATE_CENTER_SECTIONS.map((section) => [section.id, section.label]));
  return {
    title: `GROW Update #${item.id}`,
    subtitle: `Work Request #${item.workRequestId}`,
    sections: [
      {
        title: "Request Context",
        rows: commonRequestRows(item.workRequest),
      },
      {
        title: "Schedule",
        rows: [
          ["Go-Live Start", date(item.goLiveStart)],
          ["Go-Live End", date(item.goLiveEnd)],
          ["Design Link", item.designLink],
          ["Notes", item.notes],
          ["Created", dateTime(item.createdAt)],
          ["Updated", dateTime(item.updatedAt)],
        ],
        tables: [
          {
            title: "Banner Content",
            columns: ["Page", "Slot", "Section", "Visible", "CTA", "Link", "Image", "Content"],
            rows: item.banners.map((banner) => [
              toTitleCase(banner.page),
              findSlot(banner.slotKey)?.label ?? banner.slotKey,
              banner.section ? sectionLabels.get(banner.section) ?? banner.section : "",
              banner.isVisible,
              banner.ctaLabel ?? "",
              banner.linkDirection ?? "",
              banner.imageInfo ?? banner.imagePath ?? "",
              banner.content.map((content) => `${content.locale}: ${richTextToPlainText(content.text ?? "")}`).join("\n"),
            ]),
          },
        ],
      },
    ],
  };
}

async function buildDocument(
  workRequestId: number,
  entityType: string,
  entityId: number
): Promise<WorkItemExportDocument | null> {
  switch (entityType) {
    case "coupon-promo":
      return buildCouponDocument(workRequestId, entityId);
    case "coupon-promo-workbook":
    case "upload-promo":
      return buildPromotionDocument(workRequestId, entityId);
    case "email-campaign":
      return buildEmailDocument(workRequestId, entityId);
    case "sms-notification":
      return buildSmsDocument(workRequestId, entityId);
    case "whatsapp-request":
      return buildWhatsappDocument(workRequestId, entityId);
    case "general-web-request":
      return buildGeneralWebDocument(workRequestId, entityId);
    case "pdp-request":
      return buildPdpDocument(workRequestId, entityId);
    case "grow-update":
      return buildGrowDocument(workRequestId, entityId);
    default:
      return null;
  }
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; entityType: string; entityId: string }> }
) {
  try {
    const { id, entityType, entityId } = await params;
    const workRequestId = Number(id);
    const itemId = Number(entityId);
    const format = new URL(request.url).searchParams.get("format") === "xlsx" ? "xlsx" : "pdf";

    if (!Number.isFinite(workRequestId) || !Number.isFinite(itemId)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    if (!(await canAccessWorkRequestId(workRequestId))) {
      return NextResponse.json({ error: "Work item not found" }, { status: 404 });
    }

    const document = await buildDocument(workRequestId, entityType, itemId);
    if (!document) {
      return NextResponse.json({ error: "Work item not found" }, { status: 404 });
    }

    const buffer =
      format === "xlsx"
        ? await buildWorkItemExcelExport(document)
        : buildWorkItemPdfExport(document);
    const fileName = `${fileSafe(document.title)}.${format}`;

    return new Response(buffer, {
      headers: {
        "Content-Type":
          format === "xlsx"
            ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            : "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Work item export error:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
