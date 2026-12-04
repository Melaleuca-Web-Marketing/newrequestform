CREATE TABLE "ImportFileLink" (
  "fileHash" TEXT NOT NULL PRIMARY KEY,
  "originalUrl" TEXT NOT NULL,
  "updatedBy" TEXT NOT NULL DEFAULT '',
  "updatedAt" DATETIME NOT NULL
);
