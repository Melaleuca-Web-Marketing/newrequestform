import Link from "next/link";
import prisma from "../../../../lib/prisma";
import { getCurrentRequestAccess } from "@/lib/workRequestAccess.server";
import { getBatchRows, listBatches } from "@/lib/import/stage.server";
import { AUTO_PROFILE, IMPORT_PROFILES } from "@/lib/import/profiles";
import ImportReview from "@/components/contentAdmin/ImportReview";

export const dynamic = "force-dynamic";

export default async function ContentAdminImportsPage({ searchParams }: { searchParams: Promise<{ row?: string }> }) {
  if (!(await getCurrentRequestAccess()).canViewAllRequests) {
    return <main className="mx-auto max-w-3xl space-y-4 p-8">
      <h1 className="text-2xl font-semibold">Import requests</h1>
      <p>This section is available to configured request administrators. Contact your app administrator if you need access.</p>
      <Link href="/" className="underline">Return to your requests</Link>
    </main>;
  }
  // Load the first batch here, not in the browser: the profile cookie is re-synced client-side after hydration,
  // so a fetch on mount can arrive without it. A link to one request (?row=) opens that request's batch and drawer.
  const batches = await listBatches();
  const requested = Number((await searchParams).row);
  const linked = Number.isSafeInteger(requested) && requested > 0 ? await prisma.importRow.findUnique({ where: { id: requested }, select: { id: true, batchId: true } }) : null;
  const batchId = linked?.batchId ?? batches[0]?.id ?? null;
  const initialRows = batchId ? (await getBatchRows(batchId)) ?? [] : [];
  return (
    <ImportReview
      initialBatches={batches}
      initialBatchId={batchId}
      initialRows={initialRows}
      initialSelected={linked?.id ?? null}
      profiles={[{ id: AUTO_PROFILE, label: "Detect automatically" }, ...IMPORT_PROFILES.map(({ id, label }) => ({ id, label }))]}
    />
  );
}
