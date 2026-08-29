# API

Base path: `/api`. All routes except `GET /health` require authentication.

## Authentication

Every request (except `/health`) must carry:

```
Authorization: Bearer <supabase-access-token>
```

The token is a JWT issued by Supabase Auth on sign-in. The server verifies
it (`middleware/auth.ts`) against the project's public JWKS endpoint and
attaches `req.auth.userId` (the token's `sub` claim). Every service/repository call
uses this value — a `userId` field in a request body is always ignored for
ownership purposes; you cannot act on another user's data by passing their
id in the payload.

A missing/invalid/expired token returns `401 UNAUTHORIZED`.

## Response envelope

Success:

```json
{ "data": { ... } }
```

Error:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [...] } }
```

`details` is present only for validation errors (Zod's flattened error
shape) and some domain errors. Stack traces and raw database errors are
never sent to the client (`middleware/errorHandler.ts`).

## Error codes

| HTTP | code | when |
|---|---|---|
| 401 | `UNAUTHORIZED` | missing/invalid token |
| 403 | `FORBIDDEN` | (reserved; not currently used — every resource is owner-only, so a mismatched owner surfaces as 404, not 403) |
| 404 | `NOT_FOUND` | resource doesn't exist or isn't owned by the caller |
| 409 | `CONFLICT` | e.g. deactivating an already-inactive account |
| 422 | `VALIDATION_ERROR` | request body/query failed Zod validation |
| 400 | `DOMAIN_ERROR` | well-formed request that violates a financial/business rule (e.g. posting a transaction to a LOAN account) |
| 500 | `INTERNAL_ERROR` | unexpected server error |

## Money over the wire

Every monetary field (`amount`, `openingBalance`, `creditLimit`, etc.) is a
**decimal string of integer minor units**, e.g. `"125050"` for ₹1,250.50 —
never a JSON number. See `docs/financial-rules.md`.

## Pagination

List endpoints that can grow unbounded (`GET /transactions`) accept
`page` (default 1) and `pageSize` (default 25, max 100) and respond:

```json
{ "data": { "items": [...], "page": 1, "pageSize": 25, "totalItems": 142, "totalPages": 6 } }
```

## Endpoints

### Accounts

| Method | Path | Notes |
|---|---|---|
| GET | `/accounts` | query: `type`, `isActive` |
| POST | `/accounts` | |
| GET | `/accounts/:id` | |
| PATCH | `/accounts/:id` | name/institution/isActive only — type/currency are immutable after creation |
| DELETE | `/accounts/:id` | **soft delete** — deactivates, never destroys transaction history |

### Categories

| Method | Path | Notes |
|---|---|---|
| GET | `/categories` | query: `type`, `includeInactive`. Returns system (`userId=null`) + the caller's own categories |
| POST | `/categories` | creates a user-owned category, optionally nested one level under a system or own category of the same type |
| PATCH | `/categories/:id` | only the category's owner may edit; system categories are read-only |

### Transactions

| Method | Path | Notes |
|---|---|---|
| GET | `/transactions` | query: `dateFrom`, `dateTo`, `accountId`, `categoryId`, `type`, `merchant`, `search`, `page`, `pageSize` |
| POST | `/transactions` | body shape depends on `type` — see below |
| GET | `/transactions/:id` | |
| PATCH | `/transactions/:id` | which fields are editable depends on the transaction's `type` |
| DELETE | `/transactions/:id` | deleting a `TRANSFER` removes both legs; deleting a `DEBT_PAYMENT` removes its `LoanPayment` too — both atomic |

`POST /transactions` body, by `type`:

- `INCOME` / `EXPENSE` / `REFUND`: `{ type, accountId, amount, transactionDate, merchant?, categoryId?, description?, notes? }`
- `TRANSFER`: `{ type: "TRANSFER", accountId /* source */, toAccountId /* destination */, amount, transactionDate, description?, notes? }`
- `DEBT_PAYMENT`: `{ type: "DEBT_PAYMENT", accountId /* the paying account */, loanId, amount, principal, interest, transactionDate, description?, notes? }` — `principal + interest` must equal `amount`.

### Credit cards

| Method | Path | Notes |
|---|---|---|
| GET | `/credit-cards` | each item includes a `snapshot` (`outstanding`, `availableCredit`, `utilizationPercent`, `isOverLimit`) |
| POST | `/credit-cards` | creates the underlying `Account` (type `CREDIT_CARD`) and `CreditCard` metadata together |
| GET | `/credit-cards/:id` | |
| PATCH | `/credit-cards/:id` | |

### Loans

| Method | Path | Notes |
|---|---|---|
| GET | `/loans` | each item includes a `snapshot` (see `docs/financial-rules.md`) and `nextPaymentDate` |
| POST | `/loans` | creates the underlying `Account` (type `LOAN`) and `Loan` metadata together |
| GET | `/loans/:id` | |
| PATCH | `/loans/:id` | `originalPrincipal`/`tenureMonths`/`startDate` are immutable after creation (they define the loan's identity) |
| GET | `/loans/:id/amortization-schedule` | full schedule from origination (month-by-month opening/EMI/interest/principal/closing) |

### Dashboard (all read-only aggregations, computed server-side)

| Method | Path | Notes |
|---|---|---|
| GET | `/dashboard/summary` | top-level cards: net worth breakdown, this month's income/expenses/savings, credit card outstanding, loan principal |
| GET | `/dashboard/monthly` | query: `year`, `month` (both optional, default to the current month — never hard-coded). Returns `current` + `previous` month for comparison |
| GET | `/dashboard/category-spending` | query: `year`, `month`. Expense total per category for that month |
| GET | `/dashboard/net-worth` | query: `date` (optional, defaults to now) — assets/liabilities/net worth as of that date |
| GET | `/dashboard/net-worth/trend` | query: `months` (default 6, max 36) — net worth at each of the last N month-ends |
| GET | `/dashboard/income-expense-trend` | query: `months` — income/net expenses/savings for each of the last N months (powers the "Income vs Expenses by month" chart) |
| GET | `/dashboard/debt` | query: `months` — total debt (credit card + loan) at each of the last N month-ends |
| GET | `/dashboard/credit-utilization` | current utilization snapshot per credit card |
