import type { Prisma, WorkRequestSubmissionStatus } from "@prisma/client";
import prisma from "../../lib/prisma";

export type SubmissionReadiness = {
  isReady: boolean;
  errors: string[];
  itemCounts: {
    openStock: number;
    coupons: number;
    promoUploads: number;
    emailRequests: number;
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
  dueDate: string | null;
  notes: string | null;
  sourceUrl: string;
  workItems: Array<{
    type: "open-stock-sku" | "coupon-promo" | "upload-promo" | "email-campaign";
    summary: string;
    data: unknown;
  }>;
};

export type WorkRequestSubmissionData = NonNullable<
  Awaited<ReturnType<typeof loadWorkRequestForSubmission>>
>;

export const REQUEST_STATUS_LABELS: Record<WorkRequestSubmissionStatus, string> = {
  DRAFT: "Draft",
  READY_TO_SUBMIT: "Ready to submit",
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
      emailRequest: {
        include: {
          markets: true,
          cultures: true,
          assets: { orderBy: { orderIndex: "asc" } },
        },
      },
    },
  });
}

export function getSubmissionReadiness(
  request: WorkRequestSubmissionData
): SubmissionReadiness {
  const errors: string[] = [];
  const openStockItems = request.workRequestItems
    .map((item) => item.sku)
    .filter((sku): sku is NonNullable<typeof sku> => Boolean(sku));

  const itemCounts = {
    openStock: openStockItems.length,
    coupons: request.coupons.length,
    promoUploads: request.promoUploads.length,
    emailRequests: request.emailRequest ? 1 : 0,
    total:
      openStockItems.length +
      request.coupons.length +
      request.promoUploads.length +
      (request.emailRequest ? 1 : 0),
  };

  if (!request.title?.trim()) errors.push("Request title is required.");
  if (!request.requesterName?.trim()) errors.push("Requester name is required.");
  if (!request.requesterEmail?.trim()) errors.push("Requester email is required.");
  if (itemCounts.total === 0) errors.push("Add at least one work item before submitting.");

  openStockItems.forEach((sku) => {
    if (!sku.sku.trim()) errors.push("Each Open Stock SKU needs a SKU value.");
    if (sku.content.length === 0) {
      errors.push(`Open Stock SKU ${sku.sku || sku.id} needs at least one culture entry.`);
    }
    sku.content.forEach((culture) => {
      if (!culture.productName.trim()) {
        errors.push(`Open Stock SKU ${sku.sku || sku.id} is missing a product name for ${culture.culture}.`);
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

  request.promoUploads.forEach((upload) => {
    if (!upload.fileName.trim() || !upload.storagePath.trim()) {
      errors.push("Each promo upload needs a stored file.");
    }
  });

  if (request.emailRequest) {
    if (!request.emailRequest.emailName.trim()) errors.push("Email campaign name is required.");
    if (!request.emailRequest.subject.trim()) errors.push("Email campaign subject is required.");
  }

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
  const openStockItems = request.workRequestItems
    .map((item) => item.sku)
    .filter((sku): sku is NonNullable<typeof sku> => Boolean(sku));

  return {
    requestId: request.id,
    title: request.title,
    requester: {
      name: request.requesterName,
      email: request.requesterEmail,
    },
    dueDate: request.dueDate?.toISOString() ?? null,
    notes: request.notes,
    sourceUrl,
    workItems: [
      ...openStockItems.map((sku) => ({
        type: "open-stock-sku" as const,
        summary: `Open Stock SKU ${sku.sku}`,
        data: {
          sku: sku.sku,
          stamp: sku.stamp,
          offSaleMessage: sku.offSaleMessage,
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
      ...request.promoUploads.map((upload) => ({
        type: "upload-promo" as const,
        summary: `Incremental promo upload ${upload.fileName}`,
        data: {
          kind: upload.kind,
          fileName: upload.fileName,
          mimeType: upload.mimeType,
          sizeBytes: upload.sizeBytes,
          storagePath: upload.storagePath,
          uploadedAt: upload.uploadedAt.toISOString(),
        },
      })),
      ...(request.emailRequest
        ? [
            {
              type: "email-campaign" as const,
              summary: `Email Campaign ${request.emailRequest.emailName}`,
              data: {
                emailName: request.emailRequest.emailName,
                sendDate: request.emailRequest.sendDate?.toISOString() ?? null,
                subject: request.emailRequest.subject,
                preheader: request.emailRequest.preheader,
                bodyCopy: request.emailRequest.bodyCopy,
                deptBilled: request.emailRequest.deptBilled,
                sendList: request.emailRequest.sendList,
                sendFrom: request.emailRequest.sendFrom,
                markets: request.emailRequest.markets.map((market) => market.market),
                cultures: request.emailRequest.cultures.map((culture) => culture.cultureCode),
                assets: request.emailRequest.assets.map((asset) => ({
                  imagePath: asset.imagePath,
                  linkTo: asset.linkTo,
                  orderIndex: asset.orderIndex,
                })),
              },
            },
          ]
        : []),
    ],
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
