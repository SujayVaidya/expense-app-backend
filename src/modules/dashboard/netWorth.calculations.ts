import type { AccountType } from '@prisma/client';

/**
 * Net worth = assets - liabilities.
 *   Assets: BANK, CASH, INVESTMENT account balances.
 *   Liabilities: CREDIT_CARD outstanding + LOAN outstanding principal.
 * Transfers never appear here — they are balance-neutral by construction
 * (see accountBalance.ts), so they can never inflate or deflate net worth.
 */
const ASSET_ACCOUNT_TYPES: ReadonlySet<AccountType> = new Set(['BANK', 'CASH', 'INVESTMENT']);
const LIABILITY_ACCOUNT_TYPES: ReadonlySet<AccountType> = new Set(['CREDIT_CARD', 'LOAN']);

export interface AccountBalanceInput {
  type: AccountType;
  /** Ledger-derived balance, minor units. Liability accounts are negative when money is owed. */
  balance: bigint;
}

export interface NetWorthBreakdown {
  totalAssets: bigint;
  totalLiabilities: bigint;
  netWorth: bigint;
  assetsByType: Partial<Record<AccountType, bigint>>;
  liabilitiesByType: Partial<Record<AccountType, bigint>>;
}

export function calculateNetWorth(accountBalances: AccountBalanceInput[]): NetWorthBreakdown {
  const assetsByType: Partial<Record<AccountType, bigint>> = {};
  const liabilitiesByType: Partial<Record<AccountType, bigint>> = {};
  let totalAssets = 0n;
  let totalLiabilities = 0n;

  for (const { type, balance } of accountBalances) {
    if (ASSET_ACCOUNT_TYPES.has(type)) {
      // An asset account's own ledger balance can be negative (e.g. an
      // overdrawn cash account) — pass it through as-is rather than clamping.
      assetsByType[type] = (assetsByType[type] ?? 0n) + balance;
      totalAssets += balance;
    } else if (LIABILITY_ACCOUNT_TYPES.has(type)) {
      // Liability accounts store balance as negative-when-owing; the
      // liability amount itself is the positive magnitude of what's owed.
      const owed = balance < 0n ? -balance : 0n;
      liabilitiesByType[type] = (liabilitiesByType[type] ?? 0n) + owed;
      totalLiabilities += owed;
    }
  }

  return {
    totalAssets,
    totalLiabilities,
    netWorth: totalAssets - totalLiabilities,
    assetsByType,
    liabilitiesByType,
  };
}
