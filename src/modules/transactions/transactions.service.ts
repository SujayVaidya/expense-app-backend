import type { Transaction } from '@prisma/client';
import { DomainError, NotFoundError } from '../../shared/errors/AppError';
import type { PaginatedResult, PaginationParams } from '../../shared/utils/pagination';
import { buildPaginatedResult } from '../../shared/utils/pagination';
import * as transactionsRepository from './transactions.repository';
import {
  assertOwnedLoan,
  assertPostableAccount,
  assertValidCategory,
} from './transactions.validators';
import type {
  CreateTransactionInput,
  ListTransactionsQuery,
  UpdateTransactionInput,
} from './transactions.schema';

export async function listTransactions(
  userId: string,
  query: ListTransactionsQuery,
  pagination: PaginationParams,
): Promise<PaginatedResult<Transaction>> {
  const { items, totalItems } = await transactionsRepository.findManyPaginated(
    userId,
    query,
    pagination,
  );
  return buildPaginatedResult(items, totalItems, pagination);
}

export async function getTransaction(userId: string, id: string): Promise<Transaction> {
  const transaction = await transactionsRepository.findByIdOwnedByUser(id, userId);
  if (!transaction) {
    throw new NotFoundError('Transaction');
  }
  return transaction;
}

async function createLedgerEntry(
  userId: string,
  input: Extract<CreateTransactionInput, { type: 'INCOME' | 'EXPENSE' | 'REFUND' }>,
): Promise<Transaction> {
  await assertPostableAccount(input.accountId, userId);
  if (input.categoryId) {
    // REFUND reverses a prior EXPENSE, so it is categorized against EXPENSE categories.
    const expectedCategoryType = input.type === 'INCOME' ? 'INCOME' : 'EXPENSE';
    await assertValidCategory(input.categoryId, userId, expectedCategoryType);
  }

  return transactionsRepository.createLedgerTransaction(userId, {
    type: input.type,
    accountId: input.accountId,
    amount: input.amount,
    transactionDate: input.transactionDate,
    description: input.description,
    merchant: input.merchant,
    categoryId: input.categoryId,
    notes: input.notes,
  });
}

async function createTransfer(
  userId: string,
  input: Extract<CreateTransactionInput, { type: 'TRANSFER' }>,
): Promise<Transaction> {
  const [fromAccount, toAccount] = await Promise.all([
    assertPostableAccount(input.accountId, userId),
    assertPostableAccount(input.toAccountId, userId),
  ]);
  if (fromAccount.currency !== toAccount.currency) {
    throw new DomainError('Cross-currency transfers are not supported yet');
  }

  const { transactions } = await transactionsRepository.createTransferAtomic(userId, {
    fromAccountId: input.accountId,
    toAccountId: input.toAccountId,
    amount: input.amount,
    transferDate: input.transactionDate,
    description: input.description,
  });
  // Return the source leg — the API represents a transfer as viewed from its source account.
  return transactions[0]!;
}

async function createDebtPayment(
  userId: string,
  input: Extract<CreateTransactionInput, { type: 'DEBT_PAYMENT' }>,
): Promise<Transaction> {
  await assertPostableAccount(input.accountId, userId);
  await assertOwnedLoan(input.loanId, userId);

  return transactionsRepository.createDebtPaymentAtomic(userId, {
    accountId: input.accountId,
    loanId: input.loanId,
    amount: input.amount,
    principal: input.principal,
    interest: input.interest,
    transactionDate: input.transactionDate,
    description: input.description,
    notes: input.notes,
  });
}

export async function createTransaction(
  userId: string,
  input: CreateTransactionInput,
): Promise<Transaction> {
  switch (input.type) {
    case 'INCOME':
    case 'EXPENSE':
    case 'REFUND':
      return createLedgerEntry(userId, input);
    case 'TRANSFER':
      return createTransfer(userId, input);
    case 'DEBT_PAYMENT':
      return createDebtPayment(userId, input);
    default: {
      const exhaustiveCheck: never = input;
      throw new Error(`Unhandled transaction type: ${JSON.stringify(exhaustiveCheck)}`);
    }
  }
}

function assertNoLedgerOnlyFields(input: UpdateTransactionInput, transactionKind: string): void {
  if (input.merchant !== undefined || input.categoryId !== undefined) {
    throw new DomainError(`merchant/categoryId cannot be set on a ${transactionKind} transaction`);
  }
}

export async function updateTransaction(
  userId: string,
  id: string,
  input: UpdateTransactionInput,
): Promise<Transaction> {
  const existing = await getTransaction(userId, id);

  if (existing.type === 'TRANSFER') {
    assertNoLedgerOnlyFields(input, 'TRANSFER');
    if (input.principal !== undefined || input.interest !== undefined) {
      throw new DomainError('principal/interest only apply to DEBT_PAYMENT transactions');
    }
    if (!existing.transferId) {
      throw new DomainError('Transfer transaction is missing its transfer link');
    }
    await transactionsRepository.updateTransferAtomic(existing.transferId, {
      amount: input.amount,
      transferDate: input.transactionDate,
      description: input.description ?? undefined,
    });
    return getTransaction(userId, id);
  }

  if (existing.type === 'DEBT_PAYMENT') {
    assertNoLedgerOnlyFields(input, 'DEBT_PAYMENT');
    const newAmount = input.amount ?? existing.amount;
    if (input.principal !== undefined || input.interest !== undefined) {
      const newPrincipal = input.principal ?? 0n;
      const newInterest = input.interest ?? 0n;
      if (newPrincipal + newInterest !== newAmount) {
        throw new DomainError('principal + interest must equal amount');
      }
    }
    await transactionsRepository.updateDebtPaymentAtomic(id, {
      amount: input.amount,
      principal: input.principal,
      interest: input.interest,
      transactionDate: input.transactionDate,
      description: input.description,
      notes: input.notes,
    });
    return getTransaction(userId, id);
  }

  // INCOME / EXPENSE / REFUND
  if (input.principal !== undefined || input.interest !== undefined) {
    throw new DomainError('principal/interest only apply to DEBT_PAYMENT transactions');
  }
  if (input.categoryId) {
    const expectedType = existing.type === 'INCOME' ? 'INCOME' : 'EXPENSE';
    await assertValidCategory(input.categoryId, userId, expectedType);
  }

  return transactionsRepository.updateTransaction(id, {
    ...(input.amount !== undefined ? { amount: input.amount } : {}),
    ...(input.transactionDate !== undefined ? { transactionDate: input.transactionDate } : {}),
    ...(input.description !== undefined ? { description: input.description } : {}),
    ...(input.merchant !== undefined ? { merchant: input.merchant } : {}),
    ...(input.categoryId !== undefined
      ? {
          category: input.categoryId ? { connect: { id: input.categoryId } } : { disconnect: true },
        }
      : {}),
    ...(input.notes !== undefined ? { notes: input.notes } : {}),
  });
}

export async function deleteTransaction(userId: string, id: string): Promise<void> {
  const existing = await getTransaction(userId, id);

  if (existing.type === 'TRANSFER') {
    if (!existing.transferId) {
      throw new DomainError('Transfer transaction is missing its transfer link');
    }
    await transactionsRepository.deleteTransferAtomic(existing.transferId);
    return;
  }

  if (existing.type === 'DEBT_PAYMENT') {
    await transactionsRepository.deleteDebtPaymentAtomic(id);
    return;
  }

  await transactionsRepository.deleteTransaction(id);
}
