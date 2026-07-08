"use client";

import { ColumnDef, Row, Table } from "@tanstack/react-table";

declare module "@tanstack/table-core" {
  interface TableMeta<TData> {
    refetch: () => void;
    updateRow: (rowId: string, data: TData) => void;
  }
}
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { ArrowUpDown, Eye } from "lucide-react";
import { OpenStockDTO } from "../openStock/OpenStockTypes";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { DropdownMenuItem } from "@radix-ui/react-dropdown-menu";
import { toTitleCase } from "@/lib/textUtils";

const SUBMISSION_STATUS_VALUES = [
  "DRAFT",
  "NEW",
  "IN_PROGRESS",
  "READY",
  "BLOCKED",
  "COMPLETE",
] as const;
type SubmissionStatus = (typeof SUBMISSION_STATUS_VALUES)[number];

export const openStockColumns: ColumnDef<OpenStockDTO>[] = [
  {
    accessorKey: "sku",
    header: ({ column }) => {
      // Group allows the sort button to stay hidden until hovered. Using opacity-0 instead of hidden to make the hover target include the sort button area.
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className="group"
        >
          SKU Number
          <ArrowUpDown className="ml-2 h-4 w-4 opacity-0 group-hover:opacity-100" />
        </Button>
      );
    },
  },
  {
    accessorKey: "productTitle",
    header: "Product Title",
    cell: ({ row }) => {
      return <p>{row.original.content[0].productName}</p>;
    },
  },
  {
    accessorKey: "version",
    header: "Version",
    // cell: ({ row }) => {
    //   //TODO: FIX VERSION DISPLAY
    // },
  },
  {
    id: "status",
    header: "Status",
    cell: ({
      row,
      table,
    }: {
      row: Row<OpenStockDTO>;
      table: Table<OpenStockDTO>;
    }) => {
      return (
        <DropdownMenu>
          <DropdownMenuTrigger className="px-4 py-2 rounded-lg bg-gray-200 dark:bg-gray-700">
            {toTitleCase(row.original.status)}
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            {SUBMISSION_STATUS_VALUES.map((status) => (
              <DropdownMenuItem key={status}>
                <Button
                  variant={"ghost"}
                  className="w-full justify-start pl-2"
                  value={status}
                  //  When a value is clicked in the Status dropdown, send it to the database to update the status of the OpenStock SKU
                  onClick={() => {
                    const id = row.original.id;
                    // Store old status for potential rollback
                    const oldStatus = row.original.status;

                    // Immediately update the UI optimistically
                    table.options.meta?.updateRow(String(id), {
                      ...row.original,
                      status: status as SubmissionStatus,
                    });

                    table.options.meta?.refetch();

                    // Then make the API call in the background
                    fetch("/api/requests/openStock", {
                      method: "PUT",
                      headers: {
                        "Content-Type": "application/json",
                      },
                      body: JSON.stringify({ status, id }),
                    })
                      .then((response) => {
                        if (!response.ok) {
                          // If the API call fails, revert the optimistic update
                          row.original.status = oldStatus;
                          table.options.meta?.refetch();
                          // Could add error notification here
                          console.error("Failed to update status");
                        } else {
                          // Refresh data from server to ensure consistency
                          table.options.meta?.refetch();
                        }
                      })
                      .catch(() => {
                        // On network error, revert the optimistic update
                        row.original.status = oldStatus;
                        table.options.meta?.refetch();
                        // Could add error notification here
                        console.error("Failed to update status");
                      });
                  }}
                >
                  {toTitleCase(status)}
                </Button>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      );
    },
  },
  {
    id: "actions",
    cell: ({ row }) => {
      return (
        <Button asChild className="bg-primaryCol text-white hover:bg-primaryCol/90">
          <Link
            href={`/workItems/openStock/${row.original.id}`}
            className="flex items-center gap-2"
          >
            <Eye className="h-4 w-4" />
            View Details
          </Link>
        </Button>
      );
    },
  },
];
