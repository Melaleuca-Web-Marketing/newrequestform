import { NextResponse } from "next/server";
import prisma from "../../../../../lib/prisma";
import { catalogImageUrl } from "@/lib/catalogImages";
import { richTextToPlainText } from "@/lib/richText";

export const runtime = "nodejs";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const CHUNK_SIZE = 400;
const REQUIRED_COLUMNS = ["sku", "productname", "heroimagepath"] as const;

type CatalogImportRow = {
  sku: string;
  productTitle: string | null;
  imagePath: string | null;
};

function normalizeHeader(value: string) {
  return value.trim().replace(/^\uFEFF/, "").replace(/\s+/g, "").toLowerCase();
}

function normalizeSku(value: string) {
  return value.trim().toUpperCase();
}

function cleanOptional(value: string | undefined) {
  const cleaned = (value ?? "").trim();
  return cleaned ? cleaned : null;
}

function cleanImagePath(value: string | undefined) {
  const cleaned = cleanOptional(value);
  return cleaned ? catalogImageUrl(cleaned) : null;
}

function cleanProductTitle(value: string | undefined) {
  const cleaned = cleanOptional(value);
  return cleaned ? richTextToPlainText(cleaned).replace(/\s+/g, " ").trim() || cleaned : null;
}

function detectDelimiter(headerLine: string) {
  const candidates = ["\t", ",", ";"];
  return candidates
    .map((delimiter) => ({
      delimiter,
      count: splitDelimitedLine(headerLine, delimiter).length,
    }))
    .sort((a, b) => b.count - a.count)[0]?.delimiter ?? ",";
}

function splitDelimitedLine(line: string, delimiter: string) {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];

    if (char === '"') {
      if (quoted && next === '"') {
        cell += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
      continue;
    }

    if (char === delimiter && !quoted) {
      cells.push(cell);
      cell = "";
      continue;
    }

    cell += char;
  }

  cells.push(cell);
  return cells;
}

function splitDelimitedRows(input: string, delimiter: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    const next = input[index + 1];

    if (char === '"') {
      if (quoted && next === '"') {
        cell += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
      continue;
    }

    if (char === delimiter && !quoted) {
      row.push(cell);
      cell = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && next === "\n") index += 1;
      row.push(cell);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      cell = "";
      continue;
    }

    cell += char;
  }

  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}

function parseCatalogRows(input: string) {
  const firstLine = input.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = detectDelimiter(firstLine);
  const rows = splitDelimitedRows(input, delimiter);
  const header = rows[0] ?? [];
  const headerIndex = new Map(header.map((value, index) => [normalizeHeader(value), index]));
  const missingColumns = REQUIRED_COLUMNS.filter((column) => !headerIndex.has(column));

  if (missingColumns.length) {
    return {
      delimiter,
      rowsRead: Math.max(0, rows.length - 1),
      records: [] as CatalogImportRow[],
      skipped: Math.max(0, rows.length - 1),
      duplicates: 0,
      errors: [`Missing required column${missingColumns.length === 1 ? "" : "s"}: ${missingColumns.join(", ")}`],
    };
  }

  const skuIndex = headerIndex.get("sku")!;
  const productNameIndex = headerIndex.get("productname")!;
  const imagePathIndex = headerIndex.get("heroimagepath")!;
  const bySku = new Map<string, CatalogImportRow>();
  const errors: string[] = [];
  let skipped = 0;
  let duplicates = 0;

  rows.slice(1).forEach((row, offset) => {
    const rowNumber = offset + 2;
    const sku = normalizeSku(row[skuIndex] ?? "");
    if (!sku) {
      skipped += 1;
      if (errors.length < 25) errors.push(`Row ${rowNumber}: missing SKU.`);
      return;
    }

    if (bySku.has(sku)) duplicates += 1;
    bySku.set(sku, {
      sku,
      productTitle: cleanProductTitle(row[productNameIndex]),
      imagePath: cleanImagePath(row[imagePathIndex]),
    });
  });

  return {
    delimiter,
    rowsRead: Math.max(0, rows.length - 1),
    records: Array.from(bySku.values()),
    skipped,
    duplicates,
    errors,
  };
}

function chunks<T>(items: T[], size: number) {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }
  return result;
}

export async function GET() {
  const count = await prisma.catalogIndex.count();
  return NextResponse.json({ count });
}

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Choose a CSV or TSV file to upload." }, { status: 400 });
  }

  if (file.size > MAX_FILE_BYTES) {
    return NextResponse.json({ error: "File is too large. Maximum size is 10 MB." }, { status: 400 });
  }

  const text = await file.text();
  const parsed = parseCatalogRows(text);

  if (parsed.errors.length && parsed.records.length === 0) {
    return NextResponse.json(
      {
        error: parsed.errors[0],
        ...parsed,
        imported: 0,
        created: 0,
        updated: 0,
      },
      { status: 400 }
    );
  }

  const existing = new Set<string>();
  for (const chunk of chunks(parsed.records.map((record) => record.sku), CHUNK_SIZE)) {
    const rows = await prisma.catalogIndex.findMany({
      where: { sku: { in: chunk } },
      select: { sku: true },
    });
    rows.forEach((row) => existing.add(row.sku.toUpperCase()));
  }

  for (const chunk of chunks(parsed.records, CHUNK_SIZE)) {
    await prisma.$transaction(
      chunk.map((record) =>
        prisma.catalogIndex.upsert({
          where: { sku: record.sku },
          create: {
            sku: record.sku,
            productTitle: record.productTitle,
            imagePath: record.imagePath,
          },
          update: {
            productTitle: record.productTitle,
            imagePath: record.imagePath,
          },
        })
      )
    );
  }

  const updated = parsed.records.filter((record) => existing.has(record.sku)).length;
  const created = parsed.records.length - updated;

  return NextResponse.json({
    fileName: file.name,
    delimiter: parsed.delimiter === "\t" ? "tab" : parsed.delimiter,
    rowsRead: parsed.rowsRead,
    imported: parsed.records.length,
    created,
    updated,
    skipped: parsed.skipped,
    duplicateSkus: parsed.duplicates,
    errors: parsed.errors,
  });
}
