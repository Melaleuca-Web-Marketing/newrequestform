# New Request Form

Internal tool for Melaleuca Web Marketing to capture, validate, and track the
work requests other teams send us.

The direction of the project is to **accept requests in the formats teams
already use** (Excel, Word), parse and store the data, flag validation issues
(SKUs especially), and give the team visibility into work in progress during
the monthly sprint, so content can be imported into the CMS and Sitecore
quickly. The original request forms remain available but are no longer the
primary path.

### Content Admin

`/content-admin` is the team's working dashboard (visible to configured
request administrators). It tracks each SKU request through CMS build,
translation, and testing; assigns it to a sprint month (inherited from the
request, with per-SKU overrides); runs the QA checks in `src/lib/qa`; and holds
the build sheet and checkoffs used when building in the CMS/Sitecore.

Planned phases (see project notes): import staging layer, EU SKU Excel import,
Coupons/Incrementals and other request types in the sprint view, sprint board,
CMS/Sitecore export.

## Stack

- [Next.js](https://nextjs.org) (App Router)
- [Prisma 7](https://www.prisma.io) with SQLite (`better-sqlite3` adapter) in development and PostgreSQL in production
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
    api/                   # REST endpoints (workRequest, openStock, content-admin, qa, ...)
    content-admin/         # Content Admin dashboard (sprint tracking, validation, build sheet)
    workRequest/           # Request submission and detail pages
    workItems/             # Per-type request forms (SKU, coupon, email, SMS, ...)
  components/
    contentAdmin/          # Content Admin UI
    ui/                    # Shared UI components (DatePicker, Button, etc.)
  lib/
    contentAdmin/          # Tracking, sprint resolution, build sheet, SKU precheck
    openStock/             # SKU Excel/Word import, templates, exports
    qa/                    # Validation checks and engine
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
