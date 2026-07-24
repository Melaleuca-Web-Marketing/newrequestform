import prisma from "../../lib/prisma";
import {
  parseAdoRelatedItemsCache,
  type AdoRelatedItemsResponse,
} from "@/lib/adoRelatedItems";

export async function getCachedAdoRelatedItems(workRequestId: number) {
  const [cached] = await prisma.$queryRaw<Array<{ payloadJson: string }>>`
    SELECT "payloadJson"
    FROM "WorkRequestAdoRelatedItemsCache"
    WHERE "workRequestId" = ${workRequestId}
    LIMIT 1
  `;

  return parseAdoRelatedItemsCache(cached?.payloadJson);
}

export async function cacheAdoRelatedItems(
  workRequestId: number,
  relatedItems: AdoRelatedItemsResponse
) {
  const fetchedAt = new Date(relatedItems.fetchedAt);
  const cacheDate = Number.isNaN(fetchedAt.getTime()) ? new Date() : fetchedAt;
  const payloadJson = JSON.stringify(relatedItems);

  await prisma.$executeRaw`
    INSERT INTO "WorkRequestAdoRelatedItemsCache"
      ("workRequestId", "payloadJson", "fetchedAt", "powerAutomateRunId", "createdAt", "updatedAt")
    VALUES
      (${workRequestId}, ${payloadJson}, ${cacheDate}, ${relatedItems.powerAutomateRunId}, ${new Date()}, ${new Date()})
    ON CONFLICT ("workRequestId") DO UPDATE SET
      "payloadJson" = EXCLUDED."payloadJson",
      "fetchedAt" = EXCLUDED."fetchedAt",
      "powerAutomateRunId" = EXCLUDED."powerAutomateRunId",
      "updatedAt" = EXCLUDED."updatedAt"
  `;
}
