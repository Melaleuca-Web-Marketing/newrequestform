import type { Prisma, WorkRequestSubmissionStatus } from "@prisma/client";
import prisma from "../../lib/prisma";
import {
  extractRichTextImages,
  richTextToPlainText,
  sanitizeRichTextHtml,
} from "@/lib/richText";
import {
  renderSubmittedWorkItemsHtml,
  type AdoWorkItemSummary,
} from "@/lib/adoWorkItemHtml";
import { parsePdpList } from "@/lib/pdpRequestFiles";

export type SubmissionReadiness = {
  isReady: boolean;
  errors: string[];
  itemCounts: {
    openStock: number;
    coupons: number;
    promoUploads: number;
    emailRequests: number;
    smsNotifications: number;
    whatsappRequests: number;
    generalWebRequests: number;
    pdpRequests: number;
    growUpdates: number;
    total: number;
  };
};

export type SubmissionPayload = {
  requestId: number;
  title: string | null;
  requester: {
    name: string | null;
    email: string | null;
  };
  adoFields: {
    country: string | null;
    department: string | null;
    channel: string | null;
    linkUrl: string;
    startDate: string | null;
    goLiveDate: string | null;
    endDate: string | null;
    requestType: string | null;
    requestTypes: string[];
  };
  dueDate: string | null;
  adoDueDate: string | null;
  adoDescriptionHtml: string;
  notes: string | null;
  notesHtml: string | null;
  notesText: string | null;
  notesImages: ReturnType<typeof extractRichTextImages>;
  sourceUrl: string;
  workItems: Array<{
    type:
      | "open-stock-sku"
      | "coupon-promo"
      | "upload-promo"
      | "email-campaign"
      | "sms-notification"
      | "whatsapp-request"
      | "general-web-request"
      | "pdp-request"
      | "grow-update";
    summary: string;
    data: unknown;
  }>;
};

type SubmissionWorkItem = SubmissionPayload["workItems"][number];

export type WorkRequestSubmissionData = NonNullable<
  Awaited<ReturnType<typeof loadWorkRequestForSubmission>>
>;

export const REQUEST_STATUS_LABELS: Record<WorkRequestSubmissionStatus, string> = {
  DRAFT: "Draft",
  READY_TO_SUBMIT: "Ready to submit",
  DRAFT_SUBMITTED: "Draft submitted",
  SUBMITTING: "Submitting",
  PENDING_AUTOMATION: "Pending automation",
  SUBMITTED: "Submitted",
  SUBMISSION_FAILED: "Submission failed",
  CANCELLED: "Cancelled",
};

export async function loadWorkRequestForSubmission(workRequestId: number) {
  return prisma.workRequest.findUnique({
    where: { id: workRequestId },
    include: {
      workRequestItems: {
        include: {
          sku: {
            include: {
              content: true,
              accessories: true,
              recommendedProducts: true,
            },
          },
        },
      },
      coupons: {
        include: {
          cultures: true,
          markets: true,
        },
      },
      promoUploads: true,
      generalWebRequests: {
        include: { attachments: { orderBy: { uploadedAt: "desc" } } },
      },
      pdpRequests: {
        include: { attachments: { orderBy: { uploadedAt: "desc" } } },
      },
      growUpdates: {
        include: { banners: { include: { content: true }, orderBy: { position: "asc" } } },
      },
      emailRequest: {
        include: {
          markets: true,
          cultures: true,
          assets: { orderBy: { orderIndex: "asc" } },
          sendListAttachments: { orderBy: { uploadedAt: "desc" } },
        },
      },
      smsNotification: {
        include: {
          markets: true,
          cultures: true,
          messageVariants: { orderBy: { market: "asc" } },
          sendListAttachments: { orderBy: { uploadedAt: "desc" } },
        },
      },
      whatsappRequest: {
        include: {
          markets: true,
          cultures: true,
          sendListAttachments: { orderBy: { uploadedAt: "desc" } },
        },
      },
      contacts: {
        orderBy: { createdAt: "asc" },
      },
    },
  });
}

