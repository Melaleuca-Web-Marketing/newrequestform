import { ALL_CHECKS } from "./registry";
import type { QaContext, QaFinding, QaResult, QaSeverity } from "./types";

const SEVERITY_ORDER: Record<QaSeverity, number> = {
  error: 0,
  warning: 1,
  info: 2,
};

function isCountedFinding(finding: QaFinding) {
  return finding.outcome !== "pass";
}

/**
 * Run every registered QA check over the context. Sync and async checks are
 * normalized via `await`; each check is isolated so a thrown error, a rejected
 * catalog fetch, or a failed dictionary load degrades to a single non-blocking
 * `info` finding rather than breaking the whole panel.
 *
 * Pure (no UI, no DOM) so it can also run server-side.
 */
export async function runQaChecks(ctx: QaContext): Promise<QaResult> {
  const settled = await Promise.allSettled(
    ALL_CHECKS.map(async (check): Promise<QaFinding[]> => {
      try {
        return await check.run(ctx);
      } catch (e) {
        return [
          {
            checkId: check.id,
            severity: "info",
            message: `QA check "${check.id}" could not run.`,
            detail: e instanceof Error ? e.message : String(e),
          },
        ];
      }
    })
  );

  // Preserve registry order across checks, then stable-sort by severity so
  // errors surface first within the flat list.
  const findings = settled
    .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
    .map((finding, index) => ({ finding, index }))
    .sort((a, b) => {
      const sev =
        SEVERITY_ORDER[a.finding.severity] - SEVERITY_ORDER[b.finding.severity];
      return sev !== 0 ? sev : a.index - b.index;
    })
    .map((entry) => entry.finding);

  const countedFindings = findings.filter(isCountedFinding);
  const errorCount = countedFindings.filter((f) => f.severity === "error").length;
  const warningCount = countedFindings.filter((f) => f.severity === "warning").length;
  const infoCount = countedFindings.filter((f) => f.severity === "info").length;

  return {
    findings,
    errorCount,
    warningCount,
    infoCount,
    passed: errorCount === 0,
    ranAt: Date.now(),
  };
}
