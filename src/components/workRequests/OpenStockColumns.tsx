"use client";

import { ColumnDef } from "@tanstack/react-table";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Settings, ArrowUpDown, Eye } from "lucide-react";
import { OpenStockDTO } from "../openStock/OpenStockTypes";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { DropdownMenuItem } from "@radix-ui/react-dropdown-menu";
import { SubmissionStatus } from "@prisma/client";
import { toTitleCase } from "@/lib/textUtils";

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
    id: "status",
    header: "Status",
    cell: ({ row }) => {
      return (
        <DropdownMenu>
          <DropdownMenuTrigger className="px-4 py-2 rounded-lg bg-gray-200 dark:bg-gray-700">
            {toTitleCase(row.original.status)}
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            {Object.keys(SubmissionStatus)
              .filter((key) => typeof SubmissionStatus !== "number")
              .map((status) => (
                <DropdownMenuItem key={status}>
                  <Button
                    variant={"ghost"}
                    className="w-full justify-start pl-2"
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
        <Button>
          <Link
            href={`/workRequest/${row.original.id}`}
            className="flex items-center gap-2"
          >
            <Eye />
            View Details
          </Link>
        </Button>
      );
    },
  },
];
