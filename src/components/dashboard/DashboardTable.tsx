"use client";

import { useRouter } from "next/navigation";
import { WorkRequest } from "@prisma/client";
import { DataTable } from "./data-table";
import { columns } from "./columns";

export function DashboardTable({ data }: { data: WorkRequest[] }) {
  const router = useRouter();

  return (
    <DataTable
      columns={columns}
      data={data}
      onRowClick={(row) => router.push(`/workRequest/${row.id}`)}
      searchPlaceholder="Search by title, requester, or email..."
    />
  );
}
