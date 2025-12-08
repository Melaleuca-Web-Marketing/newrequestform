import prisma from "../../../../../../lib/prisma";
import { NextResponse } from "next/server";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const openStockData = await prisma.openStock.findUnique({
      where: { id: Number(id) },
      include: {
        recommendedProducts: true,
        accessories: true,
        content: true,
        OpenStockSKUHistory: true,
        workRequestItem: {
          include: {
            workRequest: true,
          },
        },
      },
    });

    if (!openStockData) {
      return new Response(JSON.stringify({ message: "Not Found" }), {
        status: 404,
      });
    }
    return NextResponse.json(openStockData, { status: 200 });
  } catch (error) {
    return new Response(JSON.stringify({ message: error }), { status: 500 });
  }
}
