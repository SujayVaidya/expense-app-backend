import { z } from 'zod';
import { positiveMinorUnitsAmountSchema } from '../../shared/utils/moneySchema';

const dayOfMonthSchema = z.number().int().min(1).max(31);

export const createLoanSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  institution: z.string().trim().max(120).optional(),
  lender: z.string().trim().min(1, 'Lender is required').max(120),
  originalPrincipal: positiveMinorUnitsAmountSchema,
  /** Annual nominal interest rate, percent — e.g. 9.5. 0 is allowed (interest-free loan). */
  interestRate: z.number().min(0).max(100),
  tenureMonths: z.number().int().positive(),
  /**
   * EMI actually charged by the lender, minor units. Not auto-derived from
   * the annuity formula — lenders round differently, so the real EMI is
   * authoritative. See docs/financial-rules.md.
   */
  emiAmount: positiveMinorUnitsAmountSchema,
  emiDay: dayOfMonthSchema,
  startDate: z.coerce.date(),
});

export const updateLoanSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  institution: z.string().trim().max(120).nullable().optional(),
  lender: z.string().trim().min(1).max(120).optional(),
  interestRate: z.number().min(0).max(100).optional(),
  emiAmount: positiveMinorUnitsAmountSchema.optional(),
  emiDay: dayOfMonthSchema.optional(),
  isActive: z.boolean().optional(),
});

export type CreateLoanInput = z.infer<typeof createLoanSchema>;
export type UpdateLoanInput = z.infer<typeof updateLoanSchema>;
