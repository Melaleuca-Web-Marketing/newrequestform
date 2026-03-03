"use client";

import { formatDate } from "@/lib/dateUtils";
import { WorkRequest } from "@prisma/client";
import { ColumnDef } from "@tanstack/react-table";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Settings, ArrowUpDown } from "lucide-react";
import { toTitleCase } from "@/lib/textUtils";

export const columns: ColumnDef<WorkRequest>[] = [
  {
    accessorKey: "title",
    header: ({ column }) => {
      // Group allows the sort button to stay hidden until hovered. Using opacity-0 instead of hidden to make the hover target include the sort button area.
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className="group"
        >
          Title
          <ArrowUpDown className="ml-2 h-4 w-4 opacity-0 group-hover:opacity-100" />
        </Button>
      );
    },
  },
  {
    accessorKey: "requesterName",
    header: ({ column }) => {
      // Group allows the sort button to stay hidden until hovered. Using opacity-0 instead of hidden to make the hover target include the sort button area.
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className="group"
        >
          Requester
          <ArrowUpDown className="ml-2 h-4 w-4 opacity-0 group-hover:opacity-100" />
        </Button>
      );
    },
  },
  {
    accessorKey: "requesterEmail",
    header: ({ column }) => {
      // Group allows the sort button to stay hidden until hovered. Using opacity-0 instead of hidden to make the hover target include the sort button area.
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className="group"
        >
          Email
          <ArrowUpDown className="ml-2 h-4 w-4 opacity-0 group-hover:opacity-100" />
        </Button>
      );
    },
  },
  {
    accessorKey: "mandatoryDate",
    header: "Mandatory Date",
    cell: ({ cell }) => {
      return formatDate(cell.getValue<string>());
    },
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ cell }) => {
      return toTitleCase(cell.getValue<string>());
    },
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
