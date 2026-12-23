# BudLearn

Your buddy for smarter learning.

## Run it locally

You need Node 22.13+, pnpm 10 and Docker Desktop (running).

```sh
pnpm install
pnpm env:init     # creates .env with a generated secret
pnpm db:up        # starts Postgres
pnpm db:migrate   # creates or updates tables
pnpm dev          # website on http://localhost:5173, API on port 3000
```

## Commands

| Command | What it does |
|---|---|
| `pnpm test` | Runs all tests. The API tests use a separate `budlearn_test` database, so Postgres must be running. |
| `pnpm typecheck` / `pnpm lint` | Checks types and code style |
| `pnpm build` | Builds the website into `apps/web/dist` |
| `pnpm db:generate` | Creates a migration after editing `apps/api/src/infra/db/schema.ts` |
| `pnpm db:down` | Stops Postgres and keeps its data |

## Structure

- `apps/web`: React website
- `apps/api`: Hono API. `modules/` holds features, `infra/` holds the database, and `app.ts` wires them together.
- `packages/contracts`: Zod schemas shared by the API and its clients
- `packages/api-client`: typed API client, for the website now and mobile later

The browser sends API requests to `/api` on the website's own address. Vite forwards them in development; a production
web server needs the same rule. The API runs with `pnpm --filter @budlearn/api start` and reads its settings from
environment variables.
