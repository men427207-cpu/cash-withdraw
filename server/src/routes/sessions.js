const express = require('express');
const router = express.Router();
const prisma = require('../lib/prisma');

const METHOD_KEYS = ['cash', 'instapay', 'vodafone', 'fawry'];
const TRANSACTION_TYPES = new Set(['withdrawal', 'deposit', 'transfer', 'expense']);

function getTodayDateString(date = new Date()) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 10);
}

function parseId(value) {
  return Number.parseInt(value, 10);
}

function createEmptyBalances() {
  return {
    cash: 0,
    instapay: 0,
    vodafone: 0,
    fawry: 0,
  };
}

function computeBalances(session, transactions = session.transactions || []) {
  const balances = {
    cash: session.initialCash,
    instapay: session.initialInstaPay,
    vodafone: session.initialVodafone,
    fawry: session.initialFawry,
  };

  for (const transaction of transactions) {
    if (!METHOD_KEYS.includes(transaction.paymentMethod)) {
      continue;
    }

    if (transaction.type === "deposit") {
      balances[transaction.paymentMethod] += transaction.amount;
    } else if (transaction.type === "withdrawal" || transaction.type === "expense") {
      balances[transaction.paymentMethod] -= transaction.amount;
    } else if (transaction.type === "transfer") {
      balances[transaction.paymentMethod] -= transaction.amount;
      const transferFee = Number(transaction.fee || 0);

      if (transaction.toMethod && METHOD_KEYS.includes(transaction.toMethod)) {
        balances[transaction.toMethod] += transaction.amount + transferFee;
      }
    }
  }

  return {
    ...balances,
    total: METHOD_KEYS.reduce((sum, key) => sum + balances[key], 0),
  };
}

function buildSessionPayload(session) {
  const balances = computeBalances(session, session.transactions || []);
  let totalWithdrawals = 0;
  let totalDeposits = 0;
  let totalTransfers = 0;
  let totalExpenses = 0;
  let totalFees = 0;

  for (const transaction of session.transactions || []) {
    if (transaction.type === "withdrawal") {
      totalWithdrawals += transaction.amount;
    } else if (transaction.type === "deposit") {
      totalDeposits += transaction.amount;
    } else if (transaction.type === "transfer") {
      totalTransfers += transaction.amount;
    } else if (transaction.type === "expense") {
      totalExpenses += transaction.amount;
    }

    if (transaction.type === "transfer" && transaction.fee) {
      totalFees += transaction.fee;
    }
  }

  return {
    ...session,
    balances,
    summary: {
      startingBalance:
        session.initialCash +
        session.initialInstaPay +
        session.initialVodafone +
        session.initialFawry,
      currentBalance: balances.total,
      difference:
        balances.total -
        (session.initialCash +
          session.initialInstaPay +
          session.initialVodafone +
          session.initialFawry),
      totalWithdrawals,
      totalDeposits,
      totalTransfers,
      totalExpenses,
      totalFees,
      transactionCount: session.transactions?.length || 0,
    },
  };
}

async function getPreviousBalances(date) {
  const previousSession = await prisma.dailySession.findFirst({
    where: {
      date: {
        lt: date,
      },
    },
    orderBy: { date: "desc" },
    include: { transactions: { orderBy: { createdAt: "asc" } } },
  });

  if (!previousSession) {
    return createEmptyBalances();
  }

  return computeBalances(previousSession, previousSession.transactions);
}

