import { NextResponse } from "next/server";
import prisma from "../../../../../../lib/prisma";
import { getCurrentRequestAccess } from "@/lib/workRequestAccess.server";
import { activeSkuWhere, saveTrackingChanges, skuInclude, TrackingConflict, validateContentSku } from "@/lib/contentAdmin/data.server";
import { TrackingInput } from "@/lib/contentAdmin/types";
import { applyCheckoff, changedDescriptionCheckoffs, CheckoffInput, readBuildDetails, readCheckoffs } from "@/lib/contentAdmin/buildSheet";
import { precheckSku } from "@/lib/contentAdmin/precheck.server";

export const runtime = "nodejs";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await getCurrentRequestAccess();
  if (!access.canViewAllRequests) return NextResponse.json({ error: "Content Admin access is required." }, { status: 403 });
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return NextResponse.json({ error: "Invalid SKU request." }, { status: 400 });
  const body = await req.json().catch(() => null);
  const validate = body?.action === "validate";
  const precheck = body?.action === "precheck";
  const checkoff = body?.action === "checkoff" ? CheckoffInput.safeParse(body) : null;
  const parsed = validate || precheck || checkoff ? null : TrackingInput.safeParse(body);
  if (checkoff && !checkoff.success) return NextResponse.json({ error: "Invalid build checkoff." }, { status: 400 });
  if (!validate && !precheck && !checkoff && !parsed?.success) return NextResponse.json({ error: parsed?.error.issues[0]?.message ?? "Invalid tracking details." }, { status: 400 });
  const item = await prisma.openStock.findFirst({ where: { id, ...activeSkuWhere }, include: skuInclude });
  const removed = await prisma.workItemStatus.findUnique({ where: { entityType_entityId: { entityType: "open-stock-sku", entityId: String(id) } } });
  if (!item || removed?.status === "REMOVED") return NextResponse.json({ error: "SKU request not found." }, { status: 404 });
  if (checkoff?.success && checkoff.data.sourceUpdatedAt !== item.updatedAt.toISOString()) return NextResponse.json({ error: "The source SKU changed. Refresh and review it before checking off this step." }, { status: 409 });
  const version = validate || precheck || checkoff ? body.version : parsed!.data!.version;
  if (!Number.isInteger(version) || version !== (item.contentTracking?.version ?? 0)) return NextResponse.json({ error: "Tracking changed. Reload the dashboard before saving." }, { status: 409 });
  const result = validate ? await validateContentSku(item) : null;
  const fields = parsed?.success ? parsed.data : null;
  const reset = fields?.build ? changedDescriptionCheckoffs(readBuildDetails(item.contentTracking?.buildDetailsJson), fields.build) : [];
  const checkoffs = reset.length ? readCheckoffs(item.contentTracking?.checkoffsJson) : null;
  if (checkoffs) for (const key of reset) delete checkoffs[key];
  const changes = fields ? {
    sprintMonth: fields.sprintOverride ? fields.sprintMonth : null, sprintOverride: fields.sprintOverride,
    owner: fields.owner, cmsStatus: fields.cmsStatus, cmsUrl: fields.cmsUrl,
    translationStatus: fields.translationStatus, translationUrl: fields.translationUrl,
    testingStatus: fields.testingStatus, testUrl: fields.testUrl, blocker: fields.blocker, notes: fields.notes,
    ...(fields.build ? { buildDetailsJson: JSON.stringify(fields.build) } : {}),
    ...(checkoffs ? { checkoffsJson: JSON.stringify(checkoffs) } : {}),
  } : checkoff?.success ? {
    checkoffsJson: JSON.stringify(applyCheckoff(readCheckoffs(item.contentTracking?.checkoffsJson), checkoff.data, access.email, item.updatedAt.toISOString())),
  } : precheck ? { precheckJson: JSON.stringify(await precheckSku(item, access.email)) } : { validationJson: JSON.stringify(result), validatedSourceAt: item.updatedAt };
  try {
    return NextResponse.json({ item: await saveTrackingChanges(item, version, changes, access.email, result) });
  } catch (error) {
    if (error instanceof TrackingConflict || (error as { code?: string }).code === "P2002") return NextResponse.json({ error: "Tracking or source content changed. Reload the dashboard before saving." }, { status: 409 });
    throw error;
  }
}
