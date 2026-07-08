CREATE TABLE "WhatsappRequest" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "workRequestId" INTEGER NOT NULL,
    "sendDate" DATETIME,
    "requestorName" TEXT,
    "messageTitle" TEXT,
    "messageName" TEXT NOT NULL,
    "country" TEXT,
    "language" TEXT,
    "departmentBilled" TEXT,
    "sendList" TEXT,
    "attributes" TEXT,
    "bodyCopy" TEXT NOT NULL,
    "autoReplyMessage" TEXT,
    "imageHeadline" TEXT,
    "imageInstructions" TEXT,
    "imagePath" TEXT,
    "cta" TEXT,
    "linkTo" TEXT,
    "acceptedKeywords" TEXT,
    "internalNotes" TEXT,
    CONSTRAINT "WhatsappRequest_workRequestId_fkey" FOREIGN KEY ("workRequestId") REFERENCES "WorkRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "WhatsappRequestMarket" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "whatsappRequestId" INTEGER NOT NULL,
    "market" TEXT NOT NULL,
    CONSTRAINT "WhatsappRequestMarket_whatsappRequestId_fkey" FOREIGN KEY ("whatsappRequestId") REFERENCES "WhatsappRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "WhatsappRequestCulture" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "whatsappRequestId" INTEGER NOT NULL,
    "cultureCode" TEXT NOT NULL,
    CONSTRAINT "WhatsappRequestCulture_whatsappRequestId_fkey" FOREIGN KEY ("whatsappRequestId") REFERENCES "WhatsappRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "WhatsappRequestSendListAttachment" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "whatsappRequestId" INTEGER NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "storagePath" TEXT NOT NULL,
    "uploadedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WhatsappRequestSendListAttachment_whatsappRequestId_fkey" FOREIGN KEY ("whatsappRequestId") REFERENCES "WhatsappRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "WhatsappRequest_workRequestId_key" ON "WhatsappRequest"("workRequestId");
CREATE INDEX "WhatsappRequest_sendDate_idx" ON "WhatsappRequest"("sendDate");
CREATE INDEX "WhatsappRequestMarket_market_idx" ON "WhatsappRequestMarket"("market");
CREATE UNIQUE INDEX "WhatsappRequestMarket_whatsappRequestId_market_key" ON "WhatsappRequestMarket"("whatsappRequestId", "market");
CREATE INDEX "WhatsappRequestCulture_cultureCode_idx" ON "WhatsappRequestCulture"("cultureCode");
CREATE UNIQUE INDEX "WhatsappRequestCulture_whatsappRequestId_cultureCode_key" ON "WhatsappRequestCulture"("whatsappRequestId", "cultureCode");
CREATE INDEX "WhatsappRequestSendListAttachment_whatsappRequestId_idx" ON "WhatsappRequestSendListAttachment"("whatsappRequestId");
CREATE INDEX "WhatsappRequestSendListAttachment_uploadedAt_idx" ON "WhatsappRequestSendListAttachment"("uploadedAt");
