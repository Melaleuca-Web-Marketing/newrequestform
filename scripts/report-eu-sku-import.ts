/**
 * Dry-run report for a folder of EU SKU Request Form workbooks.
 * Usage: npx tsx scripts/report-eu-sku-import.ts "<folder>" [--json out.json]
 * Reads files only; nothing is written to the database.
 */
import ExcelJS from "exceljs";
import { readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { getImportProfile, type ParsedEntity } from "../src/lib/import/profiles";
import type { ParseIssue, SkuRequest } from "../src/lib/import/skuModel";

function collect(dir: string, folder = ""): { file: string; folder: string }[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return collect(full, folder || name);
    return /\.xlsx$/i.test(name) && !name.startsWith("~$") ? [{ file: full, folder }] : [];
  });
}

async function main() {
  const [dir, flag, out] = process.argv.slice(2);
  if (!dir) throw new Error('Usage: tsx scripts/report-eu-sku-import.ts "<folder>" [--json out.json]');
  const profile = getImportProfile("EU_SKU_FORM")!;
  const items: { file: string; folder: string; fileName: string; entity: ParsedEntity<SkuRequest>; modifiedAt: Date; issues: ParseIssue[] }[] = [];
  const unreadable: { file: string; error: string }[] = [];
  for (const { file, folder } of collect(dir)) {
    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.readFile(file);
      const entity = profile.parse(wb, { fileName: basename(file), folder }) as ParsedEntity<SkuRequest>;
      items.push({ file, folder, fileName: basename(file), entity, modifiedAt: statSync(file).mtime, issues: [...entity.issues] });
    } catch (e) {
      unreadable.push({ file, error: (e as Error).message });
    }
  }
  profile.analyzeBatch(items.map(({ fileName, folder, entity, modifiedAt }) => ({ fileName, folder, entity, modifiedAt }))).forEach((issues, i) => items[i].issues.push(...issues));

  const counts: Record<string, number> = { error: 0, warning: 0, info: 0 };
  const colors = new Map<string, Map<string, number>>();
  for (const r of items) {
    const p = r.entity.data;
    const savings = p.savings.map((s) => `${s.market} ${s.amount ?? "?"}/${s.reference ?? "?"}`).join("  ");
    console.log(`\n${(r.folder || "-").padEnd(11)} ${r.fileName}`);
    console.log(`  SKU ${p.sku} | ${p.markets.join("+") || "no markets"} | launch ${p.launchDate} | savings (amount/reference) ${savings} | stamps ${p.stamps.join(", ")} | ${p.recommended.length} recs`);
    for (const i of r.issues) {
      counts[i.severity]++;
      console.log(`  ${i.severity.toUpperCase().padEnd(7)} ${i.field}: ${i.message}`);
    }
    for (const [field, color] of Object.entries(p.highlights)) {
      const byField = colors.get(color) ?? new Map<string, number>();
      byField.set(field.split(".")[0], (byField.get(field.split(".")[0]) ?? 0) + 1);
      colors.set(color, byField);
    }
  }
  for (const u of unreadable) console.log(`\nUNREADABLE ${u.file}\n  ${u.error}`);
  console.log("\nHighlight colours (meaning unconfirmed):");
  for (const [color, fields] of colors) console.log(`  ${color}: ${[...fields].map(([f, n]) => `${f} x${n}`).join(", ")}`);
  console.log(`\n${items.length} files, ${counts.error} errors, ${counts.warning} warnings, ${counts.info} info (soft), ${unreadable.length} unreadable`);
  if (flag === "--json" && out) writeFileSync(out, JSON.stringify({ items: items.map(({ file, entity, issues, ...rest }) => ({ file, ...rest, data: entity.data, issues })), unreadable }, null, 2));
}
main();
