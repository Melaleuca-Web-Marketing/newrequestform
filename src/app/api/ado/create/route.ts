import * as dotenv from "dotenv";
dotenv.config();

export async function POST(request: Request) {
  try {
    const body = await request.json();

    console.log(body);

    return new Response(null, {
      status: 200,
      statusText: "User story created",
    });
  } catch {
    return new Response(null, {
      status: 500,
      statusText: "An unknown error occurred while creating a User Story",
    });
  }
}
