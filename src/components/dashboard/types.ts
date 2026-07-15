import type { WorkRequest, WorkRequestSubmissionStatus } from "@prisma/client";

export type DashboardWorkItemCounts = {
  openStock: number;
  coupons: number;
  promoUploads: number;
  emailRequests: number;
  smsNotifications: number;
  whatsappRequests: number;
  generalWebRequests: number;
  pdpRequests: number;
  growUpdates: number;
  total: number;
};

export type DashboardLastActivity = {
  title: string;
  action: string;
  entityType: string;
  createdAt: Date;
} | null;

export type DashboardRequest = WorkRequest & {
  contacts: Array<{ email: string }>;
  itemCounts: DashboardWorkItemCounts;
  itemSummary: string;
  lastActivity: DashboardLastActivity;
  pendingSyncCount: number;
  displayStatus: WorkRequestSubmissionStatus | "PENDING_SYNC";
};
