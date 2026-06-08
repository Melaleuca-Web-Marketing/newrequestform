import { DashboardTable } from "@/components/dashboard/DashboardTable";
import type { DashboardRequest } from "@/components/dashboard/types";
import { getRevisionSyncSummary } from "@/lib/workRequestRevisionSync";
import prisma from "../../lib/prisma";

export default async function Home() {
  const workRequests = await prisma.workRequest.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: {
          workRequestItems: true,
          coupons: true,
          promoUploads: true,
        },
      },
      emailRequest: {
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
    },
  });

  const dashboardRequests: DashboardRequest[] = await Promise.all(
    workRequests.map(async (request) => {
      const {
        _count,
        emailRequest,
        activities,
        ...workRequest
      } = request;
      const itemCounts = {
        openStock: _count.workRequestItems,
        coupons: _count.coupons,
        promoUploads: _count.promoUploads,
        emailRequests: emailRequest ? 1 : 0,
        total:
          _count.workRequestItems +
          _count.coupons +
          _count.promoUploads +
          (emailRequest ? 1 : 0),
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

  return <DashboardTable data={dashboardRequests} />;
}

function formatItemSummary(counts: DashboardRequest["itemCounts"]) {
  const parts = [
    counts.openStock > 0 && `${counts.openStock} Open Stock`,
    counts.coupons > 0 && `${counts.coupons} Coupon${counts.coupons === 1 ? "" : "s"}`,
    counts.promoUploads > 0 && `${counts.promoUploads} Upload${counts.promoUploads === 1 ? "" : "s"}`,
    counts.emailRequests > 0 && `${counts.emailRequests} Email`,
  ].filter(Boolean);

  return parts.length ? parts.join(", ") : "No work items";
}
