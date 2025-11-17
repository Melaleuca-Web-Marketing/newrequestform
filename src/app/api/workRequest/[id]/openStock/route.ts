import prisma from "../../../../../../lib/prisma";
import { NextResponse } from "next/server";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const openStockItems = await prisma.openStock.findMany({
      where: { workRequestItem: { workRequestId: Number(id) } },
      include: {
        recommendedProducts: true,
        accessories: true,
        content: true,
      },
    });

    const data = openStockItems.map((s) => ({
      ...s,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
      content: s.content.map((c) => ({
        ...c,
        onSaleDate: c.onSaleDate?.toISOString() ?? null,
        offSaleDate: c.offSaleDate?.toISOString() ?? null,
        savingsAmount: c.savingsAmount.toString(),
      })),
    }));

    if (!openStockItems) {
      return new Response(JSON.stringify({ message: "Not Found" }), {
        status: 404,
      });
    }
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    return new Response(JSON.stringify({ message: error }), { status: 500 });
  }
}
