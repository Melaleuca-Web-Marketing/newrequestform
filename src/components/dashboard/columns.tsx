"use client";

import { formatDate } from "@/lib/dateUtils";
import { WorkRequest } from "@prisma/client";
import { ColumnDef } from "@tanstack/react-table";
import { Button } from "@/components/ui/button";
import { ArrowRight, ArrowUpDown } from "lucide-react";

function SortableHeader({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <Button variant="ghost" onClick={onClick} className="group">
      {label}
      <ArrowUpDown className="ml-2 h-4 w-4 opacity-0 group-hover:opacity-100" />
    </Button>
  );
}

export const columns: ColumnDef<WorkRequest>[] = [
  {
    accessorKey: "id",
    header: ({ column }) => (
      <SortableHeader
        label="ID"
        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
      />
    ),
  },
  {
    accessorKey: "title",
    header: ({ column }) => (
      <SortableHeader
        label="Title"
        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
      />
    ),
    cell: ({ cell }) => cell.getValue<string>() ?? <span className="text-muted-foreground italic">No title</span>,
  },
  {
    accessorKey: "requesterName",
    header: ({ column }) => (
      <SortableHeader
        label="Requester"
        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
      />
    ),
  },
  {
    accessorKey: "requesterEmail",
    header: ({ column }) => (
      <SortableHeader
        label="Email"
        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
      />
    ),
  },
  {
    accessorKey: "dueDate",
    header: "Due Date",
    cell: ({ cell }) => formatDate(cell.getValue<string>()) || <span className="text-muted-foreground">—</span>,
  },
  {
    id: "open",
    header: "",
    cell: () => (
      <span className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors group-hover:border-primaryCol/40 group-hover:text-primaryCol">
        Open
        <ArrowRight className="h-3.5 w-3.5" />
      </span>
    ),
  },
];
