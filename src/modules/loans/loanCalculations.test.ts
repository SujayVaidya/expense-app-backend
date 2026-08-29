import {
  buildAmortizationSchedule,
  calculateEmi,
  deriveLoanSnapshot,
  type LoanTerms,
} from './loanCalculations';

describe('calculateEmi', () => {
  it('computes equal installments for zero interest', () => {
    const terms: LoanTerms = {
      principal: 1_200_00n,
      annualInterestRatePercent: 0,
      tenureMonths: 12,
    };
    expect(calculateEmi(terms)).toBe(10000n); // ₹1,200.00 / 12 = ₹100.00 exactly
  });

  it('computes a standard reducing-balance EMI', () => {
    // ₹5,00,000 at 10% p.a. for 24 months ≈ ₹23,072.63/month (known-good reference value)
    const terms: LoanTerms = {
      principal: 500_000_00n,
      annualInterestRatePercent: 10,
      tenureMonths: 24,
    };
    const emi = calculateEmi(terms);
    expect(emi).toBeGreaterThan(2_300_000n);
    expect(emi).toBeLessThan(2_310_000n);
  });

  it('handles a short (1 month) tenure — EMI repays the whole principal plus one month interest', () => {
    const terms: LoanTerms = {
      principal: 100_000n,
      annualInterestRatePercent: 12,
      tenureMonths: 1,
    };
    const emi = calculateEmi(terms);
    expect(emi).toBeGreaterThan(100_000n);
  });

  it('handles a long tenure (30 years) without overflow or NaN', () => {
    const terms: LoanTerms = {
      principal: 5_000_000_00n,
      annualInterestRatePercent: 8.5,
      tenureMonths: 360,
    };
    const emi = calculateEmi(terms);
    expect(emi).toBeGreaterThan(0n);
    expect(Number.isFinite(Number(emi))).toBe(true);
  });

  it('rejects a non-positive tenure', () => {
    expect(() =>
      calculateEmi({ principal: 1000n, annualInterestRatePercent: 5, tenureMonths: 0 }),
    ).toThrow();
  });
});

describe('buildAmortizationSchedule', () => {
  it('fully amortizes to exactly zero closing principal on the final row', () => {
    const terms: LoanTerms = {
      principal: 100_000n,
      annualInterestRatePercent: 12,
      tenureMonths: 6,
    };
    const emi = calculateEmi(terms);
    const schedule = buildAmortizationSchedule(terms, emi);

    expect(schedule).toHaveLength(6);
    expect(schedule[5]!.closingPrincipal).toBe(0n);
  });

  it('each row: openingPrincipal - principal === closingPrincipal, and interest + principal === emi (except final rounding row)', () => {
    const terms: LoanTerms = {
      principal: 250_000n,
      annualInterestRatePercent: 9,
      tenureMonths: 12,
    };
    const emi = calculateEmi(terms);
    const schedule = buildAmortizationSchedule(terms, emi);

    for (const row of schedule) {
      expect(row.openingPrincipal - row.principal).toBe(row.closingPrincipal);
      expect(row.interest + row.principal).toBe(row.emi);
    }
  });

  it('chains rows so each closingPrincipal becomes the next openingPrincipal', () => {
    const terms: LoanTerms = {
      principal: 250_000n,
      annualInterestRatePercent: 9,
      tenureMonths: 12,
    };
    const emi = calculateEmi(terms);
    const schedule = buildAmortizationSchedule(terms, emi);

    for (let i = 1; i < schedule.length; i += 1) {
      expect(schedule[i]!.openingPrincipal).toBe(schedule[i - 1]!.closingPrincipal);
    }
  });

  it('zero-interest schedule has zero interest every month', () => {
    const terms: LoanTerms = {
      principal: 120_000n,
      annualInterestRatePercent: 0,
      tenureMonths: 12,
    };
    const emi = calculateEmi(terms);
    const schedule = buildAmortizationSchedule(terms, emi);
    expect(schedule.every((row) => row.interest === 0n)).toBe(true);
  });

  it('absorbs rounding drift into the final payment rather than leaving a residual balance', () => {
    // A principal/tenure combination chosen to not divide evenly.
    const terms: LoanTerms = {
      principal: 100_001n,
      annualInterestRatePercent: 7.25,
      tenureMonths: 11,
    };
    const emi = calculateEmi(terms);
    const schedule = buildAmortizationSchedule(terms, emi);
    expect(schedule.at(-1)!.closingPrincipal).toBe(0n);
  });
});

describe('deriveLoanSnapshot', () => {
  const terms: LoanTerms = {
    principal: 500_000_00n,
    annualInterestRatePercent: 10,
    tenureMonths: 24,
  };
  const emi = calculateEmi(terms);

  it('early/extra repayment shortens the projected remaining tenure', () => {
    const onScheduleSnapshot = deriveLoanSnapshot(
      terms,
      emi,
      terms.principal,
      new Date('2026-01-05'),
      5,
    );
    const aheadOfScheduleSnapshot = deriveLoanSnapshot(
      terms,
      emi,
      terms.principal / 2n, // paid off much more than scheduled
      new Date('2026-01-05'),
      5,
    );

    expect(aheadOfScheduleSnapshot.remainingTenureMonths).toBeLessThan(
      onScheduleSnapshot.remainingTenureMonths,
    );
  });

  it('a fully paid-off loan (currentPrincipal 0) has no remaining tenure or interest', () => {
    const snapshot = deriveLoanSnapshot(terms, emi, 0n, new Date('2026-01-05'), 5);
    expect(snapshot.remainingTenureMonths).toBe(0);
    expect(snapshot.estimatedRemainingInterest).toBe(0n);
    expect(snapshot.remainingSchedule).toHaveLength(0);
  });

  it('estimated payoff date is on or after the next payment date', () => {
    const nextPaymentDate = new Date('2026-03-05');
    const snapshot = deriveLoanSnapshot(terms, emi, terms.principal, nextPaymentDate, 5);
    expect(snapshot.estimatedPayoffDate.getTime()).toBeGreaterThanOrEqual(
      nextPaymentDate.getTime(),
    );
  });
});
