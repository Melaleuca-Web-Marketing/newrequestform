INSERT INTO "WorkItemRevision" (
    "workRequestId",
    "entityType",
    "entityId",
    "version",
    "snapshotJson",
    "changeReason",
    "createdAt"
)
SELECT
    "id",
    'request-details',
    CAST("id" AS TEXT),
    1,
    '{}',
    'Initial request details',
    "createdAt"
FROM "WorkRequest"
WHERE NOT EXISTS (
    SELECT 1
    FROM "WorkItemRevision"
    WHERE "entityType" = 'request-details'
      AND "entityId" = CAST("WorkRequest"."id" AS TEXT)
      AND "version" = 1
);

INSERT INTO "WorkItemRevision" (
    "workRequestId",
    "entityType",
    "entityId",
    "version",
    "snapshotJson",
    "changeReason",
    "createdAt"
)
SELECT
    "WorkRequestItem"."workRequestId",
    'open-stock-sku',
    CAST("OpenStock"."id" AS TEXT),
    1,
    '{}',
    'Initial Open Stock SKU',
    "OpenStock"."createdAt"
FROM "OpenStock"
INNER JOIN "WorkRequestItem" ON "WorkRequestItem"."id" = "OpenStock"."workRequestItemId"
WHERE NOT EXISTS (
    SELECT 1
    FROM "WorkItemRevision"
    WHERE "entityType" = 'open-stock-sku'
      AND "entityId" = CAST("OpenStock"."id" AS TEXT)
      AND "version" = 1
);

INSERT INTO "WorkItemRevision" (
    "workRequestId",
    "entityType",
    "entityId",
    "version",
    "snapshotJson",
    "changeReason",
    "createdAt"
)
SELECT
    "workRequestId",
    'coupon-promo',
    CAST("id" AS TEXT),
    1,
    '{}',
    'Initial coupon / promo',
    "createdAt"
FROM "Coupon"
WHERE NOT EXISTS (
    SELECT 1
    FROM "WorkItemRevision"
    WHERE "entityType" = 'coupon-promo'
      AND "entityId" = CAST("Coupon"."id" AS TEXT)
      AND "version" = 1
);

INSERT INTO "WorkItemRevision" (
    "workRequestId",
    "entityType",
    "entityId",
    "version",
    "snapshotJson",
    "changeReason",
    "createdAt"
)
SELECT
    "workRequestId",
    'email-campaign',
    CAST("id" AS TEXT),
    1,
    '{}',
    'Initial email campaign',
    COALESCE("sendDate", CURRENT_TIMESTAMP)
FROM "EmailRequest"
WHERE NOT EXISTS (
    SELECT 1
    FROM "WorkItemRevision"
    WHERE "entityType" = 'email-campaign'
      AND "entityId" = CAST("EmailRequest"."id" AS TEXT)
      AND "version" = 1
);

INSERT INTO "WorkItemRevision" (
    "workRequestId",
    "entityType",
    "entityId",
    "version",
    "snapshotJson",
    "changeReason",
    "createdAt"
)
SELECT
    "workRequestId",
    'upload-promo',
    CAST("id" AS TEXT),
    1,
    '{}',
    'Initial promo upload',
    "uploadedAt"
FROM "PromotionUpload"
WHERE NOT EXISTS (
    SELECT 1
    FROM "WorkItemRevision"
    WHERE "entityType" = 'upload-promo'
      AND "entityId" = CAST("PromotionUpload"."id" AS TEXT)
      AND "version" = 1
);
