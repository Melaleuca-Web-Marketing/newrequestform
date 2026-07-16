"use client";

import { Fragment, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock3,
  FileText,
  Globe2,
  Mail,
  MessageSquare,
  Package,
  Plus,
  Search,
  Tag,
  TrendingUp,
  Upload,
  X,
  type LucideIcon,
} from "lucide-react";
import { DataTable } from "./data-table";
import { columns } from "./columns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DatePicker } from "@/components/ui/datepicker";
import { FlagLabel } from "@/components/ui/flag-label";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/dateUtils";
import { getWorkRequestCountryFlag } from "@/lib/flags";
import { useUserProfilePreferences } from "@/lib/useUserProfilePreferences";
import {
  getVisibleWorkItemTypeIds,
  type WorkItemTypeId,
} from "@/lib/userPreferences";
import { canAccessWorkRequest } from "@/lib/workRequestAccess";
import {
  WORK_ITEM_REQUEST_CATEGORIES,
  WORK_ITEM_REQUEST_TYPE_BY_ID,
  type WorkItemRequestTypeDefinition,
} from "@/lib/workItemRequestTypes";
import {
  REQUEST_STATUS_LABELS,
  RequestLifecycleStatusBadge,
} from "./requestStatus";
import type { DashboardRequest } from "./types";

type ItemCountKey = Exclude<keyof DashboardRequest["itemCounts"], "total">;

const ITEM_TYPE_FILTERS: {
  id: WorkItemTypeId;
  key: ItemCountKey;
  label: string;
}[] = [
  { id: "open-stock-sku", key: "openStock", label: "SKU Request" },
  { id: "pdp-request", key: "pdpRequests", label: "Detail Pages" },
  { id: "coupon-promo", key: "coupons", label: "Coupons" },
  { id: "upload-promo", key: "promoUploads", label: "Incrementals" },
  { id: "email", key: "emailRequests", label: "Email" },
  { id: "sms", key: "smsNotifications", label: "SMS" },
  { id: "whatsapp", key: "whatsappRequests", label: "WhatsApp" },
  { id: "grow", key: "growUpdates", label: "GROW" },
  { id: "general-web", key: "generalWebRequests", label: "General Web" },
];

const ALL_SENTINEL = "__all";

const PAGE_SIZE = 25;

const QUICK_ADD_ICONS: Record<WorkItemTypeId, LucideIcon> = {
  "open-stock-sku": Package,
  "pdp-request": FileText,
  "coupon-promo": Tag,
  "upload-promo": Upload,
  email: Mail,
  sms: MessageSquare,
  whatsapp: MessageSquare,
  "general-web": Globe2,
  grow: TrendingUp,
};

type DueDateFilter =
  | "all"
  | "overdue"
  | "this-week"
  | "this-month"
  | "next-month"
  | "no-date";

const dueDateOptions: { label: string; value: DueDateFilter }[] = [
  { label: "All", value: "all" },
  { label: "Overdue", value: "overdue" },
  { label: "Due this week", value: "this-week" },
  { label: "Due this month", value: "this-month" },
  { label: "Due next month", value: "next-month" },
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
  if (filter === "next-month") {
    const nm = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return d.getMonth() === nm.getMonth() && d.getFullYear() === nm.getFullYear();
  }
  return true;
}

