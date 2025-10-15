import prisma from "../../../../lib/prisma";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const newRequest = prisma.workRequest.create({
      data: {
        requesterName: body["name"],
        requesterEmail: body["email"],
        dueDate: new Date(body["dueDate"]),
        adoRequest: body["adoRequest"],
        userStory: body["userStory"],
        notes: body["notes"],
      },
      select: {
        id: true,
      },
    });

    return NextResponse.json(await newRequest, { status: 200 });
  } catch (error) {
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
