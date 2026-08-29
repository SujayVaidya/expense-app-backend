import {
  buildCreditCardSnapshot,
  calculateAvailableCredit,
  calculateUtilizationPercent,
} from './creditCardCalculations';

describe('credit card calculations', () => {
  it('computes utilization for a normal balance', () => {
    // ₹42,000 outstanding on a ₹1,00,000 limit = 42%
    expect(calculateUtilizationPercent(10_000_000n, 4_200_000n)).toBe(42);
  });

  it('returns 0 utilization for a zero balance', () => {
    expect(calculateUtilizationPercent(10_000_000n, 0n)).toBe(0);
  });

  it('returns 100 utilization at full utilization', () => {
    expect(calculateUtilizationPercent(10_000_000n, 10_000_000n)).toBe(100);
  });

  it('caps utilization reporting sensibly over-limit (>100%)', () => {
    expect(calculateUtilizationPercent(10_000_000n, 12_000_000n)).toBe(120);
  });

  it('treats a zero credit limit as 0% utilization instead of dividing by zero', () => {
    expect(calculateUtilizationPercent(0n, 5000n)).toBe(0);
  });

  it('computes available credit, including negative when over limit', () => {
    expect(calculateAvailableCredit(10_000_000n, 4_200_000n)).toBe(5_800_000n);
    expect(calculateAvailableCredit(10_000_000n, 12_000_000n)).toBe(-2_000_000n);
  });

  it('a refund reduces outstanding and thus utilization', () => {
    const afterPurchase = calculateUtilizationPercent(10_000_000n, 5_000_000n);
    const afterRefund = calculateUtilizationPercent(10_000_000n, 4_500_000n);
    expect(afterRefund).toBeLessThan(afterPurchase);
  });

  it('builds a full snapshot and flags over-limit correctly', () => {
    const snapshot = buildCreditCardSnapshot(10_000_000n, 12_000_000n);
    expect(snapshot.isOverLimit).toBe(true);
    expect(snapshot.availableCredit).toBe(-2_000_000n);
    expect(snapshot.utilizationPercent).toBe(120);
  });

  it('a snapshot at exactly the limit is not flagged over-limit', () => {
    const snapshot = buildCreditCardSnapshot(10_000_000n, 10_000_000n);
    expect(snapshot.isOverLimit).toBe(false);
  });
});
