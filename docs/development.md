# Local Development

## Prerequisites

- Node.js 20+
- A PostgreSQL database (local install, Docker, or a hosted instance like
  Supabase's own Postgres/Neon/Railway)
- A Supabase project with Auth enabled (for real login; see below for a
  workaround during API-only development)

## Setup

```bash
cp .env.example .env
# edit .env: DATABASE_URL, SUPABASE_URL

npm install
npm run prisma:migrate     # creates the database schema
npm run seed                # optional: loads development/demo data (see prisma/seed/index.ts)
npm run dev                  # starts the API on PORT (default 4000) with auto-reload
```

`GET http://localhost:4000/health` should return `{"data":{"status":"ok"}}`.

## Getting Supabase credentials

In the Supabase dashboard: **Project Settings → API**.

- `SUPABASE_URL` — the "Project URL" (**Project Settings → API**).

That's it — the API verifies tokens against the project's public JWKS
endpoint (`${SUPABASE_URL}/auth/v1/.well-known/jwks.json`), which is how
Supabase projects sign tokens by default (asymmetric ES256 keys) as of
this writing. No shared secret needed for that path.

If your project is old enough to still use **legacy HS256 signing**
("JWT Settings → Legacy JWT Secret" is present and non-empty in the
dashboard), set `SUPABASE_JWT_SECRET` to that value — `middleware/auth.ts`
falls back to it in `NODE_ENV=test` only; for a legacy HS256 project in
dev/production you'd need to swap the `key` selection in `requireAuth` to
always use `hmacSecret`. Check which mode your project is in by curling its
JWKS endpoint: an empty `{"keys":[]}` means legacy/HS256-only.

The web/mobile clients additionally need `SUPABASE_ANON_KEY` — see each
app's own `.env.example`.

## Running without a real Supabase project yet

`src/shared/testing/testAuth.ts` mints a Supabase-shaped JWT signed with
your local `SUPABASE_JWT_SECRET`, for scripting/manual API testing before
you've wired up real Supabase login:

```bash
npx tsx -e "
import { mintTestAccessToken } from './src/shared/testing/testAuth';
mintTestAccessToken('00000000-0000-0000-0000-000000000001').then(console.log);
"
```

Use the printed token as `Authorization: Bearer <token>` in curl/Postman.
This only works because your local `.env` and the token are signed with the
same secret — it is not a bypass of real auth in any deployed environment.

## Scripts

| Command | What |
|---|---|
| `npm run dev` | dev server with auto-reload |
| `npm run build` / `npm start` | production build + run |
| `npm run lint` / `npm run lint:fix` | ESLint |
| `npm run format` / `npm run format:check` | Prettier |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Jest — pure calculation unit tests always run; integration tests (`*.integration.test.ts`) auto-skip with a console warning if `DATABASE_URL` isn't reachable |
| `npm run test:coverage` | Jest with coverage |
| `npm run prisma:migrate` | create/apply a migration in development |
| `npm run prisma:migrate:deploy` | apply existing migrations (CI/production) |
| `npm run prisma:studio` | Prisma's DB GUI |
| `npm run seed` | load development/demo data — refuses to run when `NODE_ENV=production` |

## Running the integration test suite for real

```bash
createdb expense_app_test   # or your Postgres provider's equivalent
DATABASE_URL="postgresql://user:password@localhost:5432/expense_app_test" npm run prisma:migrate:deploy
DATABASE_URL="postgresql://user:password@localhost:5432/expense_app_test" npm test
```

Without a reachable database, these tests no-op with a console warning
rather than failing the whole suite — see `src/shared/testing/dbAvailability.ts`.

## Before committing

```bash
npm run typecheck && npm run lint && npm run format:check && npm test
```
