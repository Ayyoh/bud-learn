# BudLearn

Your buddy for smarter learning.

## Run it locally

You need Node 22.13+, pnpm 10 and Docker Desktop (running).

```sh
pnpm install
pnpm env:init     # creates .env with a generated secret; add your GROQ_API_KEY to it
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
| `pnpm db:studio` | Opens a database viewer at https://local.drizzle.studio while it runs. Use Chrome or Edge and allow local network access if asked. |
| `pnpm db:down` | Stops Postgres and keeps its data |

## Structure

- `apps/web`: React website
- `apps/api`: Hono API. `modules/` holds features, `ai/` holds the AI provider setup, `infra/` holds the database, and `app.ts` wires them together.
- `packages/contracts`: Zod schemas shared by the API and its clients
- `packages/api-client`: typed API client, for the website now and mobile later

The browser sends API requests to `/api` on the website's own address. Vite forwards them in development; a production
web server needs the same rule. The API runs with `pnpm --filter @budlearn/api start` and reads its settings from
environment variables.

## The tutor

Replies come from Groq. Its free plan allows 100 requests a day and 8,000 tokens a minute per model, so the tutor sends
only recent messages plus a summary of older ones, and each student has a daily message limit. Models and the limit can be
changed in `.env`; see `.env.example`. Automated tests use a scripted model and never call Groq.
