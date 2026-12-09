import { NextResponse } from "next/server";
import { getCurrentRequestAccess } from "@/lib/workRequestAccess.server";
import { ArchiveDisabled, ArchiveUnavailable, retryArchive } from "@/lib/import/archive.server";

/** Send the stored copy of an import row's file to SharePoint again. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getCurrentRequestAccess()).canViewAllRequests) return NextResponse.json({ error: "Content Admin access is required." }, { status: 403 });
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return NextResponse.json({ error: "Invalid import row." }, { status: 400 });
  try {
    const archive = await retryArchive(id);
    if (!archive) return NextResponse.json({ error: "Import row not found." }, { status: 404 });
    return NextResponse.json({ archive: { enabled: true, ...archive } });
  } catch (error) {
    if (error instanceof ArchiveDisabled || error instanceof ArchiveUnavailable) return NextResponse.json({ error: error.message }, { status: 409 });
    throw error;
  }
}
