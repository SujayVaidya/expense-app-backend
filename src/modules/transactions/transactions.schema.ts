import { z } from 'zod';
import {
  minorUnitsAmountSchema,
  positiveMinorUnitsAmountSchema,
} from '../../shared/utils/moneySchema';
import { paginationQuerySchema } from '../../shared/utils/pagination';

export const transactionTypeSchema = z.enum([
  'INCOME',
  'EXPENSE',
  'TRANSFER',
  'DEBT_PAYMENT',
  'REFUND',
]);

const commonFields = {
  transactionDate: z.coerce.date(),
  description: z.string().trim().max(255).optional(),
  notes: z.string().trim().max(1000).optional(),
};

const ledgerTransactionSchema = z.object({
  type: z.enum(['INCOME', 'EXPENSE', 'REFUND']),
  accountId: z.string().uuid(),
  amount: positiveMinorUnitsAmountSchema,
  merchant: z.string().trim().max(120).optional(),
  categoryId: z.string().uuid().optional(),
  ...commonFields,
});

const transferTransactionSchema = z.object({
  type: z.literal('TRANSFER'),
  /** Source account — money leaves this account. */
  accountId: z.string().uuid(),
  /** Destination account — money arrives here. */
  toAccountId: z.string().uuid(),
  amount: positiveMinorUnitsAmountSchema,
  ...commonFields,
});

const debtPaymentTransactionSchema = z.object({
  type: z.literal('DEBT_PAYMENT'),
  /** The account the payment is made from (e.g. a bank account). */
  accountId: z.string().uuid(),
  loanId: z.string().uuid(),
  amount: positiveMinorUnitsAmountSchema,
  /** Portion of `amount` that reduces the loan's outstanding principal. */
  principal: minorUnitsAmountSchema,
  /** Portion of `amount` paid as interest — does not reduce principal. */
  interest: minorUnitsAmountSchema,
  ...commonFields,
});

export const createTransactionSchema = z
  .discriminatedUnion('type', [
    ledgerTransactionSchema.extend({ type: z.literal('INCOME') }),
    ledgerTransactionSchema.extend({ type: z.literal('EXPENSE') }),
    ledgerTransactionSchema.extend({ type: z.literal('REFUND') }),
    transferTransactionSchema,
    debtPaymentTransactionSchema,
  ])
  .superRefine((data, ctx) => {
    if (data.type === 'TRANSFER' && data.accountId === data.toAccountId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Cannot transfer an account to itself',
        path: ['toAccountId'],
      });
    }
    if (data.type === 'DEBT_PAYMENT' && data.principal + data.interest !== data.amount) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'principal + interest must equal amount',
        path: ['amount'],
      });
    }
    if (data.type === 'DEBT_PAYMENT' && (data.principal < 0n || data.interest < 0n)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'principal and interest cannot be negative',
        path: ['principal'],
      });
    }
  });

export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;

export const updateTransactionSchema = z.object({
  amount: positiveMinorUnitsAmountSchema.optional(),
  transactionDate: z.coerce.date().optional(),
  description: z.string().trim().max(255).nullable().optional(),
  merchant: z.string().trim().max(120).nullable().optional(),
  categoryId: z.string().uuid().nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  /** Only meaningful when editing a DEBT_PAYMENT transaction. */
  principal: minorUnitsAmountSchema.optional(),
  interest: minorUnitsAmountSchema.optional(),
});

export type UpdateTransactionInput = z.infer<typeof updateTransactionSchema>;

export const listTransactionsQuerySchema = paginationQuerySchema.extend({
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
  accountId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  type: transactionTypeSchema.optional(),
  merchant: z.string().trim().min(1).optional(),
  search: z.string().trim().min(1).optional(),
});

export type ListTransactionsQuery = z.infer<typeof listTransactionsQuerySchema>;
