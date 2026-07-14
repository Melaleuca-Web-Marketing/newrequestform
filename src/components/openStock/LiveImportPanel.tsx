"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, ChevronDown, Circle, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { ImportPayload } from "@/lib/openStock/excelTemplate";

type ConnectionState = "idle" | "awaiting-login" | "connected";
type ImportStepId = "sign-in" | "prompts" | "sku-page" | "extract" | "apply";

const IMPORT_STEPS: { id: ImportStepId; label: string; description: string }[] = [
  {
    id: "sign-in",
    label: "Signing in",
    description: "Opening Melaleuca and completing login.",
  },
  {
    id: "prompts",
    label: "Clearing prompts",
    description: "Checking for post-login warning or order modals.",
  },
  {
    id: "sku-page",
    label: "Preparing SKU page",
    description: "Starting product page navigation and waiting for SKU content.",
  },
  {
    id: "extract",
    label: "Reading details",
    description: "Waiting for product content and extracting supported fields.",
  },
  {
    id: "apply",
    label: "Applying import",
    description: "Filling the SKU request form with imported content.",
  },
];

export default function LiveImportPanel({
  onImport,
  embedded = false,
  hideCollapsedHeader = false,
  openToken,
  className,
}: {
  onImport: (payload: ImportPayload) => void;
  embedded?: boolean;
  hideCollapsedHeader?: boolean;
  openToken?: number;
  className?: string;
}) {
  const [connection, setConnection] = useState<ConnectionState>("idle");
  const [checking, setChecking] = useState(false);
  const [importing, setImporting] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [sku, setSku] = useState("");
  const [importStep, setImportStep] = useState<ImportStepId | null>(null);
  const [expanded, setExpanded] = useState(false);
  const previousOpenTokenRef = useRef(openToken);
  const pollRef = useRef<number | null>(null);
  const progressTimersRef = useRef<number[]>([]);

  function clearProgressTimers() {
    progressTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    progressTimersRef.current = [];
  }

  function startImportProgress(hasCredentials: boolean) {
    clearProgressTimers();
    setImportStep(hasCredentials ? "sign-in" : "sku-page");

    const timedSteps: { delay: number; step: ImportStepId }[] = hasCredentials
      ? [
          { delay: 2500, step: "prompts" },
          { delay: 6500, step: "sku-page" },
          { delay: 11000, step: "extract" },
        ]
      : [
          { delay: 2500, step: "extract" },
        ];

    progressTimersRef.current = timedSteps.map(({ delay, step }) =>
      window.setTimeout(() => setImportStep(step), delay)
    );
  }

  async function checkStatus() {
    setChecking(true);
    try {
      const response = await fetch("/api/liveImport/status", { cache: "no-store" });
      const json = await response.json().catch(() => ({}));
      if (json.authenticated) {
        setConnection("connected");
        if (pollRef.current) window.clearInterval(pollRef.current);
        pollRef.current = null;
      }
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    checkStatus();
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
      clearProgressTimers();
    };
  }, []);

  useEffect(() => {
    if (openToken === undefined || openToken === previousOpenTokenRef.current) {
      return;
    }

    previousOpenTokenRef.current = openToken;
    setExpanded(true);
  }, [openToken]);

  async function openLoginForManualSignIn() {
    const response = await fetch("/api/liveImport/connect", { method: "POST" });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(json.error || "Unable to open Melaleuca login.");

    setConnection("awaiting-login");
    toast.info("Melaleuca login opened. Complete login in the browser window, then click Import SKU again.");
    if (pollRef.current) window.clearInterval(pollRef.current);
    pollRef.current = window.setInterval(checkStatus, 3000);
    await checkStatus();
  }

  async function importSku() {
    const nextSku = sku.trim();
    if (!nextSku) {
      toast.error("Enter a SKU number to import.");
      return;
    }

    setImporting(true);
    try {
      const hasCredentials = Boolean(username.trim() && password);
      startImportProgress(hasCredentials);
      if (!hasCredentials && connection !== "connected") {
        setImportStep(null);
        await openLoginForManualSignIn();
        return;
      }

      const response = hasCredentials ? await importWithCredentials(nextSku) : await scrape(nextSku);
      setImportStep("apply");
      const importJson = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(importJson.error || "Unable to import live SKU.");

      onImport(importJson as ImportPayload);
      setConnection("idle");
      setPassword("");
      toast.success("Imported live SKU. Review the fields, then save.");
    } catch (error) {
      setPassword("");
      toast.error(error instanceof Error ? error.message : "Unable to import SKU.");
      if (error instanceof Error && /connect|login/i.test(error.message)) {
        setConnection("awaiting-login");
      }
    } finally {
      clearProgressTimers();
      setImporting(false);
      setImportStep(null);
    }
  }

  function importWithCredentials(nextSku: string) {
    return fetch("/api/liveImport/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sku: nextSku,
        username: username.trim(),
        password,
      }),
    });
  }

  function scrape(nextSku: string) {
    return fetch("/api/liveImport/scrape", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sku: nextSku }),
    });
  }

  const statusLabel =
    connection === "connected"
      ? "Connected"
      : connection === "awaiting-login"
        ? "Awaiting login"
        : "Not connected";

  if (hideCollapsedHeader && !expanded) {
    return null;
  }

  return (
    <div
      className={cn(
        embedded ? "rounded-lg bg-background/70 p-3" : "rounded-xl border bg-background p-3",
        className
      )}
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((current) => !current)}
        className="flex w-full items-start justify-between gap-3 text-left"
      >
        <span className="min-w-0">
          <span className="block text-sm font-semibold">
            Import from live SKU <span className="text-muted-foreground">(Optional)</span>
          </span>
          <span className="block text-xs text-muted-foreground">
            Pull live site content into this form. Leave closed when entering a new SKU manually below.
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span
            className={cn(
              "hidden w-fit items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium sm:inline-flex",
              connection === "connected"
                ? "border-green-200 bg-green-50 text-green-700"
                : connection === "awaiting-login"
                  ? "border-amber-200 bg-amber-50 text-amber-700"
                  : "bg-muted text-muted-foreground"
            )}
          >
            {connection === "connected" ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : checking ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : null}
            {statusLabel}
          </span>
          <ChevronDown
            className={cn(
              "mt-1 h-4 w-4 text-muted-foreground transition-transform",
              expanded && "rotate-180"
            )}
          />
        </span>
      </button>

      {expanded ? (
        <div className="mt-3">
          <span
            className={cn(
              "mb-3 inline-flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium sm:hidden",
              connection === "connected"
                ? "border-green-200 bg-green-50 text-green-700"
                : connection === "awaiting-login"
                  ? "border-amber-200 bg-amber-50 text-amber-700"
                  : "bg-muted text-muted-foreground"
            )}
          >
            {connection === "connected" ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : checking ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : null}
            {statusLabel}
          </span>
          <p className="mb-3 text-xs text-muted-foreground">
            Enter credentials to sign in and import in one pass, or leave them blank to open the login window.
          </p>
          {importing && importStep ? (
            <div className="mb-3 rounded-lg border border-green-200 bg-green-50/70 p-3">
              <div className="mb-2 flex items-center justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-green-800">
                  Import in progress
                </p>
                <p className="text-xs text-green-700">
                  {IMPORT_STEPS.findIndex((step) => step.id === importStep) + 1} of {IMPORT_STEPS.length}
                </p>
              </div>
              <div className="grid gap-2">
                {IMPORT_STEPS.map((step, index) => {
                  const activeIndex = IMPORT_STEPS.findIndex((item) => item.id === importStep);
                  const isComplete = index < activeIndex;
                  const isActive = step.id === importStep;

                  return (
                    <div
                      key={step.id}
                      className={cn(
                        "flex items-start gap-2 rounded-md px-2 py-1.5",
                        isActive ? "bg-white shadow-sm" : "bg-transparent"
                      )}
                    >
                      <span className="mt-0.5 text-green-700">
                        {isComplete ? (
                          <CheckCircle2 className="h-4 w-4" />
                        ) : isActive ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Circle className="h-4 w-4" />
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-foreground">{step.label}</span>
                        {isActive ? (
                          <span className="block text-xs text-muted-foreground">{step.description}</span>
                        ) : null}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
          <div className="grid gap-2">
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="Melaleuca username"
                autoComplete="username"
                className="h-8 text-sm"
              />
              <Input
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Password"
                type="password"
                autoComplete="current-password"
                className="h-8 text-sm"
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    importSku();
                  }
                }}
              />
            </div>
            <div className="flex min-w-0 gap-2 lg:col-span-2">
              <Input
                value={sku}
                onChange={(event) => setSku(event.target.value)}
                placeholder="Live SKU to import"
                inputMode="numeric"
                className="h-8 text-sm"
              />
              <Button
                type="button"
                size="sm"
                disabled={importing}
                onClick={importSku}
              >
                {importing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                {username.trim() && password ? "Sign in & import" : "Import SKU"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
