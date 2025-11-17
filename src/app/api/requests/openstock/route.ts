import prisma from "../../../../../lib/prisma";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    console.log(body);

    // Create OpenStockCultureContext records for each selected culture
    const cultureContext = (body.data.cultures || []).map((culture: string) => {
      return {
        culture,
        productName: body.data.productName,
        shortDescription: body.data.shortDescription,
        longDescription: body.data.longDescription,
        savingsAmount: "0", // Set default or get from body if available
        onSaleDate: body.data[`onSaleDate${culture}`]
          ? new Date(body.data[`onSaleDate${culture}`])
          : null,
        offSaleDate: body.data[`offSaleDate${culture}`]
          ? new Date(body.data[`offSaleDate${culture}`])
          : null,
        unitOfMeasureTitle: body.data[`unitOfMeasureTitle${culture}`],
        unitOfMeasureValue: body.data[`unitOfMeasureValue${culture}`],
      };
    });

    // Create Recommended Product records for each listed recommended product
    const newOpenStockRecommended = (body.recommendedProducts || []).map(
      (product: string) => {
        return {
          recommendedSku: product,
        };
      }
    );

    // Create Accessory records for each listed accessory
    const newOpenStockAccessories = (body.accessories || []).map(
      (product: string) => {
        return {
          accessorySku: product,
        };
      }
    );

    const newOpenStock = await prisma.openStock.create({
      data: {
        sku: body.data.skuNumber,
        stamp: body.data.stamp,
        offSaleMessage: body.data.offSaleMessage,
        pdpWorkRequest: body.data.pdpWorkRequest || null,
        status: "NEW",
        notes: body.data.notes || "",
        content: {
          create: cultureContext,
        },
        recommendedProducts: {
          create: newOpenStockRecommended,
        },
        accessories: {
          create: newOpenStockAccessories,
        },
        workRequestItem: {
          create: {
            workRequestId: body.workRequestNumber,
          },
        },
      },
    });

    return NextResponse.json(
      { message: "OpenStock request created", openStock: newOpenStock },
      { status: 200 }
    );
  } catch (error) {
    console.log(error);
    return new Response(JSON.stringify({ message: error }), { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const data = await request.json();

    const update = await prisma.openStock.update({
      where: {
        id: data.id,
      },
      data: {
        status: data.status,
      },
    });

    return new NextResponse(JSON.stringify(update), { status: 200 });
  } catch (error) {
    return new NextResponse(JSON.stringify({ message: error }), {
      status: 500,
    });
  }
}
