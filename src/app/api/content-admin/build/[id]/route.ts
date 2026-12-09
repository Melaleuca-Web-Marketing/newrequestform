import { NextResponse } from "next/server";
import { getCurrentRequestAccess } from "@/lib/workRequestAccess.server";
import { CheckoffInput } from "@/lib/contentAdmin/buildSheet";
import { CmsReviewInput } from "@/lib/contentAdmin/cmsCheck";
import { TrackingInput } from "@/lib/contentAdmin/types";
import {
  ImportSourceChanged,
  ImportTrackingConflict,
  CmsCheckNotApplicable,
  CmsUnreachable,
  CmsFindingChanged,
  PrecheckNotApplicable,
  getImportBuildItem,
  runImportCmsCheck,
  runImportPrecheck,
  recordImportCheckoff,
  recordImportCmsReview,
  saveImportTracking,
} from "@/lib/contentAdmin/importBuild.server";

export const runtime = "nodejs";

/** Progress on a build row that came from an accepted import: tracking fields and per-step initials. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await getCurrentRequestAccess();
  if (!access.canViewAllRequests) return NextResponse.json({ error: "Content Admin access is required." }, { status: 403 });
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return NextResponse.json({ error: "Invalid build row." }, { status: 400 });
  const body = await req.json().catch(() => null);

  try {
    if (body?.action === "cms-review") {
      const input = CmsReviewInput.safeParse(body);
      if (!input.success) return NextResponse.json({ error: input.error.issues[0]?.message ?? "Invalid CMS review." }, { status: 400 });
      const item = await recordImportCmsReview(id, input.data, access.email);
      if (!item) return NextResponse.json({ error: "Build row not found." }, { status: 404 });
      return NextResponse.json({ item });
    }
    if (body?.action === "checkoff") {
      const input = CheckoffInput.safeParse(body);
      if (!input.success) return NextResponse.json({ error: "Invalid build checkoff." }, { status: 400 });
      const item = await recordImportCheckoff(id, input.data, access.email);
      if (!item) return NextResponse.json({ error: "Build row not found." }, { status: 404 });
      return NextResponse.json({ item });
    }
    if (body?.action === "precheck") {
      // Ask the product system whether the SKU is set up for its go-live date, and keep the answer on the row.
      const version = Number(body.version);
      if (!Number.isSafeInteger(version) || version < 0) return NextResponse.json({ error: "Invalid build row version." }, { status: 400 });
      const item = await runImportPrecheck(id, version, access.email);
      if (!item) return NextResponse.json({ error: "Build row not found." }, { status: 404 });
      return NextResponse.json({ item });
    }
    if (body?.action === "cms-check") {
      // Read what was built in the CMS and compare it with the request, step by step. "fresh" skips the short-lived cache of CMS reads.
      const version = Number(body.version);
      if (!Number.isSafeInteger(version) || version < 0) return NextResponse.json({ error: "Invalid build row version." }, { status: 400 });
      const item = await runImportCmsCheck(id, version, access.email, { fresh: body.fresh === true });
      if (!item) return NextResponse.json({ error: "Build row not found." }, { status: 404 });
      return NextResponse.json({ item });
    }
    if (body?.action === "validate") {
      // An imported request's content checks ran when it was imported and were reviewed when it was accepted.
      const item = await getImportBuildItem(id);
      if (!item) return NextResponse.json({ error: "Build row not found." }, { status: 404 });
      return NextResponse.json({ item });
    }
    const input = TrackingInput.safeParse(body);
    if (!input.success) return NextResponse.json({ error: input.error.issues[0]?.message ?? "Invalid tracking details." }, { status: 400 });
    const f = input.data;
    await saveImportTracking(id, f.version, {
      owner: f.owner, cmsStatus: f.cmsStatus, cmsUrl: f.cmsUrl, translationStatus: f.translationStatus, translationUrl: f.translationUrl,
      testingStatus: f.testingStatus, testUrl: f.testUrl, blocker: f.blocker, notes: f.notes,
      ...(f.build ? { buildDetailsJson: JSON.stringify(f.build) } : {}),
    });
    const item = await getImportBuildItem(id);
    if (!item) return NextResponse.json({ error: "Build row not found." }, { status: 404 });
    return NextResponse.json({ item });
  } catch (error) {
    if (error instanceof CmsUnreachable) return NextResponse.json({ error: `Could not reach the CMS (${error.message}). Check that you are on the company network or VPN. The last check was kept.`, unreachable: true }, { status: 502 });
    if (error instanceof CmsFindingChanged) return NextResponse.json({ error: "The CMS finding changed. Run Verify against CMS before reviewing it again." }, { status: 409 });
    if (error instanceof PrecheckNotApplicable) return NextResponse.json({ error: "The SKU API has nothing to check for this request: it is cancelled, or only in markets the API does not cover." }, { status: 422 });
    if (error instanceof CmsCheckNotApplicable) return NextResponse.json({ error: "There is nothing to compare with the CMS for this request: it is cancelled, has no SKU number yet, or is only in markets the product service does not cover." }, { status: 422 });
    if (error instanceof ImportSourceChanged) return NextResponse.json({ error: "The request changed. Refresh and review it before checking off this step." }, { status: 409 });
    if (error instanceof ImportTrackingConflict) return NextResponse.json({ error: "Tracking changed. Reload the dashboard before saving." }, { status: 409 });
    throw error;
  }
}
