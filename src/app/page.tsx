import { DashboardTable } from "@/components/dashboard/DashboardTable";
import prisma from "../../lib/prisma";

export default async function Home() {
  const workRequests = await prisma.workRequest.findMany({
    orderBy: { createdAt: "desc" },
  });

  return <DashboardTable data={workRequests} />;
}
