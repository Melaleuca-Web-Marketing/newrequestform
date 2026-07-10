"use client";

import type { WorkRequestSubmissionStatus } from "@prisma/client";
import { cn } from "@/lib/utils";
import {
  REQUEST_LIFECYCLE_LABELS,
  REQUEST_LIFECYCLE_STYLES,
} from "@/lib/statusLifecycle";
import type { RequestLifecycleStatus } from "@prisma/client";

export type DashboardDisplayStatus = WorkRequestSubmissionStatus | "PENDING_SYNC";

export const REQUEST_STATUS_LABELS: Record<DashboardDisplayStatus, string> = {
  DRAFT: "Draft",
  READY_TO_SUBMIT: "Ready",
  DRAFT_SUBMITTED: "Draft submitted",
  SUBMITTING: "Submitting",
  PENDING_AUTOMATION: "Pending automation",
  PENDING_SYNC: "Pending sync",
  SUBMITTED: "Submitted",
  SUBMISSION_FAILED: "Failed",
  CANCELLED: "Cancelled",
};

const REQUEST_STATUS_STYLES: Record<DashboardDisplayStatus, string> = {
  DRAFT: "border-muted-foreground/20 bg-muted/40 text-muted-foreground",
  READY_TO_SUBMIT: "border-primaryCol/25 bg-primaryCol/10 text-primaryCol",
  DRAFT_SUBMITTED: "border-blue-300 bg-blue-50 text-blue-700",
  SUBMITTING: "border-amber-500/25 bg-amber-50 text-amber-700",
  PENDING_AUTOMATION: "border-amber-500/25 bg-amber-50 text-amber-700",
  PENDING_SYNC: "border-amber-500/25 bg-amber-50 text-amber-800",
  SUBMITTED: "border-primaryCol/25 bg-primaryCol/10 text-primaryCol",
  SUBMISSION_FAILED: "border-destructive/25 bg-destructive/10 text-destructive",
  CANCELLED: "border-muted-foreground/20 bg-muted/40 text-muted-foreground",
};

export function RequestStatusBadge({
  status,
  className,
}: {
  status: DashboardDisplayStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold",
        REQUEST_STATUS_STYLES[status],
        className
      )}
    >
      {REQUEST_STATUS_LABELS[status]}
    </span>
  );
}

export function RequestLifecycleStatusBadge({
  status,
  className,
}: {
  status: RequestLifecycleStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold",
        REQUEST_LIFECYCLE_STYLES[status],
        className
      )}
    >
      {REQUEST_LIFECYCLE_LABELS[status]}
    </span>
  );
}