export function getSubmissionReadiness(
  request: WorkRequestSubmissionData
): SubmissionReadiness {
  const errors: string[] = [];
  const couponWorkbookUploads = request.promoUploads.filter((upload) => upload.kind === "COUPON_PROMO");
  const incrementalPromoUploads = request.promoUploads.filter((upload) => upload.kind === "INCREMENTAL_PROMO");
  const openStockItems = request.workRequestItems
    .map((item) => item.sku)
    .filter((sku): sku is NonNullable<typeof sku> => Boolean(sku));

  const itemCounts = {
    openStock: openStockItems.length,
    coupons: request.coupons.length + couponWorkbookUploads.length,
    promoUploads: incrementalPromoUploads.length,
    emailRequests: request.emailRequest ? 1 : 0,
    smsNotifications: request.smsNotification ? 1 : 0,
    whatsappRequests: request.whatsappRequest ? 1 : 0,
    generalWebRequests: request.generalWebRequests.length,
    pdpRequests: request.pdpRequests.length,
    growUpdates: request.growUpdates.length,
    total:
      openStockItems.length +
      request.coupons.length +
      couponWorkbookUploads.length +
      incrementalPromoUploads.length +
      (request.emailRequest ? 1 : 0) +
      (request.smsNotification ? 1 : 0) +
      (request.whatsappRequest ? 1 : 0) +
      request.generalWebRequests.length +
      request.pdpRequests.length +
      request.growUpdates.length,
  };

  if (!request.title?.trim()) errors.push("Request title is required.");
  if (!request.requesterName?.trim()) errors.push("Requester name is required.");
  if (!request.requesterEmail?.trim()) errors.push("Requester email is required.");
  if (itemCounts.total === 0) errors.push("Add at least one work item before submitting.");

  openStockItems.forEach((sku) => {
    if (!sku.sku.trim()) errors.push("Each SKU Request needs a SKU value.");
    if (sku.content.length === 0) {
      errors.push(`SKU Request ${sku.sku || sku.id} needs at least one culture entry.`);
    }
    sku.content.forEach((culture) => {
      if (!culture.productName.trim()) {
        errors.push(`SKU Request ${sku.sku || sku.id} is missing a product name for ${culture.culture}.`);
      }
    });
  });

  request.coupons.forEach((coupon) => {
    if (!coupon.couponCode.trim()) errors.push("Each coupon request needs a coupon code.");
    if (coupon.cultures.length === 0) {
      errors.push(`Coupon ${coupon.couponCode || coupon.id} needs at least one culture.`);
    }
    if (coupon.markets.length === 0) {
      errors.push(`Coupon ${coupon.couponCode || coupon.id} needs at least one market.`);
    }
  });

  [...couponWorkbookUploads, ...incrementalPromoUploads].forEach((upload) => {
    if (!upload.fileName.trim() || !upload.storagePath.trim()) {
      errors.push("Each promo upload needs a stored file.");
    }
  });

  if (request.emailRequest) {
    if (!request.emailRequest.emailName.trim()) errors.push("Email request form name is required.");
    if (!request.emailRequest.subject.trim()) errors.push("Email request subject is required.");
  }

  if (request.smsNotification) {
    if (!request.smsNotification.campaignName.trim()) errors.push("SMS / Push Campaign name is required.");
    const needsSms = request.smsNotification.deliveryMethod !== "PUSH";
    const needsPush = request.smsNotification.deliveryMethod !== "SMS";
    if (needsSms && !request.smsNotification.bodyCopy.trim()) errors.push("SMS body copy is required.");
    if (needsPush && !request.smsNotification.pushBodyCopy?.trim()) errors.push("Push notification body copy is required.");
    if (needsSms && request.smsNotification.bodyCopy.length > 160) errors.push("SMS body copy must be 160 characters or fewer.");
    if (needsPush && (request.smsNotification.pushBodyCopy?.length ?? 0) > 160) errors.push("Push notification body copy must be 160 characters or fewer.");
  }

  if (request.whatsappRequest) {
    if (!request.whatsappRequest.messageName.trim()) errors.push("MX WhatsApp request message name is required.");
    if (!request.whatsappRequest.bodyCopy.trim()) errors.push("MX WhatsApp request body copy is required.");
  }

  request.generalWebRequests.forEach((item) => {
    if (!item.title.trim()) errors.push("Each General Web Request needs a title.");
  });

  request.pdpRequests.forEach((item) => {
    if (!item.title.trim()) errors.push("Each Detail Page Request needs a title.");
  });

  request.growUpdates.forEach((grow) => {
    const hasAnyText = grow.banners.some((banner) =>
      banner.content.some((c) => c.text?.trim())
    );
    if (!hasAnyText) {
      errors.push("Each GROW update needs banner text in at least one slot.");
    }
  });

  return {
    isReady: errors.length === 0,
    errors,
    itemCounts,
  };
}

