import type { Loan, LoanPayment, Prisma } from '@prisma/client';
import { prisma } from '../../shared/database/prisma';

export type LoanWithPayments = Loan & { payments: LoanPayment[] };

export function findMany(userId: string): Promise<LoanWithPayments[]> {
  return prisma.loan.findMany({
    where: { account: { userId } },
    include: { payments: { orderBy: { paymentDate: 'asc' } } },
    orderBy: { createdAt: 'asc' },
  });
}

export function findByIdOwnedByUser(id: string, userId: string): Promise<LoanWithPayments | null> {
  return prisma.loan.findFirst({
    where: { id, account: { userId } },
    include: { payments: { orderBy: { paymentDate: 'asc' } } },
  });
}

export function findByAccountIdOwnedByUser(
  accountId: string,
  userId: string,
): Promise<LoanWithPayments | null> {
  return prisma.loan.findFirst({
    where: { accountId, account: { userId } },
    include: { payments: { orderBy: { paymentDate: 'asc' } } },
  });
}

/** Creates the underlying Account (type LOAN) and Loan metadata atomically. */
export async function createWithAccount(
  userId: string,
  input: {
    name: string;
    institution?: string;
    lender: string;
    originalPrincipal: bigint;
    interestRate: number;
    tenureMonths: number;
    emiAmount: bigint;
    emiDay: number;
    startDate: Date;
  },
): Promise<LoanWithPayments> {
  return prisma.$transaction(async (tx) => {
    const account = await tx.account.create({
      data: {
        userId,
        name: input.name,
        type: 'LOAN',
        institution: input.institution,
        // LOAN accounts never receive direct ledger transactions, so their
        // openingBalance is unused for balance derivation — see accounts.repository.getLoanLiabilityBalances.
        openingBalance: 0n,
      },
    });
    const loan = await tx.loan.create({
      data: {
        accountId: account.id,
        lender: input.lender,
        originalPrincipal: input.originalPrincipal,
        interestRate: input.interestRate,
        tenureMonths: input.tenureMonths,
        emiAmount: input.emiAmount,
        emiDay: input.emiDay,
        startDate: input.startDate,
      },
    });
    return { ...loan, payments: [] };
  });
}

export function update(id: string, data: Prisma.LoanUpdateInput): Promise<Loan> {
  return prisma.loan.update({ where: { id }, data });
}

export function updateAccount(accountId: string, data: Prisma.AccountUpdateInput) {
  return prisma.account.update({ where: { id: accountId }, data });
}
