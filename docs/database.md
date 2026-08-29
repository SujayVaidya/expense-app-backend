# Database

PostgreSQL via Prisma. Full schema: `prisma/schema.prisma`. This doc covers
the relationships and indexing rationale that aren't obvious from the
schema file alone.

## Entity relationships

```
Account (1) ──< Transaction        (a transaction always belongs to exactly one account)
Account (1) ──< Transfer (as fromAccount, and separately as toAccount)
Transfer (1) ──< Transaction        (exactly 2 legs per transfer, both type=TRANSFER)
Account (1) ──1 CreditCard          (optional — only for type=CREDIT_CARD accounts)
Account (1) ──1 Loan                (optional — only for type=LOAN accounts)
Loan (1) ──< LoanPayment ──0..1── Transaction  (a DEBT_PAYMENT transaction, if recorded via the ledger)
Category (1) ──< Category           (self-referential, one level of nesting: parent/child)
Category (1) ──< Transaction
```

There is no local `users` table — every user-owned row carries a `userId`
column holding the Supabase Auth user id (a UUID string). Supabase is the
identity source of truth; see `docs/api.md` for the auth flow.

## Why no stored `currentBalance` / `outstanding` / `currentPrincipal`

Per the brief ("prefer calculating derived financial values from the
ledger"), these are computed on read rather than stored and kept in sync:

- `Account.currentBalance` — summed from `Transaction` rows
  (`accounts.repository.getLedgerBalances`), except `LOAN` accounts which
  derive from `Loan` + `LoanPayment` instead (see `docs/financial-rules.md`).
- `CreditCard` outstanding/utilization — derived from the card account's
  ledger balance.
- `Loan.currentPrincipal` — `originalPrincipal - Σ LoanPayment.principal`.

This trades a small amount of read-time computation (mitigated by indexes,
below) for the guarantee that the ledger is always the single source of
truth — no risk of a cached balance drifting from reality after a delete/edit.

## Indexes

| Table | Index | Why |
|---|---|---|
| `Account` | `userId` | every account query is scoped by owner |
| `Account` | `userId, isActive` | account list filtering |
| `Account` | `userId, type` | filter by account type (e.g. list credit cards) |
| `Transaction` | `userId` | ownership scoping |
| `Transaction` | `accountId` | balance derivation joins on this |
| `Transaction` | `userId, transactionDate` | date-range filtering/sorting (the default list order) |
| `Transaction` | `categoryId` | category-spending aggregation |
| `Transaction` | `userId, type` | monthly income/expense aggregation (`groupBy type`) |
| `Transaction` | `transferId` | fetching/deleting both legs of a transfer |
| `Transfer` | `userId`, `fromAccountId`, `toAccountId` | ownership + balance derivation joins |
| `Category` | `userId`, `parentId` | listing + hierarchy traversal |
| `CreditCard` | `accountId` (unique) | 1:1 with Account |
| `Loan` | `accountId` (unique) | 1:1 with Account |
| `LoanPayment` | `loanId` | amortization/currentPrincipal aggregation |
| `LoanPayment` | `transactionId` (unique) | 1:1 with the DEBT_PAYMENT transaction, when recorded via the ledger |

The ledger-balance query (`getLedgerBalances`) is the single most
performance-sensitive query in the app since it runs on every account list
and every dashboard aggregation; run `EXPLAIN ANALYZE` against it if you
change it, once there's a realistic volume of seeded transactions.

## Atomicity

Any operation that touches more than one financial record uses
`prisma.$transaction`:

- Creating/updating/deleting a transfer (`Transfer` row + 2 `Transaction` rows).
- Creating/updating/deleting a debt payment (`Transaction` + `LoanPayment` row).
- Creating a credit card or loan (`Account` + `CreditCard`/`Loan` row).

See `transactions.repository.ts`, `credit-cards.repository.ts`,
`loans.repository.ts`.

## Money columns

Every monetary column is `BIGINT` (Prisma `BigInt`) holding integer minor
units — see `docs/financial-rules.md`. `Loan.interestRate` is the one
non-money numeric column of note: `NUMERIC(6,3)` (percent, e.g. `9.500`),
not minor units, since it's a rate, not currency.