export function getDisplaySubmissionStatus(
  status: WorkRequestSubmissionStatus,
  readiness: SubmissionReadiness
): WorkRequestSubmissionStatus {
  if (status === "DRAFT" && readiness.isReady) return "READY_TO_SUBMIT";
  return status;
}

export function buildSubmissionPayload(
  request: WorkRequestSubmissionData,
  sourceUrl: string
): SubmissionPayload {
  const appBaseUrl = sourceUrl.replace(/\/workRequest\/\d+$/, "");
  const couponWorkbookUploads = request.promoUploads.filter((upload) => upload.kind === "COUPON_PROMO");
  const incrementalPromoUploads = request.promoUploads.filter((upload) => upload.kind === "INCREMENTAL_PROMO");
  const openStockItems = request.workRequestItems
    .map((item) => item.sku)
    .filter((sku): sku is NonNullable<typeof sku> => Boolean(sku));

  const notesHtml = sanitizeRichTextHtml(request.notes);
  const notesText = richTextToPlainText(request.notes);
  const dueDate = request.dueDate?.toISOString() ?? null;
  const adoDueDate = dueDate?.slice(0, 10) ?? null;
  const requestTypes = getSubmissionRequestTypes(request);
  const workItems: SubmissionWorkItem[] = [
    ...openStockItems.map((sku) => ({
      type: "open-stock-sku" as const,
      summary: `SKU Request ${sku.sku}`,
      data: {
        sku: sku.sku,
        stamp: sku.stamp,
        offSaleMessage: sku.offSaleMessage,
        isPdpRequested: sku.isPdpRequested,
        pdpWorkRequest: sku.pdpWorkRequest,
        notes: sku.notes,
        content: sku.content.map((culture) => ({
          culture: culture.culture,
          productName: culture.productName,
          shortDescription: culture.shortDescription,
          longDescription: culture.longDescription,
          savingsAmount: culture.savingsAmount.toString(),
          onSaleDate: culture.onSaleDate?.toISOString() ?? null,
          offSaleDate: culture.offSaleDate?.toISOString() ?? null,
          unitOfMeasureTitle: culture.unitOfMeasureTitle,
          unitOfMeasureValue: culture.unitOfMeasureValue,
        })),
        accessories: sku.accessories.map((item) => item.accessorySku),
        recommendedProducts: sku.recommendedProducts.map((item) => item.recommendedSku),
        categorySuggestions: sku.categorySuggestions
          ? sku.categorySuggestions.split(/\r?\n/).filter(Boolean)
          : [],
        dietaryNeedFacets: sku.dietaryNeedFacets
          ? sku.dietaryNeedFacets.split(/\r?\n/).filter(Boolean)
          : [],
      },
    })),
    ...request.coupons.map((coupon) => ({
      type: "coupon-promo" as const,
      summary: `Coupon / Promo ${coupon.couponCode}`,
      data: {
        couponCode: coupon.couponCode,
        cultures: coupon.cultures.map((culture) => ({
          cultureCode: culture.cultureCode,
          name: culture.name,
          shortDescription: culture.shortDescription,
        })),
        markets: coupon.markets.map((market) => ({
          market: market.market,
          savings: market.savings?.toString() ?? null,
          currency: market.currency,
        })),
      },
    })),
    ...couponWorkbookUploads.map((upload) => ({
      type: "coupon-promo" as const,
      summary: `Coupon / Promo workbook ${upload.fileName}`,
      data: {
        kind: upload.kind,
        fileName: upload.fileName,
        mimeType: upload.mimeType,
        sizeBytes: upload.sizeBytes,
        downloadUrl: `${appBaseUrl}/api/workRequest/${request.id}/promotions/${upload.id}/download`,
        uploadedAt: upload.uploadedAt.toISOString(),
      },
    })),
    ...incrementalPromoUploads.map((upload) => ({
      type: "upload-promo" as const,
      summary: `Incremental promo upload ${upload.fileName}`,
      data: {
        kind: upload.kind,
        fileName: upload.fileName,
        mimeType: upload.mimeType,
        sizeBytes: upload.sizeBytes,
        downloadUrl: `${appBaseUrl}/api/workRequest/${request.id}/promotions/${upload.id}/download`,
        uploadedAt: upload.uploadedAt.toISOString(),
      },
    })),
    ...(request.emailRequest
      ? [
          {
            type: "email-campaign" as const,
            summary: `Email Request Form ${request.emailRequest.emailName}`,
            data: {
              emailName: request.emailRequest.emailName,
              requestorName: request.emailRequest.requestorName,
              sendDate: request.emailRequest.sendDate?.toISOString() ?? null,
              subject: request.emailRequest.subject,
              preheader: request.emailRequest.preheader,
              bodyCopy: request.emailRequest.bodyCopy,
              bodyText: richTextToPlainText(request.emailRequest.bodyCopy) || null,
              bodyImages: extractRichTextImages(request.emailRequest.bodyCopy),
              deptBilled: request.emailRequest.deptBilled,
              sendList: request.emailRequest.sendList,
              sendFrom: request.emailRequest.sendFrom,
              sendBasedOnCustomerPreferences: request.emailRequest.sendBasedOnCustomerPreferences,
              markets: request.emailRequest.markets.map((market) => market.market),
              cultures: request.emailRequest.cultures.map((culture) => culture.cultureCode),
              assets: request.emailRequest.assets.map((asset) => ({
                imagePath: asset.imagePath,
                linkTo: asset.linkTo,
                orderIndex: asset.orderIndex,
              })),
              sendListAttachments: request.emailRequest.sendListAttachments.map((attachment) => ({
                id: attachment.id,
                fileName: attachment.fileName,
                mimeType: attachment.mimeType,
                sizeBytes: attachment.sizeBytes,
                downloadUrl: `${appBaseUrl}/api/workRequest/${request.id}/emailRequest/sendListAttachments/${attachment.id}/download`,
                uploadedAt: attachment.uploadedAt.toISOString(),
              })),
            },
          },
        ]
      : []),
    ...(request.smsNotification
      ? [
          {
            type: "sms-notification" as const,
            summary: `SMS / Push Campaign ${request.smsNotification.campaignName}`,
            data: {
              campaignName: request.smsNotification.campaignName,
              deliveryMethod: request.smsNotification.deliveryMethod,
              requestorName: request.smsNotification.requestorName,
              sendDate: request.smsNotification.sendDate?.toISOString() ?? null,
              sendList: request.smsNotification.sendList,
              smsNeeded: request.smsNotification.smsNeeded,
              title: request.smsNotification.title,
              subtitle: request.smsNotification.subtitle,
              bodyCopy: request.smsNotification.bodyCopy,
              characterCount: request.smsNotification.bodyCopy.length,
              ctaLink: request.smsNotification.ctaLink,
              pushTitle: request.smsNotification.pushTitle,
              pushSubtitle: request.smsNotification.pushSubtitle,
              pushBodyCopy: request.smsNotification.pushBodyCopy,
              pushCtaLink: request.smsNotification.pushCtaLink,
              markets: request.smsNotification.markets.map((market) => market.market),
              cultures: request.smsNotification.cultures.map((culture) => culture.cultureCode),
              messageVariants: request.smsNotification.messageVariants.map((variant) => ({
                market: variant.market,
                title: variant.title,
                subtitle: variant.subtitle,
                bodyCopy: variant.bodyCopy,
                characterCount: variant.bodyCopy.length,
                ctaLink: variant.ctaLink,
                pushTitle: variant.pushTitle,
                pushSubtitle: variant.pushSubtitle,
                pushBodyCopy: variant.pushBodyCopy,
                pushCtaLink: variant.pushCtaLink,
              })),
              sendListAttachments: request.smsNotification.sendListAttachments.map((attachment) => ({
                id: attachment.id,
                fileName: attachment.fileName,
                mimeType: attachment.mimeType,
                sizeBytes: attachment.sizeBytes,
                downloadUrl: `${appBaseUrl}/api/workRequest/${request.id}/smsNotification/sendListAttachments/${attachment.id}/download`,
                uploadedAt: attachment.uploadedAt.toISOString(),
              })),
            },
          },
        ]
      : []),
    ...(request.whatsappRequest
      ? [
          {
            type: "whatsapp-request" as const,
            summary: `MX WhatsApp Request ${request.whatsappRequest.messageName}`,
            data: {
              messageName: request.whatsappRequest.messageName,
              messageTitle: request.whatsappRequest.messageTitle,
              requestorName: request.whatsappRequest.requestorName,
              sendDate: request.whatsappRequest.sendDate?.toISOString() ?? null,
              country: request.whatsappRequest.country,
              language: request.whatsappRequest.language,
              departmentBilled: request.whatsappRequest.departmentBilled,
              sendList: request.whatsappRequest.sendList,
              attributes: request.whatsappRequest.attributes,
              bodyCopy: request.whatsappRequest.bodyCopy,
              autoReplyMessage: request.whatsappRequest.autoReplyMessage,
              imageHeadline: request.whatsappRequest.imageHeadline,
              imageInstructions: request.whatsappRequest.imageInstructions,
              imagePath: request.whatsappRequest.imagePath,
              cta: request.whatsappRequest.cta,
              linkTo: request.whatsappRequest.linkTo,
              acceptedKeywords: request.whatsappRequest.acceptedKeywords,
              internalNotes: request.whatsappRequest.internalNotes,
              markets: request.whatsappRequest.markets.map((market) => market.market),
              cultures: request.whatsappRequest.cultures.map((culture) => culture.cultureCode),
              sendListAttachments: request.whatsappRequest.sendListAttachments.map((attachment) => ({
                id: attachment.id,
                fileName: attachment.fileName,
                mimeType: attachment.mimeType,
                sizeBytes: attachment.sizeBytes,
                downloadUrl: `${appBaseUrl}/api/workRequest/${request.id}/whatsappRequest/sendListAttachments/${attachment.id}/download`,
                uploadedAt: attachment.uploadedAt.toISOString(),
              })),
            },
          },
        ]
      : []),
    ...request.generalWebRequests.map((item) => ({
      type: "general-web-request" as const,
      summary: `General Web Request ${item.title}`,
      data: {
        title: item.title,
        detailsHtml: sanitizeRichTextHtml(item.detailsHtml) || null,
        detailsText: richTextToPlainText(item.detailsHtml) || null,
        detailsImages: extractRichTextImages(item.detailsHtml),
        imagePaths: splitLines(item.imagePaths),
        attachments: item.attachments.map((attachment) => ({
          id: attachment.id,
          fileName: attachment.fileName,
          mimeType: attachment.mimeType,
          sizeBytes: attachment.sizeBytes,
          downloadUrl: `${appBaseUrl}/api/workRequest/${request.id}/generalWeb/${item.id}/attachments/${attachment.id}/download`,
          uploadedAt: attachment.uploadedAt.toISOString(),
        })),
        createdAt: item.createdAt.toISOString(),
        updatedAt: item.updatedAt.toISOString(),
      },
    })),
    ...request.pdpRequests.map((item) => ({
      type: "pdp-request" as const,
      summary: `Detail Page Request ${item.sku || item.title}`,
      data: {
        title: item.title,
        sku: item.sku,
        productName: item.productName,
        requestType: item.requestType,
        markets: parsePdpList(item.markets),
        cultures: parsePdpList(item.cultures),
        existingPdpUrl: item.existingPdpUrl,
        referenceUrl: item.referenceUrl,
        designLink: item.designLink,
        useSameAsUs: item.useSameAsUs,
        pageSectionsHtml: sanitizeRichTextHtml(item.pageSectionsHtml) || null,
        pageSectionsText: richTextToPlainText(item.pageSectionsHtml) || null,
        pageSectionImages: extractRichTextImages(item.pageSectionsHtml),
        notes: item.notes,
        attachments: item.attachments.map((attachment) => ({
          id: attachment.id,
          fileName: attachment.fileName,
          mimeType: attachment.mimeType,
          sizeBytes: attachment.sizeBytes,
          downloadUrl: `${appBaseUrl}/api/workRequest/${request.id}/pdpRequest/${item.id}/attachments/${attachment.id}/download`,
          uploadedAt: attachment.uploadedAt.toISOString(),
        })),
        createdAt: item.createdAt.toISOString(),
        updatedAt: item.updatedAt.toISOString(),
      },
    })),
    ...request.growUpdates.map((grow) => ({
      type: "grow-update" as const,
      summary: `GROW Update (${grow.banners.length} slots)`,
      data: {
        goLiveStart: grow.goLiveStart?.toISOString() ?? null,
        goLiveEnd: grow.goLiveEnd?.toISOString() ?? null,
        designLink: grow.designLink,
        notes: grow.notes,
        banners: grow.banners
          .slice()
          .sort((a, b) => a.position - b.position)
          .map((banner) => ({
            page: banner.page,
            slotKey: banner.slotKey,
            position: banner.position,
            size: banner.size,
            ctaLabel: banner.ctaLabel,
            linkDirection: banner.linkDirection,
            imageInfo: banner.imageInfo,
            imagePath: banner.imagePath,
            text: Object.fromEntries(
              banner.content.map((c) => [c.locale, c.text ?? ""])
            ),
          })),
        updatedAt: grow.updatedAt.toISOString(),
      },
    })),
  ];

  return {
    requestId: request.id,
    title: request.title,
    requester: {
      name: request.requesterName,
      email: request.requesterEmail,
    },
    adoFields: {
      country: request.country,
      department: request.department,
      channel: request.channel,
      linkUrl: sourceUrl,
      startDate: adoDueDate,
      goLiveDate: adoDueDate,
      endDate: null,
      requestType: requestTypes.length === 1 ? requestTypes[0] : null,
      requestTypes,
    },
    dueDate,
    adoDueDate,
    adoDescriptionHtml: buildAdoDescriptionHtml({
      requestId: request.id,
      requesterName: request.requesterName,
      requesterEmail: request.requesterEmail,
      sharedContacts: request.contacts,
      dueDate: adoDueDate,
      sourceUrl,
      notesHtml,
      workItems,
    }),
    notes: notesText || null,
    notesHtml: notesHtml || null,
    notesText: notesText || null,
    notesImages: extractRichTextImages(request.notes),
    sourceUrl,
    workItems,
  };
}

