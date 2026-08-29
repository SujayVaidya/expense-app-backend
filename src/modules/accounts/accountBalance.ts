import type { TransactionType } from '@prisma/client';

/**
 * The accounting rule for how each transaction type affects the balance of
 * the account it is posted against. This is the single source of truth for
 * "does this transaction increase or decrease this account's balance" and
 * is mirrored by the raw SQL in accounts.repository.ts (ledger-derived
 * balance) — the two must stay in sync, which is why this function is unit
 * tested directly (see accountBalance.test.ts) against the same cases the
 * SQL handles.
 *
 * TRANSFER is direction-dependent: the leg posted on the source account is
 * an outflow, the leg posted on the destination account is an inflow.
 */
export function signedLedgerEffect(
  type: TransactionType,
  amount: bigint,
  transferDirection?: 'SOURCE' | 'DESTINATION',
): bigint {
  switch (type) {
    case 'INCOME':
    case 'REFUND':
      return amount;
    case 'EXPENSE':
    case 'DEBT_PAYMENT':
      return -amount;
    case 'TRANSFER':
      if (!transferDirection) {
        throw new Error('TRANSFER amounts require a transferDirection');
      }
      return transferDirection === 'SOURCE' ? -amount : amount;
    default: {
      const exhaustiveCheck: never = type;
      throw new Error(`Unhandled transaction type: ${String(exhaustiveCheck)}`);
    }
  }
}
