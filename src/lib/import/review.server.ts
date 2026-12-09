import { z } from "zod";
import prisma from "../../../lib/prisma";
import { ensureImportTracking } from "@/lib/contentAdmin/importBuild.server";
import { validateSkuRequest, type ParseIssue, type SkuRequest } from "./skuModel";
import {
  INCREMENTAL_CULTURES, INCREMENTAL_ENTITY, INCREMENTAL_MARKET_ORDER, INCREMENTAL_MX_ENTITY, MARKET_CULTURES, offeredCultures, titleSavingsAmount, validateIncremental,
  type IncrementalCulture, type IncrementalMarket, type IncrementalRequest,
} from "./incrementalRequest";

export const ROW_STATUSES = ["STAGED", "ACCEPTED", "REJECTED"] as const;
export const RowStatusInput = z.object({
  status: z.enum(ROW_STATUSES),
  expectedUpdatedAt: z.string().datetime(),
  /** Required to accept a request that still has errors. */
  acknowledgeErrors: z.boolean().optional(),
});
export type RowStatusInput = z.infer<typeof RowStatusInput>;

export const ProductNameCorrectionInput = z.object({
  action: z.literal("correct-product-name"),
  expectedUpdatedAt: z.string().datetime(),
  variantId: z.string().min(1).max(200),
  productName: z.string().trim().min(1, "Enter a product name.").max(500).regex(/^[^\r\n]*$/, "Enter the name on one line."),
});
type ProductNameCorrectionInput = z.infer<typeof ProductNameCorrectionInput>;

const CorrectableCulture = z.enum(INCREMENTAL_CULTURES);
export const IncrementalCorrectionInput = z.object({
  action: z.literal("correct-incremental"),
  expectedUpdatedAt: z.string().datetime(),
  /** The markets the SKU is offered in (US and Canada requests only). */
  markets: z.array(z.enum(["US", "CA"])).min(1, "Choose at least one market.").optional(),
  /** The customer-facing title to use for each language named. */
  titles: z.record(CorrectableCulture, z.string().trim().max(500).regex(/^[^\r\n]*$/, "Enter each title on one line.")).optional(),
}).refine((input) => input.markets !== undefined || (input.titles !== undefined && Object.keys(input.titles).length > 0), { message: "Nothing to correct." });
type IncrementalCorrectionInput = z.infer<typeof IncrementalCorrectionInput>;

/** The row changed since the reviewer loaded it. */
export class RowConflict extends Error {}
/** The change is not allowed (e.g. accepting a superseded version). */
export class RowBlocked extends Error {}

async function newerVersion(row: { entityType: string; entityKey: string; sprintMonth: string; version: number }, client: Pick<typeof prisma, "importRow"> = prisma) {
  return client.importRow.findFirst({
    where: { entityType: row.entityType, entityKey: row.entityKey, sprintMonth: row.sprintMonth, version: { gt: row.version } },
    orderBy: { version: "desc" },
    select: { version: true },
  });
}

/** Correct one localized block on the current import while preserving its uploaded source and acceptance. */
export async function correctImportedProductName(id: number, input: ProductNameCorrectionInput, actorEmail: string) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.importRow.findUnique({ where: { id } });
    if (!row) return null;
    if (row.updatedAt.toISOString() !== input.expectedUpdatedAt) throw new RowConflict("This request changed. Refresh before editing it.");
    if (row.entityType !== "SKU" || row.status === "REJECTED") throw new RowBlocked("Product names can be corrected on staged or accepted SKU imports.");
    if (await newerVersion(row, tx)) throw new RowBlocked("A newer version exists. Open it to correct the product name.");

    const parsed = JSON.parse(row.parsedJson) as SkuRequest;
    const variant = parsed.variants.find((entry) => entry.id === input.variantId);
    if (!variant) throw new RowBlocked("That localized copy block could not be found.");
    const issues = JSON.parse(row.issuesJson) as ParseIssue[];
    const summary = { id: row.id, status: row.status, updatedAt: row.updatedAt.toISOString(), label: row.entityLabel, errorCount: row.errorCount, warningCount: row.warningCount };
    if (variant.productName === input.productName) return { row: summary, parsed, issues };

    const updatedAt = new Date(Math.max(Date.now(), row.updatedAt.getTime() + 1));
    variant.productNameCorrection = {
      original: variant.productNameCorrection?.original ?? variant.productName,
      updatedBy: actorEmail,
      updatedAt: updatedAt.toISOString(),
    };
    variant.productName = input.productName;

    const field = `productName.${variant.id}`;
    const nextIssues = [
      ...issues.filter((issue) => issue.field !== field),
      ...validateSkuRequest(parsed).filter((issue) => issue.field === field),
    ];
    const label = parsed.variants[0]?.productName || parsed.title;
    const errorCount = nextIssues.filter((issue) => issue.severity === "error").length;
    const warningCount = nextIssues.filter((issue) => issue.severity === "warning").length;
    const saved = await tx.importRow.updateMany({
      where: { id, updatedAt: row.updatedAt },
      data: { parsedJson: JSON.stringify(parsed), entityLabel: label, issuesJson: JSON.stringify(nextIssues), errorCount, warningCount, updatedAt },
    });
    if (!saved.count) throw new RowConflict("This request changed. Refresh before editing it.");

    if (row.status === "ACCEPTED") {
      // A check started against the previous name must finish before the edit or fail its version check.
      await tx.importTracking.updateMany({
        where: { entityType: row.entityType, entityKey: row.entityKey, sprintMonth: row.sprintMonth },
        data: { version: { increment: 1 } },
      });
    }
    return { row: { ...summary, updatedAt: updatedAt.toISOString(), label, errorCount, warningCount }, parsed, issues: nextIssues };
  });
}

