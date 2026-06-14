"use client";

import {
  AlertCircle,
  AlertTriangle,
  Check,
  ChevronRight,
  Info,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { Button } from "../ui/button";
import { cn } from "@/lib/utils";
import type { QaFinding, QaResult, QaSeverity } from "@/lib/qa/types";

const SEVERITY_META: Record<
  QaSeverity,
  { label: string; icon: typeof AlertCircle; text: string; iconClass: string }
> = {
  error: {
    label: "Errors",
    icon: AlertCircle,
    text: "text-destructive",
    iconClass: "text-destructive",
  },
  warning: {
    label: "Warnings",
    icon: AlertTriangle,
    text: "text-amber-600 dark:text-amber-500",
    iconClass: "text-amber-600 dark:text-amber-500",
  },
  info: {
    label: "Info",
    icon: Info,
    text: "text-muted-foreground",
    iconClass: "text-muted-foreground",
  },
};

function summaryLine(result: QaResult): string {
  if (result.passed && result.warningCount === 0 && result.infoCount === 0) {
    return "All checks passed.";
  }
  const parts: string[] = [];
  if (result.errorCount) parts.push(`${result.errorCount} error${result.errorCount === 1 ? "" : "s"}`);
  if (result.warningCount) parts.push(`${result.warningCount} warning${result.warningCount === 1 ? "" : "s"}`);
  if (result.infoCount) parts.push(`${result.infoCount} note${result.infoCount === 1 ? "" : "s"}`);
  return parts.join(", ") || "All checks passed.";
}

function FindingRow({
  finding,
  onGoToStep,
}: {
  finding: QaFinding;
  onGoToStep: (step: number) => void;
}) {
  const meta = SEVERITY_META[finding.severity];
  const Icon = meta.icon;
  return (
    <div className="flex items-start gap-2.5 rounded-md border bg-background px-3 py-2.5">
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", meta.iconClass)} />
      <div className="min-w-0 flex-1">
        <p className="text-sm">{finding.message}</p>
        {finding.detail && (
          <p className="mt-0.5 text-xs text-muted-foreground break-words">{finding.detail}</p>
        )}
      </div>
      {finding.stepIndex != null && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="shrink-0 gap-0.5 text-xs"
          onClick={() => onGoToStep(finding.stepIndex!)}
        >
          Go to step
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      )}
    </div>
  );
}

export default function QaPanel({
  result,
  running,
  onRerun,
  onGoToStep,
}: {
  result: QaResult | null;
  running: boolean;
  onRerun: () => void;
  onGoToStep: (step: number) => void;
}) {
  const groups: QaSeverity[] = ["error", "warning", "info"];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {result?.passed && !running ? (
            <Check className="h-5 w-5 text-primaryCol" />
          ) : result && !running && result.errorCount > 0 ? (
            <AlertCircle className="h-5 w-5 text-destructive" />
          ) : null}
          <div>
            <p className="text-sm font-semibold">Quality checks</p>
            <p className="text-xs text-muted-foreground">
              {running
                ? "Running quality checks…"
                : result
                ? summaryLine(result)
                : "Not run yet."}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0 gap-1.5"
          onClick={onRerun}
          disabled={running}
        >
          <RefreshCw className={cn("h-3.5 w-3.5", running && "animate-spin")} />
          Re-run
        </Button>
      </div>

      {/* Running with no prior result */}
      {running && !result && (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-10 text-center">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Running quality checks…</p>
        </div>
      )}

      {/* All clear */}
      {result && !running && result.findings.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-10 text-center">
          <Check className="h-6 w-6 text-primaryCol" />
          <p className="text-sm font-medium">All checks passed</p>
          <p className="max-w-md text-sm text-muted-foreground">
            No issues found. Click Save SKU to add it to the work request.
          </p>
        </div>
      )}

      {/* Grouped findings */}
      {result && result.findings.length > 0 && (
        <div className="space-y-4">
          {groups.map((severity) => {
            const items = result.findings.filter((f) => f.severity === severity);
            if (!items.length) return null;
            const meta = SEVERITY_META[severity];
            const Icon = meta.icon;
            return (
              <div key={severity} className="space-y-2">
                <div className={cn("flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide", meta.text)}>
                  <Icon className="h-3.5 w-3.5" />
                  {meta.label} ({items.length})
                </div>
                <div className="space-y-1.5">
                  {items.map((finding, i) => (
                    <FindingRow
                      key={`${finding.checkId}-${i}`}
                      finding={finding}
                      onGoToStep={onGoToStep}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
