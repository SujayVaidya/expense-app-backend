# Financial Rules & Accounting Assumptions

This document is the source of truth for how money moves through the system.
Read it before touching anything in `src/modules/{accounts,transactions,credit-cards,loans,dashboard}`.

## Money representation

- Every monetary value is an **integer number of minor units** (paise for
  INR — ₹1 = 100 paise), stored as PostgreSQL `BIGINT` / Prisma `BigInt`.
  We never use `Number`/`Float` for money — floating point cannot represent
  currency exactly and silently accumulates rounding errors.
- The API serializes `BigInt` fields as **decimal strings** in JSON (e.g.
  `"125050"`), and expects the same shape back on input
  (`shared/utils/moneySchema.ts`). JSON numbers are rejected for money
  fields because large values would already have lost precision as a JS
  float before ever reaching the server.
- `shared/utils/money.ts` holds the only helpers that convert between minor
  units and a "rupees.paise" display string. Conversion happens at the very
  edge (UI); all calculation stays in integer minor units.
- Percentages (utilization, savings rate) are *not* ledger money — they're
  computed with integer basis-point arithmetic and only turned into a
  JS `Number` at the very end, for display.

## Accounts and derived balances

An account's `currentBalance` is **never stored** — it's derived from the
ledger every time it's read (`accounts.repository.getLedgerBalances`):

```
balance = openingBalance + Σ(signed effect of every transaction posted to this account)
```

The sign of each transaction type's effect (`accounts/accountBalance.ts`):

| Type | Effect on the account it's posted to |
|---|---|
| `INCOME` | `+amount` |
| `EXPENSE` | `-amount` |
| `REFUND` | `+amount` (reverses a prior expense) |
| `DEBT_PAYMENT` | `-amount` (money leaving the paying account) |
| `TRANSFER`, source leg | `-amount` |
| `TRANSFER`, destination leg | `+amount` |

**`LOAN` accounts are the one exception.** They never receive direct ledger
transactions (enforced in `transactions.validators.ts`) — a loan's balance
is instead `-(originalPrincipal - Σ LoanPayment.principal)`, i.e. the
negative of its actual outstanding principal. This keeps the loan's
"true" balance driven by real recorded payments rather than a parallel
ledger that could drift out of sync. See `accounts.repository.getLoanLiabilityBalances`.

Credit card accounts are ordinary ledger accounts: purchases are `EXPENSE`
transactions posted to the card account (which drives the balance negative
= money owed), refunds are `REFUND`, and paying off the card is a
`TRANSFER` from a bank account to the card account — this is the exact
example from the spec (`Transfer ₹20,000 from Bank A to Credit Card B`).
`outstanding = max(0, -balance)`.

## Transfers — never income or expense

A transfer between two owned accounts must **never** appear as `INCOME` on
the destination or `EXPENSE` on the source — that would double count money
that never left the household and corrupt every downstream analytic (net
worth, monthly income/expense, savings rate).

Implementation: a `Transfer` row plus exactly two `Transaction` rows of
type `TRANSFER` (one per account), all three created in a single Prisma
`$transaction` (`transactions.repository.createTransferAtomic`) so a
transfer can never be left half-applied. Editing or deleting a transfer
updates/removes both legs and the `Transfer` row atomically. Dashboard
aggregations only ever sum `INCOME`/`EXPENSE`/`REFUND` for income/expense
figures, so `TRANSFER` rows are structurally excluded — see
`dashboard/monthlySummary.calculations.ts`.

## Refunds

A `REFUND` transaction reverses money previously counted as spent. It is
**not** treated as `INCOME`. Net expenses for a period are:

```
netExpenses = Σ(EXPENSE) - Σ(REFUND)
```

## Debt payments — principal vs. interest

A loan EMI payment is recorded as a single `DEBT_PAYMENT` transaction
against the *paying* account (e.g. a bank account), for the full EMI
amount. Alongside it, a `LoanPayment` row records how that amount splits
into `principal` (reduces the loan's outstanding balance) and `interest`
(a real cost, but does not reduce principal). The client must supply this
split — see `docs/api.md` — because only the lender's actual statement
knows the authoritative split; the amortization schedule
(`loans/loanCalculations.ts`) is used to *estimate* it for the UI, not to
silently override what really happened.

`DEBT_PAYMENT` is deliberately **not** counted in `netExpenses` — the
monthly summary reports it on its own line (`debtPayments`), matching the
spec's worked example (Income / Expenses / Savings / Savings rate / **Debt
payments** / Category spending).

## Net worth

```
netWorth = totalAssets - totalLiabilities
```

- **Assets**: ledger balances of `BANK`, `CASH`, `INVESTMENT` accounts.
- **Liabilities**: `CREDIT_CARD` outstanding + `LOAN` outstanding principal.
- Transfers are balance-neutral by construction, so they can never move net
  worth on their own. See `dashboard/netWorth.calculations.ts`.
- Net worth "as of" a past date is computed by re-running the exact same
  ledger sum with a `transactionDate <= asOfDate` cutoff
  (`accounts.repository.getLedgerBalances`'s `asOfDate` param) — there is no
  separate snapshot table to drift out of sync with the ledger.

## Credit card math

```
availableCredit = creditLimit - outstanding      // can go negative (over-limit)
utilizationPercent = outstanding / creditLimit * 100   // 0 when creditLimit is 0
```

Computed with integer basis-point arithmetic
(`credit-cards/creditCardCalculations.ts`) before converting to a display
`Number`, to avoid floating-point drift on the intermediate ratio.

## Loan / EMI math — ASSUMPTIONS

**These are estimates, not the lender's authoritative statement.** Treat
`estimatedRemainingInterest` and `estimatedPayoffDate` as planning figures.

- Standard reducing-balance (annuity) EMI, compounded monthly, with
  `monthlyRate = annualRatePercent / 12 / 100`. This matches how most
  Indian bank/NBFC personal, auto, and home loans work, but not every
  lender's exact day-count convention, fee structure, or compounding
  schedule.
- The EMI actually charged by the lender (`Loan.emiAmount`, user-entered)
  is authoritative for the amortization schedule — we do not silently
  replace it with our own `calculateEmi()` output, since lenders round
  differently.
- `currentPrincipal` (what's actually owed right now) is **exact**: it's
  `originalPrincipal - Σ LoanPayment.principal` from real recorded
  payments, never from the theoretical schedule. This is why an
  extra/early repayment immediately and correctly shortens
  `remainingTenureMonths` in `deriveLoanSnapshot`.
- `remainingTenureMonths` / `estimatedRemainingInterest` / payoff date are
  **projections**: the amortization schedule is re-run forward from the
  real `currentPrincipal` at the original rate/EMI. See
  `loans/loanCalculations.ts` for the full assumptions list and
  `loanCalculations.test.ts` for the edge cases covered (zero interest,
  short/long tenure, rounding, final-payment correction, early repayment).
- Floating-point is used internally for the annuity formula (it requires
  exponentiation) and rounded to the nearest paisa only at the end — this
  mirrors how real EMI calculators work. It is never used for ledger
  bookkeeping, where `BigInt` remains the only source of truth.

## Ownership & security

Every table that holds user data carries a `userId` — the Supabase Auth
user id from the verified JWT (`middleware/auth.ts`), never a value taken
from the request body/query/params (`shared/utils/requestContext.ts`).
There is no local `users` table; Supabase is the identity source of truth.
