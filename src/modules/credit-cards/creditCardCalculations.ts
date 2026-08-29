/**
 * Pure credit-card math — no I/O, so it is fully unit tested in isolation.
 * `outstanding` and `creditLimit` are minor-unit BigInts (see docs/financial-rules.md).
 */

export interface CreditCardSnapshot {
  outstanding: bigint;
  creditLimit: bigint;
  /** creditLimit - outstanding. Negative when over-limit. */
  availableCredit: bigint;
  /** Percentage, rounded to 2 decimal places. 0 when creditLimit is 0. */
  utilizationPercent: number;
  isOverLimit: boolean;
}

export function calculateAvailableCredit(creditLimit: bigint, outstanding: bigint): bigint {
  return creditLimit - outstanding;
}

/**
 * outstanding / creditLimit * 100, rounded to 2 decimals. Computed with
 * integer arithmetic (basis points) to avoid floating-point drift, then
 * converted to a Number only at the very end for display purposes.
 */
export function calculateUtilizationPercent(creditLimit: bigint, outstanding: bigint): number {
  if (creditLimit <= 0n) {
    return 0;
  }
  const clampedOutstanding = outstanding < 0n ? 0n : outstanding;
  const basisPoints = (clampedOutstanding * 10000n) / creditLimit; // 1 basis point = 0.01%
  return Number(basisPoints) / 100;
}

export function buildCreditCardSnapshot(
  creditLimit: bigint,
  outstanding: bigint,
): CreditCardSnapshot {
  return {
    outstanding,
    creditLimit,
    availableCredit: calculateAvailableCredit(creditLimit, outstanding),
    utilizationPercent: calculateUtilizationPercent(creditLimit, outstanding),
    isOverLimit: outstanding > creditLimit,
  };
}
