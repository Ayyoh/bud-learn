# BudLearn

Your buddy for smarter learning.

## Run it locally

You need Node 22.13+, pnpm 10 and Docker Desktop (running).

```sh
pnpm install
pnpm env:init     # creates .env with a generated secret; add your GROQ_API_KEY to it
pnpm db:up        # starts Postgres and file storage
pnpm db:migrate   # creates or updates tables
pnpm dev          # website on http://localhost:5173, API on port 3000, and the document worker
```

After pulling changes, run `pnpm install`, `pnpm env:init` (adds new settings, keeps yours), `pnpm db:up` and
`pnpm db:migrate` again.

## Put it on Vercel

`vercel.json` deploys the website and the API as one project, on one address. `apps/api/src/vercel.ts` is the API there. Vercel
has no process that keeps running on its free plan, so the worker's jobs are done after answering a request
(`infra/jobs/run-waiting.ts`). A job that gets cut off is taken again later.

1. Import the repository on Vercel and keep the root directory as it is. Don't deploy before the settings are there.
2. Add a Postgres database with pgvector and connect it to the project. Neon, from Vercel's Storage page, sets
   `DATABASE_URL` and `DATABASE_URL_UNPOOLED` by itself.
3. Make a private bucket named `budlearn` on S3-compatible storage, such as Cloudflare R2, with a key that may read and write it.
4. Add these as environment variables: `BETTER_AUTH_SECRET` (random, at least 32 characters, not the one in `.env`),
   `GROQ_API_KEY`, `S3_ENDPOINT`, `S3_ACCESS_KEY` and `S3_SECRET_KEY`. Set `S3_BUCKET` if the bucket has another name.
5. Deploy. Deploying to production also updates the tables.

`WEB_ORIGIN` is only needed when the site should use another address than the project's own. On the free plan, uploads are
limited to 4 MB because of Vercel's 4.5 MB limit for a request; the website says so by itself (`lib/uploads.ts`). Live updates
reconnect about every 5 minutes. The first document after a quiet time takes longer, because the embedding model is downloaded.

## Commands

| Command | What it does |
|---|---|
| `pnpm test` | Runs all tests. The API tests use a separate `budlearn_test` database, so the Docker services must be running. |
| `pnpm typecheck` / `pnpm lint` | Checks types and code style |
| `pnpm build` | Builds the website into `apps/web/dist` |
| `pnpm db:generate` | Creates a migration after editing a feature's `schema.ts` |
| `pnpm db:studio` | Opens a database viewer at https://local.drizzle.studio while it runs. Use Chrome or Edge and allow local network access if asked. |
| `pnpm db:down` | Stops Postgres and file storage, and keeps their data |

## Structure

- `apps/web`: React website
  - `features/`: one folder per feature, with its pages, forms and data
  - `app/`: the frame around every page: the sidebar, the tools that stay open between pages, and the profile and settings
    windows, which `?window=profile` or `?window=settings` opens over any page
  - `components/`, `lib/`: what features share. Nothing here knows about a feature.
  - `routes/`: one small file per address, which picks the page to show. Home brings several features together,
    so it is written here.
- `apps/api`: Hono API. `server.ts` answers requests. `worker.ts` is a second process for slow work, such as reading
  documents and writing quizzes. Both run the features listed in `features.ts`.
  - `modules/`: one folder per feature
  - `core/`: what features share: the `Feature` and `Platform` types, errors and dates
  - `http/`, `infra/`, `ai/`: web requests, the database, file storage and background work, and the AI provider
- `packages/contracts`: Zod schemas shared by the API and its clients
- `packages/api-client`: typed API client, for the website now and mobile later. One file per server module.

The browser sends API requests to `/api` on the website's own address. Vite forwards them in development; a production
web server needs the same rule. The API runs with `pnpm --filter @budlearn/api start` and reads its settings from
environment variables.

## Live updates

