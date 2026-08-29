import { NotFoundError } from '../../shared/errors/AppError';
import * as loansRepository from './loans.repository';
import type { LoanWithPayments } from './loans.repository';
import {
  buildAmortizationSchedule,
  deriveLoanSnapshot,
  nextOccurrenceOfDay,
  type LoanSnapshot,
} from './loanCalculations';
import type { CreateLoanInput, UpdateLoanInput } from './loans.schema';

export type LoanView = LoanWithPayments & { snapshot: LoanSnapshot; nextPaymentDate: Date };

function buildView(loan: LoanWithPayments): LoanView {
  const principalPaid = loan.payments.reduce((sum, payment) => sum + payment.principal, 0n);
  const currentPrincipal = loan.originalPrincipal - principalPaid;

  const lastPaymentDate = loan.payments.at(-1)?.paymentDate ?? loan.startDate;
  const nextPaymentDate = nextOccurrenceOfDay(lastPaymentDate, loan.emiDay);

  const snapshot = deriveLoanSnapshot(
    {
      principal: loan.originalPrincipal,
      annualInterestRatePercent: Number(loan.interestRate),
      tenureMonths: loan.tenureMonths,
    },
    loan.emiAmount,
    currentPrincipal,
    nextPaymentDate,
    loan.emiDay,
  );

  return { ...loan, snapshot, nextPaymentDate };
}

export async function listLoans(userId: string): Promise<LoanView[]> {
  const loans = await loansRepository.findMany(userId);
  return loans.map(buildView);
}

export async function getLoan(userId: string, id: string): Promise<LoanView> {
  const loan = await loansRepository.findByIdOwnedByUser(id, userId);
  if (!loan) {
    throw new NotFoundError('Loan');
  }
  return buildView(loan);
}

export async function createLoan(userId: string, input: CreateLoanInput): Promise<LoanView> {
  const loan = await loansRepository.createWithAccount(userId, {
    name: input.name,
    institution: input.institution,
    lender: input.lender,
    originalPrincipal: input.originalPrincipal,
    interestRate: input.interestRate,
    tenureMonths: input.tenureMonths,
    emiAmount: input.emiAmount,
    emiDay: input.emiDay,
    startDate: input.startDate,
  });
  return buildView(loan);
}

export async function updateLoan(
  userId: string,
  id: string,
  input: UpdateLoanInput,
): Promise<LoanView> {
  const existing = await loansRepository.findByIdOwnedByUser(id, userId);
  if (!existing) {
    throw new NotFoundError('Loan');
  }

  await loansRepository.update(id, {
    ...(input.lender !== undefined ? { lender: input.lender } : {}),
    ...(input.interestRate !== undefined ? { interestRate: input.interestRate } : {}),
    ...(input.emiAmount !== undefined ? { emiAmount: input.emiAmount } : {}),
    ...(input.emiDay !== undefined ? { emiDay: input.emiDay } : {}),
  });

  if (input.name !== undefined || input.institution !== undefined || input.isActive !== undefined) {
    await loansRepository.updateAccount(existing.accountId, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.institution !== undefined ? { institution: input.institution } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    });
  }

  return getLoan(userId, id);
}

/** Returns the full projected amortization schedule from origination (not just the remaining months). */
export async function getAmortizationSchedule(userId: string, id: string) {
  const loan = await loansRepository.findByIdOwnedByUser(id, userId);
  if (!loan) {
    throw new NotFoundError('Loan');
  }
  return buildAmortizationSchedule(
    {
      principal: loan.originalPrincipal,
      annualInterestRatePercent: Number(loan.interestRate),
      tenureMonths: loan.tenureMonths,
    },
    loan.emiAmount,
  );
}
