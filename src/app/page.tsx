import { DashboardTable } from "@/components/dashboard/DashboardTable";
import type { DashboardRequest } from "@/components/dashboard/types";
import { getCurrentRequestAccess } from "@/lib/workRequestAccess.server";
import { workRequestVisibilityWhere } from "@/lib/workRequestAccess";
import { getRevisionSyncSummary } from "@/lib/workRequestRevisionSync";
import prisma from "../../lib/prisma";

export const dynamic = "force-dynamic";

export default async function Home() {
  const currentAccess = await getCurrentRequestAccess();
  const workRequests = await prisma.workRequest.findMany({
    where: workRequestVisibilityWhere(
      currentAccess.email,
      currentAccess.canViewAllRequests
    ),
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: {
          workRequestItems: true,
          coupons: true,
          generalWebRequests: true,
          pdpRequests: true,
          growUpdates: true,
        },
      },
      promoUploads: {
        select: { kind: true },
      },
      emailRequest: {
        select: { id: true },
      },
      smsNotification: {
        select: { id: true },
      },
      whatsappRequest: {
        select: { id: true },
      },
      activities: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          title: true,
          action: true,
          entityType: true,
          createdAt: true,
        },
      },
      contacts: {
        select: {
          email: true,
        },
      },
    },
  });

  const dashboardRequests: DashboardRequest[] = await Promise.all(
    workRequests.map(async (request) => {
      const {
        _count,
        promoUploads,
        emailRequest,
        smsNotification,
        whatsappRequest,
        activities,
        ...workRequest
      } = request;
      const couponWorkbookCount = promoUploads.filter((upload) => upload.kind === "COUPON_PROMO").length;
      const incrementalPromoUploadCount = promoUploads.filter((upload) => upload.kind === "INCREMENTAL_PROMO").length;
      const itemCounts = {
        openStock: _count.workRequestItems,
        coupons: _count.coupons + couponWorkbookCount,
        promoUploads: incrementalPromoUploadCount,
        emailRequests: emailRequest ? 1 : 0,
        smsNotifications: smsNotification ? 1 : 0,
        whatsappRequests: whatsappRequest ? 1 : 0,
        generalWebRequests: _count.generalWebRequests,
        pdpRequests: _count.pdpRequests,
        growUpdates: _count.growUpdates,
        total:
          _count.workRequestItems +
          _count.coupons +
          couponWorkbookCount +
          incrementalPromoUploadCount +
          (emailRequest ? 1 : 0) +
          (smsNotification ? 1 : 0) +
          (whatsappRequest ? 1 : 0) +
          _count.generalWebRequests +
          _count.pdpRequests +
          _count.growUpdates,
      };
      const pendingSyncCount =
        request.submissionStatus === "SUBMITTED"
          ? (await getRevisionSyncSummary(request.id)).pendingCount
          : 0;
      const itemSummary = formatItemSummary(itemCounts);

      return {
        ...workRequest,
        itemCounts,
        itemSummary,
        lastActivity: activities[0] ?? null,
        pendingSyncCount,
        displayStatus:
          pendingSyncCount > 0 ? "PENDING_SYNC" : request.submissionStatus,
      };
    })
  );

  return (
    <DashboardTable
      data={dashboardRequests}
      canViewAllRequests={currentAccess.canViewAllRequests}
    />
  );
}

function formatItemSummary(counts: DashboardRequest["itemCounts"]) {
  const parts = [
    counts.openStock > 0 && `${counts.openStock} SKU Request`,
    counts.coupons > 0 && `${counts.coupons} Coupon${counts.coupons === 1 ? "" : "s"}`,
    counts.promoUploads > 0 && `${counts.promoUploads} Upload${counts.promoUploads === 1 ? "" : "s"}`,
    counts.emailRequests > 0 && `${counts.emailRequests} Email`,
    counts.smsNotifications > 0 && `${counts.smsNotifications} SMS`,
    counts.whatsappRequests > 0 && `${counts.whatsappRequests} WhatsApp`,
    counts.pdpRequests > 0 && `${counts.pdpRequests} Detail Page Request${counts.pdpRequests === 1 ? "" : "s"}`,
    counts.generalWebRequests > 0 && `${counts.generalWebRequests} General Web`,
    counts.growUpdates > 0 && `${counts.growUpdates} GROW Update${counts.growUpdates === 1 ? "" : "s"}`,
  ].filter(Boolean);

  return parts.length ? parts.join(", ") : "No work items";
}