Pages show changes without a refresh, also when another student, the worker or another tab made them:

1. A database trigger announces the change with `pg_notify`, as a topic and the student it concerns (`announce_change` in
   migration `0023_live_changes.sql`). It is sent when the transaction commits.
2. `infra/db/changes.ts` listens to that, and `GET /api/changes` passes the topic on to the student's open pages. No data goes
   along, so pages load it through the usual requests, with the usual checks.
3. `app/live-updates.tsx` in the website lists what each topic shows on, and loads that again. A hidden page disconnects, and
   catches up when it is opened again.

For a new table, add a trigger in a migration (`drizzle-kit generate --custom`) and a topic in `packages/contracts/src/changes.ts`,
or use one that is there. In production, `DATABASE_URL` has to reach Postgres itself, because a connection pooler such as PgBouncer
in transaction mode drops what is listened to, and the web server must not buffer `/api/changes`.

## Adding a feature

Server:

1. Add the request and response shapes to `packages/contracts`.
2. Create `apps/api/src/modules/<feature>/` with the files it needs:

   | File | Holds |
   |---|---|
   | `schema.ts` | Its tables. Add it to `infra/db/schema.ts`, then run `pnpm db:generate` and `pnpm db:migrate`. |
   | `repository.ts` | Every database query. Each takes the student's id, so nobody reaches someone else's data. |
   | `service.ts` | The rules. When something isn't allowed it throws an `AppError` with a message for the student. |
   | `routes.ts` | Reads the request, calls the service, returns the result |
   | `index.ts` | `create<Feature>Feature`, and whatever other features may use |

3. Add one line to `features.ts`, passing in the features it builds on.

`modules/notes` is a small example, and `modules/quizzes` a full one.

- Routes need a signed-in student unless they are listed as `publicRoutes`. Work for the worker goes in `processors`.
- Features use each other only through `index.ts`. Queries may join another feature's tables, but only its owner should
  write to them; sorting lists is the one exception. `pnpm lint` checks the imports.
- Limits that parallel requests could slip past use `lockStudent` from `infra/db/locks.ts`.
- What other students do shows up by itself; see "Live updates". If a feature
  needs a lasting connection, it belongs in `infra/`, passed to features through `Platform` like file storage is.

Website:

1. Add the calls to `packages/api-client/src/features/<feature>.ts`, and list the file in its `index.ts`.
2. Create `apps/web/src/features/<feature>/`:

   | File | Holds |
   |---|---|
   | `queries.ts` | What it loads, and which lists refresh after a change that several places make |
   | `<name>-page.tsx` | A page. Smaller parts and forms go in files beside it. |
   | `index.ts` | What pages, the sidebar and other features may use |

3. Add a file to `routes/_app/` for each address, and a line to `app/navigation.ts` to put it in the sidebar.

`features/subjects` is a small example, and `features/quizzes` a full one.

- Features use each other only through `@/features/<feature>`, and only in one direction: if two need each other, the
  shared part belongs in `components/`, `lib/` or a feature below both, as `study` is for quizzes and flashcards.
  `pnpm lint` checks the imports, but not the direction.
- Most folders are named after their server module. The exceptions: `blackboard` saves `drawings`, `planner` includes
  `notes`, and `profile` shows `statistics`.
- Deleting a subject or topic reloads everything, so a new feature that shows topics needs nothing extra.

## Rewards

- `modules/rewards` keeps XP, coins, streaks, quests and achievements. The amounts and limits are in
  `packages/contracts/src/rewards.ts`.
- Quizzes, flashcards and the planner call `rewards.award` inside the transaction that saves the work, so neither exists
  without the other. A new feature that should earn XP does the same, and calls `useCollectRewards` on the website
  afterwards to update the totals and celebrate.
- Each question and card counts once a day, and a planner step once ever. `study_day` holds one row per student per day,
  and levels and streaks are added up from it, so deleting a quiz or deck never takes rewards back.
