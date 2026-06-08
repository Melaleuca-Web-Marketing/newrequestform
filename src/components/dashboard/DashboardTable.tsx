"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock3,
  FileText,
  Plus,
  Search,
  X,
} from "lucide-react";
import { DataTable } from "./data-table";
import { columns } from "./columns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/dateUtils";
import { RequestStatusBadge } from "./requestStatus";
import type { DashboardRequest } from "./types";

const PAGE_SIZE = 25;

type DueDateFilter = "all" | "overdue" | "this-week" | "this-month" | "no-date";

const dueDateOptions: { label: string; value: DueDateFilter }[] = [
  { label: "All", value: "all" },
  { label: "Overdue", value: "overdue" },
  { label: "Due this week", value: "this-week" },
  { label: "Due this month", value: "this-month" },
  { label: "No due date", value: "no-date" },
];

function matchesDueDateFilter(
  dueDate: Date | null,
  filter: DueDateFilter
): boolean {
  if (filter === "all") return true;
  if (filter === "no-date") return dueDate === null;
  if (!dueDate) return false;

  const now = new Date();
  const d = new Date(dueDate);

  if (filter === "overdue") return d < now;
  if (filter === "this-week") {
    const weekOut = new Date(now);
    weekOut.setDate(now.getDate() + 7);
    return d >= now && d <= weekOut;
  }
  if (filter === "this-month") {
    return (
      d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
    );
  }
  return true;
}

function MobileRequestCard({
  row,
  onOpen,
  onPrefetch,
}: {
  row: DashboardRequest;
  onOpen: () => void;
  onPrefetch: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      onFocus={onPrefetch}
      onMouseEnter={onPrefetch}
      className="rounded-md border bg-card p-4 text-left shadow-xs transition-colors hover:border-primaryCol/50 hover:bg-muted/30"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold leading-tight">
            {row.title || (
              <span className="text-muted-foreground italic">No title</span>
            )}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">Request #{row.id}</p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium text-primaryCol">
          Open
          <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </div>

      <div className="mt-4 grid gap-2 text-sm">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Status
          </span>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <RequestStatusBadge status={row.displayStatus} />
            {row.pendingSyncCount > 0 && (
              <span className="text-xs text-amber-700">
                {row.pendingSyncCount} pending update{row.pendingSyncCount === 1 ? "" : "s"}
              </span>
            )}
          </div>
        </div>
        <div>
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Work Items
          </span>
          <p>{row.itemSummary}</p>
        </div>
        <div>
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Last Activity
          </span>
          <p>{row.lastActivity ? row.lastActivity.title : "No activity yet"}</p>
        </div>
        <div>
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Requester
          </span>
          <p>{row.requesterName || "Unassigned"}</p>
        </div>
        <div>
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Email
          </span>
          <p className="break-all">{row.requesterEmail || "-"}</p>
        </div>
        <div>
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Due Date
          </span>
          <p>{formatDate(row.dueDate?.toString() || "") || "-"}</p>
        </div>
      </div>
    </button>
  );
}

function getDashboardMetrics(data: DashboardRequest[]) {
  const now = new Date();
  const weekOut = new Date(now);
  weekOut.setDate(now.getDate() + 7);

  return {
    total: data.length,
    draft: data.filter((row) => row.submissionStatus === "DRAFT").length,
    pendingAutomation: data.filter((row) => row.submissionStatus === "PENDING_AUTOMATION").length,
    submitted: data.filter((row) => row.submissionStatus === "SUBMITTED").length,
    pendingSync: data.filter((row) => row.pendingSyncCount > 0).length,
    dueSoon: data.filter((row) => {
      if (!row.dueDate) return false;
      const due = new Date(row.dueDate);
      return due >= now && due <= weekOut;
    }).length,
  };
}

function DashboardSummaryStrip({ data }: { data: DashboardRequest[] }) {
  const metrics = getDashboardMetrics(data);
  const cards = [
    {
      label: "Total requests",
      value: metrics.total,
      detail: "All active work requests",
      icon: FileText,
      tone: "default",
    },
    {
      label: "Draft",
      value: metrics.draft,
      detail: "Not yet submitted",
      icon: Clock3,
      tone: "default",
    },
    {
      label: "Pending automation",
      value: metrics.pendingAutomation,
      detail: "Waiting on Flow setup",
      icon: AlertTriangle,
      tone: "warning",
    },
    {
      label: "Pending sync",
      value: metrics.pendingSync,
      detail: "Updates need ADO submit",
      icon: AlertTriangle,
      tone: "warning",
    },
    {
      label: "Submitted",
      value: metrics.submitted,
      detail: "Created in ADO",
      icon: CheckCircle2,
      tone: "success",
    },
    {
      label: "Due soon",
      value: metrics.dueSoon,
      detail: "Due in the next 7 days",
      icon: Clock3,
      tone: "default",
    },
  ];

  return (
    <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
      {cards.map((card) => (
        <div
          key={card.label}
          className={cn(
            "rounded-md border bg-background px-4 py-3",
            card.tone === "warning" && card.value > 0 && "border-amber-500/30 bg-amber-50",
            card.tone === "success" && card.value > 0 && "border-primaryCol/20 bg-primaryCol/5"
          )}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {card.label}
            </span>
            <card.icon
              className={cn(
                "h-4 w-4 text-muted-foreground",
                card.tone === "warning" && card.value > 0 && "text-amber-700",
                card.tone === "success" && card.value > 0 && "text-primaryCol"
              )}
            />
          </div>
          <div className="mt-2 text-2xl font-semibold leading-none">{card.value}</div>
          <div className="mt-1 text-xs text-muted-foreground">{card.detail}</div>
        </div>
      ))}
    </div>
  );
}

