import type {
  RequestLifecycleStatus,
  WorkItemLifecycleStatus,
} from "@prisma/client";

type OpenStockStatusInput = {
  status?: string | null;
  sku?: string | null;
  content?: Array<{
    productName?: string | null;
    shortDescription?: string | null;
    longDescription?: string | null;
  }>;
};

export const REQUEST_LIFECYCLE_STATUSES: RequestLifecycleStatus[] = [
  "NEW",
  "IN_PROGRESS",
  "READY",
  "BLOCKED",
  "CLOSED",
  "REMOVED",
];

export const WORK_ITEM_LIFECYCLE_STATUSES: WorkItemLifecycleStatus[] = [
  "DRAFT",
  "NEW",
  "ACTIVE",
  "BLOCKED",
  "CLOSED",
  "REMOVED",
];

export const REQUEST_LIFECYCLE_LABELS: Record<RequestLifecycleStatus, string> = {
  NEW: "New",
  IN_PROGRESS: "In Progress",
  READY: "Ready",
  BLOCKED: "Blocked",
  CLOSED: "Closed",
  REMOVED: "Removed",
};

export const WORK_ITEM_LIFECYCLE_LABELS: Record<WorkItemLifecycleStatus, string> = {
  DRAFT: "Draft",
  NEW: "New",
  ACTIVE: "Active",
  BLOCKED: "Blocked",
  CLOSED: "Closed",
  REMOVED: "Removed",
};

export const REQUEST_LIFECYCLE_STYLES: Record<RequestLifecycleStatus, string> = {
  NEW: "border-blue-300 bg-blue-50 text-blue-700",
  IN_PROGRESS: "border-orange-300 bg-orange-50 text-orange-700",
  READY: "border-primaryCol/25 bg-primaryCol/10 text-primaryCol",
  BLOCKED: "border-amber-400 bg-amber-50 text-amber-800",
  CLOSED: "border-slate-300 bg-slate-100 text-slate-700",
  REMOVED: "border-red-300 bg-red-50 text-red-700",
};

export const WORK_ITEM_LIFECYCLE_STYLES: Record<WorkItemLifecycleStatus, string> = {
  DRAFT: "border-muted-foreground/20 bg-muted/40 text-muted-foreground",
  NEW: "border-primaryCol/25 bg-primaryCol/10 text-primaryCol",
  ACTIVE: "border-blue-300 bg-blue-50 text-blue-700",
  BLOCKED: "border-red-300 bg-red-50 text-red-700",
  CLOSED: "border-slate-300 bg-slate-100 text-slate-700",
  REMOVED: "border-slate-500 bg-slate-200 text-slate-800",
};

export function isRequestLifecycleStatus(
  value: unknown
): value is RequestLifecycleStatus {
  return (
    typeof value === "string" &&
    REQUEST_LIFECYCLE_STATUSES.includes(value as RequestLifecycleStatus)
  );
}

export function isWorkItemLifecycleStatus(
  value: unknown
): value is WorkItemLifecycleStatus {
  return (
    typeof value === "string" &&
    WORK_ITEM_LIFECYCLE_STATUSES.includes(value as WorkItemLifecycleStatus)
  );
}

export function getOpenStockAutoLifecycleStatus(
  item: OpenStockStatusInput
): WorkItemLifecycleStatus {
  if (item.status === "DRAFT") return "DRAFT";
  if (!item.sku?.trim()) return "DRAFT";
  if (!Array.isArray(item.content) || item.content.length === 0) return "DRAFT";

  const hasMissingRequiredContent = item.content.some(
    (content) =>
      !content.productName?.trim() ||
      !content.shortDescription?.trim() ||
      !content.longDescription?.trim()
  );

  return hasMissingRequiredContent ? "DRAFT" : "NEW";
}