- A day starts and ends where the student is, so requests that earn rewards carry their time zone.
- The palette is green, after Bud: every color is a token in `apps/web/src/index.css`. Only the reward colors (`--xp`,
  `--streak`, `--coin`, `--freeze`), Bud and what the shop sells break it.
- A streak freeze is used by itself, the next time the student visits after a missed day. It covers all the days missed
  or none of them, and never a day before it was bought.
- Besides the freeze, the shop sells a streak repair, double XP for an hour and double quest coins for a day. Their prices
  are `POWER_UP_PRICES` in `packages/contracts/src/shop.ts`. `rewards.buyPowerUp` refuses one that would do nothing. Double
  XP still stops at the daily limit, which keeps the weekly ranking fair.

## Bud, the shop and profiles

- `modules/shop` sells borders, banners and outfits for Bud. The items and prices are in `packages/contracts/src/shop.ts`,
  and `apps/web/src/features/look` draws them. A new item needs a line in the first and a drawing in the second; types
  fail until both are there. Bud can wear all outfits at once: they are drawn in the order of that file, and hats stack.
- Buying takes the coins and hands over the item in one transaction, under the student's lock, so coins never go below
  zero and nothing is paid for twice. Anything else that costs coins calls `rewards.spend` the same way.
- `modules/pictures` keeps the student's own profile picture and banner in file storage. The server crops each to a small
  WebP, which also drops hidden details such as where a photo was taken. Anyone signed in can open one by its id.
- Achievements for collecting are checked right after buying. Those for coins count all coins ever earned, so spending
  never sets them back.
- Bud grows with the student's level and has a mood that comes from their real streak.
- Bud is on every page. A new page puts `<PageBud holding="…" />` inside its `h1`, and what Bud can hold is drawn in
  `features/look/holdings.tsx`.
- `modules/showcase` puts a student's profile together for whoever is looking: them, a friend or anyone else. What the
  student hides is left out on the server. Email, documents, chats and weak topics are never part of it.
- `modules/profile` is something else: what the student tells the tutor about themselves.

## Battles and ranks

- `modules/battles` runs one-on-one quiz battles. The rules and ranks are in `packages/contracts/src/battles.ts`, and
  `features/look/rank-emblem.tsx` draws the ranks. Only battles change MMR; XP and levels are separate.
- Both players get the same question at the same moment. The next one opens three seconds after both have answered or run out
  of time. `advance` in `service.ts` works that out from the times stored, and the server keeps right answers to itself until
  both are done.
- Pages ask how the battle stands every second. That also shows the student is still there: `settle` in `service.ts` ends a
  battle when its time is up or someone has left, whenever either player or the Battles page asks.
- Finding an opponent takes one request at a time, so nobody ends up in two battles.
- Questions come from a bank everyone shares. It starts with those in `starter.ts`. When a subject is played, the worker adds
  some: one model writes them, another judges every choice, and only those with exactly one right choice are kept.

## Friends

- `modules/people` keeps usernames. Every new account gets one made from its name, which can be changed in Settings. The
  Friends page searches names and usernames for close matches, with Postgres' `pg_trgm`, and `/friend-suggestions` shows
  people with friends in common first, then random ones. The list renews when something changes between students (`keep` holds the
  others in place), so someone whose request was declined is suggested again at once.
  Students who turn suggestions off (`listed`) are found by their exact username only. Other features turn ids into names
  and pictures with `people.withPeople`.
- While BudLearn is in view, the website says so every 30 seconds (`/presence`). Friends see a student as online until 75
  seconds after the last sign. Nothing is kept for students who don't show it.
- `modules/friends` keeps one row per pair of students: a request until `acceptedAt` is set. If both ask, they are friends.
  Declining, removing and blocking are quiet. For someone who is blocked, the other doesn't exist. Whoever was declined can ask
  again after 7 days, and students can turn requests off (`takesRequests`). The website says the same in both cases.
