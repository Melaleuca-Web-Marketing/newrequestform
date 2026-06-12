export const DEFAULT_WORK_REQUEST_DEPARTMENT = "Web Marketing";

export const WORK_REQUEST_CHANNELS = [
  "Business Center",
  "Communications",
  "Grow",
  "Mobile Shopping App",
  "Product Store",
  "Riverbend",
] as const;

export type WorkRequestChannel = (typeof WORK_REQUEST_CHANNELS)[number];
