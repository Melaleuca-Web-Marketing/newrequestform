import prisma from "../../../../../lib/prisma";
import { NextResponse } from "next/server";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const parsedId = Number(id);

    if (!Number.isInteger(parsedId) || parsedId <= 0) {
      return NextResponse.json(
        { message: "Invalid work request id" },
        { status: 400 }
      );
    }

    const workRequest = await prisma.workRequest.findUnique({
      where: { id: parsedId },
    });

    if (!workRequest) {
      return NextResponse.json({ message: "Not Found" }, { status: 404 });
    }

    return NextResponse.json(workRequest, { status: 200 });
  } catch (error) {
    console.error("Failed to fetch work request", error);
    return NextResponse.json(
      { message: "Failed to fetch work request" },
      { status: 500 }
    );
  }
}