- `modules/notifications` keeps the news behind the bell: what other students did, quizzes, decks, documents and study guides
  that are ready or failed, and new levels, ranks and achievements. A feature adds to it in the transaction that makes the change.
  The website reads what the open page already shows by itself (`on-page.tsx`), so the bell stays quiet about it.
- A challenge nobody answered becomes a notification once the challenger stops waiting. If they closed the browser, that is
  noticed the next time the other student is around.
- `modules/sharing` sends quizzes, decks, results, tutor answers and achievements to a friend or a group. Someone who adds a quiz or deck gets their own copy, filed under the same subject and
  topic. The passages it was written from stay behind, because they come from private documents.
- `modules/groups` keeps study groups of up to 20 students. Members can add their own friends. The longest member looks after
  the group: they can rename it and remove others. New members see only what is written after they joined, and a group is gone
  when the last one leaves.
- `modules/messages` keeps messages between two friends and in groups, apart from those with the tutor. Sharing adds a card to the chat in the
  same transaction. After a friendship ends the chat can only be read, and a block hides it from both. The id of a message comes
  from whoever sends it, so trying again never sends it twice. `/messages` shows every chat, and `MessageContext` opens one over
  any page. Deleting a message empties it for everyone and leaves a note in its place. "Seen" and "Typing…" only show between
  students who both have them on (`showSeen`). Typing goes straight through Postgres' `NOTIFY` and is never stored.
  Muting (`muted`) only keeps a chat out of the sidebar's number. An answer to a message quotes it, unless the reader joined later.
  Pictures are shrunk to WebP without their location data, and only open for those who can see the message.
  Students can change their own words for 15 minutes, and up to 5 messages stay pinned above a chat. Search looks through one chat
  and finds only what the reader may see; opening a result loads the messages around it.
- A group quiz gives every member who takes it their own copy. The first try after it began counts, and scores only show to those
  who finished. `modules/quizzes` doesn't know about this: `modules/sharing` listens for finished quizzes (`onFinished`).
- A study session (`modules/messages/sessions.ts`) is a message with a time. Whoever is coming gets a reminder in their planner 10
  minutes before, in their own time zone. It goes away when they change their mind, leave the group or the session is called off.
- `@Bud` in a group asks the tutor for everyone (`modules/tutor/group.ts`). It counts toward the daily limit of whoever asks. Bud
  reads the last few messages that all members can see, and nothing about any student. The answer is a message of its own,
  marked with `bud`, that fills in once it is ready.
- `modules/goals` adds up the XP a group earns from Monday. Whoever looks after the group sets the goal. Members who added 50 XP
  can collect coins for it, once a week however many groups they are in, and until the end of the next week. Those who hide
  their XP or activity from friends aren't counted.
- `modules/reports` takes reports about students and messages, with a copy of the reported message. Moderators read them at
  `/reports`; everyone else gets a 404. Make someone a moderator with `pnpm moderator <email>`.
- `/people/<username>` is a student's profile, put together by `modules/showcase` from their privacy choices. Looking at it
  changes nothing for its owner, such as using up a streak freeze. It also shows how they did in battles against friends, except
  friends who keep their battles to themselves or don't want to be suggested.
- The weekly ranking (`/weekly-ranking`) adds up XP from Monday, in the time zone of whoever looks. Friends who hide their XP
  or activity from friends are left out.
- A challenge is a place in the battle queue that only one friend can take, so it is gone as soon as the challenger leaves.
  If both challenge each other in the same subject, as with a rematch, the battle starts without anyone accepting.

## The tutor

Replies come from Groq. Its free plan allows 100 requests a day and 8,000 tokens a minute per model, so the tutor sends
only recent messages plus a summary of older ones, and each student has a daily message limit. Models and the limit can be
changed in `.env`; see `.env.example`. Automated tests use a scripted model and never call Groq.

