import * as dashboardRepository from './dashboard.repository';
import * as creditCardsService from '../credit-cards/creditCards.service';
import { calculateNetWorth, type NetWorthBreakdown } from './netWorth.calculations';
import { calculateMonthlySummary, type MonthlySummary } from './monthlySummary.calculations';
import { resolveMonthBoundaries, shiftMonth, endOfMonth } from '../../shared/utils/dateRange';

export async function getNetWorth(userId: string, asOfDate?: Date): Promise<NetWorthBreakdown> {
  const balances = await dashboardRepository.getAccountBalancesAsOf(userId, asOfDate);
  return calculateNetWorth(balances);
}

export interface MonthlySummaryComparison {
  current: MonthlySummary & { year: number; month: number };
  previous: MonthlySummary & { year: number; month: number };
}

export async function getMonthlySummary(
  userId: string,
  year: number | undefined,
  month: number | undefined,
): Promise<MonthlySummaryComparison> {
  const now = new Date();
  const resolvedYear = year ?? now.getUTCFullYear();
  const resolvedMonth = month ?? now.getUTCMonth() + 1;
  const previous = shiftMonth(resolvedYear, resolvedMonth, -1);

  const { monthStart, monthEnd } = resolveMonthBoundaries(resolvedYear, resolvedMonth);
  const previousBoundaries = resolveMonthBoundaries(previous.year, previous.month);

  const [currentTotals, previousTotals] = await Promise.all([
    dashboardRepository.getMonthlyTransactionTotals(userId, monthStart, monthEnd),
    dashboardRepository.getMonthlyTransactionTotals(
      userId,
      previousBoundaries.monthStart,
      previousBoundaries.monthEnd,
    ),
  ]);

  return {
    current: {
      ...calculateMonthlySummary(currentTotals),
      year: resolvedYear,
      month: resolvedMonth,
    },
    previous: {
      ...calculateMonthlySummary(previousTotals),
      year: previous.year,
      month: previous.month,
    },
  };
}

export async function getCategorySpending(
  userId: string,
  year: number | undefined,
  month: number | undefined,
) {
  const { monthStart, monthEnd } = resolveMonthBoundaries(year, month);
  return dashboardRepository.getCategorySpending(userId, monthStart, monthEnd);
}

export interface TrendPoint {
  year: number;
  month: number;
  netWorth: string;
  totalAssets: string;
  totalLiabilities: string;
}

/** Net worth at each of the last `months` month-ends, oldest first. */
export async function getNetWorthTrend(userId: string, months: number): Promise<TrendPoint[]> {
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth() + 1;

  const offsets = Array.from({ length: months }, (_, i) => months - 1 - i);
  const monthsAsc = offsets.map((offset) => shiftMonth(currentYear, currentMonth, -offset));
  const breakdowns = await Promise.all(
    monthsAsc.map(({ year, month }) => getNetWorth(userId, endOfMonth(year, month))),
  );

  return monthsAsc.map(({ year, month }, index) => {
    const breakdown = breakdowns[index]!;
    return {
      year,
      month,
      netWorth: breakdown.netWorth.toString(),
      totalAssets: breakdown.totalAssets.toString(),
      totalLiabilities: breakdown.totalLiabilities.toString(),
    };
  });
}

export interface DebtTrendPoint {
  year: number;
  month: number;
  totalDebt: string;
  creditCardOutstanding: string;
  loanPrincipal: string;
}

export async function getDebtTrend(userId: string, months: number): Promise<DebtTrendPoint[]> {
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth() + 1;

  const offsets = Array.from({ length: months }, (_, i) => months - 1 - i);
  const monthsAsc = offsets.map((offset) => shiftMonth(currentYear, currentMonth, -offset));
  const breakdowns = await Promise.all(
    monthsAsc.map(({ year, month }) => getNetWorth(userId, endOfMonth(year, month))),
  );

  return monthsAsc.map(({ year, month }, index) => {
    const breakdown = breakdowns[index]!;
    return {
      year,
      month,
      totalDebt: breakdown.totalLiabilities.toString(),
      creditCardOutstanding: (breakdown.liabilitiesByType.CREDIT_CARD ?? 0n).toString(),
      loanPrincipal: (breakdown.liabilitiesByType.LOAN ?? 0n).toString(),
    };
  });
}

export interface IncomeExpenseTrendPoint {
  year: number;
  month: number;
  income: string;
  netExpenses: string;
  savings: string;
}

/** Income vs. expenses at each of the last `months` months, oldest first — powers the "Income vs Expenses by month" chart. */
export async function getIncomeExpenseTrend(
  userId: string,
  months: number,
): Promise<IncomeExpenseTrendPoint[]> {
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth() + 1;

  const offsets = Array.from({ length: months }, (_, i) => months - 1 - i);
  const monthsAsc = offsets.map((offset) => shiftMonth(currentYear, currentMonth, -offset));
  const summaries = await Promise.all(
    monthsAsc.map(({ year, month }) => {
      const { monthStart, monthEnd } = resolveMonthBoundaries(year, month);
      return dashboardRepository
        .getMonthlyTransactionTotals(userId, monthStart, monthEnd)
        .then(calculateMonthlySummary);
    }),
  );

  return monthsAsc.map(({ year, month }, index) => {
    const summary = summaries[index]!;
    return {
      year,
      month,
      income: summary.income.toString(),
      netExpenses: summary.netExpenses.toString(),
      savings: summary.savings.toString(),
    };
  });
}

export async function getCreditUtilization(userId: string) {
  const cards = await creditCardsService.listCreditCards(userId);
  return cards.map((card) => ({
    creditCardId: card.id,
    accountId: card.accountId,
    name: card.account.name,
    ...card.snapshot,
  }));
}

export interface DashboardSummary {
  netWorth: NetWorthBreakdown;
  monthlyIncome: string;
  monthlyExpenses: string;
  monthlySavings: string;
  creditCardOutstanding: string;
  loanPrincipal: string;
}

/** Top-level dashboard cards (Section 21): a single aggregation call, not N+1 client requests. */
export async function getSummary(userId: string): Promise<DashboardSummary> {
  const now = new Date();
  const [netWorth, { current }] = await Promise.all([
    getNetWorth(userId),
    getMonthlySummary(userId, now.getUTCFullYear(), now.getUTCMonth() + 1),
  ]);

  return {
    netWorth,
    monthlyIncome: current.income.toString(),
    monthlyExpenses: current.netExpenses.toString(),
    monthlySavings: current.savings.toString(),
    creditCardOutstanding: (netWorth.liabilitiesByType.CREDIT_CARD ?? 0n).toString(),
    loanPrincipal: (netWorth.liabilitiesByType.LOAN ?? 0n).toString(),
  };
}
