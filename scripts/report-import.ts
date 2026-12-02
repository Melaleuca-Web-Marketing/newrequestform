/**
 * Dry-run report: detect each Word/Excel request's format, parse it, and list what was found and flagged.
 * Usage: npx tsx scripts/report-import.ts "<folder>" ["<folder>" ...] [--all] [--json out.json]
 * Reads files only; nothing is written to the database. Unrecognised files are listed only when their name looks like a
 * request (sku / request / form) unless --all is given.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseImportFile } from "../src/lib/import/parseFile";
import type { ImportProfile, ParsedEntity } from "../src/lib/import/profiles";
import type { ParseIssue, SkuRequest } from "../src/lib/import/skuModel";

function collect(dir: string, folder = ""): { file: string; folder: string }[] {
  let names: string[] = [];
  try { names = readdirSync(dir); } catch { return []; }
  return names.flatMap((name) => {
    if (name.startsWith(".") || name.startsWith("~$") || name === "node_modules") return [];
    const full = join(dir, name);
    try {
      if (statSync(full).isDirectory()) return collect(full, folder || name);
    } catch { return []; }
    return /\.(xlsx|docx)$/i.test(name) ? [{ file: full, folder }] : [];
  });
}

async function main() {
  const args = process.argv.slice(2);
  const jsonAt = args.indexOf("--json");
  const out = jsonAt >= 0 ? args[jsonAt + 1] : undefined;
  const all = args.includes("--all");
  const folders = args.filter((a, i) => !a.startsWith("--") && !(jsonAt >= 0 && i === jsonAt + 1));
  if (!folders.length) throw new Error('Usage: tsx scripts/report-import.ts "<folder>" ["<folder>" ...] [--all] [--json out.json]');

  const items: { file: string; folder: string; fileName: string; profile: ImportProfile; entity: ParsedEntity<SkuRequest>; modifiedAt: Date; issues: ParseIssue[] }[] = [];
  const failures: { file: string; error: string }[] = [];
  for (const { file, folder } of folders.flatMap((f) => collect(f))) {
    let result: Awaited<ReturnType<typeof parseImportFile>>;
    try {
      result = await parseImportFile(readFileSync(file), basename(file), folder);
    } catch (error) {
      failures.push({ file, error: `Unexpected failure: ${(error as Error).message}` });
      continue;
    }
    if (result.ok) {
      for (const entity of result.entities) items.push({ file, folder, fileName: basename(file), profile: result.profile, entity: entity as ParsedEntity<SkuRequest>, modifiedAt: statSync(file).mtime, issues: [...entity.issues] });
    } else failures.push({ file, error: result.error });
  }
  const byType = new Map<string, number[]>();
  items.forEach((item, i) => byType.set(item.profile.entityType, [...(byType.get(item.profile.entityType) ?? []), i]));
  for (const indexes of byType.values()) {
    const group = indexes.map((i) => items[i]);
    group[0].profile.analyzeBatch(group.map(({ fileName, folder, entity, modifiedAt }) => ({ fileName, folder, entity, modifiedAt }))).forEach((issues, i) => group[i].issues.push(...issues));
  }

  const counts: Record<string, number> = { error: 0, warning: 0, info: 0 };
  const formats: Record<string, number> = {};
  for (const r of items) {
    const p = r.entity.data;
    formats[r.profile.id] = (formats[r.profile.id] ?? 0) + 1;
    const savings = p.savings.map((s) => `${s.market} ${s.amount ?? s.text ?? "?"}${s.reference != null ? `/${s.reference}` : ""}`).join("  ");
    console.log(`\n${r.profile.id.padEnd(15)} ${(r.folder || "-").padEnd(11)} ${r.fileName}`);
    console.log(`  SKU ${p.sku || "(none)"} | ${p.markets.join("+") || "no markets"} | on sale ${p.launchDate ?? "-"} | savings ${savings || "none"} | stamps ${p.stamps.join(", ") || "none"} | ${p.recommended.length} recs`);
    for (const i of r.issues) {
      counts[i.severity]++;
      console.log(`  ${i.severity.toUpperCase().padEnd(7)} ${i.field}: ${i.message}`);
    }
  }
  const shown = failures.filter((f) => all || /sku|request|form/i.test(basename(f.file)));
  for (const f of shown) console.log(`\nNOT IMPORTED ${basename(f.file)}\n  ${f.error}`);
  console.log(`\n${items.length} requests parsed ${JSON.stringify(formats)}; ${counts.error} errors, ${counts.warning} warnings, ${counts.info} info (soft); ${failures.length} files not imported (${shown.length} listed above)`);
  if (out) writeFileSync(out, JSON.stringify({ items: items.map(({ file, entity, issues, profile, ...rest }) => ({ file, profile: profile.id, ...rest, data: entity.data, issues })), failures }, null, 2));
}
main();