/** Inclusive custom-range match on the due date (range bounds are date-only). */
function inDueRange(
  dueDate: Date | null,
  from: Date | undefined,
  to: Date | undefined
): boolean {
  if (!dueDate) return false;
  const d = new Date(dueDate);
  if (from) {
    const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
    if (d < start) return false;
  }
  if (to) {
    const end = new Date(to.getFullYear(), to.getMonth(), to.getDate(), 23, 59, 59, 999);
    if (d > end) return false;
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
            <RequestLifecycleStatusBadge status={row.requestStatus} />
            <span className="text-xs text-muted-foreground">
              ADO: {REQUEST_STATUS_LABELS[row.displayStatus]}
            </span>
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

/** A clickable quick-filter tile backed by shared filter state. */
function FilterTile({
  label,
  value,
  detail,
  icon: Icon,
  tone = "default",
  active,
  onClick,
}: {
  label: string;
  value: number;
  detail: string;
  icon: typeof FileText;
  tone?: "default" | "warning";
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "rounded-md border bg-background px-4 py-3 text-left transition-colors hover:border-primaryCol/50 hover:bg-muted/40",
        tone === "warning" && value > 0 && "border-amber-500/30 bg-amber-50 hover:bg-amber-100/60",
        active && "ring-2 ring-primaryCol ring-offset-1 border-primaryCol"
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
        <Icon
          className={cn(
            "h-4 w-4 text-muted-foreground",
            tone === "warning" && value > 0 && "text-amber-700"
          )}
        />
      </div>
      <div className="mt-2 text-2xl font-semibold leading-none">{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">
        {active ? "Filtering — click to clear" : detail}
      </div>
    </button>
  );
}

export function DashboardTable({
  data,
  canViewAllRequests = false,
}: {
  data: DashboardRequest[];
  canViewAllRequests?: boolean;
}) {
  const router = useRouter();

  const { profile } = useUserProfilePreferences();
  const myEmail = profile.email?.trim().toLowerCase() ?? "";
  const accessibleData = useMemo(
    () =>
      myEmail
        ? data.filter((row) =>
            canAccessWorkRequest(row, myEmail, canViewAllRequests)
          )
        : [],
    [canViewAllRequests, data, myEmail]
  );

  const [search, setSearch] = useState("");
  const [dueDateFilter, setDueDateFilter] = useState<DueDateFilter>("all");
  const [dueFrom, setDueFrom] = useState<Date | undefined>(undefined);
  const [dueTo, setDueTo] = useState<Date | undefined>(undefined);
  const [pendingSyncOnly, setPendingSyncOnly] = useState(false);
  const [itemTypes, setItemTypes] = useState<Set<ItemCountKey>>(new Set());
  const [country, setCountry] = useState("");
  const [channel, setChannel] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [filtersOpen, setFiltersOpen] = useState(false); // mobile filter disclosure
  const visibleQuickAddTypeIds = getVisibleWorkItemTypeIds(profile.department);
  const quickAddCategories = WORK_ITEM_REQUEST_CATEGORIES.map((category) => ({
    ...category,
    types: category.itemIds
      .map((id) => WORK_ITEM_REQUEST_TYPE_BY_ID.get(id))
      .filter(
        (type): type is WorkItemRequestTypeDefinition =>
          type !== undefined && visibleQuickAddTypeIds.includes(type.id)
      ),
  })).filter((category) => category.types.length > 0);
  const visibleWorkItemFilters = ITEM_TYPE_FILTERS.map((type) => ({
    ...type,
    requestCount: accessibleData.filter((row) => row.itemCounts[type.key] > 0).length,
  })).filter(
    (type) =>
      visibleQuickAddTypeIds.includes(type.id) &&
      type.requestCount > 0
  );

  // Distinct country/channel values present in the data.
  const countries = useMemo(
    () => Array.from(new Set(accessibleData.map((r) => r.country?.trim()).filter((v): v is string => !!v))).sort(),
    [accessibleData]
  );
  const channels = useMemo(
    () => Array.from(new Set(accessibleData.map((r) => r.channel?.trim()).filter((v): v is string => !!v))).sort(),
    [accessibleData]
  );

  const hasCustomDueRange = dueFrom !== undefined || dueTo !== undefined;

  const hasActiveFilters =
    search !== "" ||
    dueDateFilter !== "all" ||
    hasCustomDueRange ||
    pendingSyncOnly ||
    itemTypes.size > 0 ||
    country !== "" ||
    channel !== "";

  // Text + item/country/channel facets only. The tiles (due window /
  // pending sync) count within this set, so each tile's number is independent
  // of the other tiles' on/off state.
  const tileBase = useMemo(() => {
    const q = search.toLowerCase();
    const types = Array.from(itemTypes);
    return accessibleData.filter((row) => {
      const matchesSearch =
        q === "" ||
        String(row.id).includes(q) ||
        row.title?.toLowerCase().includes(q) ||
        row.itemSummary.toLowerCase().includes(q) ||
        row.lastActivity?.title.toLowerCase().includes(q);

      // OR within the item-type group: row has at least one selected type.
      const matchesItemTypes =
        types.length === 0 || types.some((t) => row.itemCounts[t] > 0);

      const matchesCountry = country === "" || row.country?.trim() === country;
      const matchesChannel = channel === "" || row.channel?.trim() === channel;

      return matchesSearch && matchesItemTypes && matchesCountry && matchesChannel;
    });
  }, [accessibleData, search, itemTypes, country, channel]);

  // Tile counts + the monthly-completion KPI, computed within tileBase.
  const tileMetrics = useMemo(() => {
    const dueThisMonth = tileBase.filter((r) => matchesDueDateFilter(r.dueDate, "this-month"));
    const completedThisMonth = dueThisMonth.filter((r) =>
      r.requestStatus === "CLOSED" || r.requestStatus === "REMOVED"
    ).length;
    return {
      dueThisMonth: dueThisMonth.length,
      dueNextMonth: tileBase.filter((r) => matchesDueDateFilter(r.dueDate, "next-month")).length,
      pendingSync: tileBase.filter((r) => r.pendingSyncCount > 0).length,
      completionPct: dueThisMonth.length
        ? Math.round((completedThisMonth / dueThisMonth.length) * 100)
        : null,
      completedThisMonth,
    };
  }, [tileBase]);

  // The active tile facets, applied on top of tileBase for the table.
  // A custom From/To range, when set, takes precedence over the due presets.
  const filtered = useMemo(() => {
    return tileBase.filter((row) => {
      const matchesDueDate = hasCustomDueRange
        ? inDueRange(row.dueDate, dueFrom, dueTo)
        : matchesDueDateFilter(row.dueDate, dueDateFilter);
      const matchesPendingSync = !pendingSyncOnly || row.pendingSyncCount > 0;
      return matchesDueDate && matchesPendingSync;
    });
  }, [tileBase, dueDateFilter, dueFrom, dueTo, hasCustomDueRange, pendingSyncOnly]);

  const visible = filtered.slice(0, visibleCount);
  const remaining = filtered.length - visibleCount;
  const showMonthCompletion = tileMetrics.dueThisMonth > 0;

  // Choosing a due preset (sidebar or tile) clears any custom range, and vice
  // versa, so only one due-date mode is ever active.
  function selectDuePreset(value: DueDateFilter) {
    handleFilterChange(() => {
      setDueDateFilter(value);
      setDueFrom(undefined);
      setDueTo(undefined);
    });
  }

  function setCustomDueBound(which: "from" | "to", date: Date | undefined) {
    handleFilterChange(() => {
      setDueDateFilter("all");
      if (which === "from") setDueFrom(date);
      else setDueTo(date);
    });
  }

  function toggleItemType(key: ItemCountKey) {
    handleFilterChange(() =>
      setItemTypes((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      })
    );
  }

  function clearFilters() {
    setSearch("");
    setDueDateFilter("all");
    setDueFrom(undefined);
    setDueTo(undefined);
    setPendingSyncOnly(false);
    setItemTypes(new Set());
    setCountry("");
    setChannel("");
    setVisibleCount(PAGE_SIZE);
  }

  function handleFilterChange(fn: () => void) {
    fn();
    setVisibleCount(PAGE_SIZE);
  }

  return (
    <div className="flex min-h-[calc(100vh-57px)] flex-col lg:flex-row">
      <aside className="w-full shrink-0 border-b bg-muted/30 px-4 py-4 lg:w-64 lg:border-b-0 lg:border-r lg:py-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Filters
            {hasActiveFilters && (
              <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-primaryCol align-middle" aria-label="filters active" />
            )}
          </h2>
          <div className="flex items-center gap-1">
            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                className="flex min-h-8 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="h-3 w-3" />
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={() => setFiltersOpen((o) => !o)}
              aria-expanded={filtersOpen}
              className="flex min-h-8 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:hidden"
            >
              {filtersOpen ? "Hide" : "Show"}
              <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", filtersOpen && "rotate-180")} />
            </button>
          </div>
        </div>

        <div
          className={cn(
            "mt-4 grid gap-4 md:grid-cols-[1fr_1fr] lg:flex lg:flex-col lg:gap-5",
            !filtersOpen && "hidden lg:flex"
          )}
        >
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Search
            </label>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Title, request #, work item..."
                value={search}
                onChange={(e) =>
                  handleFilterChange(() => setSearch(e.target.value))
                }
                className="h-9 pl-8 text-sm lg:h-8"
              />
            </div>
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
                  onClick={() => selectDuePreset(opt.value)}
                  className={cn(
                    "shrink-0 rounded-md px-3 py-2 text-left text-sm transition-colors lg:py-1.5",
                    !hasCustomDueRange && dueDateFilter === opt.value
                      ? "bg-primaryCol font-medium text-white"
                      : "border bg-background text-foreground hover:bg-muted lg:border-transparent lg:bg-transparent"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Custom range — overrides the presets above when set. */}
            <div className="mt-1 flex flex-col gap-2 rounded-md border bg-background/60 p-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Custom range</span>
                {hasCustomDueRange && (
                  <button
                    type="button"
                    onClick={() =>
                      handleFilterChange(() => {
                        setDueFrom(undefined);
                        setDueTo(undefined);
                      })
                    }
                    className="text-xs text-muted-foreground underline-offset-2 hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[11px] text-muted-foreground">From</span>
                <DatePicker
                  date={dueFrom}
                  setDate={(d) => setCustomDueBound("from", d)}
                  disabled={dueTo ? { after: dueTo } : undefined}
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[11px] text-muted-foreground">To</span>
                <DatePicker
                  date={dueTo}
                  setDate={(d) => setCustomDueBound("to", d)}
                  disabled={dueFrom ? { before: dueFrom } : undefined}
                />
              </div>
            </div>
          </div>

          {visibleWorkItemFilters.length > 0 && (
            <>
              <Separator className="hidden lg:block" />

              <div className="flex flex-col gap-2 md:col-span-2">
                <label className="text-xs font-medium text-muted-foreground">
                  Work Items
                </label>
                <div className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
                  {visibleWorkItemFilters.map((type) => {
                    const active = itemTypes.has(type.key);
                    const count = tileBase.filter((r) => r.itemCounts[type.key] > 0).length;
                    return (
                      <button
                        key={type.key}
                        onClick={() => toggleItemType(type.key)}
                        aria-pressed={active}
                        className={cn(
                          "flex shrink-0 items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors lg:py-1.5",
                          active
                            ? "bg-primaryCol font-medium text-white"
                            : "border bg-background text-foreground hover:bg-muted lg:border-transparent lg:bg-transparent"
                        )}
                      >
                        <span>{type.label}</span>
                        <span className={cn("text-xs", active ? "text-white/70" : "text-muted-foreground")}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {countries.length > 0 && (
            <div className="flex flex-col gap-1.5 md:col-span-2">
              <label className="text-xs font-medium text-muted-foreground">Country</label>
              <Select
                value={country || ALL_SENTINEL}
                onValueChange={(v) =>
                  handleFilterChange(() => setCountry(v === ALL_SENTINEL ? "" : v))
                }
              >
                <SelectTrigger className="h-9 text-sm lg:h-8">
                  <SelectValue placeholder="All countries" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_SENTINEL}>All countries</SelectItem>
                  {countries.map((c) => (
                    <SelectItem key={c} value={c}>
                      <FlagLabel flag={getWorkRequestCountryFlag(c)}>
                        {c}
                      </FlagLabel>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {channels.length > 0 && (
            <div className="flex flex-col gap-1.5 md:col-span-2">
              <label className="text-xs font-medium text-muted-foreground">Channel</label>
              <Select
                value={channel || ALL_SENTINEL}
                onValueChange={(v) =>
                  handleFilterChange(() => setChannel(v === ALL_SENTINEL ? "" : v))
                }
              >
                <SelectTrigger className="h-9 text-sm lg:h-8">
                  <SelectValue placeholder="All channels" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_SENTINEL}>All channels</SelectItem>
                  {channels.map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
      </aside>

      <div className="flex-1 min-w-0 px-4 py-5 sm:px-6 lg:py-6">
        <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between lg:mb-6">
          <div>
            <h1 className="text-3xl font-bold">Dashboard</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {filtered.length} request{filtered.length !== 1 ? "s" : ""}
              {hasActiveFilters ? " match your filters" : ""}
            </p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  className="w-full bg-primaryCol text-white sm:w-auto"
                >
                  <Plus className="h-4 w-4" />
                  New Request
                  <ChevronDown className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel>Choose work item</DropdownMenuLabel>
                {quickAddCategories.map((category, categoryIndex) => (
                  <Fragment key={category.label}>
                    {categoryIndex > 0 && <DropdownMenuSeparator />}
                    <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      {category.label}
                    </DropdownMenuLabel>
                    <DropdownMenuGroup>
                      {category.types.map((type) => {
                        const Icon = QUICK_ADD_ICONS[type.id];

                        return (
                          <DropdownMenuItem
                            key={type.id}
                            onSelect={(event) => {
                              event.preventDefault();
                              router.push(`/workRequest/new?workItemType=${type.id}`);
                            }}
                          >
                            <Icon className="h-4 w-4" />
                            {type.label}
                          </DropdownMenuItem>
                        );
                      })}
                    </DropdownMenuGroup>
                  </Fragment>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          <FilterTile
            label="Due this month"
            value={tileMetrics.dueThisMonth}
            detail="Due in the current month"
            icon={Clock3}
            active={!hasCustomDueRange && dueDateFilter === "this-month"}
            onClick={() =>
              selectDuePreset(
                !hasCustomDueRange && dueDateFilter === "this-month" ? "all" : "this-month"
              )
            }
          />
          <FilterTile
            label="Due next month"
            value={tileMetrics.dueNextMonth}
            detail="Due in the following month"
            icon={Clock3}
            active={!hasCustomDueRange && dueDateFilter === "next-month"}
            onClick={() =>
              selectDuePreset(
                !hasCustomDueRange && dueDateFilter === "next-month" ? "all" : "next-month"
              )
            }
          />
          <FilterTile
            label="Pending sync"
            value={tileMetrics.pendingSync}
            detail="Updates need ADO submit"
            icon={AlertTriangle}
            tone="warning"
            active={pendingSyncOnly}
            onClick={() => handleFilterChange(() => setPendingSyncOnly((v) => !v))}
          />
          {showMonthCompletion && (
          <div className="rounded-md border bg-background px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Month completion
              </span>
              <CheckCircle2 className="h-4 w-4 text-primaryCol" />
            </div>
            <div className="mt-2 text-2xl font-semibold leading-none">
              {tileMetrics.completionPct === null ? "—" : `${tileMetrics.completionPct}%`}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              {tileMetrics.completionPct === null
                ? "Nothing due this month"
                : `${tileMetrics.completedThisMonth}/${tileMetrics.dueThisMonth} submitted`}
            </div>
          </div>
          )}
        </div>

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
