import { NextResponse } from "next/server";
import { getCurrentRequestAccess } from "@/lib/workRequestAccess.server";
import { getContentItems } from "@/lib/contentAdmin/items.server";

export async function GET() {
  if (!(await getCurrentRequestAccess()).canViewAllRequests) return NextResponse.json({ error: "Content Admin access is required." }, { status: 403 });
  return NextResponse.json({ items: await getContentItems() });
}