Studying a topic continues the latest chat about it, and starts one only when there is none. "Recent chats" in the sidebar
opens a page with all of them.

## Documents

Uploads go to S3-compatible storage, and a job is queued in Postgres. The worker takes the job, extracts the text, splits
it into passages and stores an embedding of each in pgvector. The tutor then searches those passages and cites them by
page. Study guides are written by the worker too.

A document has one conversation, shown on its own page instead of in recent chats, and deleted with the document.

- Embeddings come from a small multilingual model that runs on this machine, because Groq has none. The first run
  downloads about 120 MB into `.models/`. Changing the model means processing every document again.
- Images (PNG, JPG) are sent to a vision model on Groq, which writes out their text, formulas and tables and describes
  diagrams. Each image uses one of that model's 100 free requests a day. Very small or tall images can be misread.
- Scanned PDFs have no text to read and are reported as such.
- Study guides cover roughly the first 110,000 characters, to stay within Groq's free plan. The page says when a guide is
  partial.
- On a server of your own, run the worker next to the API with `pnpm --filter @budlearn/api start:worker`.

## Quizzes and flashcards

The worker writes them from a document, a topic or anything the student types, and files them under a subject and topic.
Students can also write their own, which are saved ready to use without AI (`source.kind` is `own`).
`modules/study` holds what they share: the queue, the source material and the rules for the AI. Grading lives in
`modules/quizzes` and card reviews in `modules/flashcards`.

- Questions that can't be answered or graded fairly are dropped before the student sees them.
- Multiple choice, true or false and matching names are graded without AI. Other written answers go to Groq together, in one
  request per attempt.
- "Topics to work on" is worked out from recorded answers: under 70% over the latest answers, once there are at least four.
- A deck can be reviewed in full at any time. Behind the scenes a version of SM-2 (`packages/contracts/src/schedule.ts`)
  picks which cards to suggest on Home and puts the least known first. Reviewing a card early doesn't change its schedule
  unless it was forgotten.
- A long document is sampled: 11 passages from across it, or the closest to the student's focus. The page says so.
- Writing uses `AUTHOR_MODEL`, by default the same model as the tutor, so both draw on the same 100 free requests a day.

## Sorting lists

- Documents, quizzes, decks and subjects can be sorted by holding one for 1 second and dragging it, or with Alt and the up
  or down arrow. `components/sortable-list.tsx` does this for all four lists.
- The order is saved per student as `list_position`. Anything added since the last sort has none and comes first.

## Accounts and statistics

- Up to five accounts can stay signed in on one browser, through Better Auth's multi-session plugin. Switching reloads
  every open tab, so one account's data never shows under another's name.
- "Sign out" in Settings ends only the current account's session. "Sign out of all accounts" ends every one.
- The numbers in the Profile window come from `modules/statistics`, which counts the student's saved records on each visit.

## Progress and planner

- Progress is worked out in `modules/progress` from saved quiz answers, flashcard reviews and messages, never by AI. A
  topic's mastery uses the latest answer to each question, with remembered flashcards counting half as much. It stays
  empty until there are about four answers' worth of results.
- The planner is a calendar of schedules, each with its own color. Holding a day for 2 seconds turns on drag mode, where
  dragging picks the days for a new schedule. Students fill those days themselves (up to 31) or let AI do it (up to 14).
- When AI plans, code first sets aside time for flashcards on the days they come due. AI then fills the remaining
  minutes, and `modules/planner/writer.ts` drops anything that doesn't match a real topic, study day or the time left.
- Updating an AI schedule replaces its unfinished steps, and keeps finished ones and any the student added or edited. The
  planner offers an update after a new quiz or a missed step. It never uses AI quota without being asked.
- Notes stick to a day. One with a time is a reminder, which pops up on any page while BudLearn is open, or on the next
  visit if it was closed.
- The tutor is given the same mastery scores and the next steps of the plan.
