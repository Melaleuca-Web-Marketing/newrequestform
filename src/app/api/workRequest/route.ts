import prisma from "../../../../lib/prisma";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  // Create a new overarching Work Request - this is where an ADO WR should be made
  try {
    const body = await request.json();

    console.log(body);

    // const newRequest = prisma.workRequest.create({
    //   data: {
    //     requesterName: body["name"],
    //     requesterEmail: body["email"],
    //     dueDate: new Date(body["dueDate"]),
    //     adoRequest: body["adoRequest"],
    //     userStory: body["userStory"],
    //     notes: body["notes"],
    //   },
    //   select: {
    //     id: true,
    //   },
    // });

    // return NextResponse.json(await newRequest, { status: 200 });
    return new Response(JSON.stringify({ created: true }), { status: 200 });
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
