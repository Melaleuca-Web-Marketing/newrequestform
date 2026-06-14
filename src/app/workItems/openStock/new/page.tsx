"use client";

import { useState, useCallback, Suspense } from "react";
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
import OpenStockSKUForm from "@/components/openStock/OpenStockSKUForm";
import type { OpenStockSKUFormData } from "@/components/openStock/OpenStockTypes";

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
  const router = useRouter();

  const [previewProduct, setPreviewProduct] = useState<ProductForm | null>(null);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [formDirty, setFormDirty] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);

  function handleReturnToRequest() {
    if (!formDirty) {
      router.push(`/workRequest/${requestId}`);
      return;
    }
    setShowLeaveConfirm(true);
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
    <main className="mx-auto grid min-h-[calc(100vh-57px)] gap-6 px-4 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(360px,1fr)]">
      {/* Left column — wizard */}
      <div className="flex min-w-0 flex-col">
        <div className="mb-5 flex flex-col gap-3 shrink-0 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-2xl font-bold">New Open Stock SKU</h1>
          <Button variant="outline" size="sm" onClick={handleReturnToRequest}>
            Return to Request
          </Button>
        </div>
        <div className="min-w-0">
          <OpenStockSKUForm
            workRequestId={Number(requestId) || 0}
            onPreviewChange={handlePreviewChange}
            onFieldFocus={setFocusedField}
            onDirtyChange={setFormDirty}
          />
        </div>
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
            <AlertDialogAction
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