export function parsePowerAutomateResponse(value: unknown) {
  const response = value && typeof value === "object" ? (value as Record<string, unknown>) : {};

  return {
    adoWorkRequestId:
      readString(response.adoWorkRequestId) ??
      readString(response.id) ??
      readString(response.workItemId),
    adoWorkRequestUrl:
      readString(response.adoWorkRequestUrl) ??
      readString(response.url) ??
      readString(response.workItemUrl),
    powerAutomateRunId:
      readString(response.powerAutomateRunId) ??
      readString(response.runId) ??
      readString(response.workflowRunId),
    userStory:
      readString(response.userStory) ??
      readString(response.userStoryId) ??
      readString(response.adoUserStoryId) ??
      readString(response.adoUserStory) ??
      readString(response.createdUserStoryId),
    adoState: readAdoState(response),
    adoStateReason: readAdoStateReason(response),
  };
}

export function parseAdoStatusResponse(value: unknown) {
  const response = value && typeof value === "object" ? (value as Record<string, unknown>) : {};

  return {
    adoWorkRequestId:
      readString(response.adoWorkRequestId) ??
      readString(response.id) ??
      readString(response.workItemId),
    adoWorkRequestUrl:
      readString(response.adoWorkRequestUrl) ??
      readString(response.url) ??
      readString(response.workItemUrl),
    powerAutomateRunId:
      readString(response.powerAutomateRunId) ??
      readString(response.runId) ??
      readString(response.workflowRunId),
    adoState: readAdoState(response),
    adoStateReason: readAdoStateReason(response),
  };
}

