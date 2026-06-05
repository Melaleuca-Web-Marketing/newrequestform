import { NextResponse } from "next/server";
import prisma from "../../../../../../lib/prisma";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const workRequestId = Number(id);
  if (!Number.isFinite(workRequestId)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const coupons = await prisma.coupon.findMany({
    where: { workRequestId },
    orderBy: { createdAt: "desc" },
    include: { cultures: true, markets: true },
  });

  return NextResponse.json(coupons);
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const workRequestId = Number(id);
    if (!Number.isFinite(workRequestId)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    const body = await req.json();
    if (!body?.couponCode?.trim()) {
      return NextResponse.json({ error: "couponCode is required" }, { status: 400 });
    }

    const cultures = Array.isArray(body.cultures) ? body.cultures : [];
    const markets = Array.isArray(body.markets) ? body.markets : [];

    const created = await prisma.coupon.create({
      data: {
        workRequestId,
        couponCode: body.couponCode.trim(),
        cultures: cultures.length
          ? {
              create: cultures.map((c: { cultureCode: string; name: string; shortDescription?: string }) => ({
                cultureCode: c.cultureCode,
                name: c.name ?? "",
                shortDescription: c.shortDescription ?? null,
              })),
            }
          : undefined,
        markets: markets.length
          ? {
              create: markets.map((m: { market: string; savings?: string; currency?: string }) => ({
                market: m.market as "US" | "CA" | "MX" | "GB" | "IE" | "NL" | "DE" | "PL" | "LT",
                savings: m.savings != null ? String(m.savings) : null,
                currency: m.currency ?? null,
              })),
            }
          : undefined,
      },
      include: { cultures: true, markets: true },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    console.error("Create coupon error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
