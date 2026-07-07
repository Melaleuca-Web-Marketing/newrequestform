ALTER TABLE "EmailRequest" ADD COLUMN "requestorName" TEXT;

CREATE TABLE "EmailRequestSendListAttachment" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "emailRequestId" INTEGER NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "storagePath" TEXT NOT NULL,
    "uploadedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EmailRequestSendListAttachment_emailRequestId_fkey" FOREIGN KEY ("emailRequestId") REFERENCES "EmailRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "EmailRequestSendListAttachment_emailRequestId_idx" ON "EmailRequestSendListAttachment"("emailRequestId");
CREATE INDEX "EmailRequestSendListAttachment_uploadedAt_idx" ON "EmailRequestSendListAttachment"("uploadedAt");
