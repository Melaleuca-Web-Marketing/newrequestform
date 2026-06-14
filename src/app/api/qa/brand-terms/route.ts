import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "../../../../../lib/prisma";

export const runtime = "nodejs";

export async function GET() {
  const terms = await prisma.brandTerm.findMany({ orderBy: { term: "asc" } });
  return NextResponse.json(
    terms.map((t) => ({
      id: t.id,
      term: t.term,
      createdAt: t.createdAt.toISOString(),
      createdBy: t.createdBy,
    }))
  );
}

const Body = z.object({
  term: z.string().min(1).max(100),
  createdBy: z.string().max(200).optional(),
});

export async function POST(req: Request) {
  const json = await req.json().catch(() => null);
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "A term is required." }, { status: 400 });
  }

  const term = parsed.data.term.trim();
  if (!term) {
    return NextResponse.json({ error: "A term is required." }, { status: 400 });
  }

  // Case-insensitive duplicate guard (SQLite has no Prisma insensitive mode).
  const lower = term.toLowerCase();
  const existing = await prisma.brandTerm.findMany({ select: { term: true } });
  if (existing.some((e) => e.term.toLowerCase() === lower)) {
    return NextResponse.json(
      { error: `"${term}" is already in the dictionary.` },
      { status: 409 }
    );
  }

  const created = await prisma.brandTerm.create({
    data: { term, createdBy: parsed.data.createdBy?.trim() || null },
  });
  return NextResponse.json(
    {
      id: created.id,
      term: created.term,
      createdAt: created.createdAt.toISOString(),
      createdBy: created.createdBy,
    },
    { status: 201 }
  );
}
