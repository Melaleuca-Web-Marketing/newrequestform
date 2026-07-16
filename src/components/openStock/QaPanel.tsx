"use client";

import { useState } from "react";
import { toast } from "sonner";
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

const SKU_SETUP_CHECK_PREFIX = "skuSetup.";

function isSkuSetupFinding(finding: QaFinding) {
  return finding.checkId.startsWith(SKU_SETUP_CHECK_PREFIX);
}

function isPassFinding(finding: QaFinding) {
  return finding.outcome === "pass";
}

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

function findingKey(finding: QaFinding) {
  return [
    finding.checkId,
    finding.field ?? "",
    finding.message,
    finding.detail ?? "",
    finding.stepIndex ?? "",
  ].join("|");
}

function spellingWords(finding: QaFinding): string[] {
  if (finding.checkId !== "spelling.misspellings" || !finding.detail) return [];
  const seen = new Set<string>();
  return finding.detail
    .split(";")
    .map((part) => part.replace(/\s*\(suggestions:.*\)$/i, "").trim())
    .filter((word) => /^[A-Za-z][A-Za-z'-]*$/.test(word))
    .filter((word) => {
      const key = word.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function SpellingActions({
  finding,
  onIgnore,
  onRerun,
}: {
  finding: QaFinding;
  onIgnore: () => void;
  onRerun: () => void;
}) {
  const words = spellingWords(finding);
  const [addingWord, setAddingWord] = useState<string | null>(null);

  if (!words.length) return null;

  async function addWord(word: string) {
    if (addingWord) return;
    setAddingWord(word);
    try {
      const res = await fetch("/api/qa/brand-terms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ term: word, createdBy: "SKU Request QA" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok && res.status !== 409) {
        throw new Error(json.error || `Failed (HTTP ${res.status})`);
      }
      toast.success(
        res.status === 409
          ? `"${word}" is already in the brand dictionary.`
          : `Added "${word}" to the brand dictionary.`
      );
      onRerun();
    } catch (err) {
      toast.error((err as Error)?.message || "Could not add the word.");
    } finally {
      setAddingWord(null);
    }
  }

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      {words.map((word) => (
        <Button
          key={word}
          type="button"
          variant="outline"
          size="sm"
          className="h-7 px-2 text-xs"
          disabled={!!addingWord}
          onClick={() => addWord(word)}
        >
          {addingWord === word && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
          Add &quot;{word}&quot;
        </Button>
      ))}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 px-2 text-xs text-muted-foreground"
        onClick={onIgnore}
      >
        Ignore
      </Button>
    </div>
  );
}

function FindingRow({
  finding,
  onGoToStep,
  onIgnore,
  onRerun,
}: {
  finding: QaFinding;
  onGoToStep: (step: number) => void;
  onIgnore: () => void;
  onRerun: () => void;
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
        <SpellingActions finding={finding} onIgnore={onIgnore} onRerun={onRerun} />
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

function PassRow({ finding }: { finding: QaFinding }) {
  return (
    <div className="flex items-start gap-2.5 rounded-md border border-primaryCol/20 bg-primaryCol/5 px-3 py-2.5">
      <Check className="mt-0.5 h-4 w-4 shrink-0 text-primaryCol" />
      <div className="min-w-0 flex-1">
        <p className="text-sm">{finding.message}</p>
        {finding.detail && (
          <p className="mt-0.5 text-xs text-muted-foreground break-words">{finding.detail}</p>
        )}
      </div>
    </div>
  );
}

type SkuSetupPassSummaryItem = {
  kind: "Web" | "Pricing" | "Points" | "Setup";
  detail: string;
};

type SkuSetupPassSummaryGroup = {
  market: string;
  items: SkuSetupPassSummaryItem[];
};

function passKindFromMessage(message: string): SkuSetupPassSummaryItem["kind"] {
  if (message.includes("Web availability")) return "Web";
  if (message.includes("pricing")) return "Pricing";
  if (message.includes("points")) return "Points";
  return "Setup";
}

function passMarketFromMessage(message: string, kind: SkuSetupPassSummaryItem["kind"]) {
  const marker =
    kind === "Web"
      ? " Web availability"
      : kind === "Pricing"
        ? " pricing"
        : kind === "Points"
          ? " points"
          : " setup";
  const markerIndex = message.indexOf(marker);
  return markerIndex > 0 ? message.slice(0, markerIndex) : "Selected market";
}

function compactPassDetail(detail: string | undefined, kind: SkuSetupPassSummaryItem["kind"]) {
  if (!detail) return "";

  const marker =
    kind === "Web"
      ? "Unexpired Web rows: "
      : kind === "Pricing"
        ? "Unexpired pricing rows: "
        : kind === "Points"
          ? "Unexpired points rows: "
          : "";

  if (!marker) return detail.replace(/\.$/, "");

  const [, compactDetail] = detail.split(marker);
  return (compactDetail || detail).replace(/\.$/, "");
}

function summarizeSkuSetupPasses(findings: QaFinding[]): SkuSetupPassSummaryGroup[] {
  const groups = new Map<string, SkuSetupPassSummaryItem[]>();

  findings.forEach((finding) => {
    const kind = passKindFromMessage(finding.message);
    const market = passMarketFromMessage(finding.message, kind);
    const items = groups.get(market) ?? [];
    items.push({
      kind,
      detail: compactPassDetail(finding.detail, kind),
    });
    groups.set(market, items);
  });

  const sortOrder: Record<SkuSetupPassSummaryItem["kind"], number> = {
    Web: 0,
    Pricing: 1,
    Points: 2,
    Setup: 3,
  };

  return Array.from(groups.entries()).map(([market, items]) => ({
    market,
    items: items.sort((a, b) => sortOrder[a.kind] - sortOrder[b.kind]),
  }));
}

function SkuSetupPassSummary({ findings }: { findings: QaFinding[] }) {
  const groups = summarizeSkuSetupPasses(findings);

  return (
    <div className="rounded-md border border-primaryCol/20 bg-primaryCol/5 px-3 py-2.5">
      <div className="flex items-start gap-2.5">
        <Check className="mt-0.5 h-4 w-4 shrink-0 text-primaryCol" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">SKU setup validation passed.</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Web availability, pricing, and points will be active for the selected markets.
          </p>
        </div>
      </div>
      <div className="mt-2 grid gap-2 md:grid-cols-2">
        {groups.map((group) => (
          <div
            key={group.market}
            className="rounded-md border border-primaryCol/10 bg-background/80 px-3 py-2"
          >
            <p className="text-xs font-semibold text-foreground">{group.market}</p>
            <div className="mt-1 space-y-0.5">
              {group.items.map((item) => (
                <div
                  key={`${group.market}-${item.kind}`}
                  className="flex gap-2 text-xs text-muted-foreground"
                >
                  <span className="w-12 shrink-0 font-medium text-foreground">{item.kind}</span>
                  <span className="min-w-0 break-words">{item.detail}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function FindingGroup({
  severity,
  findings,
  onGoToStep,
  onIgnore,
  onRerun,
}: {
  severity: QaSeverity;
  findings: QaFinding[];
  onGoToStep: (step: number) => void;
  onIgnore: (finding: QaFinding) => void;
  onRerun: () => void;
}) {
  const meta = SEVERITY_META[severity];
  const Icon = meta.icon;

  return (
    <div className="space-y-2">
      <div className={cn("flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide", meta.text)}>
        <Icon className="h-3.5 w-3.5" />
        {meta.label} ({findings.length})
      </div>
      <div className="space-y-1.5">
        {findings.map((finding, i) => (
          <FindingRow
            key={`${finding.checkId}-${i}`}
            finding={finding}
            onGoToStep={onGoToStep}
            onIgnore={() => onIgnore(finding)}
            onRerun={onRerun}
          />
        ))}
      </div>
    </div>
  );
}

function SkuSetupValidationSection({
  findings,
  onGoToStep,
  onRerun,
}: {
  findings: QaFinding[];
  onGoToStep: (step: number) => void;
  onRerun: () => void;
}) {
  const issueFindings = findings.filter((finding) => !isPassFinding(finding));
  const passFindings = findings.filter(isPassFinding);
  const hasIssues = issueFindings.length > 0;
  const hasPasses = passFindings.length > 0;
  const Icon = hasIssues ? AlertTriangle : hasPasses ? Check : Info;

  return (
    <div className="space-y-2">
      <div
        className={cn(
          "flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide",
          hasIssues
            ? "text-amber-600 dark:text-amber-500"
            : hasPasses
              ? "text-primaryCol"
              : "text-muted-foreground"
        )}
      >
        <Icon className="h-3.5 w-3.5" />
        SKU setup validation
      </div>
      <div className="space-y-1.5">
        {hasIssues ? (
          <>
            {issueFindings.map((finding, i) => (
              <FindingRow
                key={`${finding.checkId}-${i}`}
                finding={{ ...finding, severity: "warning" }}
                onGoToStep={onGoToStep}
                onIgnore={() => {}}
                onRerun={onRerun}
              />
            ))}
            {passFindings.map((finding, i) => (
              <PassRow key={`${finding.checkId}-pass-${i}`} finding={finding} />
            ))}
          </>
        ) : hasPasses ? (
          <SkuSetupPassSummary findings={passFindings} />
        ) : (
          <div className="flex items-start gap-2.5 rounded-md border bg-muted/20 px-3 py-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <p className="text-sm">SKU setup validation did not run.</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Enter a SKU number and re-run quality checks to validate ProductService setup.
              </p>
            </div>
          </div>
        )}
      </div>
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
  const [ignoredFindingKeys, setIgnoredFindingKeys] = useState<Set<string>>(new Set());
  const skuSetupFindings = result?.findings.filter(isSkuSetupFinding) ?? [];
  const nonSkuSetupFindings =
    result?.findings.filter(
      (finding) =>
        !isSkuSetupFinding(finding) &&
        !isPassFinding(finding) &&
        !ignoredFindingKeys.has(findingKey(finding))
    ) ?? [];

  function ignoreFinding(finding: QaFinding) {
    setIgnoredFindingKeys((current) => {
      const next = new Set(current);
      next.add(findingKey(finding));
      return next;
    });
  }

  function rerunChecks() {
    setIgnoredFindingKeys(new Set());
    onRerun();
  }

  return (
    <div className="space-y-4">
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
                ? "Running quality checks..."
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
          onClick={rerunChecks}
          disabled={running}
        >
          <RefreshCw className={cn("h-3.5 w-3.5", running && "animate-spin")} />
          Re-run
        </Button>
      </div>

      {running && !result && (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-10 text-center">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Running quality checks...</p>
        </div>
      )}

      {result && !running && (
        <div className="space-y-4">
          {(["error"] as QaSeverity[]).map((severity) => {
            const items = nonSkuSetupFindings.filter((f) => f.severity === severity);
            if (!items.length) return null;
            return (
              <FindingGroup
                key={severity}
                severity={severity}
                findings={items}
                onGoToStep={onGoToStep}
                onIgnore={ignoreFinding}
                onRerun={rerunChecks}
              />
            );
          })}

          <SkuSetupValidationSection
            findings={skuSetupFindings}
            onGoToStep={onGoToStep}
            onRerun={rerunChecks}
          />

          {(["warning", "info"] as QaSeverity[]).map((severity) => {
            const items = nonSkuSetupFindings.filter((f) => f.severity === severity);
            if (!items.length) return null;
            return (
              <FindingGroup
                key={severity}
                severity={severity}
                findings={items}
                onGoToStep={onGoToStep}
                onIgnore={ignoreFinding}
                onRerun={rerunChecks}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
