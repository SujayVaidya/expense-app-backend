/**
 * DEVELOPMENT / DEMO SEED DATA ONLY.
 *
 * Never run this against a production database — it creates a fixed demo
 * Supabase user id and wipes any existing data owned by it first. Guarded
 * below so it refuses to run when NODE_ENV=production.
 *
 * Usage: npm run seed
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// A fixed, obviously-fake UUID so re-running the seed is idempotent. Replace
// with your real Supabase user id (see .env.example) if you want the seeded
// data to show up when you log in through the actual app.
const DEMO_USER_ID = process.env.SEED_USER_ID ?? '00000000-0000-0000-0000-000000000001';

const SYSTEM_CATEGORIES: Array<{ name: string; type: 'INCOME' | 'EXPENSE'; children?: string[] }> = [
  { name: 'Salary', type: 'INCOME' },
  { name: 'Other Income', type: 'INCOME' },
  { name: 'Food', type: 'EXPENSE', children: ['Groceries', 'Restaurant', 'Delivery'] },
  { name: 'Transport', type: 'EXPENSE', children: ['Fuel', 'Taxi', 'Public Transport'] },
  { name: 'Bills', type: 'EXPENSE', children: ['Electricity', 'Internet', 'Mobile', 'Rent'] },
  { name: 'Shopping', type: 'EXPENSE', children: ['Electronics', 'Clothing', 'Household'] },
  { name: 'Entertainment', type: 'EXPENSE' },
  { name: 'Healthcare', type: 'EXPENSE' },
  { name: 'Insurance', type: 'EXPENSE' },
  { name: 'Education', type: 'EXPENSE' },
  { name: 'Investments', type: 'EXPENSE' },
  { name: 'Debt', type: 'EXPENSE' },
  { name: 'Other', type: 'EXPENSE' },
];

function rupees(amount: number): bigint {
  return BigInt(Math.round(amount * 100));
}

async function seedCategories(): Promise<Map<string, string>> {
  const idByName = new Map<string, string>();

  for (const category of SYSTEM_CATEGORIES) {
    const parent = await prisma.category.create({
      data: { userId: null, name: category.name, type: category.type },
    });
    idByName.set(category.name, parent.id);

    for (const childName of category.children ?? []) {
      const child = await prisma.category.create({
        data: { userId: null, name: childName, type: category.type, parentId: parent.id },
      });
      idByName.set(childName, child.id);
    }
  }

  return idByName;
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run seed data against NODE_ENV=production');
  }

  console.log(`Seeding demo data for user ${DEMO_USER_ID}...`);

  // Idempotent: clear any previous demo data for this user before reseeding.
  await prisma.loanPayment.deleteMany({ where: { loan: { account: { userId: DEMO_USER_ID } } } });
  await prisma.transaction.deleteMany({ where: { userId: DEMO_USER_ID } });
  await prisma.transfer.deleteMany({ where: { userId: DEMO_USER_ID } });
  await prisma.loan.deleteMany({ where: { account: { userId: DEMO_USER_ID } } });
  await prisma.creditCard.deleteMany({ where: { account: { userId: DEMO_USER_ID } } });
  await prisma.account.deleteMany({ where: { userId: DEMO_USER_ID } });
  await prisma.category.deleteMany({ where: { userId: null } });

  const categoryIdByName = await seedCategories();

  const salaryAccount = await prisma.account.create({
    data: {
      userId: DEMO_USER_ID,
      name: 'HDFC Salary Account',
      type: 'BANK',
      institution: 'HDFC Bank',
      openingBalance: rupees(150_000),
    },
  });
  const cashAccount = await prisma.account.create({
    data: { userId: DEMO_USER_ID, name: 'Cash', type: 'CASH', openingBalance: rupees(2_000) },
  });

  const hdfcCard = await prisma.account.create({
    data: {
      userId: DEMO_USER_ID,
      name: 'HDFC Credit Card',
      type: 'CREDIT_CARD',
      institution: 'HDFC Bank',
      openingBalance: 0n,
    },
  });
  await prisma.creditCard.create({
    data: {
      accountId: hdfcCard.id,
      creditLimit: rupees(150_000),
      statementDate: 3,
      paymentDueDate: 20,
      minimumPaymentPercentage: 5,
    },
  });

  const iciciCard = await prisma.account.create({
    data: {
      userId: DEMO_USER_ID,
      name: 'ICICI Credit Card',
      type: 'CREDIT_CARD',
      institution: 'ICICI Bank',
      openingBalance: 0n,
    },
  });
  await prisma.creditCard.create({
    data: {
      accountId: iciciCard.id,
      creditLimit: rupees(80_000),
      statementDate: 10,
      paymentDueDate: 28,
      minimumPaymentPercentage: 5,
    },
  });

  const loanAccount = await prisma.account.create({
    data: { userId: DEMO_USER_ID, name: 'Personal Loan', type: 'LOAN', openingBalance: 0n },
  });
  const personalLoan = await prisma.loan.create({
    data: {
      accountId: loanAccount.id,
      lender: 'HDFC Bank',
      originalPrincipal: rupees(500_000),
      interestRate: 11.5,
      tenureMonths: 36,
      emiAmount: rupees(16_490),
      emiDay: 5,
      startDate: new Date('2026-02-05T00:00:00.000Z'),
    },
  });

  // A few months of realistic transactions across accounts/categories.
  const months = [
    { year: 2026, month: 5 },
    { year: 2026, month: 6 },
    { year: 2026, month: 7 },
    { year: 2026, month: 8 },
  ];

  for (const { year, month } of months) {
    const dateInMonth = (day: number) =>
      new Date(Date.UTC(year, month - 1, day, 10, 0, 0));

    await prisma.transaction.create({
      data: {
        userId: DEMO_USER_ID,
        accountId: salaryAccount.id,
        type: 'INCOME',
        amount: rupees(120_000),
        transactionDate: dateInMonth(1),
        description: 'Monthly salary',
        categoryId: categoryIdByName.get('Salary'),
      },
    });

    await prisma.transaction.create({
      data: {
        userId: DEMO_USER_ID,
        accountId: salaryAccount.id,
        type: 'EXPENSE',
        amount: rupees(18_000),
        transactionDate: dateInMonth(3),
        merchant: 'Landlord',
        description: 'Monthly rent',
        categoryId: categoryIdByName.get('Rent'),
      },
    });

    await prisma.transaction.create({
      data: {
        userId: DEMO_USER_ID,
        accountId: hdfcCard.id,
        type: 'EXPENSE',
        amount: rupees(4_500),
        transactionDate: dateInMonth(7),
        merchant: 'BigBasket',
        categoryId: categoryIdByName.get('Groceries'),
      },
    });

    await prisma.transaction.create({
      data: {
        userId: DEMO_USER_ID,
        accountId: hdfcCard.id,
        type: 'EXPENSE',
        amount: rupees(2_200),
        transactionDate: dateInMonth(12),
        merchant: 'Swiggy',
        categoryId: categoryIdByName.get('Delivery'),
      },
    });

    await prisma.transaction.create({
      data: {
        userId: DEMO_USER_ID,
        accountId: cashAccount.id,
        type: 'EXPENSE',
        amount: rupees(600),
        transactionDate: dateInMonth(15),
        merchant: 'Auto rickshaw',
        categoryId: categoryIdByName.get('Taxi'),
      },
    });

    // A transfer paying down the HDFC credit card from the salary account —
    // must never show up as income/expense (see docs/financial-rules.md).
    const transfer = await prisma.transfer.create({
      data: {
        userId: DEMO_USER_ID,
        fromAccountId: salaryAccount.id,
        toAccountId: hdfcCard.id,
        amount: rupees(6_000),
        transferDate: dateInMonth(20),
        description: 'Credit card payment',
      },
    });
    await prisma.transaction.create({
      data: {
        userId: DEMO_USER_ID,
        accountId: salaryAccount.id,
        type: 'TRANSFER',
        amount: rupees(6_000),
        transactionDate: dateInMonth(20),
        transferId: transfer.id,
      },
    });
    await prisma.transaction.create({
      data: {
        userId: DEMO_USER_ID,
        accountId: hdfcCard.id,
        type: 'TRANSFER',
        amount: rupees(6_000),
        transactionDate: dateInMonth(20),
        transferId: transfer.id,
      },
    });

    // The personal loan's EMI, split principal/interest per the loan's schedule.
    const emiTransaction = await prisma.transaction.create({
      data: {
        userId: DEMO_USER_ID,
        accountId: salaryAccount.id,
        type: 'DEBT_PAYMENT',
        amount: rupees(16_490),
        transactionDate: dateInMonth(5),
        description: 'Personal loan EMI',
      },
    });
    await prisma.loanPayment.create({
      data: {
        loanId: personalLoan.id,
        transactionId: emiTransaction.id,
        paymentDate: dateInMonth(5),
        principal: rupees(11_800),
        interest: rupees(4_690),
      },
    });
  }

  console.log('Seed complete.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
