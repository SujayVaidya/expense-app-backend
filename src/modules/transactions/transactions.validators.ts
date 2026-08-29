import type { Account } from '@prisma/client';
import * as accountsRepository from '../accounts/accounts.repository';
import * as categoriesRepository from '../categories/categories.repository';
import * as loansRepository from '../loans/loans.repository';
import { DomainError, NotFoundError } from '../../shared/errors/AppError';

/**
 * LOAN accounts are a special aggregate (see accounts.repository.ts):
 * their balance is derived entirely from the Loan + LoanPayment records, so
 * they must never receive an ordinary ledger posting directly.
 */
export async function assertPostableAccount(accountId: string, userId: string): Promise<Account> {
  const account = await accountsRepository.findByIdOwnedByUser(accountId, userId);
  if (!account) {
    throw new NotFoundError('Account');
  }
  if (!account.isActive) {
    throw new DomainError('Cannot post transactions to an inactive account');
  }
  if (account.type === 'LOAN') {
    throw new DomainError(
      'Loan accounts cannot receive direct transactions — use a DEBT_PAYMENT against the paying account instead',
    );
  }
  return account;
}

export async function assertValidCategory(
  categoryId: string,
  userId: string,
  expectedType: 'INCOME' | 'EXPENSE',
): Promise<void> {
  const category = await categoriesRepository.findByIdVisibleToUser(categoryId, userId);
  if (!category) {
    throw new NotFoundError('Category');
  }
  if (category.type !== expectedType) {
    throw new DomainError(`Category must be of type ${expectedType}`);
  }
}

export async function assertOwnedLoan(loanId: string, userId: string) {
  const loan = await loansRepository.findByIdOwnedByUser(loanId, userId);
  if (!loan) {
    throw new NotFoundError('Loan');
  }
  return loan;
}
