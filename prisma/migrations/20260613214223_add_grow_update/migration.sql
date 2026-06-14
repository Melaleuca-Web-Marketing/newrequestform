-- CreateTable
CREATE TABLE "GrowUpdate" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "workRequestId" INTEGER NOT NULL,
    "goLiveStart" DATETIME,
    "goLiveEnd" DATETIME,
    "designLink" TEXT,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "GrowUpdate_workRequestId_fkey" FOREIGN KEY ("workRequestId") REFERENCES "WorkRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GrowBanner" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "growUpdateId" INTEGER NOT NULL,
    "page" TEXT NOT NULL,
    "slotKey" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "size" TEXT,
    "ctaLabel" TEXT,
    "linkDirection" TEXT,
    "imageInfo" TEXT,
    "imagePath" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "GrowBanner_growUpdateId_fkey" FOREIGN KEY ("growUpdateId") REFERENCES "GrowUpdate" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GrowBannerContent" (
    "bannerId" INTEGER NOT NULL,
    "locale" TEXT NOT NULL,
    "text" TEXT,

    PRIMARY KEY ("bannerId", "locale"),
    CONSTRAINT "GrowBannerContent_bannerId_fkey" FOREIGN KEY ("bannerId") REFERENCES "GrowBanner" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "GrowUpdate_workRequestId_idx" ON "GrowUpdate"("workRequestId");

-- CreateIndex
CREATE INDEX "GrowBanner_growUpdateId_idx" ON "GrowBanner"("growUpdateId");
