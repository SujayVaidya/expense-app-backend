import { signedLedgerEffect } from './accountBalance';

describe('signedLedgerEffect', () => {
  it('increases balance for INCOME', () => {
    expect(signedLedgerEffect('INCOME', 10000n)).toBe(10000n);
  });

  it('increases balance for REFUND (money returned)', () => {
    expect(signedLedgerEffect('REFUND', 2500n)).toBe(2500n);
  });

  it('decreases balance for EXPENSE', () => {
    expect(signedLedgerEffect('EXPENSE', 5000n)).toBe(-5000n);
  });

  it('decreases balance for DEBT_PAYMENT on the paying account', () => {
    expect(signedLedgerEffect('DEBT_PAYMENT', 15000n)).toBe(-15000n);
  });

  it('decreases balance for the source leg of a TRANSFER', () => {
    expect(signedLedgerEffect('TRANSFER', 20000n, 'SOURCE')).toBe(-20000n);
  });

  it('increases balance for the destination leg of a TRANSFER', () => {
    expect(signedLedgerEffect('TRANSFER', 20000n, 'DESTINATION')).toBe(20000n);
  });

  it('throws if a TRANSFER is evaluated without a direction', () => {
    expect(() => signedLedgerEffect('TRANSFER', 100n)).toThrow();
  });
});
