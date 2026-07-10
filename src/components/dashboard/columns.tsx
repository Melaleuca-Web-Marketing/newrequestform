"use client";

import { formatDate } from "@/lib/dateUtils";
import { ColumnDef } from "@tanstack/react-table";
import { Button } from "@/components/ui/button";
import { ArrowRight, ArrowUpDown, Clock3 } from "lucide-react";
import {
  REQUEST_STATUS_LABELS,
  RequestLifecycleStatusBadge,
} from "./requestStatus";
import type { DashboardRequest } from "./types";

function SortableHeader({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <Button variant="ghost" onClick={onClick} className="group -ml-3">
      {label}
      <ArrowUpDown className="ml-2 h-4 w-4 opacity-0 group-hover:opacity-100" />
    </Button>
  );
}

function formatRelativeActivity(value: Date | string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.floor(diffMs / 60000);
  if (diffMinutes < 1) return "Just now";
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  return formatDate(date.toString()) || "";
}

export const columns: ColumnDef<DashboardRequest>[] = [
  {
    accessorKey: "title",
    header: ({ column }) => (
      <SortableHeader
        label="Request"
        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
      />
    ),
    cell: ({ row }) => {
      const request = row.original;
      return (
        <div className="min-w-[260px]">
          <div className="font-semibold leading-tight text-foreground group-hover:text-primaryCol">
            {request.title || (
              <span className="text-muted-foreground italic">No title</span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span>Request #{request.id}</span>
            {request.requesterName && <span>{request.requesterName}</span>}
            {request.requesterEmail && <span>{request.requesterEmail}</span>}
          </div>
        </div>
      );
    },
  },
  {
    accessorKey: "itemCounts.total",
    header: ({ column }) => (
      <SortableHeader
        label="Work Items"
        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
      />
    ),
    cell: ({ row }) => (
      <div>
        <div className="font-medium">
          {row.original.itemCounts.total} item{row.original.itemCounts.total === 1 ? "" : "s"}
        </div>
        <div className="mt-1 max-w-[260px] truncate text-xs text-muted-foreground">
          {row.original.itemSummary}
        </div>
      </div>
    ),
  },
  {
    id: "lastActivity",
    header: "Last Activity",
    sortingFn: (a, b) => {
      const aTime = a.original.lastActivity?.createdAt
        ? new Date(a.original.lastActivity.createdAt).getTime()
        : 0;
      const bTime = b.original.lastActivity?.createdAt
        ? new Date(b.original.lastActivity.createdAt).getTime()
        : 0;
      return aTime - bTime;
    },
    cell: ({ row }) => {
      const activity = row.original.lastActivity;
      if (!activity) {
        return <span className="text-sm text-muted-foreground">No activity yet</span>;
      }

      return (
        <div className="min-w-[180px]">
          <div className="line-clamp-1 text-sm font-medium">{activity.title}</div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Clock3 className="h-3.5 w-3.5" />
            {formatRelativeActivity(activity.createdAt)}
          </div>
        </div>
      );
    },
  },
  {
    accessorKey: "dueDate",
    header: "Due Date",
    cell: ({ row }) => {
      const value = formatDate(row.original.dueDate?.toString() || "");
      return value ? (
        <span>{value}</span>
      ) : (
        <span className="text-muted-foreground">No due date</span>
      );
    },
  },
  {
    accessorKey: "requestStatus",
    header: "Status",
    cell: ({ row }) => (
      <div className="flex flex-col items-start gap-1.5">
        <RequestLifecycleStatusBadge status={row.original.requestStatus} />
        <span className="text-xs text-muted-foreground">
          ADO: {REQUEST_STATUS_LABELS[row.original.displayStatus]}
        </span>
        {row.original.pendingSyncCount > 0 && (
          <span className="text-xs text-amber-700">
            {row.original.pendingSyncCount} pending update{row.original.pendingSyncCount === 1 ? "" : "s"}
          </span>
        )}
      </div>
    ),
  },
  {
    id: "open",
    header: "",
    cell: () => (
      <span className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors group-hover:border-primaryCol/40 group-hover:text-primaryCol">
        Open
        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
      </span>
    ),
  },
];
