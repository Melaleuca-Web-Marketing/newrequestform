-- CreateTable
CREATE TABLE "Coupon" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "workRequestId" INTEGER NOT NULL,
    "couponCode" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Coupon_workRequestId_fkey" FOREIGN KEY ("workRequestId") REFERENCES "WorkRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CouponCulture" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "couponId" INTEGER NOT NULL,
    "cultureCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "shortDescription" TEXT,
    CONSTRAINT "CouponCulture_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "Coupon" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CouponMarketRow" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "couponId" INTEGER NOT NULL,
    "market" TEXT NOT NULL,
    "savings" DECIMAL,
    "currency" TEXT,
    CONSTRAINT "CouponMarketRow_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "Coupon" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PromotionUpload" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "workRequestId" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "storagePath" TEXT NOT NULL,
    "uploadedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PromotionUpload_workRequestId_fkey" FOREIGN KEY ("workRequestId") REFERENCES "WorkRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EmailRequest" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "workRequestId" INTEGER NOT NULL,
    "emailName" TEXT NOT NULL,
    "sendDate" DATETIME,
    "subject" TEXT NOT NULL,
    "preheader" TEXT,
    "bodyCopy" TEXT,
    "deptBilled" TEXT,
    "sendList" TEXT,
    "sendFrom" TEXT,
    CONSTRAINT "EmailRequest_workRequestId_fkey" FOREIGN KEY ("workRequestId") REFERENCES "WorkRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EmailRequestMarket" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "emailRequestId" INTEGER NOT NULL,
    "market" TEXT NOT NULL,
    CONSTRAINT "EmailRequestMarket_emailRequestId_fkey" FOREIGN KEY ("emailRequestId") REFERENCES "EmailRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EmailRequestCulture" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "emailRequestId" INTEGER NOT NULL,
    "cultureCode" TEXT NOT NULL,
    CONSTRAINT "EmailRequestCulture_emailRequestId_fkey" FOREIGN KEY ("emailRequestId") REFERENCES "EmailRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EmailRequestAsset" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "emailRequestId" INTEGER NOT NULL,
    "orderIndex" INTEGER NOT NULL DEFAULT 0,
    "imagePath" TEXT,
    "linkTo" TEXT,
    CONSTRAINT "EmailRequestAsset_emailRequestId_fkey" FOREIGN KEY ("emailRequestId") REFERENCES "EmailRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Coupon_workRequestId_idx" ON "Coupon"("workRequestId");

-- CreateIndex
CREATE INDEX "Coupon_couponCode_idx" ON "Coupon"("couponCode");

-- CreateIndex
CREATE INDEX "CouponCulture_cultureCode_idx" ON "CouponCulture"("cultureCode");

-- CreateIndex
CREATE UNIQUE INDEX "CouponCulture_couponId_cultureCode_key" ON "CouponCulture"("couponId", "cultureCode");

-- CreateIndex
CREATE INDEX "CouponMarketRow_market_idx" ON "CouponMarketRow"("market");

-- CreateIndex
CREATE UNIQUE INDEX "CouponMarketRow_couponId_market_key" ON "CouponMarketRow"("couponId", "market");

-- CreateIndex
CREATE INDEX "PromotionUpload_workRequestId_idx" ON "PromotionUpload"("workRequestId");

-- CreateIndex
CREATE INDEX "PromotionUpload_kind_idx" ON "PromotionUpload"("kind");

-- CreateIndex
CREATE INDEX "PromotionUpload_uploadedAt_idx" ON "PromotionUpload"("uploadedAt");

-- CreateIndex
CREATE UNIQUE INDEX "EmailRequest_workRequestId_key" ON "EmailRequest"("workRequestId");

-- CreateIndex
CREATE INDEX "EmailRequest_sendDate_idx" ON "EmailRequest"("sendDate");

-- CreateIndex
CREATE INDEX "EmailRequestMarket_market_idx" ON "EmailRequestMarket"("market");

-- CreateIndex
CREATE UNIQUE INDEX "EmailRequestMarket_emailRequestId_market_key" ON "EmailRequestMarket"("emailRequestId", "market");

-- CreateIndex
CREATE INDEX "EmailRequestCulture_cultureCode_idx" ON "EmailRequestCulture"("cultureCode");

-- CreateIndex
CREATE UNIQUE INDEX "EmailRequestCulture_emailRequestId_cultureCode_key" ON "EmailRequestCulture"("emailRequestId", "cultureCode");

-- CreateIndex
CREATE INDEX "EmailRequestAsset_emailRequestId_idx" ON "EmailRequestAsset"("emailRequestId");
