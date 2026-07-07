CREATE TABLE "SmsNotification" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "workRequestId" INTEGER NOT NULL,
    "campaignName" TEXT NOT NULL,
    "sendDate" DATETIME,
    "requestorName" TEXT,
    "sendList" TEXT,
    "smsNeeded" TEXT,
    "title" TEXT,
    "subtitle" TEXT,
    "bodyCopy" TEXT NOT NULL,
    "ctaLink" TEXT,
    CONSTRAINT "SmsNotification_workRequestId_fkey" FOREIGN KEY ("workRequestId") REFERENCES "WorkRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "SmsNotificationMarket" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "smsNotificationId" INTEGER NOT NULL,
    "market" TEXT NOT NULL,
    CONSTRAINT "SmsNotificationMarket_smsNotificationId_fkey" FOREIGN KEY ("smsNotificationId") REFERENCES "SmsNotification" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "SmsNotificationCulture" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "smsNotificationId" INTEGER NOT NULL,
    "cultureCode" TEXT NOT NULL,
    CONSTRAINT "SmsNotificationCulture_smsNotificationId_fkey" FOREIGN KEY ("smsNotificationId") REFERENCES "SmsNotification" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "SmsNotificationSendListAttachment" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "smsNotificationId" INTEGER NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "storagePath" TEXT NOT NULL,
    "uploadedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SmsNotificationSendListAttachment_smsNotificationId_fkey" FOREIGN KEY ("smsNotificationId") REFERENCES "SmsNotification" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "SmsNotification_workRequestId_key" ON "SmsNotification"("workRequestId");
CREATE INDEX "SmsNotification_sendDate_idx" ON "SmsNotification"("sendDate");
CREATE INDEX "SmsNotificationMarket_market_idx" ON "SmsNotificationMarket"("market");
CREATE UNIQUE INDEX "SmsNotificationMarket_smsNotificationId_market_key" ON "SmsNotificationMarket"("smsNotificationId", "market");
CREATE INDEX "SmsNotificationCulture_cultureCode_idx" ON "SmsNotificationCulture"("cultureCode");
CREATE UNIQUE INDEX "SmsNotificationCulture_smsNotificationId_cultureCode_key" ON "SmsNotificationCulture"("smsNotificationId", "cultureCode");
CREATE INDEX "SmsNotificationSendListAttachment_smsNotificationId_idx" ON "SmsNotificationSendListAttachment"("smsNotificationId");
CREATE INDEX "SmsNotificationSendListAttachment_uploadedAt_idx" ON "SmsNotificationSendListAttachment"("uploadedAt");