export function getRequestSourceUrl(request: Request, workRequestId: number) {
  const configuredBaseUrl =
    process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || new URL(request.url).origin;
  return `${configuredBaseUrl.replace(/\/$/, "")}/workRequest/${workRequestId}`;
}

export function buildFailedSubmissionUpdate(error: string): Prisma.WorkRequestUpdateInput {
  return {
    submissionStatus: "SUBMISSION_FAILED",
    submissionError: error,
  };
}

function readString(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function readAdoState(response: Record<string, unknown>) {
  const fields = readRecord(response.fields);
  return (
    readString(response.adoState) ??
    readString(response.state) ??
    readString(fields?.["System.State"])
  );
}

function readAdoStateReason(response: Record<string, unknown>) {
  const fields = readRecord(response.fields);
  return (
    readString(response.adoStateReason) ??
    readString(response.stateReason) ??
    readString(response.reason) ??
    readString(fields?.["System.Reason"])
  );
}

function readRecord(value: unknown) {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function getSubmissionRequestTypes(request: WorkRequestSubmissionData) {
  const types: string[] = [];
  const couponWorkbookUploads = request.promoUploads.filter((upload) => upload.kind === "COUPON_PROMO");
  const incrementalPromoUploads = request.promoUploads.filter((upload) => upload.kind === "INCREMENTAL_PROMO");
  const hasOpenStock = request.workRequestItems.some((item) => Boolean(item.sku));

  if (hasOpenStock) types.push("SKU Request");
  if (request.coupons.length > 0 || couponWorkbookUploads.length > 0) types.push("Coupon / Promo");
  if (incrementalPromoUploads.length > 0) types.push("Incremental Promo");
  if (request.emailRequest) types.push("Email");
  if (request.smsNotification) types.push("SMS / Push Campaign");
  if (request.whatsappRequest) types.push("MX WhatsApp Request Form");
  if (request.generalWebRequests.length > 0) types.push("General Web Request");
  if (request.pdpRequests.length > 0) types.push("Detail Page Request");
  if (request.growUpdates.length > 0) types.push("GROW Update");

  return types;
}

function buildAdoDescriptionHtml({
  requestId,
  requesterName,
  requesterEmail,
  sharedContacts,
  dueDate,
  sourceUrl,
  notesHtml,
  workItems,
}: {
  requestId: number;
  requesterName: string | null;
  requesterEmail: string | null;
  sharedContacts: Array<{
    name: string | null;
    email: string;
  }>;
  dueDate: string | null;
  sourceUrl: string;
  notesHtml: string;
  workItems: AdoWorkItemSummary[];
}) {
  const requester = [requesterName, requesterEmail ? `&lt;${escapeHtml(requesterEmail)}&gt;` : null]
    .filter(Boolean)
    .join(" ");
  const sharedContactText = sharedContacts
    .map((contact) => formatContact(contact.name, contact.email))
    .filter(Boolean)
    .join("; ");

  return [
    `<p><strong>Requester:</strong> ${requester || "Not provided"}</p>`,
    sharedContactText
      ? `<p><strong>Shared Contacts:</strong> ${sharedContactText}</p>`
      : "",
    dueDate ? `<p><strong>Due date:</strong> ${escapeHtml(dueDate)}</p>` : "",
    `<p><strong>Source request:</strong> <a href="${escapeHtml(sourceUrl)}">Open request in app</a></p>`,
    `<p><strong>Request ID:</strong> ${requestId}</p>`,
    notesHtml ? `<hr />${notesHtml}` : "",
    `<hr />${renderSubmittedWorkItemsHtml(workItems)}`,
  ]
    .filter(Boolean)
    .join("");
}

function formatContact(name: string | null, email: string) {
  const cleanName = name?.trim();
  const cleanEmail = email.trim();

  if (cleanName && cleanEmail) return `${escapeHtml(cleanName)} &lt;${escapeHtml(cleanEmail)}&gt;`;
  if (cleanEmail) return escapeHtml(cleanEmail);
  return "";
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function splitLines(value: string | null | undefined) {
  return (value ?? "")
    .split(/\r?\n|,/)
    .map((line) => line.trim())
    .filter(Boolean);
}
