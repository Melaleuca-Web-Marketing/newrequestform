import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Plus } from "lucide-react";
import { DataTable } from "@/components/dashboard/data-table";
import { columns } from "@/components/dashboard/columns";
import prisma from "../../lib/prisma";
import { formatDate } from "@/lib/dateUtils";
import { WorkRequest } from "@prisma/client";

export default async function Home() {
  const workRequests = await prisma.workRequest.findMany();
  return (
    <main>
      <div className="flex justify-between px-4">
        <div>
          <h2 className="text-3xl font-bold">Dashboard</h2>
          <p>Search requests or start a new one.</p>
        </div>
        <Button asChild className="bg-primaryCol text-white">
          <Link href="/workRequest/new">
            <Plus />
            New Work Request
          </Link>
        </Button>
      </div>
      <div className="px-4 mt-4">
        <DataTable columns={columns} data={workRequests} />
      </div>
    </main>
  );
}
