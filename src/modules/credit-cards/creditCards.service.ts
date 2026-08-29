import { NotFoundError } from '../../shared/errors/AppError';
import * as accountsRepository from '../accounts/accounts.repository';
import * as creditCardsRepository from './creditCards.repository';
import type { CreditCardWithAccount } from './creditCards.repository';
import { buildCreditCardSnapshot, type CreditCardSnapshot } from './creditCardCalculations';
import type { CreateCreditCardInput, UpdateCreditCardInput } from './creditCards.schema';

export type CreditCardView = CreditCardWithAccount & { snapshot: CreditCardSnapshot };

/** outstanding = amount owed = negative of the account's ledger balance, floored at 0. */
function outstandingFromLedgerBalance(balance: bigint): bigint {
  return balance < 0n ? -balance : 0n;
}

async function attachSnapshots(
  cards: CreditCardWithAccount[],
  userId: string,
): Promise<CreditCardView[]> {
  const balances = await accountsRepository.getLedgerBalances(userId);
  return cards.map((card) => {
    const outstanding = outstandingFromLedgerBalance(balances.get(card.accountId) ?? 0n);
    return { ...card, snapshot: buildCreditCardSnapshot(card.creditLimit, outstanding) };
  });
}

export async function listCreditCards(userId: string): Promise<CreditCardView[]> {
  const cards = await creditCardsRepository.findMany(userId);
  return attachSnapshots(cards, userId);
}

export async function getCreditCard(userId: string, id: string): Promise<CreditCardView> {
  const card = await creditCardsRepository.findByIdOwnedByUser(id, userId);
  if (!card) {
    throw new NotFoundError('Credit card');
  }
  const [view] = await attachSnapshots([card], userId);
  return view!;
}

export async function createCreditCard(
  userId: string,
  input: CreateCreditCardInput,
): Promise<CreditCardView> {
  const card = await creditCardsRepository.createWithAccount(userId, {
    name: input.name,
    institution: input.institution,
    creditLimit: input.creditLimit,
    statementDate: input.statementDate,
    paymentDueDate: input.paymentDueDate,
    minimumPaymentPercentage: input.minimumPaymentPercentage,
    openingBalance: -(input.openingOutstanding ?? 0n),
  });
  const [view] = await attachSnapshots([card], userId);
  return view!;
}

export async function updateCreditCard(
  userId: string,
  id: string,
  input: UpdateCreditCardInput,
): Promise<CreditCardView> {
  const existing = await creditCardsRepository.findByIdOwnedByUser(id, userId);
  if (!existing) {
    throw new NotFoundError('Credit card');
  }

  await creditCardsRepository.update(id, {
    ...(input.creditLimit !== undefined ? { creditLimit: input.creditLimit } : {}),
    ...(input.statementDate !== undefined ? { statementDate: input.statementDate } : {}),
    ...(input.paymentDueDate !== undefined ? { paymentDueDate: input.paymentDueDate } : {}),
    ...(input.minimumPaymentPercentage !== undefined
      ? { minimumPaymentPercentage: input.minimumPaymentPercentage }
      : {}),
  });

  if (input.name !== undefined || input.institution !== undefined || input.isActive !== undefined) {
    await creditCardsRepository.updateAccount(existing.accountId, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.institution !== undefined ? { institution: input.institution } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    });
  }

  return getCreditCard(userId, id);
}
