import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { createApp } from '../../app';
import { prisma } from '../../shared/database/prisma';
import { isDatabaseAvailable } from '../../shared/testing/dbAvailability';
import { mintTestAccessToken } from '../../shared/testing/testAuth';

/**
 * Integration tests exercising the API over HTTP against a real Postgres
 * database. Requires DATABASE_URL to point at a migrated Postgres instance
 * (`npm run prisma:migrate:deploy` then `npm test`) — in an environment
 * without Postgres these tests no-op with a console warning rather than
 * failing the suite, so `npm test` still passes on a bare checkout.
 */
describe('Transfers (integration)', () => {
  const app = createApp();
  const userId = randomUUID();
  let token: string;
  let dbAvailable = false;

  beforeAll(async () => {
    dbAvailable = await isDatabaseAvailable();
    if (!dbAvailable) {
      // eslint-disable-next-line no-console
      console.warn(
        '[transfers.integration.test] Skipping: no reachable Postgres database. ' +
          'Set DATABASE_URL to a migrated Postgres instance to run this suite.',
      );
      return;
    }
    token = await mintTestAccessToken(userId);
  });

  afterAll(async () => {
    if (dbAvailable) {
      await prisma.transaction.deleteMany({ where: { userId } });
      await prisma.transfer.deleteMany({ where: { userId } });
      await prisma.account.deleteMany({ where: { userId } });
      await prisma.$disconnect();
    }
  });

  async function createAccount(name: string, type: 'BANK' | 'CREDIT_CARD' = 'BANK') {
    const res = await request(app)
      .post('/api/accounts')
      .set('Authorization', `Bearer ${token}`)
      .send({ name, type, openingBalance: '0' });
    return res.body.data;
  }

  it('moves money between accounts without inflating income or expenses', async () => {
    if (!dbAvailable) return;

    const bankA = await createAccount('Bank A');
    const cardB = await createAccount('Card B', 'CREDIT_CARD');

    const transferRes = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        type: 'TRANSFER',
        accountId: bankA.id,
        toAccountId: cardB.id,
        amount: '2000000', // ₹20,000
        transactionDate: '2026-08-15T00:00:00.000Z',
      });
    expect(transferRes.status).toBe(201);

    const bankAAfter = await request(app)
      .get(`/api/accounts/${bankA.id}`)
      .set('Authorization', `Bearer ${token}`);
    const cardBAfter = await request(app)
      .get(`/api/accounts/${cardB.id}`)
      .set('Authorization', `Bearer ${token}`);

    // Source decreases, destination increases, by exactly the transfer amount.
    expect(bankAAfter.body.data.currentBalance).toBe('-2000000');
    expect(cardBAfter.body.data.currentBalance).toBe('2000000');

    // The monthly summary must show zero income/expense from this transfer.
    const summary = await request(app)
      .get('/api/dashboard/monthly?year=2026&month=8')
      .set('Authorization', `Bearer ${token}`);
    expect(summary.body.data.current.income).toBe('0');
    expect(summary.body.data.current.netExpenses).toBe('0');
  });

  it('rejects a transfer to the same account', async () => {
    if (!dbAvailable) return;
    const bankA = await createAccount('Bank A Self');

    const res = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        type: 'TRANSFER',
        accountId: bankA.id,
        toAccountId: bankA.id,
        amount: '100',
        transactionDate: '2026-08-15T00:00:00.000Z',
      });
    expect(res.status).toBe(422);
  });

  it('deleting a transfer removes both legs atomically', async () => {
    if (!dbAvailable) return;

    const bankA = await createAccount('Bank A2');
    const bankB = await createAccount('Bank B2');

    const createRes = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        type: 'TRANSFER',
        accountId: bankA.id,
        toAccountId: bankB.id,
        amount: '500000',
        transactionDate: '2026-08-15T00:00:00.000Z',
      });
    const transferId = createRes.body.data.transferId;

    await request(app)
      .delete(`/api/transactions/${createRes.body.data.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(204);

    const remainingLegs = await prisma.transaction.count({ where: { transferId } });
    const remainingTransfer = await prisma.transfer.count({ where: { id: transferId } });
    expect(remainingLegs).toBe(0);
    expect(remainingTransfer).toBe(0);
  });

  it('rejects an unauthenticated request', async () => {
    if (!dbAvailable) return;
    const res = await request(app).get('/api/accounts');
    expect(res.status).toBe(401);
  });
});
