ALTER TABLE "WorkRequest" ADD COLUMN "sprintMonth" TEXT;
ALTER TABLE "ContentSkuTracking" ADD COLUMN "sprintOverride" BOOLEAN NOT NULL DEFAULT false;

-- Earlier automatic tracking rows stored the go-live month. Retain different
-- months (and deliberate unassigned selections) as individual overrides.
UPDATE "ContentSkuTracking" SET "sprintOverride" = true
WHERE "openStockId" IN (
  SELECT s."id" FROM "OpenStock" s
  JOIN "WorkRequestItem" i ON i."id" = s."workRequestItemId"
  JOIN "WorkRequest" w ON w."id" = i."workRequestId"
  WHERE (
    "ContentSkuTracking"."sprintMonth" IS NOT NULL AND (
      w."dueDate" IS NULL OR "ContentSkuTracking"."sprintMonth" <> CASE
        WHEN typeof(w."dueDate") IN ('integer', 'real') THEN strftime('%Y-%m', w."dueDate" / 1000, 'unixepoch')
        ELSE substr(w."dueDate", 1, 7) END
    )
  ) OR ("ContentSkuTracking"."sprintMonth" IS NULL AND w."dueDate" IS NOT NULL)
);
UPDATE "ContentSkuTracking" SET "sprintMonth" = NULL WHERE "sprintOverride" = false;
