import { z } from 'zod';
import { minorUnitsAmountSchema } from '../../shared/utils/moneySchema';

export const accountTypeSchema = z.enum(['BANK', 'CREDIT_CARD', 'CASH', 'LOAN', 'INVESTMENT']);

export const createAccountSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  type: accountTypeSchema,
  institution: z.string().trim().max(120).optional(),
  currency: z.string().trim().length(3).default('INR'),
  /** Opening balance in minor units (paise), as a decimal-string-safe integer. */
  openingBalance: minorUnitsAmountSchema.default('0'),
});

export const updateAccountSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  institution: z.string().trim().max(120).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const listAccountsQuerySchema = z.object({
  type: accountTypeSchema.optional(),
  isActive: z.coerce.boolean().optional(),
});

export type CreateAccountInput = z.infer<typeof createAccountSchema>;
export type UpdateAccountInput = z.infer<typeof updateAccountSchema>;
export type ListAccountsQuery = z.infer<typeof listAccountsQuerySchema>;
