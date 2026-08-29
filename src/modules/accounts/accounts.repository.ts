import type { Account, AccountType, Prisma } from '@prisma/client';
import { prisma } from '../../shared/database/prisma';

export function findMany(
  userId: string,
  filters: { type?: AccountType; isActive?: boolean },
): Promise<Account[]> {
  return prisma.account.findMany({
    where: {
      userId,
      ...(filters.type ? { type: filters.type } : {}),
      ...(filters.isActive !== undefined ? { isActive: filters.isActive } : {}),
    },
    orderBy: { createdAt: 'asc' },
  });
}

export function findByIdOwnedByUser(id: string, userId: string): Promise<Account | null> {
  return prisma.account.findFirst({ where: { id, userId } });
}

export function create(
  userId: string,
  data: Omit<Prisma.AccountCreateInput, 'userId'>,
): Promise<Account> {
  return prisma.account.create({ data: { ...data, userId } });
}

export function update(id: string, data: Prisma.AccountUpdateInput): Promise<Account> {
  return prisma.account.update({ where: { id }, data });
}

interface LedgerBalanceRow {
  accountId: string;
  balance: bigint;
}

/**
 * Ledger-derived balance for every account belonging to a user, in one
 * query (avoids N+1 when listing accounts). Mirrors the accounting rule in
 * accountBalance.ts — see the comment there.
 *
 * Note: this SUMs the raw transaction ledger for every account type. For
 * LOAN accounts the caller should ignore this and use the Loan aggregate's
 * derived currentPrincipal instead (loan accounts never receive direct
 * ledger transactions — enforced in transactions.service.ts).
 */
export async function getLedgerBalances(
  userId: string,
  accountId?: string,
  asOfDate?: Date,
): Promise<Map<string, bigint>> {
  const rows = await prisma.$queryRaw<LedgerBalanceRow[]>`
    SELECT
      a.id AS "accountId",
      a."openingBalance"
        + COALESCE(SUM(
            CASE
              WHEN t.type = 'INCOME' THEN t.amount
              WHEN t.type = 'REFUND' THEN t.amount
              WHEN t.type = 'EXPENSE' THEN -t.amount
              WHEN t.type = 'DEBT_PAYMENT' THEN -t.amount
              WHEN t.type = 'TRANSFER' AND tr."fromAccountId" = a.id THEN -t.amount
              WHEN t.type = 'TRANSFER' AND tr."toAccountId" = a.id THEN t.amount
              ELSE 0
            END
          ), 0) AS balance
    FROM "Account" a
    LEFT JOIN "Transaction" t
      ON t."accountId" = a.id
      AND (${asOfDate ?? null}::timestamp IS NULL OR t."transactionDate" <= ${asOfDate ?? null})
    LEFT JOIN "Transfer" tr ON tr.id = t."transferId"
    WHERE a."userId" = ${userId} AND (${accountId ?? null}::text IS NULL OR a.id = ${accountId ?? null})
    GROUP BY a.id, a."openingBalance"
  `;

  return new Map(rows.map((row) => [row.accountId, BigInt(row.balance)]));
}

export async function getLedgerBalance(accountId: string, userId: string): Promise<bigint> {
  const balances = await getLedgerBalances(userId, accountId);
  return balances.get(accountId) ?? 0n;
}

/**
 * LOAN accounts never receive direct ledger transactions (enforced in
 * transactions.service.ts) — their balance is instead the negative of the
 * loan's outstanding principal, derived from the Loan aggregate and its
 * recorded payments. This is a thin data read, not loan business logic
 * (EMI/amortization live in the loans module), so reading it here avoids a
 * module dependency cycle between accounts and loans.
 */
export async function getLoanLiabilityBalances(
  userId: string,
  asOfDate?: Date,
): Promise<Map<string, bigint>> {
  const loans = await prisma.loan.findMany({
    where: { account: { userId, type: 'LOAN' } },
    include: {
      payments: {
        select: { principal: true },
        ...(asOfDate ? { where: { paymentDate: { lte: asOfDate } } } : {}),
      },
    },
  });

  return new Map(
    loans.map((loan) => {
      const principalPaid = loan.payments.reduce((sum, payment) => sum + payment.principal, 0n);
      const outstanding = loan.originalPrincipal - principalPaid;
      return [loan.accountId, -outstanding];
    }),
  );
}
