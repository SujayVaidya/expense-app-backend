import { majorToMinorUnits, minorToMajorUnitsString, sumMoney } from './money';

describe('majorToMinorUnits', () => {
  it('converts a rupees.paise string to minor units', () => {
    expect(majorToMinorUnits('1250.50')).toBe(125050n);
  });

  it('handles a whole-rupee amount with no decimal part', () => {
    expect(majorToMinorUnits('1200')).toBe(120000n);
  });

  it('pads a single decimal digit (e.g. "10.5" -> ₹10.50)', () => {
    expect(majorToMinorUnits('10.5')).toBe(1050n);
  });

  it('preserves the sign for negative amounts', () => {
    expect(majorToMinorUnits('-99.99')).toBe(-9999n);
  });

  it('rejects a malformed amount', () => {
    expect(() => majorToMinorUnits('12.999')).toThrow();
    expect(() => majorToMinorUnits('abc')).toThrow();
  });
});

describe('minorToMajorUnitsString', () => {
  it('formats minor units back to a rupees.paise string', () => {
    expect(minorToMajorUnitsString(125050n)).toBe('1250.50');
  });

  it('pads paise to two digits', () => {
    expect(minorToMajorUnitsString(100005n)).toBe('1000.05');
  });

  it('formats a negative amount with the sign before the rupee part', () => {
    expect(minorToMajorUnitsString(-9999n)).toBe('-99.99');
  });

  it('round-trips through majorToMinorUnits', () => {
    expect(minorToMajorUnitsString(majorToMinorUnits('42.07'))).toBe('42.07');
  });
});

describe('sumMoney', () => {
  it('sums a list of BigInt amounts without floating-point drift', () => {
    // A classic float trap: 0.1 + 0.2 !== 0.3 in IEEE 754 — BigInt minor units avoid this entirely.
    expect(sumMoney([10n, 20n, 30n])).toBe(60n);
  });

  it('returns 0 for an empty list', () => {
    expect(sumMoney([])).toBe(0n);
  });
});
