import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "../../../../../lib/prisma";
import { canAccessWorkRequest } from "@/lib/workRequestAccess";
import { getCurrentRequestAccess } from "@/lib/workRequestAccess.server";
import { getSkuSetup } from "@/lib/qa/skuSetup.server";

export const runtime = "nodejs";

const Body = z.object({
  sku: z.string().trim().min(1).max(40),
  cultures: z.array(z.string()).max(10).optional().default([]),
  workRequestId: z.number().int().positive(),
});

export async function POST(req: Request) {
  const json = await req.json().catch(() => null);
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const currentAccess = await getCurrentRequestAccess();
  const workRequest = await prisma.workRequest.findUnique({
    where: { id: parsed.data.workRequestId },
  });

  if (
    !workRequest ||
    !canAccessWorkRequest(
      workRequest,
      currentAccess.email,
      currentAccess.canViewAllRequests
    )
  ) {
    return NextResponse.json({ error: "Work request not found" }, { status: 404 });
  }

  return NextResponse.json(await getSkuSetup(parsed.data.sku, parsed.data.cultures, workRequest.dueDate));
}
