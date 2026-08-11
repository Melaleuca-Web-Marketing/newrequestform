const DEFAULT_UPDATE_APPROVAL_WARNING_DAYS = 14;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function getWorkRequestUpdateApprovalWarningDays() {
  const rawValue = process.env.WORK_REQUEST_UPDATE_APPROVAL_WARNING_DAYS;
  const parsed = rawValue ? Number(rawValue) : DEFAULT_UPDATE_APPROVAL_WARNING_DAYS;

  if (!Number.isFinite(parsed) || parsed < 0) {
    return DEFAULT_UPDATE_APPROVAL_WARNING_DAYS;
  }

  return Math.floor(parsed);
}

function parseDueDate(value: string | null | undefined) {
  if (!value) return null;
  const dateOnlyMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (dateOnlyMatch) {
    const [, year, month, day] = dateOnlyMatch;
    return new Date(Number(year), Number(month) - 1, Number(day));
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function startOfLocalDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function getUpdateApprovalWarning(
  dueDate: string | null | undefined,
  warningDays: number,
  now = new Date()
) {
  if (!Number.isFinite(warningDays) || warningDays < 0) return null;

  const parsedDueDate = parseDueDate(dueDate);
  if (!parsedDueDate) return null;

  const daysUntilDue = Math.ceil(
    (startOfLocalDay(parsedDueDate).getTime() - startOfLocalDay(now).getTime()) /
      MS_PER_DAY
  );

  if (daysUntilDue > warningDays) return null;

  return {
    dueDate: parsedDueDate,
    daysUntilDue,
    warningDays,
  };
}
