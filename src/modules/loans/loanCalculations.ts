/**
 * Loan / amortization math — pure functions, no I/O, fully unit tested.
 *
 * ASSUMPTIONS (see docs/financial-rules.md for the full writeup):
 *   - Standard reducing-balance (annuity) EMI, compounded monthly, with a
 *     fixed monthly rate = annualRatePercent / 12 / 100. This matches how
 *     most Indian bank/NBFC personal, auto and home loans are structured,
 *     but is NOT guaranteed to match every lender's exact day-count
 *     convention, fee structure, or compounding schedule. Treat all
 *     "remaining interest" / "payoff date" figures as estimates, not the
 *     lender's authoritative statement.
 *   - EMI and per-month interest/principal splits are computed in floating
 *     point (the annuity formula requires exponentiation) and only rounded
 *     to the nearest paisa at the very end. This mirrors how real EMI
 *     calculators work; it is not used for ledger bookkeeping, where BigInt
 *     integer minor units remain the only source of truth.
 *   - The final scheduled month is corrected so the closing principal is
 *     exactly zero (absorbs cumulative rounding into the last payment).
 */

export interface LoanTerms {
  /** Minor units. */
  principal: bigint;
  /** Annual nominal interest rate, percent — e.g. 9.5 for 9.5%. */
  annualInterestRatePercent: number;
  tenureMonths: number;
}

export interface AmortizationRow {
  month: number;
  /** Minor units. */
  openingPrincipal: bigint;
  /** Minor units. */
  emi: bigint;
  /** Minor units. */
  interest: bigint;
  /** Minor units. */
  principal: bigint;
  /** Minor units. */
  closingPrincipal: bigint;
}

function roundToNearestPaisa(amount: number): bigint {
  return BigInt(Math.round(amount));
}

function monthlyRate(annualInterestRatePercent: number): number {
  return annualInterestRatePercent / 12 / 100;
}

/** Standard annuity EMI formula. Falls back to equal principal installments when the rate is 0. */
export function calculateEmi({
  principal,
  annualInterestRatePercent,
  tenureMonths,
}: LoanTerms): bigint {
  if (tenureMonths <= 0) {
    throw new Error('tenureMonths must be positive');
  }
  const principalNumber = Number(principal);
  const r = monthlyRate(annualInterestRatePercent);

  if (r === 0) {
    return roundToNearestPaisa(principalNumber / tenureMonths);
  }

  const growth = Math.pow(1 + r, tenureMonths);
  const emi = (principalNumber * r * growth) / (growth - 1);
  return roundToNearestPaisa(emi);
}

/**
 * Projects a full amortization schedule for a loan given its ORIGINAL
 * terms and the EMI actually being charged (which may differ slightly from
 * calculateEmi's output if the lender rounds differently — the schedule
 * always uses the real emiAmount so it reconciles with actual payments).
 */
export function buildAmortizationSchedule(terms: LoanTerms, emiAmount: bigint): AmortizationRow[] {
  const r = monthlyRate(terms.annualInterestRatePercent);
  const schedule: AmortizationRow[] = [];

  let openingPrincipal = terms.principal;
  for (let month = 1; month <= terms.tenureMonths && openingPrincipal > 0n; month += 1) {
    const isFinalMonth = month === terms.tenureMonths;
    const interest = roundToNearestPaisa(Number(openingPrincipal) * r);

    let emi = emiAmount;
    let principalPortion = emi - interest;
    let closingPrincipal = openingPrincipal - principalPortion;

    // The last scheduled payment (or a payment that would overshoot zero) is
    // clipped so the loan closes at exactly zero — absorbs rounding drift.
    if (isFinalMonth || closingPrincipal < 0n) {
      principalPortion = openingPrincipal;
      emi = principalPortion + interest;
      closingPrincipal = 0n;
    }

    schedule.push({
      month,
      openingPrincipal,
      emi,
      interest,
      principal: principalPortion,
      closingPrincipal,
    });
    openingPrincipal = closingPrincipal;
  }

  return schedule;
}

export interface LoanSnapshot {
  /** Minor units — from originalPrincipal minus actual recorded LoanPayment.principal (exact, not estimated). */
  currentPrincipal: bigint;
  /** Estimate: months to pay off currentPrincipal at the existing EMI/rate. */
  remainingTenureMonths: number;
  /** Estimate: sum of interest over the projected remaining schedule. Minor units. */
  estimatedRemainingInterest: bigint;
  /** Estimate: date the loan is projected to be fully paid off. */
  estimatedPayoffDate: Date;
  remainingSchedule: AmortizationRow[];
}

/** The next occurrence of `dayOfMonth` strictly after `afterDate` (UTC-based). */
export function nextOccurrenceOfDay(afterDate: Date, dayOfMonth: number): Date {
  const candidateThisMonth = addMonthsClampedToDay(afterDate, 0, dayOfMonth);
  return candidateThisMonth.getTime() > afterDate.getTime()
    ? candidateThisMonth
    : addMonthsClampedToDay(afterDate, 1, dayOfMonth);
}

function addMonthsClampedToDay(date: Date, months: number, dayOfMonth: number): Date {
  const result = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
  const daysInMonth = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
  ).getUTCDate();
  result.setUTCDate(Math.min(dayOfMonth, daysInMonth));
  return result;
}

/**
 * Projects the loan forward from its ACTUAL current principal (derived from
 * real payments, not the theoretical schedule) using the original rate and
 * EMI. This is why early/extra repayment naturally shortens
 * remainingTenureMonths versus the original schedule.
 */
export function deriveLoanSnapshot(
  terms: LoanTerms,
  emiAmount: bigint,
  currentPrincipal: bigint,
  nextPaymentDate: Date,
  emiDay: number,
): LoanSnapshot {
  if (currentPrincipal <= 0n) {
    return {
      currentPrincipal: 0n,
      remainingTenureMonths: 0,
      estimatedRemainingInterest: 0n,
      estimatedPayoffDate: nextPaymentDate,
      remainingSchedule: [],
    };
  }

  const remainingSchedule = buildAmortizationSchedule(
    { ...terms, principal: currentPrincipal, tenureMonths: terms.tenureMonths },
    emiAmount,
  );
  const estimatedRemainingInterest = remainingSchedule.reduce((sum, row) => sum + row.interest, 0n);
  const remainingTenureMonths = remainingSchedule.length;
  const estimatedPayoffDate = addMonthsClampedToDay(
    nextPaymentDate,
    Math.max(0, remainingTenureMonths - 1),
    emiDay,
  );

  return {
    currentPrincipal,
    remainingTenureMonths,
    estimatedRemainingInterest,
    estimatedPayoffDate,
    remainingSchedule,
  };
}
