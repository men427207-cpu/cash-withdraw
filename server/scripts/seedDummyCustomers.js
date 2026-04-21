const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const DUMMY_CUSTOMERS = [
  { fullName: 'أحمد مصطفى', phoneNumber: '+201000000101', notes: 'عميل تجريبي 1' },
  { fullName: 'منى خالد', phoneNumber: '+201000000102', notes: 'عميل تجريبي 2' },
  { fullName: 'محمد السيد', phoneNumber: '+201000000103', notes: 'عميل تجريبي 3' },
  { fullName: 'سارة حسن', phoneNumber: '+201000000104', notes: 'عميل تجريبي 4' },
  { fullName: 'عمر ياسر', phoneNumber: '+201000000105', notes: 'عميل تجريبي 5' },
  { fullName: 'هدى علي', phoneNumber: '+201000000106', notes: 'عميل تجريبي 6' },
  { fullName: 'خالد فؤاد', phoneNumber: '+201000000107', notes: 'عميل تجريبي 7' },
  { fullName: 'ياسمين جمال', phoneNumber: '+201000000108', notes: 'عميل تجريبي 8' },
  { fullName: 'نور الدين', phoneNumber: '+201000000109', notes: 'عميل تجريبي 9' },
  { fullName: 'ريم أشرف', phoneNumber: '+201000000110', notes: 'عميل تجريبي 10' },
];

function randomAmount(min, max) {
  return Number((Math.random() * (max - min) + min).toFixed(2));
}

function randomType() {
  return Math.random() > 0.5 ? 'deposit' : 'withdrawal';
}

async function seedCustomer(customerData) {
  const customer = await prisma.customerAccount.upsert({
    where: { phoneNumber: customerData.phoneNumber },
    update: {
      fullName: customerData.fullName,
      notes: customerData.notes,
    },
    create: {
      fullName: customerData.fullName,
      phoneNumber: customerData.phoneNumber,
      notes: customerData.notes,
      // Compatibility with legacy non-null columns.
      balanceStatus: 'debit',
      balanceAmount: 0,
    },
  });

  const existingCount = await prisma.customerTransaction.count({
    where: { customerAccountId: customer.id },
  });

  if (existingCount > 0) {
    return { customer, createdTransactions: 0, skippedTransactions: true };
  }

  const transactionsToCreate = Array.from({ length: 3 }).map((_, index) => ({
    customerAccountId: customer.id,
    type: randomType(),
    amount: randomAmount(120, 2500),
    note: `معاملة تجريبية رقم ${index + 1}`,
  }));

  await prisma.customerTransaction.createMany({
    data: transactionsToCreate,
  });

  return { customer, createdTransactions: transactionsToCreate.length, skippedTransactions: false };
}

async function main() {
  const results = [];

  for (const customerData of DUMMY_CUSTOMERS) {
    const result = await seedCustomer(customerData);
    results.push(result);
  }

  const createdTransactions = results.reduce((sum, item) => sum + item.createdTransactions, 0);
  const customersCount = await prisma.customerAccount.count();

  console.log('Dummy customers seed completed.');
  console.log(`Target customers processed: ${DUMMY_CUSTOMERS.length}`);
  console.log(`Transactions created in this run: ${createdTransactions}`);
  console.log(`Total customers in DB: ${customersCount}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
