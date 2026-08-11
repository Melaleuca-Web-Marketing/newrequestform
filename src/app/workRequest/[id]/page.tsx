import { notFound } from "next/navigation";
import type { Prisma } from "@prisma/client";
import prisma from "../../../../lib/prisma";
import WorkRequestPageClient, {
  type WorkRequestPageInitialData,
} from "./WorkRequestPageClient";
import type { OpenStockDTO } from "@/components/openStock/OpenStockTypes";
import {
  getDisplaySubmissionStatus,
  getSubmissionReadiness,
  loadWorkRequestForSubmission,
} from "@/lib/workRequestSubmission";
import { getCurrentRequestAccess } from "@/lib/workRequestAccess.server";
import { canAccessWorkRequest } from "@/lib/workRequestAccess";
import { getWorkRequestActivities } from "@/lib/workRequestActivity";
import { getRevisionSyncSummary } from "@/lib/workRequestRevisionSync";
import { getCachedAdoRelatedItems } from "@/lib/adoRelatedItemsCache";
import { getWorkRequestUpdateApprovalWarningDays } from "@/lib/workRequestUpdatePolicy";

type PageProps = {
  params: Promise<{ id: string }>;
};

export const dynamic = "force-dynamic";

type WorkRequestWithContacts = Prisma.WorkRequestGetPayload<{
  include: { contacts: true };
}>;

function serializeWorkRequest(
  request: WorkRequestWithContacts
): WorkRequestPageInitialData["request"] {
  const { contacts, ...baseRequest } = request;

  return {
    ...baseRequest,
    createdAt: request.createdAt.toISOString(),
    updatedAt: request.updatedAt.toISOString(),
    dueDate: request.dueDate?.toISOString() ?? null,
    draftSubmittedAt: request.draftSubmittedAt?.toISOString() ?? null,
    submittedAt: request.submittedAt?.toISOString() ?? null,
    adoStateUpdatedAt: request.adoStateUpdatedAt?.toISOString() ?? null,
    requestStatusChangedAt: request.requestStatusChangedAt?.toISOString() ?? null,
    contacts: contacts.map((contact) => ({
      ...contact,
      createdAt: contact.createdAt.toISOString(),
    })),
  };
}

