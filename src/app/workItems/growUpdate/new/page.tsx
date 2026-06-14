"use client";

import { Suspense, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

function NewGrowUpdate() {
  const router = useRouter();
  const params = useSearchParams();
  const requestId = params.get("requestId");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    if (!requestId) {
      toast.error("Missing request ID.");
      router.replace("/");
      return;
    }

    // Create a GROW update (seeds all banner slots), then open the editor.
    fetch(`/api/workRequest/${requestId}/growUpdate`, { method: "POST" })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
        router.replace(`/workItems/growUpdate/${json.id}?requestId=${requestId}`);
      })
      .catch((e) => {
        toast.error(e instanceof Error ? e.message : "Could not create GROW update.");
        router.replace(`/workRequest/${requestId}`);
      });
  }, [requestId, router]);

  return (
    <main className="flex min-h-[calc(100vh-57px)] items-center justify-center">
      <div className="flex flex-col items-center gap-3 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin" />
        <p className="text-sm">Setting up the GROW update…</p>
      </div>
    </main>
  );
}

export default function NewGrowUpdatePage() {
  return (
    <Suspense fallback={null}>
      <NewGrowUpdate />
    </Suspense>
  );
}
