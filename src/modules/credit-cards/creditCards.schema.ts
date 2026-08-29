import { z } from 'zod';
import { positiveMinorUnitsAmountSchema } from '../../shared/utils/moneySchema';

const dayOfMonthSchema = z.number().int().min(1).max(31);

export const createCreditCardSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  institution: z.string().trim().max(120).optional(),
  creditLimit: positiveMinorUnitsAmountSchema,
  statementDate: dayOfMonthSchema,
  paymentDueDate: dayOfMonthSchema,
  minimumPaymentPercentage: z.number().int().min(0).max(100).optional(),
  /** Existing outstanding balance to seed the card with, minor units. Defaults to 0. */
  openingOutstanding: positiveMinorUnitsAmountSchema.optional(),
});

export const updateCreditCardSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  institution: z.string().trim().max(120).nullable().optional(),
  creditLimit: positiveMinorUnitsAmountSchema.optional(),
  statementDate: dayOfMonthSchema.optional(),
  paymentDueDate: dayOfMonthSchema.optional(),
  minimumPaymentPercentage: z.number().int().min(0).max(100).nullable().optional(),
  isActive: z.boolean().optional(),
});

export type CreateCreditCardInput = z.infer<typeof createCreditCardSchema>;
export type UpdateCreditCardInput = z.infer<typeof updateCreditCardSchema>;
