import { calculateNetWorth } from './netWorth.calculations';

describe('calculateNetWorth', () => {
  it('sums assets minus liabilities across account types', () => {
    const result = calculateNetWorth([
      { type: 'BANK', balance: 500_000n },
      { type: 'CASH', balance: 10_000n },
      { type: 'INVESTMENT', balance: 1_000_000n },
      { type: 'CREDIT_CARD', balance: -42_000n }, // ₹420 owed
      { type: 'LOAN', balance: -300_000n },
    ]);

    expect(result.totalAssets).toBe(1_510_000n);
    expect(result.totalLiabilities).toBe(342_000n);
    expect(result.netWorth).toBe(1_168_000n);
  });

  it('does not let a positive (overpaid) credit card balance become a negative liability', () => {
    const result = calculateNetWorth([{ type: 'CREDIT_CARD', balance: 5_000n }]);
    expect(result.liabilitiesByType.CREDIT_CARD).toBe(0n);
    expect(result.totalLiabilities).toBe(0n);
  });

  it('passes through a negative (overdrawn) asset account balance as-is', () => {
    const result = calculateNetWorth([{ type: 'BANK', balance: -1_000n }]);
    expect(result.totalAssets).toBe(-1_000n);
  });

  it('ignores nothing — an empty account list yields a zero net worth', () => {
    const result = calculateNetWorth([]);
    expect(result.netWorth).toBe(0n);
  });

  it('a net-negative net worth is reported correctly (more debt than assets)', () => {
    const result = calculateNetWorth([
      { type: 'BANK', balance: 10_000n },
      { type: 'LOAN', balance: -500_000n },
    ]);
    expect(result.netWorth).toBe(-490_000n);
  });
});
