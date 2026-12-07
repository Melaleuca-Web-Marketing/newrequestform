import { z } from "zod";

/**
 * The translation jobs for a SKU, as the CMS Smartling Connector reports them: one per target language (US Spanish, CDN French), with the
 * job's name and id, its due date, its progress and, once it is ready, the translated strings. Read from the connector's backend
 * (see smartling.server.ts); stored on the row so the dashboard can show it without calling the connector on every page load.
 */

export const TRANSLATION_JOB_STATES = ["awaiting", "in_progress", "ready", "error", "cancelled"] as const;
export type TranslationState = (typeof TRANSLATION_JOB_STATES)[number];

export const TranslationJobSchema = z.object({
  requestId: z.string(),
  /** The CMS language the translation is for: es-US or fr-CA. */
  locale: z.string(),
  /** awaiting: submitted but not authorized yet. in_progress: with the translators. ready: delivered, waiting to be inserted in the CMS. */
  state: z.enum(TRANSLATION_JOB_STATES),
  jobName: z.string(),
  jobUid: z.string().nullable(),
  submittedAt: z.string().nullable(),
  dueDate: z.string().nullable(),
  completedStrings: z.number().nullable(),
  totalStrings: z.number().nullable(),
  fields: z.array(z.object({ label: z.string(), source: z.string(), translated: z.string().nullable() })),
  message: z.string().nullable(),
  checkedAt: z.string(),
});
export type TranslationJob = z.infer<typeof TranslationJobSchema>;

export function readTranslation(json?: string | null): TranslationJob[] {
  try { return z.array(TranslationJobSchema).parse(JSON.parse(json || "[]")); } catch { return []; }
}

/** The languages the connector translates a SKU into, keyed by the language the English copy is written in. */
const SOURCE_TO_TARGET: Record<string, string> = { "en-US": "es-US", "en-CA": "fr-CA" };

type Record_ = Record<string, unknown>;
const str = (value: unknown) => (typeof value === "string" ? value : "");
const obj = (value: unknown): Record_ => (value && typeof value === "object" ? (value as Record_) : {});

function stateOf(request: Record_): TranslationState {
  const status = str(request.status);
  if (status === "translations_available") return "ready";
  if (status === "smartling_error") return "error";
  if (status === "cancelled") return "cancelled";
  const jobStatus = str(obj(request.smartlingJobStatus).jobStatus) || str(obj(request.smartling).jobStatus);
  if (/CANCEL|DELETED/i.test(jobStatus)) return "cancelled";
  return /AWAITING/i.test(jobStatus) ? "awaiting" : "in_progress";
}

/**
 * The current job for each target language of a SKU from the connector's list of requests: the newest one that has not been cancelled,
 * or the newest cancelled one when that is all there is. Requests for other SKUs, other source languages, or fields in other markets
 * are ignored.
 */
export function translationJobsFrom(requests: unknown[], sku: string, now = new Date()): TranslationJob[] {
  const byTarget = new Map<string, Record_[]>();
  for (const raw of requests) {
    const r = obj(raw);
    const target = SOURCE_TO_TARGET[str(r.sourceLocale)];
    if (str(r.sku) !== sku || !target || str(r.targetLocale) !== target) continue;
    byTarget.set(target, [...(byTarget.get(target) ?? []), r]);
  }
  const newest = (list: Record_[]) => list.slice().sort((a, b) => str(b.createdAt).localeCompare(str(a.createdAt)))[0];
  return [...byTarget.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([locale, list]): TranslationJob => {
    const live = list.filter((r) => stateOf(r) !== "cancelled");
    const r = newest(live.length ? live : list);
    const smartling = obj(r.smartling);
    const fileStatus = obj(obj(r.import).fileStatus);
    const completed = fileStatus.completedStringCount;
    const total = fileStatus.totalStringCount;
    return {
      requestId: str(r.id), locale, state: stateOf(r), jobName: str(r.jobName),
      jobUid: str(smartling.translationJobUid) || str(obj(r.smartlingJobStatus).translationJobUid) || null,
      submittedAt: str(smartling.sentAt) || str(r.createdAt) || null, dueDate: str(r.jobDueDate) || null,
      completedStrings: typeof completed === "number" ? completed : null, totalStrings: typeof total === "number" ? total : null,
      fields: (Array.isArray(r.fields) ? r.fields : []).map(obj).filter((f) => f.emptySource !== true && str(f.sourceText)).map((f) => ({
        label: str(f.fieldLabel) || str(f.fieldKey), source: str(f.sourceText), translated: str(f.translatedText) || null,
      })),
      message: str(smartling.message) || null,
      checkedAt: now.toISOString(),
    };
  });
}

export const STATE_LABEL: Record<TranslationState, string> = {
  awaiting: "Submitted, waiting to be authorized", in_progress: "With the translators", ready: "Ready to insert in the CMS", error: "Smartling reported an error", cancelled: "Cancelled",
};

/** A date as people in the Boise office read it ("Dec 10, 5:00 PM"). The connector stores a due date as a UTC time. */
export const jobTime = (iso: string | null) => iso ? new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Boise" }) : "";
/** The calendar date (YYYY-MM-DD) of a time in the Boise office, for the Translation date columns. */
export const jobDay = (iso: string | null) => iso ? new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Boise" }) : "";

/** One line for a language's job: its state, progress, job id and due date. */
export function jobSummary(job: TranslationJob): string {
  const progress = job.totalStrings ? `${job.completedStrings ?? 0} of ${job.totalStrings} strings` : "";
  return [STATE_LABEL[job.state], job.state === "in_progress" || job.state === "awaiting" ? progress : "", job.jobUid ? `job ${job.jobUid}` : "", job.dueDate ? `due ${jobTime(job.dueDate)}` : ""].filter(Boolean).join(" · ");
}

/** A job that is still out with the translators past its due date. */
export const isOverdue = (job: TranslationJob, now = new Date()) => (job.state === "in_progress" || job.state === "awaiting") && Boolean(job.dueDate) && new Date(job.dueDate!).getTime() < now.getTime();

/** A language's job in a few characters for a sheet cell: "ready", "0/3", "awaiting", "error", "cancelled". */
export function jobBadge(job: TranslationJob): string {
  if (job.state === "in_progress") return job.totalStrings ? `${job.completedStrings ?? 0}/${job.totalStrings}` : "in progress";
  return { awaiting: "awaiting", ready: "ready", error: "error", cancelled: "cancelled", in_progress: "in progress" }[job.state];
}

/**
 * The Translation columns a SKU's jobs can fill: the job name, the day it was submitted and the day it is due. Only a cell that is empty is
 * filled (a person's entry stands), and cancelled jobs and jobs that failed to submit are not what the row is waiting on.
 */
export function jobFieldFills(jobs: TranslationJob[], current: { translationJob: string; translationSubmitted: string; translationDeadline: string }): Partial<typeof current> {
  const live = jobs.filter((j) => j.state !== "cancelled" && j.state !== "error");
  if (!live.length) return {};
  const earliest = live.map((j) => j.submittedAt).filter((t): t is string => Boolean(t)).sort()[0] ?? null;
  const latestDue = live.map((j) => j.dueDate).filter((t): t is string => Boolean(t)).sort().at(-1) ?? null;
  return {
    ...(current.translationJob ? {} : { translationJob: live[0].jobName }),
    ...(current.translationSubmitted || !earliest ? {} : { translationSubmitted: jobDay(earliest) }),
    ...(current.translationDeadline || !latestDue ? {} : { translationDeadline: jobDay(latestDue) }),
  };
}
