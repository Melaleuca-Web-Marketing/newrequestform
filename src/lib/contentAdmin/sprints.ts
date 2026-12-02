import { z } from "zod";

export const sprintMonthSchema = z.string().regex(/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/, "Choose a valid sprint month.");

export function defaultSprintMonth(goLiveDate: string | Date | null | undefined): string | null {
  if (goLiveDate instanceof Date && Number.isNaN(goLiveDate.getTime())) return null;
  const value = goLiveDate instanceof Date ? goLiveDate.toISOString() : goLiveDate;
  const match = value?.match(/^(\d{4})-(0[1-9]|1[0-2])-/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < 1 || (year === 1 && month === 1)) return null;
  return month === 1 ? `${String(year - 1).padStart(4, "0")}-12` : `${match[1]}-${String(month - 1).padStart(2, "0")}`;
}

export function resolveSprintMonth(goLiveDate: string | Date | null | undefined, requestSprint: string | null | undefined, sku?: { sprintOverride: boolean; sprintMonth: string | null }) {
  if (sku?.sprintOverride) return sku.sprintMonth;
  return requestSprint ?? defaultSprintMonth(goLiveDate);
}

export function formatSprintMonth(month: string | null) {
  if (!month) return "Unassigned";
  return new Date(`${month}-01T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

export const RequestSprintInput = z.object({ sprintMonth: sprintMonthSchema.nullable(), expectedUpdatedAt: z.string().datetime() });
