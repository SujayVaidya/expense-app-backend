import type { Account } from '@prisma/client';
import { ConflictError, NotFoundError } from '../../shared/errors/AppError';
import * as accountsRepository from './accounts.repository';
import type { CreateAccountInput, ListAccountsQuery, UpdateAccountInput } from './accounts.schema';

export interface AccountWithBalance extends Account {
  currentBalance: string;
}

function withBalances(accounts: Account[], balances: Map<string, bigint>): AccountWithBalance[] {
  return accounts.map((account) => ({
    ...account,
    currentBalance: (balances.get(account.id) ?? 0n).toString(),
  }));
}

/** Merges ledger-derived balances with the LOAN-specific override (see accounts.repository). */
async function resolveBalances(userId: string, accountId?: string): Promise<Map<string, bigint>> {
  const [ledgerBalances, loanBalances] = await Promise.all([
    accountsRepository.getLedgerBalances(userId, accountId),
    accountsRepository.getLoanLiabilityBalances(userId),
  ]);

  for (const [accId, balance] of loanBalances) {
    ledgerBalances.set(accId, balance);
  }
  return ledgerBalances;
}

export async function listAccounts(
  userId: string,
  query: ListAccountsQuery,
): Promise<AccountWithBalance[]> {
  const [accounts, balances] = await Promise.all([
    accountsRepository.findMany(userId, query),
    resolveBalances(userId),
  ]);
  return withBalances(accounts, balances);
}

export async function getAccount(userId: string, id: string): Promise<AccountWithBalance> {
  const account = await accountsRepository.findByIdOwnedByUser(id, userId);
  if (!account) {
    throw new NotFoundError('Account');
  }
  const balances = await resolveBalances(userId, id);
  return withBalances([account], balances)[0]!;
}

export async function createAccount(
  userId: string,
  input: CreateAccountInput,
): Promise<AccountWithBalance> {
  const account = await accountsRepository.create(userId, {
    name: input.name,
    type: input.type,
    institution: input.institution,
    currency: input.currency,
    openingBalance: input.openingBalance,
  });
  return { ...account, currentBalance: account.openingBalance.toString() };
}

export async function updateAccount(
  userId: string,
  id: string,
  input: UpdateAccountInput,
): Promise<AccountWithBalance> {
  const existing = await accountsRepository.findByIdOwnedByUser(id, userId);
  if (!existing) {
    throw new NotFoundError('Account');
  }
  const updated = await accountsRepository.update(id, input);
  const balances = await resolveBalances(userId, id);
  return withBalances([updated], balances)[0]!;
}

/**
 * Accounts are never physically deleted — doing so would destroy
 * transaction history. DELETE deactivates the account instead.
 */
export async function deactivateAccount(userId: string, id: string): Promise<void> {
  const existing = await accountsRepository.findByIdOwnedByUser(id, userId);
  if (!existing) {
    throw new NotFoundError('Account');
  }
  if (!existing.isActive) {
    throw new ConflictError('Account is already inactive');
  }
  await accountsRepository.update(id, { isActive: false });
}
