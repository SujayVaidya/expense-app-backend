import type { Prisma, Transaction } from '@prisma/client';
import { prisma } from '../../shared/database/prisma';
import type { PaginationParams } from '../../shared/utils/pagination';
import { toPrismaSkipTake } from '../../shared/utils/pagination';
import type { ListTransactionsQuery } from './transactions.schema';

export function findByIdOwnedByUser(id: string, userId: string): Promise<Transaction | null> {
  return prisma.transaction.findFirst({ where: { id, userId } });
}

function buildWhere(userId: string, filters: ListTransactionsQuery): Prisma.TransactionWhereInput {
  const where: Prisma.TransactionWhereInput = { userId };

  if (filters.accountId) where.accountId = filters.accountId;
  if (filters.categoryId) where.categoryId = filters.categoryId;
  if (filters.type) where.type = filters.type;
  if (filters.merchant) where.merchant = { contains: filters.merchant, mode: 'insensitive' };

  if (filters.dateFrom || filters.dateTo) {
    where.transactionDate = {
      ...(filters.dateFrom ? { gte: filters.dateFrom } : {}),
      ...(filters.dateTo ? { lte: filters.dateTo } : {}),
    };
  }

  if (filters.search) {
    where.OR = [
      { description: { contains: filters.search, mode: 'insensitive' } },
      { merchant: { contains: filters.search, mode: 'insensitive' } },
      { notes: { contains: filters.search, mode: 'insensitive' } },
    ];
  }

  return where;
}

export async function findManyPaginated(
  userId: string,
  filters: ListTransactionsQuery,
  pagination: PaginationParams,
): Promise<{ items: Transaction[]; totalItems: number }> {
  const where = buildWhere(userId, filters);
  const [items, totalItems] = await Promise.all([
    prisma.transaction.findMany({
      where,
      orderBy: [{ transactionDate: 'desc' }, { createdAt: 'desc' }],
      ...toPrismaSkipTake(pagination),
    }),
    prisma.transaction.count({ where }),
  ]);
  return { items, totalItems };
}

export function createLedgerTransaction(
  userId: string,
  data: Omit<Prisma.TransactionUncheckedCreateInput, 'userId'>,
): Promise<Transaction> {
  return prisma.transaction.create({ data: { ...data, userId } });
}

export function updateTransaction(
  id: string,
  data: Prisma.TransactionUpdateInput,
): Promise<Transaction> {
  return prisma.transaction.update({ where: { id }, data });
}

export function deleteTransaction(id: string): Promise<Transaction> {
  return prisma.transaction.delete({ where: { id } });
}

/**
 * Creates both legs of a transfer plus the Transfer record atomically —
 * required so a transfer is never left half-applied (see docs/financial-rules.md).
 */
export async function createTransferAtomic(
  userId: string,
  input: {
    fromAccountId: string;
    toAccountId: string;
    amount: bigint;
    transferDate: Date;
    description?: string;
  },
): Promise<{ transfer: Prisma.TransferGetPayload<object>; transactions: Transaction[] }> {
  return prisma.$transaction(async (tx) => {
    const transfer = await tx.transfer.create({
      data: {
        userId,
        fromAccountId: input.fromAccountId,
        toAccountId: input.toAccountId,
        amount: input.amount,
        transferDate: input.transferDate,
        description: input.description,
      },
    });

    const [fromLeg, toLeg] = await Promise.all([
      tx.transaction.create({
        data: {
          userId,
          accountId: input.fromAccountId,
          type: 'TRANSFER',
          amount: input.amount,
          transactionDate: input.transferDate,
          description: input.description,
          transferId: transfer.id,
        },
      }),
      tx.transaction.create({
        data: {
          userId,
          accountId: input.toAccountId,
          type: 'TRANSFER',
          amount: input.amount,
          transactionDate: input.transferDate,
          description: input.description,
          transferId: transfer.id,
        },
      }),
    ]);

    return { transfer, transactions: [fromLeg, toLeg] };
  });
}

export async function updateTransferAtomic(
  transferId: string,
  updates: { amount?: bigint; transferDate?: Date; description?: string | null },
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.transfer.update({
      where: { id: transferId },
      data: {
        ...(updates.amount !== undefined ? { amount: updates.amount } : {}),
        ...(updates.transferDate !== undefined ? { transferDate: updates.transferDate } : {}),
        ...(updates.description !== undefined ? { description: updates.description } : {}),
      },
    });
    await tx.transaction.updateMany({
      where: { transferId },
      data: {
        ...(updates.amount !== undefined ? { amount: updates.amount } : {}),
        ...(updates.transferDate !== undefined ? { transactionDate: updates.transferDate } : {}),
        ...(updates.description !== undefined ? { description: updates.description } : {}),
      },
    });
  });
}

export async function deleteTransferAtomic(transferId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.transaction.deleteMany({ where: { transferId } });
    await tx.transfer.delete({ where: { id: transferId } });
  });
}

export async function createDebtPaymentAtomic(
  userId: string,
  input: {
    accountId: string;
    loanId: string;
    amount: bigint;
    principal: bigint;
    interest: bigint;
    transactionDate: Date;
    description?: string;
    notes?: string;
  },
): Promise<Transaction> {
  return prisma.$transaction(async (tx) => {
    const transaction = await tx.transaction.create({
      data: {
        userId,
        accountId: input.accountId,
        type: 'DEBT_PAYMENT',
        amount: input.amount,
        transactionDate: input.transactionDate,
        description: input.description,
        notes: input.notes,
      },
    });
    await tx.loanPayment.create({
      data: {
        loanId: input.loanId,
        transactionId: transaction.id,
        paymentDate: input.transactionDate,
        principal: input.principal,
        interest: input.interest,
      },
    });
    return transaction;
  });
}

export async function updateDebtPaymentAtomic(
  transactionId: string,
  updates: {
    amount?: bigint;
    principal?: bigint;
    interest?: bigint;
    transactionDate?: Date;
    description?: string | null;
    notes?: string | null;
  },
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.transaction.update({
      where: { id: transactionId },
      data: {
        ...(updates.amount !== undefined ? { amount: updates.amount } : {}),
        ...(updates.transactionDate !== undefined
          ? { transactionDate: updates.transactionDate }
          : {}),
        ...(updates.description !== undefined ? { description: updates.description } : {}),
        ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
      },
    });
    if (
      updates.principal !== undefined ||
      updates.interest !== undefined ||
      updates.transactionDate !== undefined
    ) {
      await tx.loanPayment.update({
        where: { transactionId },
        data: {
          ...(updates.principal !== undefined ? { principal: updates.principal } : {}),
          ...(updates.interest !== undefined ? { interest: updates.interest } : {}),
          ...(updates.transactionDate !== undefined
            ? { paymentDate: updates.transactionDate }
            : {}),
        },
      });
    }
  });
}

export async function deleteDebtPaymentAtomic(transactionId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.loanPayment.deleteMany({ where: { transactionId } });
    await tx.transaction.delete({ where: { id: transactionId } });
  });
}