export default async function WorkRequestPage({ params }: PageProps) {
  const { id } = await params;
  const workRequestId = Number(id);

  if (!Number.isInteger(workRequestId) || workRequestId <= 0) {
    notFound();
  }

  const currentAccess = await getCurrentRequestAccess();
  const request = await prisma.workRequest.findUnique({
    where: { id: workRequestId },
    include: { contacts: true },
  });

  if (
    !request ||
    !canAccessWorkRequest(
      request,
      currentAccess.email,
      currentAccess.canViewAllRequests
    )
  ) {
    notFound();
  }

  const submissionRequestPromise = loadWorkRequestForSubmission(workRequestId);
  const activitiesPromise = getWorkRequestActivities(workRequestId).then((activities) =>
    activities.map((activity) => ({
      ...activity,
      createdAt: activity.createdAt.toISOString(),
    }))
  );
  const revisionSyncSummaryPromise = getRevisionSyncSummary(workRequestId);
  const adoRelatedItemsPromise = getCachedAdoRelatedItems(workRequestId);
  const workItemStatusesPromise = prisma.workItemStatus
    .findMany({
      where: { workRequestId },
      orderBy: { updatedAt: "desc" },
    })
    .then((statuses) =>
      statuses.map((status) => ({
        ...status,
        createdAt: status.createdAt.toISOString(),
        updatedAt: status.updatedAt.toISOString(),
        statusChangedAt: status.statusChangedAt?.toISOString() ?? null,
      }))
    );

  const skusPromise = prisma.openStock
    .findMany({
      where: { workRequestItem: { workRequestId } },
      include: {
        recommendedProducts: true,
        accessories: true,
        content: true,
      },
    })
    .then(async (items) => {
      const revisionVersions = items.length
        ? await prisma.workItemRevision.groupBy({
            by: ["entityId"],
            where: {
              workRequestId,
              entityType: "open-stock-sku",
              entityId: { in: items.map((item) => String(item.id)) },
            },
            _max: { version: true },
          })
        : [];
      const versionByEntityId = new Map(
        revisionVersions.map((revision) => [
          revision.entityId,
          revision._max.version ?? 1,
        ])
      );

      return items.map((s) => ({
          ...s,
          createdAt: s.createdAt.toISOString(),
          updatedAt: s.updatedAt.toISOString(),
          content: s.content.map((c) => ({
            ...c,
            onSaleDate: c.onSaleDate?.toISOString() ?? null,
            offSaleDate: c.offSaleDate?.toISOString() ?? null,
            savingsAmount: c.savingsAmount.toString(),
          })),
          history: [],
          currentVersion: versionByEntityId.get(String(s.id)) ?? 1,
        })) as unknown as OpenStockDTO[];
    });

  const couponsPromise = prisma.coupon
    .findMany({
      where: { workRequestId },
      orderBy: { createdAt: "desc" },
      include: { cultures: true, markets: true },
    })
    .then((coupons) =>
      coupons.map((coupon) => ({
        ...coupon,
        createdAt: coupon.createdAt.toISOString(),
        updatedAt: coupon.updatedAt.toISOString(),
        markets: coupon.markets.map((market) => ({
          ...market,
          savings: market.savings?.toString(),
        })),
      }))
    );

  const promoUploadsPromise = prisma.promotionUpload
    .findMany({
      where: { workRequestId },
      orderBy: { uploadedAt: "desc" },
    })
    .then((uploads) =>
      uploads.map((upload) => ({
        ...upload,
        uploadedAt: upload.uploadedAt.toISOString(),
      }))
    );

  const generalWebRequestsPromise = prisma.generalWebRequest
    .findMany({
      where: { workRequestId },
      orderBy: { createdAt: "desc" },
      include: { attachments: { orderBy: { uploadedAt: "desc" } } },
    })
    .then((items) =>
      items.map((item) => ({
        ...item,
        createdAt: item.createdAt.toISOString(),
        updatedAt: item.updatedAt.toISOString(),
        attachments: item.attachments.map((attachment) => ({
          ...attachment,
          uploadedAt: attachment.uploadedAt.toISOString(),
        })),
      }))
    );

  const pdpRequestsPromise = prisma.pdpRequest
    .findMany({
      where: { workRequestId },
      orderBy: { createdAt: "desc" },
      include: { attachments: { orderBy: { uploadedAt: "desc" } } },
    })
    .then((items) =>
      items.map((item) => ({
        ...item,
        createdAt: item.createdAt.toISOString(),
        updatedAt: item.updatedAt.toISOString(),
        attachments: item.attachments.map((attachment) => ({
          ...attachment,
          uploadedAt: attachment.uploadedAt.toISOString(),
        })),
      }))
    );

  const growUpdatesPromise = prisma.growUpdate
    .findMany({
      where: { workRequestId },
      orderBy: { createdAt: "desc" },
      include: { banners: { include: { content: true }, orderBy: { position: "asc" } } },
    })
    .then((items) =>
      items.map((item) => ({
        id: item.id,
        createdAt: item.createdAt.toISOString(),
        updatedAt: item.updatedAt.toISOString(),
        bannerCount: item.banners.length,
        filledCount: item.banners.filter((b) => b.content.some((c) => c.text?.trim())).length,
      }))
    );

  const emailRequestPromise = prisma.emailRequest
    .findUnique({
      where: { workRequestId },
      include: {
        markets: true,
        cultures: true,
        assets: { orderBy: { orderIndex: "asc" } },
        sendListAttachments: { orderBy: { uploadedAt: "desc" } },
      },
    })
    .then((emailRequest) =>
      emailRequest
        ? {
            ...emailRequest,
            sendDate: emailRequest.sendDate?.toISOString(),
            sendListAttachments: emailRequest.sendListAttachments.map((attachment) => ({
              ...attachment,
              uploadedAt: attachment.uploadedAt.toISOString(),
            })),
          }
        : null
    );

  const smsNotificationPromise = prisma.smsNotification
    .findUnique({
      where: { workRequestId },
      include: {
        markets: true,
        cultures: true,
        messageVariants: { orderBy: { market: "asc" } },
        sendListAttachments: { orderBy: { uploadedAt: "desc" } },
      },
    })
    .then((smsNotification) =>
      smsNotification
        ? {
            ...smsNotification,
            sendDate: smsNotification.sendDate?.toISOString(),
            sendListAttachments: smsNotification.sendListAttachments.map((attachment) => ({
              ...attachment,
              uploadedAt: attachment.uploadedAt.toISOString(),
            })),
          }
        : null
    );

  const whatsappRequestPromise = prisma.whatsappRequest
    .findUnique({
      where: { workRequestId },
      include: {
        markets: true,
        cultures: true,
        sendListAttachments: { orderBy: { uploadedAt: "desc" } },
      },
    })
    .then((whatsappRequest) =>
      whatsappRequest
        ? {
            ...whatsappRequest,
            sendDate: whatsappRequest.sendDate?.toISOString(),
            sendListAttachments: whatsappRequest.sendListAttachments.map((attachment) => ({
              ...attachment,
              uploadedAt: attachment.uploadedAt.toISOString(),
            })),
          }
        : null
    );

  const [
    submissionRequest,
    skus,
    coupons,
    promoUploads,
    generalWebRequests,
    pdpRequests,
    growUpdates,
    emailRequest,
    smsNotification,
    whatsappRequest,
    activities,
    revisionSyncSummary,
    workItemStatuses,
    adoRelatedItems,
  ] =
    await Promise.all([
      submissionRequestPromise,
      skusPromise,
      couponsPromise,
      promoUploadsPromise,
      generalWebRequestsPromise,
      pdpRequestsPromise,
      growUpdatesPromise,
      emailRequestPromise,
      smsNotificationPromise,
      whatsappRequestPromise,
      activitiesPromise,
      revisionSyncSummaryPromise,
      workItemStatusesPromise,
      adoRelatedItemsPromise,
    ]);

  if (!submissionRequest) {
    notFound();
  }

  const submissionReadiness = getSubmissionReadiness(submissionRequest);

  return (
    <WorkRequestPageClient
      initialData={{
        request: serializeWorkRequest(request),
        skus,
        coupons,
        promoUploads,
        generalWebRequests,
        pdpRequests,
        growUpdates,
        emailRequest,
        smsNotification,
        whatsappRequest,
        submissionReadiness,
        displaySubmissionStatus: getDisplaySubmissionStatus(
          request.submissionStatus,
          submissionReadiness
        ),
        canManageStatuses: currentAccess.canViewAllRequests,
        workItemStatuses,
        activities,
        revisionSyncSummary,
        adoRelatedItems,
        updateApprovalWarningDays: getWorkRequestUpdateApprovalWarningDays(),
      }}
    />
  );
}
