import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "../../../../../lib/prisma";
import { BRAND_WORDS } from "@/lib/qa/spell/brandDictionary";
import { tokenizeWords } from "@/lib/qa/spell/tokenize";

export const runtime = "nodejs";

const Body = z.object({
  fields: z
    .array(z.object({ key: z.string(), text: z.string() }))
    .max(20),
});

type Speller = { correct: (word: string) => boolean; suggest?: (word: string) => string[] };

// Only the base English dictionary is cached per process — heavy to build.
// The brand allow-list is loaded from the DB per request so curated terms
// take effect immediately, with no server restart.
let spellerPromise: Promise<Speller> | null = null;

async function getSpeller(): Promise<Speller> {
  if (!spellerPromise) {
    spellerPromise = (async () => {
      const [{ default: nspell }, { default: dictionary }] = await Promise.all([
        import("nspell"),
        import("dictionary-en"),
      ]);
      // dictionary-en returns Uint8Array buffers; nspell's types expect Buffer.
      return nspell({
        aff: Buffer.from(dictionary.aff),
        dic: Buffer.from(dictionary.dic),
      }) as Speller;
    })();
  }
  return spellerPromise;
}

// Team-curated brand terms (lower-cased) from the DB. Falls back to the
// in-code baseline if the table can't be read, so QA never hard-fails.
async function loadBrandTermSet(): Promise<Set<string>> {
  try {
    const rows = await prisma.brandTerm.findMany({ select: { term: true } });
    if (rows.length) return new Set(rows.map((r) => r.term.trim().toLowerCase()));
  } catch {
    // ignore — use the baseline below
  }
  return new Set(BRAND_WORDS.map((w) => w.trim().toLowerCase()));
}

export async function POST(req: Request) {
  const json = await req.json().catch(() => null);
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  let speller: Speller;
  try {
    speller = await getSpeller();
  } catch (e) {
    // Surface as a structured error; the QA check turns this into a single
    // non-blocking info finding rather than failing the whole panel.
    return NextResponse.json(
      { error: "Spell checker unavailable", detail: e instanceof Error ? e.message : String(e) },
      { status: 503 }
    );
  }

  const brandTerms = await loadBrandTermSet();
  const isCorrect = (word: string) =>
    brandTerms.has(word.toLowerCase()) || speller.correct(word);

  const results: Record<string, string[]> = {};
  const issues: Record<string, Array<{ word: string; suggestions: string[] }>> = {};
  for (const field of parsed.data.fields) {
    const seen = new Set<string>();
    const misspelled: string[] = [];
    const fieldIssues: Array<{ word: string; suggestions: string[] }> = [];
    for (const token of tokenizeWords(field.text)) {
      const key = token.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      if (!isCorrect(token)) {
        misspelled.push(token);
        fieldIssues.push({
          word: token,
          suggestions: speller.suggest?.(token).slice(0, 5) ?? [],
        });
      }
    }
    results[field.key] = misspelled;
    issues[field.key] = fieldIssues;
  }

  return NextResponse.json({ results, issues }, { status: 200 });
}
