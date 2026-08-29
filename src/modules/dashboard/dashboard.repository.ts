import { prisma } from '../../shared/database/prisma';
import * as accountsRepository from '../accounts/accounts.repository';
import type { AccountBalanceInput } from './netWorth.calculations';
import type { MonthlyTotals } from './monthlySummary.calculations';

/** Account balances (with type) as of a point in time, ready for calculateNetWorth. */
export async function getAccountBalancesAsOf(
  userId: string,
  asOfDate?: Date,
): Promise<AccountBalanceInput[]> {
  const [accounts, ledgerBalances, loanBalances] = await Promise.all([
    prisma.account.findMany({ where: { userId }, select: { id: true, type: true } }),
    accountsRepository.getLedgerBalances(userId, undefined, asOfDate),
    accountsRepository.getLoanLiabilityBalances(userId, asOfDate),
  ]);

  return accounts.map((account) => ({
    type: account.type,
    balance: loanBalances.get(account.id) ?? ledgerBalances.get(account.id) ?? 0n,
  }));
}

export async function getMonthlyTransactionTotals(
  userId: string,
  monthStart: Date,
  monthEnd: Date,
): Promise<MonthlyTotals> {
  const grouped = await prisma.transaction.groupBy({
    by: ['type'],
    where: { userId, transactionDate: { gte: monthStart, lte: monthEnd } },
    _sum: { amount: true },
  });

  const totalByType = new Map(grouped.map((row) => [row.type, row._sum.amount ?? 0n]));

  return {
    income: totalByType.get('INCOME') ?? 0n,
    grossExpenses: totalByType.get('EXPENSE') ?? 0n,
    refunds: totalByType.get('REFUND') ?? 0n,
    debtPayments: totalByType.get('DEBT_PAYMENT') ?? 0n,
  };
}

export interface CategorySpendingRow {
  categoryId: string | null;
  categoryName: string;
  amount: bigint;
}

export async function getCategorySpending(
  userId: string,
  monthStart: Date,
  monthEnd: Date,
): Promise<CategorySpendingRow[]> {
  const grouped = await prisma.transaction.groupBy({
    by: ['categoryId'],
    where: { userId, type: 'EXPENSE', transactionDate: { gte: monthStart, lte: monthEnd } },
    _sum: { amount: true },
  });

  const categoryIds = grouped
    .map((row) => row.categoryId)
    .filter((id): id is string => id !== null);
  const categories = await prisma.category.findMany({
    where: { id: { in: categoryIds } },
    select: { id: true, name: true },
  });
  const nameById = new Map(categories.map((category) => [category.id, category.name]));

  return grouped
    .map((row) => ({
      categoryId: row.categoryId,
      categoryName: row.categoryId ? (nameById.get(row.categoryId) ?? 'Unknown') : 'Uncategorized',
      amount: row._sum.amount ?? 0n,
    }))
    .sort((a, b) => (b.amount > a.amount ? 1 : -1));
}
