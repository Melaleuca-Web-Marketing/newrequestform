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
