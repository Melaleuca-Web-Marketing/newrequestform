"use client";

import { Button } from "@/components/ui/button";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import OpenStockPreviewPane from "@/components/openStock/OpenStockPreviewPane";
import OpenStockSKUForm from "@/components/openStock/OpenStockSKUForm";

// Suspense is required for the useSearchParams hook to work properly in Nextjs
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
  const updateSKUId = searchParams.get("updateId");

  if (updateSKUId) {
    console.log(`Making update to ${updateSKUId}...`);
  } else {
    console.log(`Creating new under ${requestId}`);
  }

  return (
    <main className="px-4 grid md:grid-cols-2 gap-4 mx-auto grid-rows-1">
      <div className="w-1_2">
        <div className="flex justify-between mb-4">
          <h1 className="text-3xl font-bold">New Open Stock SKU Submission</h1>
          <Button asChild>
            <Link href={`/workRequest/${requestId}`}>Return to Request</Link>
          </Button>
        </div>
        {updateSKUId && <OpenStockSKUForm skuId={Number(updateSKUId) || 0} />}
        {requestId && (
          <OpenStockSKUForm workRequestId={Number(requestId) || 0} />
        )}
      </div>
      <div className="w-1_2">
        <OpenStockPreviewPane />
      </div>
    </main>
  );
}
