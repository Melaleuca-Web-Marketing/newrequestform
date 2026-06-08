import { NextResponse } from "next/server";
import type { Market } from "@prisma/client";
import prisma from "../../../../../../../lib/prisma";
import { logWorkRequestActivity } from "@/lib/workRequestActivity";
import {
  createWorkItemRevision,
  normalizeRevisionReason,
} from "@/lib/workItemRevisions";

const MARKETS = new Set(["US", "CA", "MX", "GB", "IE", "NL", "DE", "PL", "LT"]);

function cleanText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string; couponId: string }> }
) {
  try {
    const { id, couponId } = await params;
    const workRequestId = Number(id);
    const itemId = Number(couponId);

    if (!Number.isFinite(workRequestId) || !Number.isFinite(itemId)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    const body = await req.json();
    const couponCode = cleanText(body?.couponCode);
    if (!couponCode) {
      return NextResponse.json({ error: "couponCode is required" }, { status: 400 });
    }

    const cultures = Array.isArray(body?.cultures) ? body.cultures : [];
    const markets = Array.isArray(body?.markets) ? body.markets : [];
    const changeReason = normalizeRevisionReason(body?.changeReason);

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.coupon.findFirst({
        where: { id: itemId, workRequestId },
        include: { cultures: true, markets: true },
      });

      if (!existing) return null;

      const next = await tx.coupon.update({
        where: { id: itemId },
        data: {
          couponCode,
          cultures: {
            deleteMany: {},
            create: cultures
              .filter((culture: { cultureCode?: unknown }) => cleanText(culture.cultureCode))
              .map((culture: { cultureCode: string; name?: string; shortDescription?: string }) => ({
                cultureCode: cleanText(culture.cultureCode),
                name: cleanText(culture.name),
                shortDescription: cleanText(culture.shortDescription) || null,
              })),
          },
          markets: {
            deleteMany: {},
            create: markets
              .filter((market: { market?: unknown }) => MARKETS.has(cleanText(market.market)))
              .map((market: { market: string; savings?: string; currency?: string }) => ({
                market: cleanText(market.market) as Market,
                savings: cleanText(market.savings) || null,
                currency: cleanText(market.currency) || null,
              })),
          },
        },
        include: { cultures: true, markets: true },
      });

      const revision = await createWorkItemRevision(
        {
          workRequestId,
          entityType: "coupon-promo",
          entityId: itemId,
          snapshot: next,
          changeReason,
        },
        tx
      );

      await logWorkRequestActivity(
        {
          workRequestId,
          action: "work-item.updated",
          entityType: "coupon-promo",
          entityId: itemId,
          title: "Coupon / Promo updated",
          description: `${next.couponCode} saved as version ${revision.version}`,
          metadata: {
            couponCode: next.couponCode,
            version: revision.version,
            changeReason,
          },
        },
        tx
      );

      return next;
    });

    if (!updated) {
      return NextResponse.json({ error: "Coupon not found" }, { status: 404 });
    }

    return NextResponse.json({
      ...updated,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
      markets: updated.markets.map((market) => ({
        ...market,
        savings: market.savings?.toString() ?? null,
      })),
    });
  } catch (error) {
    console.error("Update coupon error:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
