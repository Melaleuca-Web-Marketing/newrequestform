"use client";

import { formatDate } from "@/lib/dateUtils";
import { WorkRequest } from "@prisma/client";
import { ColumnDef } from "@tanstack/react-table";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Settings, ArrowUpDown } from "lucide-react";

export const columns: ColumnDef<WorkRequest>[] = [
  {
    accessorKey: "id",
    header: "ID",
  },
  {
    accessorKey: "requesterName",
    header: "Requester",
  },
  {
    accessorKey: "requesterEmail",
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
        >
          Email
          <ArrowUpDown className="ml-2 h-4 w-4" />
        </Button>
      );
    },
  },
  {
    accessorKey: "dueDate",
    header: "Due Date",
    cell: ({ cell }) => formatDate(cell.getValue<string>()),
  },
  {
    id: "actions",
    cell: ({ row }) => {
      return (
        <Button>
          <Link
            href={`/workRequest/${row.original.id}`}
            className="flex items-center gap-2"
          >
            <Settings />
            Manage
          </Link>
        </Button>
      );
    },
  },
];
