/**
 * Monthly income/expense/savings math — pure, no I/O.
 *
 * Net expenses = gross EXPENSE total minus REFUND total: a refund reverses
 * money previously counted as spent, so it must reduce net expenses rather
 * than being reported as its own income (see docs/financial-rules.md).
 * TRANSFER and DEBT_PAYMENT never appear in income/expense totals.
 */
export interface MonthlyTotals {
  /** Sum of INCOME transactions, minor units. */
  income: bigint;
  /** Sum of EXPENSE transactions, minor units (before refunds). */
  grossExpenses: bigint;
  /** Sum of REFUND transactions, minor units. */
  refunds: bigint;
  /** Sum of DEBT_PAYMENT transactions, minor units — reported separately from expenses. */
  debtPayments: bigint;
}

export interface MonthlySummary extends MonthlyTotals {
  netExpenses: bigint;
  savings: bigint;
  /** Percentage, rounded to 2 decimals. 0 when income is 0 (avoids divide-by-zero). */
  savingsRatePercent: number;
}

export function calculateMonthlySummary(totals: MonthlyTotals): MonthlySummary {
  const netExpenses = totals.grossExpenses - totals.refunds;
  const savings = totals.income - netExpenses;
  const savingsRatePercent =
    totals.income > 0n ? Number((savings * 10000n) / totals.income) / 100 : 0;

  return { ...totals, netExpenses, savings, savingsRatePercent };
}
