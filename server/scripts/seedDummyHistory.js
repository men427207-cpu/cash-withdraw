const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const METHOD_KEYS = ['cash', 'instapay', 'vodafone', 'fawry'];
const TRANSACTION_TYPES = ['withdrawal', 'deposit', 'transfer'];

function toDateKey(date) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 10);
}

function randomInRange(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickRandom(list) {
  return list[randomInRange(0, list.length - 1)];
}

function pickDifferentMethod(sourceMethod) {
  const options = METHOD_KEYS.filter((method) => method !== sourceMethod);
  return pickRandom(options);
}

function createInitialBalances() {
  return {
    cash: randomInRange(2500, 12000),
    instapay: randomInRange(800, 5000),
    vodafone: randomInRange(600, 3500),
    fawry: randomInRange(300, 2800),
  };
}

async function createDayData(dayOffset) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - dayOffset);
  const dateKey = toDateKey(date);

  const existing = await prisma.dailySession.findUnique({ where: { date: dateKey } });
  if (existing) {
    return { date: dateKey, created: false };
  }

  const initial = createInitialBalances();
  const session = await prisma.dailySession.create({
    data: {
      date: dateKey,
      initialCash: initial.cash,
      initialInstaPay: initial.instapay,
      initialVodafone: initial.vodafone,
      initialFawry: initial.fawry,
    },
  });

  const runningBalances = {
    cash: initial.cash,
    instapay: initial.instapay,
    vodafone: initial.vodafone,
    fawry: initial.fawry,
  };

  const txCount = randomInRange(5, 9);
  for (let i = 0; i < txCount; i += 1) {
    const createdAt = new Date(date);
    createdAt.setHours(randomInRange(9, 22), randomInRange(0, 59), randomInRange(0, 59), 0);

    let type = pickRandom(TRANSACTION_TYPES);
    let paymentMethod = pickRandom(METHOD_KEYS);
    let toMethod = null;
    let amount = 0;

    if (type === 'deposit') {
      amount = randomInRange(50, 900);
      runningBalances[paymentMethod] += amount;
    }

    if (type === 'withdrawal') {
      if (runningBalances[paymentMethod] < 60) {
        type = 'deposit';
        amount = randomInRange(80, 700);
        runningBalances[paymentMethod] += amount;
      } else {
        const cap = Math.max(60, Math.floor(runningBalances[paymentMethod] * 0.4));
        amount = randomInRange(50, Math.min(cap, 1200));
        runningBalances[paymentMethod] -= amount;
      }
    }

    if (type === 'transfer') {
      if (runningBalances[paymentMethod] < 60) {
        type = 'deposit';
        amount = randomInRange(80, 700);
        runningBalances[paymentMethod] += amount;
      } else {
        toMethod = pickDifferentMethod(paymentMethod);
        const cap = Math.max(60, Math.floor(runningBalances[paymentMethod] * 0.35));
        amount = randomInRange(40, Math.min(cap, 900));
        runningBalances[paymentMethod] -= amount;
        runningBalances[toMethod] += amount;
      }
    }

    await prisma.transaction.create({
      data: {
        type,
        amount,
        paymentMethod,
        toMethod,
        note: `Dummy ${type} #${i + 1}`,
        createdAt,
        sessionId: session.id,
      },
    });
  }

  return { date: dateKey, created: true };
}

async function main() {
  const results = [];

  for (let dayOffset = 1; dayOffset <= 10; dayOffset += 1) {
    // Generate historical days only so today's workflow remains untouched.
    const result = await createDayData(dayOffset);
    results.push(result);
  }

  const created = results.filter((entry) => entry.created).map((entry) => entry.date);
  const skipped = results.filter((entry) => !entry.created).map((entry) => entry.date);

  console.log('Dummy history generation completed.');
  console.log(`Created: ${created.length} day(s)`);
  if (created.length) {
    console.log(`Created dates: ${created.join(', ')}`);
  }

  console.log(`Skipped (already existed): ${skipped.length} day(s)`);
  if (skipped.length) {
    console.log(`Skipped dates: ${skipped.join(', ')}`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
