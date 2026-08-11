"use client";

import { useState, useCallback, Suspense, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useRouter, useSearchParams } from "next/navigation";
import PreviewPane, { type ProductForm } from "@/components/openStock/PreviewPane";
import OpenStockSKUForm, { type OpenStockSKUFormHandle } from "@/components/openStock/OpenStockSKUForm";
import type { OpenStockSKUFormData } from "@/components/openStock/OpenStockTypes";
import type { ImportPayload } from "@/lib/openStock/excelTemplate";
import { decodeOpenStockList } from "@/lib/openStock/categoryFacets";
import { AlertCircle, Loader2 } from "lucide-react";

export default function NewOpenStock() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <NewOpenStockContent />
    </Suspense>
  );
}

function NewOpenStockContent() {
  const searchParams = useSearchParams();
  const requestId = searchParams.get("requestId");
  const duplicateFrom = searchParams.get("duplicateFrom");
  const editId = searchParams.get("editId");
  const lateUpdateAcknowledged = searchParams.get("lateUpdateAcknowledged") === "1";
  const sourceId = editId ?? duplicateFrom;
  const isEditMode = Boolean(editId);
  const router = useRouter();

  const [previewProduct, setPreviewProduct] = useState<ProductForm | null>(null);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [formDirty, setFormDirty] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [workRequestGoLiveDate, setWorkRequestGoLiveDate] = useState<string | null>(null);
  const [updateApprovalWarningDays, setUpdateApprovalWarningDays] = useState(14);
  const [workRequestMetadataLoading, setWorkRequestMetadataLoading] = useState(Boolean(requestId));
  const [sourceImport, setSourceImport] = useState<ImportPayload | null>(null);
  const [sourceStatus, setSourceStatus] = useState<string | null>(null);
  const [sourceLoading, setSourceLoading] = useState(Boolean(sourceId));
  const [sourceError, setSourceError] = useState<string | null>(null);
  const formRef = useRef<OpenStockSKUFormHandle>(null);
  const formLoading = workRequestMetadataLoading || sourceLoading;

  useEffect(() => {
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, []);

  useEffect(() => {
    if (!requestId) return;
    let cancelled = false;

    fetch(`/api/workRequest/${requestId}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((workRequest: { dueDate?: string | null; updateApprovalWarningDays?: number } | null) => {
        if (cancelled) return;
        setWorkRequestGoLiveDate(workRequest?.dueDate?.slice(0, 10) ?? null);
        if (typeof workRequest?.updateApprovalWarningDays === "number") {
          setUpdateApprovalWarningDays(workRequest.updateApprovalWarningDays);
        }
      })
      .catch(() => {
        if (!cancelled) setWorkRequestGoLiveDate(null);
      })
      .finally(() => {
        if (!cancelled) setWorkRequestMetadataLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [requestId]);

  useEffect(() => {
    if (!sourceId) return;

    let cancelled = false;

    fetch(`/api/requests/openstock/${sourceId}`)
      .then(async (response) => {
        const json = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(json.message || "Unable to load the SKU.");
        }
        return json as OpenStockDuplicateSource;
      })
      .then((source) => {
        if (cancelled) return;
        setSourceImport(openStockToFormImport(source, { blankSku: !isEditMode }));
        setSourceStatus(source.status ?? null);
        const sourceDueDate = source.workRequestItem?.workRequest?.dueDate;
        if (sourceDueDate) {
          setWorkRequestGoLiveDate(sourceDueDate.slice(0, 10));
        }
      })
      .catch((error) => {
        if (cancelled) return;
        setSourceError(error instanceof Error ? error.message : "Unable to load the SKU.");
      })
      .finally(() => {
        if (!cancelled) setSourceLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isEditMode, sourceId]);

  function handleReturnToRequest() {
    if (!formDirty) {
      router.push(`/workRequest/${requestId}`);
      return;
    }
    setShowLeaveConfirm(true);
  }

  async function handleSaveDraftAndReturn() {
    setSavingDraft(true);
    const saved = await formRef.current?.saveDraft();
    if (saved) {
      setShowLeaveConfirm(false);
    }
    setSavingDraft(false);
  }

  const handlePreviewChange = useCallback(
    (
      data: OpenStockSKUFormData,
      extras: { recommendedProducts: string[]; accessories: string[] }
    ) => {
      setPreviewProduct({
        sku: data.skuNumber ?? "",
        productName: data.productName ?? "",
        shortDescription: data.shortDescriptionenUS ?? "",
        longDescription: data.longDescription ?? "",
        longDescriptionenCA: data.longDescriptionenCA ?? "",
        longDescriptionesMX: data.longDescriptionesMX ?? "",
        stamp: data.stamp ?? null,
        offSaleMessage: data.offSaleMessage ?? null,
        onSaleDate: data.onSaleDateenUS ?? null,
        offSaleDate: data.offSaleDateenUS ?? null,
        uomValueUS: data.unitOfMeasureValueenUS ?? "",
        uomTitleUS: data.unitOfMeasureTitleenUS ?? "",
        uomValueCA: data.unitOfMeasureValueenCA ?? "",
        uomTitleCA: data.unitOfMeasureTitleenCA ?? "",
        savingsUS: data.savingsAmountenUS ?? null,
        savingsCA: data.savingsAmountenCA ?? null,
        savingsMX: data.savingsAmountesMX ?? null,
        recommendations: extras.recommendedProducts
          .map((s) => s.trim())
          .filter(Boolean)
          .map((sku) => ({ sku })),
        accessories: extras.accessories
          .map((s) => s.trim())
          .filter(Boolean)
          .map((accessorySku) => ({ accessorySku })),
        cultures: [],
      });
    },
    []
  );

  return (
    <main className="mx-auto grid min-h-[calc(100vh-57px)] items-start gap-6 px-4 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(360px,1fr)]">
      {/* Left column — wizard */}
      <div className="flex min-w-0 flex-col">
        <div className="mb-5 flex flex-col gap-3 shrink-0 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold">
              {isEditMode
                ? sourceStatus === "DRAFT"
                  ? "Finish SKU Request Draft"
                  : "New SKU Request Version"
                : duplicateFrom
                  ? "Duplicate SKU Request"
                  : "New SKU Request"}
            </h1>
            {duplicateFrom && (
              <p className="mt-1 text-sm text-muted-foreground">
                Existing content is prefilled. Enter the new SKU number before saving.
              </p>
            )}
            {isEditMode && (
              <p className="mt-1 text-sm text-muted-foreground">
                Existing content is loaded into the full SKU form with live preview.
              </p>
            )}
          </div>
          <Button variant="outline" size="sm" onClick={handleReturnToRequest}>
            Return to Request
          </Button>
        </div>
        {sourceLoading && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading SKU...
          </div>
        )}
        {sourceError && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{sourceError}</span>
          </div>
        )}
        {formLoading ? (
          <div className="mb-4 flex items-center gap-2 rounded-lg border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading request details...
          </div>
        ) : (
          <div className="min-w-0">
            <OpenStockSKUForm
              ref={formRef}
              workRequestId={Number(requestId) || 0}
              workRequestGoLiveDate={workRequestGoLiveDate}
              updateApprovalWarningDays={updateApprovalWarningDays}
              lateUpdateWarningAcknowledged={lateUpdateAcknowledged}
              initialImport={sourceImport}
              initialImportIsDirty={!isEditMode}
              editingOpenStockId={editId ? Number(editId) : null}
              editingStatus={sourceStatus}
              onPreviewChange={handlePreviewChange}
              onFieldFocus={setFocusedField}
              onDirtyChange={setFormDirty}
            />
          </div>
        )}
      </div>

      {/* Right column — live preview */}
      <PreviewPane
        product={previewProduct}
        culture="en-US"
        highlightField={focusedField}
      />

      <AlertDialog open={showLeaveConfirm} onOpenChange={setShowLeaveConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>
              This SKU has unsaved changes. If you return to the request now, they
              will be lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <Button
              type="button"
              variant="outline"
              disabled={savingDraft}
              onClick={() => void handleSaveDraftAndReturn()}
            >
              {savingDraft ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save draft"
              )}
            </Button>
            <AlertDialogAction
              disabled={savingDraft}
              onClick={() => router.push(`/workRequest/${requestId}`)}
            >
              Discard changes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}

type DuplicateCulture = {
  culture: string;
  productName?: string | null;
  shortDescription?: string | null;
  longDescription?: string | null;
  savingsAmount?: string | number | null;
  onSaleDate?: string | null;
  offSaleDate?: string | null;
  unitOfMeasureValue?: string | null;
  unitOfMeasureTitle?: string | null;
};

type OpenStockDuplicateSource = {
  status?: string | null;
  sku?: string | null;
  stamp?: OpenStockSKUFormData["stamp"] | null;
  offSaleMessage?: OpenStockSKUFormData["offSaleMessage"] | null;
  isPdpRequested?: boolean | null;
  pdpWorkRequest?: string | null;
  notes?: string | null;
  imageSkusUS?: string | null;
  imageHeroPathUS?: string | null;
  imageGlamourPathsUS?: string | null;
  imageSkusCA?: string | null;
  imageHeroPathCA?: string | null;
  imageGlamourPathsCA?: string | null;
  labelInfoUS?: string | null;
  labelPackagingPathUS?: string | null;
  labelPackagingPathCA?: string | null;
  categorySuggestions?: string | null;
  dietaryNeedFacets?: string | null;
  content?: DuplicateCulture[];
  recommendedProducts?: { recommendedSku?: string | null }[];
  accessories?: { accessorySku?: string | null }[];
  workRequestItem?: {
    workRequest?: {
      dueDate?: string | null;
    } | null;
  } | null;
};

function normalizeDuplicateCulture(culture: string) {
  if (culture === "esUS") return "enUS";
  if (culture === "frCA") return "enCA";
  if (culture === "enUS" || culture === "enCA" || culture === "esMX") return culture;
  return null;
}

function dateOnly(value: string | null | undefined) {
  return value ? value.slice(0, 10) : "";
}

function openStockToFormImport(
  source: OpenStockDuplicateSource,
  options: { blankSku: boolean }
): ImportPayload {
  const byCulture = new Map<string, DuplicateCulture>();
  for (const content of source.content ?? []) {
    const culture = normalizeDuplicateCulture(content.culture);
    if (culture && !byCulture.has(culture)) byCulture.set(culture, content);
  }

  const us = byCulture.get("enUS");
  const ca = byCulture.get("enCA");
  const mx = byCulture.get("esMX");
  const primary = us ?? ca ?? mx ?? source.content?.[0];
  const cultures = Array.from(byCulture.keys()) as OpenStockSKUFormData["cultures"];
  const fields: OpenStockSKUFormData = {
    cultures: cultures.length ? cultures : ["enUS"],
    skuNumber: options.blankSku ? "" : source.sku ?? "",
    productName: primary?.productName ?? "",
    stamp: source.stamp ?? undefined,
    offSaleMessage: source.offSaleMessage ?? undefined,
    shortDescriptionenUS: us?.shortDescription ?? primary?.shortDescription ?? "",
    shortDescriptionenCA: ca?.shortDescription ?? "",
    longDescription: us?.longDescription ?? primary?.longDescription ?? "",
    longDescriptionenCA: ca?.longDescription ?? "",
    longDescriptionesMX: mx?.longDescription ?? "",
    isPdpRequested: Boolean(source.isPdpRequested),
    pdpWorkRequest: source.pdpWorkRequest ?? "",
    notes: source.notes ?? "",
    imageSkusUS: source.imageSkusUS ?? "",
    imageHeroPathUS: source.imageHeroPathUS ?? "",
    imageGlamourPathsUS: source.imageGlamourPathsUS ?? "",
    imageSkusCA: source.imageSkusCA ?? "",
    imageHeroPathCA: source.imageHeroPathCA ?? "",
    imageGlamourPathsCA: source.imageGlamourPathsCA ?? "",
    labelInfoUS: source.labelInfoUS ?? "",
    labelPackagingPathUS: source.labelPackagingPathUS ?? "",
    labelPackagingPathCA: source.labelPackagingPathCA ?? "",
  };

  for (const [culture, content] of byCulture) {
    const suffix = culture as "enUS" | "enCA" | "esMX";
    fields[`savingsAmount${suffix}`] =
      content.savingsAmount == null ? "" : String(content.savingsAmount);
    fields[`onSaleDate${suffix}`] = dateOnly(content.onSaleDate);
    fields[`offSaleDate${suffix}`] = dateOnly(content.offSaleDate);
    fields[`unitOfMeasureValue${suffix}`] = content.unitOfMeasureValue ?? "";
    fields[`unitOfMeasureTitle${suffix}`] = content.unitOfMeasureTitle ?? "";
  }

  return {
    fields,
    recommendedProducts: (source.recommendedProducts ?? [])
      .map((item) => item.recommendedSku?.trim())
      .filter(Boolean) as string[],
    accessories: (source.accessories ?? [])
      .map((item) => item.accessorySku?.trim())
      .filter(Boolean) as string[],
    categorySuggestions: decodeOpenStockList(source.categorySuggestions),
    dietaryNeedFacets: decodeOpenStockList(source.dietaryNeedFacets),
  };
}