export function DashboardTable({ data }: { data: DashboardRequest[] }) {
  const router = useRouter();

  const [search, setSearch] = useState("");
  const [requester, setRequester] = useState("");
  const [dueDateFilter, setDueDateFilter] = useState<DueDateFilter>("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const hasActiveFilters =
    search !== "" || requester !== "" || dueDateFilter !== "all";

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    const r = requester.toLowerCase();
    return data.filter((row) => {
      const matchesSearch =
        q === "" ||
        String(row.id).includes(q) ||
        row.title?.toLowerCase().includes(q) ||
        row.requesterName?.toLowerCase().includes(q) ||
        row.requesterEmail?.toLowerCase().includes(q) ||
        row.itemSummary.toLowerCase().includes(q) ||
        row.lastActivity?.title.toLowerCase().includes(q);

      const matchesRequester =
        r === "" || row.requesterName?.toLowerCase().includes(r);

      const matchesDueDate = matchesDueDateFilter(row.dueDate, dueDateFilter);

      return matchesSearch && matchesRequester && matchesDueDate;
    });
  }, [data, search, requester, dueDateFilter]);

  const visible = filtered.slice(0, visibleCount);
  const remaining = filtered.length - visibleCount;

  function clearFilters() {
    setSearch("");
    setRequester("");
    setDueDateFilter("all");
    setVisibleCount(PAGE_SIZE);
  }

  function handleFilterChange(fn: () => void) {
    fn();
    setVisibleCount(PAGE_SIZE);
  }

  return (
    <div className="flex min-h-[calc(100vh-57px)] flex-col lg:flex-row">
      <aside className="w-full shrink-0 border-b bg-muted/30 px-4 py-4 lg:w-64 lg:border-b-0 lg:border-r lg:py-6">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Filters
          </h2>
          {hasActiveFilters && (
            <button
              onClick={clearFilters}
              className="flex min-h-8 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="h-3 w-3" />
              Clear
            </button>
          )}
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-[1fr_1fr] lg:flex lg:flex-col lg:gap-5">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Search
            </label>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Title, requester, email..."
                value={search}
                onChange={(e) =>
                  handleFilterChange(() => setSearch(e.target.value))
                }
                className="h-9 pl-8 text-sm lg:h-8"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Requester
            </label>
            <Input
              placeholder="Name..."
              value={requester}
              onChange={(e) =>
                handleFilterChange(() => setRequester(e.target.value))
              }
              className="h-9 text-sm lg:h-8"
            />
          </div>

          <Separator className="hidden lg:block" />

          <div className="flex flex-col gap-2 md:col-span-2">
            <label className="text-xs font-medium text-muted-foreground">
              Due Date
            </label>
            <div className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
              {dueDateOptions.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() =>
                    handleFilterChange(() => setDueDateFilter(opt.value))
                  }
                  className={cn(
                    "shrink-0 rounded-md px-3 py-2 text-left text-sm transition-colors lg:py-1.5",
                    dueDateFilter === opt.value
                      ? "bg-primaryCol font-medium text-white"
                      : "border bg-background text-foreground hover:bg-muted lg:border-transparent lg:bg-transparent"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 px-4 py-5 sm:px-6 lg:py-6">
        <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between lg:mb-6">
          <div>
            <h2 className="text-3xl font-bold">Dashboard</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {filtered.length} request{filtered.length !== 1 ? "s" : ""}
              {hasActiveFilters ? " match your filters" : ""}
            </p>
          </div>
          <Button asChild className="w-full bg-primaryCol text-white sm:w-auto">
            <Link href="/workRequest/new">
              <Plus className="h-4 w-4" />
              New Work Request
            </Link>
          </Button>
        </div>

        <DashboardSummaryStrip data={data} />

        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold">Recent work requests</h3>
            <p className="text-xs text-muted-foreground">
              Sorted by newest request first. Use the left filters to narrow the queue.
            </p>
          </div>
        </div>

        <div className="md:hidden">
          <div className="flex flex-col gap-3">
            {visible.length ? (
              visible.map((row) => (
                <MobileRequestCard
                  key={row.id}
                  row={row}
                  onOpen={() => router.push(`/workRequest/${row.id}`)}
                  onPrefetch={() => router.prefetch(`/workRequest/${row.id}`)}
                />
              ))
            ) : (
              <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
                No results match your filters.
              </div>
            )}
          </div>
        </div>

        <div className="hidden md:block">
          <DataTable
            columns={columns}
            data={visible}
            onRowClick={(row) => router.push(`/workRequest/${row.id}`)}
            onRowPrefetch={(row) => router.prefetch(`/workRequest/${row.id}`)}
          />
        </div>

        {remaining > 0 && (
          <div className="mt-4 flex items-center justify-center">
            <Button
              variant="outline"
              onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
            >
              Load {Math.min(remaining, PAGE_SIZE)} more
              <span className="ml-1.5 text-xs text-muted-foreground">
                ({remaining} remaining)
              </span>
            </Button>
          </div>
        )}

        {filtered.length > 0 && remaining <= 0 && (
          <p className="mt-4 text-center text-xs text-muted-foreground">
            Showing all {filtered.length} result
            {filtered.length !== 1 ? "s" : ""}
          </p>
        )}
      </div>
    </div>
  );
}
