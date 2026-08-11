# New Request Form

Internal tool for Melaleuca Web Marketing to submit and track work requests.

## Stack

- [Next.js](https://nextjs.org) (App Router)
- [Prisma 7](https://www.prisma.io) with SQLite (`better-sqlite3` adapter)
- [Radix UI](https://www.radix-ui.com) + [Tailwind CSS v4](https://tailwindcss.com)
- [React Hook Form](https://react-hook-form.com)

## Getting Started

### Prerequisites

- Node.js 18+
- A SQLite database file

### Setup

1. Install dependencies:

```bash
npm install
```

2. Create a `.env` file with your database path:

```env
DATABASE_URL="file:./dev.db"
```

3. Apply the Prisma schema:

```bash
npx prisma migrate dev
```

4. Start the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

To run on port 3001:

```bash
npm run dev:3001
```

## Production Deploy

Production uses PostgreSQL, while the checked-in Prisma migration history was
created for SQLite. Use the PostgreSQL generated schema and `db push` for
production deploys; do not run `prisma migrate deploy` on prod.

On the production server:

```bash
cd /home/brand/apps/newrequestform
git pull origin master
npm install
npm run prisma:generate:postgres
npm run prisma:db-push:postgres
npm run build
npm run deploy:pm2:xvfb
```

Production environment must include:

```env
PRISMA_DB_PROVIDER=postgresql
DATABASE_URL=postgresql://...
```

Optional work request update policy:

```env
WORK_REQUEST_UPDATE_APPROVAL_WARNING_DAYS=14
```

When a requester saves a new version within this many days of the go-live date,
the app warns that Program Management approval may be needed. If unset or
invalid, the app defaults to 14 days.

### Live SKU Import

The SKU Request Form can import current production PDP content from a logged-in Melaleuca browser session. This imports product-owned content such as name, descriptions, stamp, unit of measure, and hero image; pricing is intentionally excluded. Credential-based import runs in one disposable server-side Playwright session: open a visible Chromium window, sign in, scrape the SKU, then close the browser.

Install the Chromium browser once:

```bash
npx playwright install chromium
```

Add these optional values to `.env`:

```env
MELALEUCA_BASE_URL="https://www.melaleuca.com"
MELALEUCA_LOGIN_PATH="/account/signin"
MELALEUCA_PDP_PATH="/Product/{sku}?sc_lang=en-US"
```

`MELALEUCA_LOGIN_PATH` and `MELALEUCA_PDP_PATH` default to the values above. If the PDP route changes, override `MELALEUCA_PDP_PATH` with a path or full URL template that includes `{sku}`.

## Project Structure

```
src/
  app/
    api/
      workRequest/         # REST endpoints (GET list, POST create, GET by id)
    workRequest/
      new/                 # New request submission form
      [id]/                # Work request detail page
  components/
    ui/                    # Shared UI components (DatePicker, Button, etc.)
lib/
  prisma.ts                # Prisma client singleton
prisma/
  schema.prisma            # Database schema
prisma.config.ts           # Prisma 7 config (datasource URL)
```

## API

| Method | Path                     | Description              |
|--------|--------------------------|--------------------------|
| GET    | `/api/workRequest`       | List all requests (desc) |
| POST   | `/api/workRequest`       | Create a new request     |
| GET    | `/api/workRequest/[id]`  | Fetch a single request   |