router.get("/", async (req, res) => {
  try {
    const sessions = await prisma.dailySession.findMany({
      orderBy: { date: "desc" },
      include: { transactions: { orderBy: { createdAt: "desc" } } },
    });

    res.json(sessions.map(buildSessionPayload));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get("/today", async (req, res) => {
  try {
    const today = getTodayDateString();
    const session = await prisma.dailySession.findUnique({
      where: { date: today },
      include: { transactions: { orderBy: { createdAt: "desc" } } },
    });

    if (!session) {
      return res.json(null);
    }

    res.json(buildSessionPayload(session));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get("/previous-balances", async (req, res) => {
  try {
    const date = req.query.date || getTodayDateString();
    const balances = await getPreviousBalances(date);
    res.json(balances);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post("/", async (req, res) => {
  try {
    const {
      date = getTodayDateString(),
      initialCash,
      initialInstaPay,
      initialVodafone,
      initialFawry,
      carryForward = false,
    } = req.body;

    const existing = await prisma.dailySession.findUnique({
      where: { date },
    });

    if (existing) {
      return res.status(409).json({ error: "يوجد جلسة بالفعل لهذا اليوم" });
    }

    const previousBalances = carryForward
      ? await getPreviousBalances(date)
      : createEmptyBalances();

    const session = await prisma.dailySession.create({
      data: {
        date,
        initialCash: initialCash ?? previousBalances.cash,
        initialInstaPay: initialInstaPay ?? previousBalances.instapay,
        initialVodafone: initialVodafone ?? previousBalances.vodafone,
        initialFawry: initialFawry ?? previousBalances.fawry,
      },
      include: { transactions: { orderBy: { createdAt: "desc" } } },
    });

    res.status(201).json(buildSessionPayload(session));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const sessionId = parseId(req.params.id);
    const { initialCash, initialInstaPay, initialVodafone, initialFawry } =
      req.body;

    const session = await prisma.dailySession.update({
      where: { id: sessionId },
      data: {
        ...(initialCash !== undefined ? { initialCash } : {}),
        ...(initialInstaPay !== undefined ? { initialInstaPay } : {}),
        ...(initialVodafone !== undefined ? { initialVodafone } : {}),
        ...(initialFawry !== undefined ? { initialFawry } : {}),
      },
      include: { transactions: { orderBy: { createdAt: "desc" } } },
    });

    res.json(buildSessionPayload(session));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get("/:id/transactions", async (req, res) => {
  try {
    const sessionId = parseId(req.params.id);
    const session = await prisma.dailySession.findUnique({
      where: { id: sessionId },
      include: { transactions: { orderBy: { createdAt: "desc" } } },
    });

    if (!session) {
      return res.status(404).json({ error: "الجلسة غير موجودة" });
    }

    res.json(session.transactions);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get("/:id/balances", async (req, res) => {
  try {
    const sessionId = parseId(req.params.id);
    const session = await prisma.dailySession.findUnique({
      where: { id: sessionId },
      include: { transactions: { orderBy: { createdAt: "asc" } } },
    });

    if (!session) {
      return res.status(404).json({ error: "الجلسة غير موجودة" });
    }

    res.json(buildSessionPayload(session).balances);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post("/:id/transactions", async (req, res) => {
  try {
    const sessionId = parseId(req.params.id);
    const { type, amount, paymentMethod, toMethod, fee, note } = req.body;
    const numericAmount = Number(amount);
    const numericFee = Number(fee ?? 0);

    if (!TRANSACTION_TYPES.has(type)) {
      return res.status(400).json({ error: "نوع العملية غير صحيح" });
    }

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ error: "المبلغ يجب أن يكون أكبر من صفر" });
    }

    if (!Number.isFinite(numericFee) || numericFee < 0) {
      return res.status(400).json({ error: "الرسوم يجب أن تكون صفر أو أكبر" });
    }

    if (!METHOD_KEYS.includes(paymentMethod)) {
      return res.status(400).json({ error: "طريقة الدفع غير صحيحة" });
    }

    if (type === "transfer") {
      if (!METHOD_KEYS.includes(toMethod)) {
        return res
          .status(400)
          .json({ error: "يجب تحديد طريقة الاستلام للتحويل" });
      }

      if (paymentMethod === toMethod) {
        return res
          .status(400)
          .json({ error: "لا يمكن التحويل لنفس طريقة الدفع" });
      }
    }

    const session = await prisma.dailySession.findUnique({
      where: { id: sessionId },
      include: { transactions: { orderBy: { createdAt: "asc" } } },
    });

    if (!session) {
      return res.status(404).json({ error: "الجلسة غير موجودة" });
    }

    const balances = computeBalances(session, session.transactions);
    if (
      (type === "withdrawal" || type === "transfer" || type === "expense") &&
      balances[paymentMethod] < numericAmount
    ) {
      return res.status(400).json({
        error: `الرصيد غير كافٍ. الرصيد الحالي: ${balances[paymentMethod].toFixed(2)} ج.م`,
      });
    }

    const transaction = await prisma.transaction.create({
      data: {
        type,
        amount: numericAmount,
        paymentMethod,
        toMethod: type === "transfer" ? toMethod : null,
        fee: type === "transfer" ? numericFee : 0,
        note: note?.trim() || null,
        sessionId,
      },
    });

    const updatedSession = await prisma.dailySession.findUnique({
      where: { id: sessionId },
      include: { transactions: { orderBy: { createdAt: "desc" } } },
    });

    res
      .status(201)
      .json({ transaction, ...buildSessionPayload(updatedSession) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id/summary', async (req, res) => {
  try {
    const sessionId = parseId(req.params.id);
    const session = await prisma.dailySession.findUnique({
      where: { id: sessionId },
      include: { transactions: { orderBy: { createdAt: 'asc' } } },
    });

    if (!session) {
      return res.status(404).json({ error: 'الجلسة غير موجودة' });
    }

    res.json(buildSessionPayload(session).summary);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const sessionId = parseId(req.params.id);
    await prisma.dailySession.delete({
      where: { id: sessionId },
    });

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
