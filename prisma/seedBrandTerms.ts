/**
 * Seed the BrandTerm table from the in-code BRAND_WORDS baseline.
 * Idempotent — safe to run multiple times. Run with:
 *   npx tsx prisma/seedBrandTerms.ts
 */
import "dotenv/config";
import prisma from "../lib/prisma";
import { BRAND_WORDS } from "../src/lib/qa/spell/brandDictionary";

async function main() {
  const unique = Array.from(
    new Set(BRAND_WORDS.map((w) => w.trim()).filter(Boolean))
  );
  let added = 0;
  for (const term of unique) {
    const result = await prisma.brandTerm.upsert({
      where: { term },
      update: {},
      create: { term, createdBy: "seed" },
    });
    if (result.createdBy === "seed") added++;
  }
  const total = await prisma.brandTerm.count();
  console.log(`Seeded ${unique.length} terms (table now has ${total}).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
