import { NextResponse } from "next/server";
import { getCurrentRequestAccess } from "@/lib/workRequestAccess.server";
import { RequestSprintInput } from "@/lib/contentAdmin/sprints";
import { RequestSprintConflict, saveRequestSprint } from "@/lib/contentAdmin/requestSprint.server";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await getCurrentRequestAccess();
  if (!access.canViewAllRequests) return NextResponse.json({ error: "Content Admin access is required." }, { status: 403 });
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return NextResponse.json({ error: "Invalid work request." }, { status: 400 });
  const input = RequestSprintInput.safeParse(await req.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: input.error.issues[0]?.message ?? "Choose a valid sprint." }, { status: 400 });
  try {
    const request = await saveRequestSprint(id, input.data.sprintMonth, input.data.expectedUpdatedAt, access.email);
    if (!request) return NextResponse.json({ error: "Work request not found." }, { status: 404 });
    return NextResponse.json({ request });
  } catch (error) {
    if (error instanceof RequestSprintConflict) return NextResponse.json({ error: "This request changed. Refresh before changing its sprint." }, { status: 409 });
    throw error;
  }
}
