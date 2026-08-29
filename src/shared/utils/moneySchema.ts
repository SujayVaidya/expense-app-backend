import { z } from 'zod';

/**
 * Validates a monetary amount sent by a client. Amounts must be transmitted
 * as decimal strings of integer minor units (e.g. "125050"), never as a JSON
 * number — large numbers lose precision in JSON/JS floats before they ever
 * reach BigInt parsing.
 */
export const minorUnitsAmountSchema = z
  .string()
  .regex(/^-?\d+$/, 'Amount must be an integer number of minor units, sent as a string')
  .transform((value) => BigInt(value));

/** Same as minorUnitsAmountSchema but rejects zero/negative — for transaction/transfer amounts. */
export const positiveMinorUnitsAmountSchema = minorUnitsAmountSchema.refine((value) => value > 0n, {
  message: 'Amount must be greater than zero',
});
