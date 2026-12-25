# MindLoop backend

The Next.js API runs alongside the Vite app. Supabase Auth owns identity. PostgreSQL owns the question bank, scored results, streaks, MindCoins, and competitions. The Vite prototype still uses its local adapter.

## Database design

| Data                                  | Purpose                                                                                                                                                                                        |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| auth.users → profiles                 | Google identity, unique lowercase username, one of eight Loop avatars, and discoverability. The app profile contains no email address.                                                         |
| games → private.questions             | Game metadata and a question bank with difficulty, display payload, answer key, and content fingerprint. Published questions are stable. Retire a bad row before importing a corrected prompt. |
| private.rounds → private.questions    | A server-issued round with a player, opening time, deadline, and verified result. A player can submit once. A retry returns the original result.                                               |
| private.competitions → private.rounds | Brain Duels and asynchronous MindCoin challenges share the same scoring model. Each player has one round for the shared question.                                                              |
| player_totals + ledger_entries        | Fast XP and MindCoin balances with separate deltas in an append-only record. Unique receipts and row locks make rewards, stakes, refunds, and payouts atomic.                                  |
| player_days                           | UTC practice counts. Three verified wins earn a streak day. The seven-day streak and level-up rewards are issued once per milestone.                                                           |
| notifications                         | Invitations, matchmaking updates, and results with read timestamps. Players can only read their own notifications.                                                                             |

Guests fetch the catalog and unscored practice packs. Those packs include answers so play can continue without a request for every tap. The scored pool is private and disjoint from guest content. The API returns display data for open scored rounds. PostgreSQL checks the submitted option and uses the server clock to calculate elapsed time and score. The first scored formats are multiple-choice games. Memory, grid, and reaction games support unscored practice while their verification rules are developed.

Brain Duel pairs players by game and difficulty. Both rounds open after the same three-second countdown. The competition snapshot shows each player's score and submission status. A win pays 20 MindCoins.

For an asynchronous challenge, the sender stakes MindCoins and sets a score. A correct result sends the target player an invitation with the score and stake. Accepting reserves a matching stake. Both play the same question. The higher score earns the pot and both players receive the result. Equal scores, declines, and timeouts refund held coins. Invitations expire after 24 hours. An accepted round has five minutes.

### Subsequent migrations

- **Daily workout** uses immutable daily sets keyed by UTC date, ordered question slots, and a single completion receipt per user and day. Publish the set before the day starts so the lineup stays fixed as the bank changes. Completion reuses the round and ledger writes and counts toward the same player-day record.
- **Ranks** use verified rounds and results, with queries or rollups by date, game, and category. Visibility comes from public profile preferences and follow relationships. Cache rankings independently from the session snapshot.
- **Feed and achievements** use earned achievements keyed by user and achievement type, posts that reference those unlocks, and separate follow, comment, like, and save records.
- **Shop and inventory** use a catalog, inventory counts, and activation records. Purchases debit the ledger and grant the item in one transaction. Shields add a separate streak-day credit so protected days have their own calendar state.
- **Settings and wellbeing** store per-user preferences separately from public profiles. Keep device monitoring local unless the user opts into syncing aggregates. Plan account deletion and history retention before onboarding real accounts.

## Local development

Run these from the repository root with Node.js 22.18+.

### Database tests without cloud credentials

    npm ci --prefix backend
    npm test --prefix backend
    npm run build --prefix backend

The tests apply the migrations and import a bank into PostgreSQL via PGlite. They stub Supabase Auth's role and claim helpers. Google OAuth requires a configured Supabase project and Google credentials.

### Local Supabase, Prisma migrations, and API

Database schema and migrations are managed with **Prisma** in `backend/prisma/` as the single source of truth. `backend/prisma/schema.prisma` describes the `public` and `private` tables, while `backend/prisma/migrations/*/migration.sql` holds the full PostgreSQL SQL (including RLS policies, grants, CHECK constraints, partial indexes, `auth.users` foreign keys, and PL/pgSQL RPC functions).

1. Start Supabase with the Supabase CLI and Docker using the command below (or link a hosted Supabase project).
2. Copy the example environment file to the local environment file as shown below. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `DIRECT_URL` (the direct or session-pooler Postgres URI on port 5432, not the transaction pooler on port 6543). Keep the service-role key out of Next.js and browser code.
3. Apply pending migrations with Prisma, then import a development question bank.
4. Start Next.js. The default API port is 3001. The `/api/health` endpoint checks the process and `/api/practice?game=math&difficulty=1` checks imported data.

```sh
supabase start
cp backend/.env.example backend/.env.local
DIRECT_URL="$DATABASE_URL" npm run db:deploy --prefix backend
npm run --silent --prefix backend bank -- --demo | psql "$DATABASE_URL" -v ON_ERROR_STOP=1
npm run dev --prefix backend
```

#### Automated CI/CD migrations to Supabase

Pushing migration changes to `main` (or manually triggering the workflow) runs [supabase-migrations.yml](../.github/workflows/supabase-migrations.yml):

