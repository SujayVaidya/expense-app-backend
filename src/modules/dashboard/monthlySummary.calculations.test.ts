import { calculateMonthlySummary } from './monthlySummary.calculations';

describe('calculateMonthlySummary', () => {
  it('matches the worked example from the spec (Aug 2026)', () => {
    // Income ₹1,20,000; Expenses ₹72,000; Savings ₹48,000; Savings rate 40%
    const summary = calculateMonthlySummary({
      income: 120_000_00n,
      grossExpenses: 72_000_00n,
      refunds: 0n,
      debtPayments: 0n,
    });
    expect(summary.savings).toBe(48_000_00n);
    expect(summary.savingsRatePercent).toBe(40);
  });

  it('a refund reduces net expenses and increases savings, and is not counted as income', () => {
    const withoutRefund = calculateMonthlySummary({
      income: 100_000n,
      grossExpenses: 40_000n,
      refunds: 0n,
      debtPayments: 0n,
    });
    const withRefund = calculateMonthlySummary({
      income: 100_000n,
      grossExpenses: 40_000n,
      refunds: 5_000n,
      debtPayments: 0n,
    });

    expect(withRefund.netExpenses).toBe(35_000n);
    expect(withRefund.savings).toBe(withoutRefund.savings + 5_000n);
    expect(withRefund.income).toBe(withoutRefund.income); // refund never inflates income
  });

  it('debt payments are reported separately and do not affect savings/expenses', () => {
    const summary = calculateMonthlySummary({
      income: 100_000n,
      grossExpenses: 30_000n,
      refunds: 0n,
      debtPayments: 15_000n,
    });
    expect(summary.debtPayments).toBe(15_000n);
    expect(summary.netExpenses).toBe(30_000n);
    expect(summary.savings).toBe(70_000n);
  });

  it('returns a 0% savings rate instead of dividing by zero when there is no income', () => {
    const summary = calculateMonthlySummary({
      income: 0n,
      grossExpenses: 5_000n,
      refunds: 0n,
      debtPayments: 0n,
    });
    expect(summary.savingsRatePercent).toBe(0);
  });

  it('reports a negative savings rate when expenses exceed income', () => {
    const summary = calculateMonthlySummary({
      income: 50_000n,
      grossExpenses: 80_000n,
      refunds: 0n,
      debtPayments: 0n,
    });
    expect(summary.savings).toBe(-30_000n);
    expect(summary.savingsRatePercent).toBe(-60);
  });
});
