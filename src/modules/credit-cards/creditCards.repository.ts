import type { Account, CreditCard, Prisma } from '@prisma/client';
import { prisma } from '../../shared/database/prisma';

export type CreditCardWithAccount = CreditCard & { account: Account };

export function findMany(userId: string): Promise<CreditCardWithAccount[]> {
  return prisma.creditCard.findMany({
    where: { account: { userId } },
    include: { account: true },
    orderBy: { createdAt: 'asc' },
  });
}

export function findByIdOwnedByUser(
  id: string,
  userId: string,
): Promise<CreditCardWithAccount | null> {
  return prisma.creditCard.findFirst({
    where: { id, account: { userId } },
    include: { account: true },
  });
}

/** Creates the underlying Account (type CREDIT_CARD) and CreditCard metadata atomically. */
export async function createWithAccount(
  userId: string,
  input: {
    name: string;
    institution?: string;
    creditLimit: bigint;
    statementDate: number;
    paymentDueDate: number;
    minimumPaymentPercentage?: number;
    /** Negative opening balance representing existing outstanding debt, if any. */
    openingBalance: bigint;
  },
): Promise<CreditCardWithAccount> {
  return prisma.$transaction(async (tx) => {
    const account = await tx.account.create({
      data: {
        userId,
        name: input.name,
        type: 'CREDIT_CARD',
        institution: input.institution,
        openingBalance: input.openingBalance,
      },
    });
    const creditCard = await tx.creditCard.create({
      data: {
        accountId: account.id,
        creditLimit: input.creditLimit,
        statementDate: input.statementDate,
        paymentDueDate: input.paymentDueDate,
        minimumPaymentPercentage: input.minimumPaymentPercentage,
      },
    });
    return { ...creditCard, account };
  });
}

export function update(id: string, data: Prisma.CreditCardUpdateInput): Promise<CreditCard> {
  return prisma.creditCard.update({ where: { id }, data });
}

export function updateAccount(
  accountId: string,
  data: Prisma.AccountUpdateInput,
): Promise<Account> {
  return prisma.account.update({ where: { id: accountId }, data });
}