1. Validates `backend/prisma/schema.prisma` (`npm run db:validate --prefix backend`).
2. Applies every migration in `backend/prisma/migrations/` against PGlite and runs all PostgreSQL integration tests (`npm test --prefix backend`).
3. Applies pending migrations to Supabase with `npm run db:deploy --prefix backend` (`prisma migrate deploy`) and verifies status with `npm run db:status --prefix backend`.

To enable automatic deployment:

- Add a GitHub Actions secret named `SUPABASE_DIRECT_URL` (under **Settings → Secrets and variables → Actions**, or in the `production` environment) with your Supabase **Direct connection** (or IPv4 **Session pooler**) PostgreSQL URI on port `5432`.
- Create new migrations under `backend/prisma/migrations/<YYYYMMDDHHMMSS>_<name>/migration.sql`, update `backend/prisma/schema.prisma` to match table structure, and verify locally with `npm run db:validate --prefix backend && npm test --prefix backend`.
- Because `supabase/migrations/` is no longer used, do not duplicate migrations there.

Enable Google in Supabase Auth, allow the API's `/api/auth/callback` in Supabase, and register the Supabase callback in Google Cloud. Disable email and phone sign-ups for the Google-only flow. Configure `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and the fixed callback origin in the API host. For local Google sign-in, enable Google in `supabase/config.toml`, populate its two environment variables, and use `http://localhost:3001` in the browser. Schedule the following SQL every minute from Supabase Cron as the database owner. Participants can also reconcile an expired competition using the refresh action.

    select private.expire_competitions();

### Importing questions

Pass an author-supplied JSON Lines file to the importer and apply its SQL with psql. Each record contains the existing game payload fields plus the pool and difficulty. The importer validates options and escapes values. The database blocks a fingerprint from belonging to both pools.

    npm run --silent --prefix backend bank -- /private/mindloop-questions.jsonl | psql "$DATABASE_URL" -v ON_ERROR_STOP=1

    {"game":"math","difficulty":1,"pool":"scored","prompt":"Solve the equation","display":"14 + 9","options":["21","22","23","24"],"answer":"23","hint":"Add ten, then subtract one."}

The demo bank uses the procedural engines at import time. Production content can come from reviewed question files or a batch generator. Both flows populate the same database tables. Keep authored answer files and generated SQL in restricted storage. The development word and trivia packs are small. The production bank needs enough fresh questions because a scored question is used once per player.

## API

| Request                                              | Result                                                                                                 |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| GET /api/auth/google                                 | Starts the Supabase Google PKCE flow.                                                                  |
| POST /api/auth/logout                                | Clears the current backend session.                                                                    |
| GET /api/me                                          | Profile, XP, MindCoins, level, streak, and unread count. New accounts have a null profile until setup. |
| POST /api/profile                                    | Accepts username, avatar, displayName, bio, and discoverable.                                          |
| GET /api/games, GET /api/practice                    | Shared cacheable catalog and practice packs. The practice route takes game and difficulty.             |
| POST /api/rounds/start                               | Accepts game, difficulty, and requestId.                                                               |
| POST /api/rounds/submit                              | Accepts roundId and answer.                                                                            |
| GET /api/players                                     | Finds a discoverable player by exact username.                                                         |
| POST /api/competitions/duel                          | Accepts game, difficulty, and requestId.                                                               |
| POST /api/competitions/stake                         | Accepts username, game, difficulty, stake, and requestId.                                              |
| GET /api/competitions                                | Lists participant rooms. Add id to read one room.                                                      |
| POST /api/competitions/respond                       | Accepts id and an action of accept, cancel, or refresh.                                                |
| GET /api/notifications, POST /api/notifications/read | Lists notifications and marks an id as read.                                                           |
| GET /api/wallet                                      | Returns the ledger for the signed-in player.                                                           |

Use a UUID as requestId and reuse it for retries of the same action. The API returns a data field on success or an error field with an HTTP error status. The current live competition transport is polling. A later Realtime channel can notify participants when the room changes, with the API snapshot remaining authoritative.

## Fast navigation and play

Keep the application shell and five tabs mounted once. Restore the last session snapshot when valid and revalidate it in the background. Prefetch the next practice pack while the player is in a round. Keep session, balances, and room data private. Submit scored rounds in the background, show a pending state, and display verified rewards after the response. Keep tab navigation on replace or independent root histories so switching tabs does not build a long Back stack. The frontend adapter should route Google users to profile setup or Home according to the saved profile.

### Same-origin proxy & React Query

The Vite frontend never embeds the backend origin in client code. All requests go to `/api/*` via `src/services/api.ts`, and TanStack Query hooks in `src/services/queries.ts` handle caching, background revalidation, practice-pack prefetching, and optimistic updates with rollback (keeping XP, MindCoins, and rewards server-authoritative):

- **Local dev / preview:** `vite.config.ts` proxies `/api` to `MINDLOOP_API_TARGET` (default `http://127.0.0.1:3001`, intentionally without a `VITE_` prefix). Set `MINDLOOP_API_ORIGIN=http://localhost:5173` in `backend/.env.local` so CSRF origin checks and Google OAuth callbacks use the frontend origin.
- **Production:** copy `vercel.json.example` to `vercel.json` and replace the placeholder with your deployed Next.js backend origin so Vercel proxies `/api/:path*` server-side.
