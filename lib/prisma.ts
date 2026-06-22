import { PrismaClient } from "@prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaPg } from "@prisma/adapter-pg";

const globalForPrisma = global as unknown as {
  prisma: PrismaClient;
};

const databaseUrl = process.env.DATABASE_URL;
const provider = (process.env.PRISMA_DB_PROVIDER || "sqlite").toLowerCase();

if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set.");
}
const adapter =
  provider === "postgres" || provider === "postgresql"
    ? new PrismaPg({ connectionString: databaseUrl })
    : new PrismaBetterSqlite3({
        url: databaseUrl,
      });

const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    adapter,
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

export default prisma;
