import prisma from "../../../../lib/prisma";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  // Create a new overarching Work Request - this is where an ADO WR should be made
  try {
    const body = await request.json();

    const date = new Date(body.data["mandatoryDate"] ?? Date.now().toString());

    if (date) {
      console.log(date);
    } else {
      console.log("there is no date");
    }

    const newRequest = prisma.workRequest.create({
      data: {
        title: body.data["title"],
        requesterName: body.data["requesterName"],
        requesterEmail: body.data["requesterEmail"],
        mandatoryDate: date,
        notes: body.data["notes"],
        country: body.data["country"],
        channel: body.data["channel"],
      },
      select: {
        id: true,
      },
    });
    return NextResponse.json(await newRequest, { status: 200 });
  } catch (error) {
    console.log(error);
    return new Response(JSON.stringify({ message: error }), { status: 500 });
  }
}

export async function GET() {
  try {
    const requests = prisma.workRequest.findMany();
    return NextResponse.json(await requests, { status: 200 });
  } catch (error) {
    return new Response(JSON.stringify({ message: error }), { status: 500 });
  }
}
