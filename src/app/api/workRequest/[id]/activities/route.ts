import { NextResponse } from "next/server";
import { getWorkRequestActivities } from "@/lib/workRequestActivity";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const workRequestId = Number(id);

  if (!Number.isInteger(workRequestId) || workRequestId <= 0) {
    return NextResponse.json({ error: "Invalid work request id" }, { status: 400 });
  }

  const activities = await getWorkRequestActivities(workRequestId);

  return NextResponse.json(
    activities.map((activity) => ({
      ...activity,
      createdAt: activity.createdAt.toISOString(),
    }))
  );
}