/**
 * Correct which markets a US/Canada or Mexico Incremental is offered in, and the title of each language, on the current import. The file's own
 * values are kept on the request (`correction`), the issues are worked out again, and an accepted request keeps its acceptance.
 */
export async function correctImportedIncremental(id: number, input: IncrementalCorrectionInput, actorEmail: string) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.importRow.findUnique({ where: { id } });
    if (!row) return null;
    if (row.updatedAt.toISOString() !== input.expectedUpdatedAt) throw new RowConflict("This request changed. Refresh before editing it.");
    if ((row.entityType !== INCREMENTAL_ENTITY && row.entityType !== INCREMENTAL_MX_ENTITY) || row.status === "REJECTED") {
      throw new RowBlocked("Markets and titles can be corrected on staged or accepted US/Canada and Mexico Incrementals.");
    }
    if (await newerVersion(row, tx)) throw new RowBlocked("A newer version exists. Open it to make the correction.");

    const parsed = JSON.parse(row.parsedJson) as IncrementalRequest;
    if (parsed.cancelled) throw new RowBlocked("A cancelled Incremental has nothing to correct.");
    const mexico = row.entityType === INCREMENTAL_MX_ENTITY;
    const allowed = mexico ? ["MX"] : ["US", "CA"];
    if (mexico && input.markets) throw new RowBlocked("A Mexico Incremental is offered in Mexico only.");
    const summary = { id: row.id, status: row.status, updatedAt: row.updatedAt.toISOString(), label: row.entityLabel, errorCount: row.errorCount, warningCount: row.warningCount };
    const issues = JSON.parse(row.issuesJson) as ParseIssue[];

    const correction = { ...parsed.correction, updatedBy: actorEmail, updatedAt: "" };
    const originalTitles = { ...correction.titles };
    let changed = false;
    const setTitle = (culture: IncrementalCulture, value: string) => {
      const current = parsed.titles[culture] ?? "";
      if (current === value) return;
      originalTitles[culture] ??= current;
      parsed.titles[culture] = value;
      changed = true;
    };

    if (input.markets) {
      const next = INCREMENTAL_MARKET_ORDER.filter((market) => input.markets!.includes(market as "US" | "CA") && allowed.includes(market));
      if (next.join() !== parsed.markets.join()) {
        correction.markets ??= [...parsed.markets];
        for (const market of parsed.markets.filter((m) => !next.includes(m))) for (const culture of MARKET_CULTURES[market]) setTitle(culture, "");
        parsed.markets = next as IncrementalMarket[];
        changed = true;
      }
    }
    for (const [culture, value] of Object.entries(input.titles ?? {}) as [IncrementalCulture, string][]) {
      if (!offeredCultures(parsed).includes(culture)) throw new RowBlocked(`This request is not offered in ${culture}.`);
      setTitle(culture, value);
    }
    if (!changed) return { row: summary, parsed, issues };

    const updatedAt = new Date(Math.max(Date.now(), row.updatedAt.getTime() + 1));
    correction.updatedAt = updatedAt.toISOString();
    if (Object.keys(originalTitles).length) correction.titles = originalTitles;
    parsed.correction = correction;
    // The amount a title states follows the title.
    for (const [market, culture] of [["US", "enUS"], ["CA", "enCA"]] as const) {
      if (!mexico) parsed.titleSavings[market] = parsed.markets.includes(market) ? titleSavingsAmount(parsed.titles[culture] ?? "") : null;
    }

    const nextIssues = validateIncremental(parsed, offeredCultures(parsed));
    const errorCount = nextIssues.filter((found) => found.severity === "error").length;
    const warningCount = nextIssues.filter((found) => found.severity === "warning").length;
    const saved = await tx.importRow.updateMany({
      where: { id, updatedAt: row.updatedAt },
      data: { parsedJson: JSON.stringify(parsed), issuesJson: JSON.stringify(nextIssues), errorCount, warningCount, updatedAt },
    });
    if (!saved.count) throw new RowConflict("This request changed. Refresh before editing it.");
    if (row.status === "ACCEPTED") {
      await tx.importTracking.updateMany({
        where: { entityType: row.entityType, entityKey: row.entityKey, sprintMonth: row.sprintMonth },
        data: { version: { increment: 1 } },
      });
    }
    return { row: { ...summary, updatedAt: updatedAt.toISOString(), errorCount, warningCount }, parsed, issues: nextIssues };
  });
}

