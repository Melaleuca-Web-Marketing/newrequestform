"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { WorkRequest } from "@prisma/client";
import Link from "next/link";
import { Plus, Search, X } from "lucide-react";
import { DataTable } from "./data-table";
import { columns } from "./columns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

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

export function DashboardTable({ data }: { data: WorkRequest[] }) {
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
        row.title?.toLowerCase().includes(q) ||
        row.requesterName?.toLowerCase().includes(q) ||
        row.requesterEmail?.toLowerCase().includes(q);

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
    <div className="flex min-h-[calc(100vh-57px)]">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 border-r bg-muted/30 px-4 py-6 flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Filters
          </h2>
          {hasActiveFilters && (
            <button
              onClick={clearFilters}
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="h-3 w-3" />
              Clear
            </button>
          )}
        </div>

        {/* Search */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-medium text-muted-foreground">
            Search
          </label>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Title, requester, email…"
              value={search}
              onChange={(e) =>
                handleFilterChange(() => setSearch(e.target.value))
              }
              className="pl-8 h-8 text-sm"
            />
          </div>
        </div>

        <Separator />

        {/* Requester */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-medium text-muted-foreground">
            Requester
          </label>
          <Input
            placeholder="Name…"
            value={requester}
            onChange={(e) =>
              handleFilterChange(() => setRequester(e.target.value))
            }
            className="h-8 text-sm"
          />
        </div>

        <Separator />

        {/* Due Date */}
        <div className="flex flex-col gap-2">
          <label className="text-xs font-medium text-muted-foreground">
            Due Date
          </label>
          <div className="flex flex-col gap-1">
            {dueDateOptions.map((opt) => (
              <button
                key={opt.value}
                onClick={() =>
                  handleFilterChange(() => setDueDateFilter(opt.value))
                }
                className={cn(
                  "text-left px-3 py-1.5 rounded-md text-sm transition-colors",
                  dueDateFilter === opt.value
                    ? "bg-primaryCol text-white font-medium"
                    : "text-foreground hover:bg-muted"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 min-w-0 px-6 py-6">
        <div className="flex justify-between items-start mb-6">
          <div>
            <h2 className="text-3xl font-bold">Dashboard</h2>
            <p className="text-muted-foreground text-sm mt-0.5">
              {filtered.length} request{filtered.length !== 1 ? "s" : ""}
              {hasActiveFilters ? " match your filters" : ""}
            </p>
          </div>
          <Button asChild className="bg-primaryCol text-white">
            <Link href="/workRequest/new">
              <Plus className="h-4 w-4" />
              New Work Request
            </Link>
          </Button>
        </div>

        <DataTable
          columns={columns}
          data={visible}
          onRowClick={(row) => router.push(`/workRequest/${row.id}`)}
        />

        {remaining > 0 && (
          <div className="mt-4 flex items-center justify-center">
            <Button
              variant="outline"
              onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
            >
              Load {Math.min(remaining, PAGE_SIZE)} more
              <span className="ml-1.5 text-muted-foreground text-xs">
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
