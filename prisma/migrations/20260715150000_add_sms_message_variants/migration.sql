CREATE TABLE "SmsNotificationMessageVariant" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "smsNotificationId" INTEGER NOT NULL,
    "market" TEXT NOT NULL,
    "title" TEXT,
    "subtitle" TEXT,
    "bodyCopy" TEXT NOT NULL,
    "ctaLink" TEXT,
    CONSTRAINT "SmsNotificationMessageVariant_smsNotificationId_fkey" FOREIGN KEY ("smsNotificationId") REFERENCES "SmsNotification" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "SmsNotificationMessageVariant_smsNotificationId_market_key" ON "SmsNotificationMessageVariant"("smsNotificationId", "market");
CREATE INDEX "SmsNotificationMessageVariant_market_idx" ON "SmsNotificationMessageVariant"("market");
