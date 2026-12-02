/**
 * Dry run: report which known request template each Word/Excel file matches.
 * Usage: npx tsx scripts/detect-import-format.ts "<folder>" ["<folder>" ...]
 * Reads files only; nothing is written anywhere.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { detectFormat, type Detection } from "../src/lib/import/detect";

function walk(dir: string): string[] {
  let names: string[] = [];
  try { names = readdirSync(dir); } catch { return []; }
  return names.flatMap((name) => {
    if (name === "node_modules" || name.startsWith(".") || name.startsWith("~$")) return [];
    const full = join(dir, name);
    try {
      if (statSync(full).isDirectory()) return walk(full);
    } catch { return []; }
    return /\.(docx|xlsx)$/i.test(name) ? [full] : [];
  });
}

async function main() {
  const folders = process.argv.slice(2);
  if (!folders.length) throw new Error('Usage: tsx scripts/detect-import-format.ts "<folder>" ["<folder>" ...]');
  const results: { file: string; detection: Detection }[] = [];
  for (const file of folders.flatMap(walk)) {
    try {
      results.push({ file, detection: await detectFormat(readFileSync(file)) });
    } catch (error) {
      results.push({ file, detection: { container: "unknown", format: "UNKNOWN", confidence: 0, ambiguous: false, evidence: [], markets: [], alternatives: [], reason: (error as Error).message } });
    }
  }
  const counts: Record<string, number> = {};
  for (const { detection } of results) counts[detection.format] = (counts[detection.format] ?? 0) + 1;
  // Print every recognised file, plus unrecognised ones that look like requests by name (possible misses).
  for (const { file, detection } of results) {
    const looksLikeRequest = /sku|request/i.test(file.split(/[\\/]/).pop() ?? "");
    if (detection.format === "UNKNOWN" && !looksLikeRequest) continue;
    const markets = detection.markets.length ? ` [${detection.markets.join("+")}]` : "";
    const flag = detection.ambiguous ? " AMBIGUOUS" : "";
    console.log(`${detection.format.padEnd(20)} ${detection.confidence.toFixed(2)}${flag}${markets}  ${file.split(/[\\/]/).slice(-2).join("/")}${detection.format === "UNKNOWN" && detection.reason ? `  (${detection.reason})` : ""}`);
  }
  console.log(`\n${results.length} files:`, counts);
}
main();
