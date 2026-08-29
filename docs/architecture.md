# Architecture

## Overview

A modular monolith — one Express/TypeScript process, organized into
domain modules under `src/modules/`, sharing a single PostgreSQL database
through Prisma. This is a single-user personal finance app; a microservice
split would add operational cost with no corresponding benefit.

```
src/
  config/        env.ts — validated process.env (fails fast on boot if misconfigured)
  middleware/    auth.ts (Supabase JWT verification), errorHandler.ts
  modules/
    accounts/        Account CRUD + ledger-derived balance
    categories/       Category CRUD (system + user-owned, one level of nesting)
    transactions/     Transaction CRUD, transfers, debt payments (the core ledger)
    credit-cards/     CreditCard metadata + utilization/available-credit math
    loans/            Loan metadata + EMI/amortization math
    dashboard/        Read-only aggregation endpoints (net worth, monthly summary, trends)
  shared/
    errors/    AppError hierarchy — the only errors that reach the client
    database/  the shared Prisma client
    logging/   pino logger
    utils/     money, pagination, async wrapper, request-context helpers
    testing/   integration-test helpers (DB availability check, test JWT minting)
  app.ts       Express app wiring (middleware, routes) — importable without listening
  server.ts    process entrypoint (app.listen)
```

Each module follows the same internal layering:

```
<module>.schema.ts       Zod request/response validation, source of truth for input types
<module>.repository.ts   Prisma access only — no business rules
<module>.service.ts      Business/financial logic, orchestrates repositories
<module>.controller.ts   Express Router — thin: parse input, call service, shape response
```

Route handlers never contain business logic or direct Prisma calls; that
would violate the "no database queries in route handlers" / "no business
logic in UI/route layer" rules from the project brief.

## Module dependency direction

```
transactions  -->  accounts.repository, categories.repository, loans.repository
credit-cards  -->  accounts.repository
loans         -->  accounts.repository
dashboard     -->  accounts.repository, credit-cards.service
```

Dependencies only ever point "inward" toward `accounts` — nothing depends
on `transactions` or `dashboard`, so there's no cycle. Where a module needs
another module's *data* but not its *business logic* (e.g. `transactions`
needs to know a loan exists and belongs to the user, not how to compute its
amortization schedule), it depends on that module's `repository`, not its
`service` — see the comment in `accounts.repository.getLoanLiabilityBalances`.

## Why a modular monolith, not microservices

Single developer, single user, one database, no independent scaling needs.
Splitting into services would multiply deployment/ops complexity for zero
benefit at this scale, while still leaving every module able to move to its
own service later since the module boundaries above already isolate
business logic behind repository/service layers.

## Extensibility for later phases

The brief explicitly excludes budgets, forecasting, AI, bank imports, etc.
from Phases 1-3, but asks for an architecture that doesn't require a
rewrite to add them:

- **Budgets/goals**: a new `modules/budgets` module reading the same
  `Transaction`/`Category` tables — no changes needed to existing modules.
- **Bank imports/OCR**: would add a `modules/imports` module that produces
  `Transaction` rows through the existing `transactions.service` validation
  path (so transfer/refund/debt-payment correctness rules keep applying
  automatically), rather than writing to the ledger directly.
- **Forecasting/AI advisor**: read-only consumers of the `dashboard`
  aggregation queries and `loans` amortization projections — no ledger
  changes required.
- **Scheduled jobs / notifications**: would sit alongside `server.ts` as a
  separate worker process reading the same Prisma schema; nothing in the
  domain layer assumes synchronous HTTP-only usage.

## Web/Mobile/API boundary

Web (`expense-app-frontend`) and mobile (`expense-app-rn`) are separate
repositories (with their own `package.json`s) that both call this API over
HTTPS using bearer Supabase access tokens — see `docs/api.md`. They do not
share a monorepo/workspace with the API in this setup, so domain
types/validation are intentionally kept small and are mirrored (not
literally shared as a package) on each client using the same Zod-derived
shapes documented here. Neither client talks to PostgreSQL directly.
