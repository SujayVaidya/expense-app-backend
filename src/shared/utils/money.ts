/**
 * Money handling convention (see docs/financial-rules.md):
 *
 *   - All monetary values are stored and computed as integer minor units
 *     (BigInt) — for INR, paise (₹1 = 100 paise). Never use Number/Float for
 *     money: floating point cannot represent currency exactly and silently
 *     accumulates rounding errors.
 *   - The API serializes minor units as decimal strings (e.g. "125050" for
 *     ₹1,250.50) so JSON never loses precision on large BigInt values.
 *   - Only convert to a display-formatted major-unit string at the very
 *     edge (UI), never for calculation.
 */

export const MINOR_UNITS_PER_MAJOR_UNIT = 100n;

/** Parses a "rupees.paise" decimal string (as typically entered by a user) into minor units. */
export function majorToMinorUnits(majorAmount: string | number): bigint {
  const normalized = typeof majorAmount === 'number' ? majorAmount.toString() : majorAmount;
  const match = /^(-?\d+)(?:\.(\d{1,2}))?$/.exec(normalized.trim());
  if (!match) {
    throw new Error(`Invalid monetary amount: "${majorAmount}"`);
  }

  const [, wholePart, fractionPartRaw] = match;
  const fractionPart = (fractionPartRaw ?? '').padEnd(2, '0');
  const sign = wholePart?.startsWith('-') ? -1n : 1n;
  const wholeDigits = BigInt(wholePart?.replace('-', '') ?? '0');
  const fractionDigits = BigInt(fractionPart);

  return sign * (wholeDigits * MINOR_UNITS_PER_MAJOR_UNIT + fractionDigits);
}

/** Formats minor units as a "rupees.paise" decimal string, e.g. 125050n -> "1250.50". */
export function minorToMajorUnitsString(minorAmount: bigint): string {
  const sign = minorAmount < 0n ? '-' : '';
  const absolute = minorAmount < 0n ? -minorAmount : minorAmount;
  const whole = absolute / MINOR_UNITS_PER_MAJOR_UNIT;
  const fraction = absolute % MINOR_UNITS_PER_MAJOR_UNIT;

  return `${sign}${whole.toString()}.${fraction.toString().padStart(2, '0')}`;
}

/** Serializes a BigInt minor-units amount for a JSON API response. */
export function serializeMoney(minorAmount: bigint): string {
  return minorAmount.toString();
}

export function sumMoney(amounts: bigint[]): bigint {
  return amounts.reduce((total, amount) => total + amount, 0n);
}

export function isPositiveMoney(amount: bigint): boolean {
  return amount > 0n;
}