/** Accept, reject, or reset one staged row. Returns null when the row does not exist. */
export async function setRowStatus(id: number, input: RowStatusInput) {
  const row = await prisma.importRow.findUnique({ where: { id }, omit: { parsedJson: true } });
  if (!row) return null;
  if (row.updatedAt.toISOString() !== input.expectedUpdatedAt) throw new RowConflict("This request changed. Refresh before reviewing it.");
  if (input.status === "ACCEPTED") {
    const newer = await newerVersion(row);
    if (newer) throw new RowBlocked(`Version ${newer.version} of ${row.entityType} ${row.entityKey} is newer. Review that version instead.`);
    if (row.errorCount > 0 && !input.acknowledgeErrors) {
      throw new RowBlocked(`This request has ${row.errorCount} error${row.errorCount === 1 ? "" : "s"}. Confirm to accept it anyway.`);
    }
  }
  // updateMany on the loaded timestamp, so a change between the read above and this write is caught, not overwritten.
  const result = await prisma.importRow.updateMany({ where: { id, updatedAt: row.updatedAt }, data: { status: input.status } });
  if (!result.count) throw new RowConflict("This request changed. Refresh before reviewing it.");
  // An accepted request gets a build row; its tracking is keyed by request and sprint, so later versions keep it.
  if (input.status === "ACCEPTED") await ensureImportTracking(row.entityType, row.entityKey, row.sprintMonth);
  const updated = await prisma.importRow.findUniqueOrThrow({ where: { id }, select: { id: true, status: true, updatedAt: true } });
  return { id: updated.id, status: updated.status, updatedAt: updated.updatedAt.toISOString() };
}

/**
 * Accept every current, still-staged row in a batch that has no errors. A new version of a request that was
 * already accepted is left for an individual review, so a change to approved content is never accepted in bulk.
 */
export async function acceptCleanRows(batchId: number) {
  const rows = await prisma.importRow.findMany({
    where: { batchId, status: "STAGED", errorCount: 0 },
    select: { id: true, entityType: true, entityKey: true, sprintMonth: true, version: true },
  });
  const ids: number[] = [];
  const accepted: typeof rows = [];
  let skippedSuperseded = 0;
  let skippedChanged = 0;
  for (const row of rows) {
    if (await newerVersion(row)) {
      skippedSuperseded++;
      continue;
    }
    if (row.version > 1) {
      const previous = await prisma.importRow.findUnique({
        where: { entityType_entityKey_sprintMonth_version: { entityType: row.entityType, entityKey: row.entityKey, sprintMonth: row.sprintMonth, version: row.version - 1 } },
        select: { status: true },
      });
      if (previous?.status === "ACCEPTED") {
        skippedChanged++;
        continue;
      }
    }
    ids.push(row.id);
    accepted.push(row);
  }
  if (ids.length) await prisma.importRow.updateMany({ where: { id: { in: ids }, status: "STAGED" }, data: { status: "ACCEPTED" } });
  for (const row of accepted) await ensureImportTracking(row.entityType, row.entityKey, row.sprintMonth);
  return { accepted: ids.length, skippedSuperseded, skippedChanged };
}
