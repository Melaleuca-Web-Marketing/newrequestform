import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Plus } from "lucide-react";
import { DashboardTable } from "@/components/dashboard/DashboardTable";
import prisma from "../../lib/prisma";

export default async function Home() {
  const workRequests = await prisma.workRequest.findMany({
    orderBy: { createdAt: "desc" },
  });

  return (
    <main className="px-4 max-w-5xl mx-auto py-6">
      <div className="flex justify-between items-start mb-6">
        <div>
          <h2 className="text-3xl font-bold">Dashboard</h2>
          <p className="text-muted-foreground">
            Search requests or start a new one.
          </p>
        </div>
        <Button asChild className="bg-primaryCol text-white">
          <Link href="/workRequest/new">
            <Plus />
            New Work Request
          </Link>
        </Button>
      </div>
      <DashboardTable data={workRequests} />
    </main>
  );
}
