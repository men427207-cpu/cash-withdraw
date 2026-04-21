const express = require('express');
const router = express.Router();
const prisma = require('../lib/prisma');

const METHOD_KEYS = ['cash', 'instapay', 'vodafone', 'fawry'];
const TRANSACTION_TYPES = new Set([
  "withdrawal",
  "deposit",
  "transfer",
  "expense",
]);

function parseId(value) {
  return Number.parseInt(value, 10);
}

function createInitialBalances(session) {
  return {
    cash: session.initialCash,
    vodafone: session.initialVodafone,
    instapay: session.initialInstaPay,
    fawry: session.initialFawry,
  };
}

function computeBalances(session, transactions = session.transactions || []) {
  const balances = createInitialBalances(session);

  for (const transaction of transactions) {
    if (!METHOD_KEYS.includes(transaction.paymentMethod)) {
      continue;
    }

    if (transaction.type === "deposit") {
      balances[transaction.paymentMethod] += transaction.amount;
    } else if (
      transaction.type === "withdrawal" ||
      transaction.type === "expense"
    ) {
      balances[transaction.paymentMethod] -= transaction.amount;
    } else if (transaction.type === "transfer") {
      balances[transaction.paymentMethod] -= transaction.amount;
      const transferFee = Number(transaction.fee || 0);

      if (transaction.toMethod && METHOD_KEYS.includes(transaction.toMethod)) {
        balances[transaction.toMethod] += transaction.amount + transferFee;
      }
    }
  }

  return balances;
}

function isValidMethod(method) {
  return METHOD_KEYS.includes(method);
}

function buildVirtualTransactions(transactions, replacement) {
  return transactions
    .filter((transaction) => transaction.id !== replacement.id)
    .concat(replacement)
    .sort(
      (left, right) => new Date(left.createdAt) - new Date(right.createdAt),
    );
}

router.put("/:id", async (req, res) => {
  try {
    const transactionId = parseId(req.params.id);
    const { type, amount, paymentMethod, toMethod, fee, note } = req.body;

    const existing = await prisma.transaction.findUnique({
      where: { id: transactionId },
    });

    if (!existing) {
      return res.status(404).json({ error: "المعاملة غير موجودة" });
    }

    const updatedType = type ?? existing.type;
    const updatedAmount =
      amount !== undefined ? Number(amount) : existing.amount;
    const updatedFee =
      fee !== undefined ? Number(fee) : Number(existing.fee || 0);
    const updatedMethod = paymentMethod ?? existing.paymentMethod;
    const updatedToMethod =
      updatedType === "transfer" ? (toMethod ?? existing.toMethod) : null;

    if (!TRANSACTION_TYPES.has(updatedType)) {
      return res.status(400).json({ error: "نوع العملية غير صحيح" });
    }

    if (!Number.isFinite(updatedAmount) || updatedAmount <= 0) {
      return res.status(400).json({ error: "المبلغ يجب أن يكون أكبر من صفر" });
    }

    if (!Number.isFinite(updatedFee) || updatedFee < 0) {
      return res.status(400).json({ error: "الرسوم يجب أن تكون صفر أو أكبر" });
    }

    if (!isValidMethod(updatedMethod)) {
      return res.status(400).json({ error: "طريقة الدفع غير صحيحة" });
    }

    if (updatedType === "transfer") {
      if (!isValidMethod(updatedToMethod)) {
        return res
          .status(400)
          .json({ error: "يجب تحديد طريقة الاستلام للتحويل" });
      }

      if (updatedMethod === updatedToMethod) {
        return res
          .status(400)
          .json({ error: "لا يمكن التحويل لنفس طريقة الدفع" });
      }
    }

    const session = await prisma.dailySession.findUnique({
      where: { id: existing.sessionId },
      include: { transactions: { orderBy: { createdAt: "asc" } } },
    });

    if (!session) {
      return res.status(404).json({ error: "الجلسة غير موجودة" });
    }

    const replacement = {
      ...existing,
      type: updatedType,
      amount: updatedAmount,
      fee: updatedType === "transfer" ? updatedFee : 0,
      paymentMethod: updatedMethod,
      toMethod: updatedType === "transfer" ? updatedToMethod : null,
      note: note !== undefined ? note?.trim() || null : existing.note,
    };

    const projectedTransactions = buildVirtualTransactions(
      session.transactions,
      replacement,
    );
    const projectedBalances = computeBalances(session, projectedTransactions);

    if (
      (updatedType === "withdrawal" ||
        updatedType === "transfer" ||
        updatedType === "expense") &&
      projectedBalances[updatedMethod] < 0
    ) {
      return res.status(400).json({ error: "الرصيد غير كافٍ بعد التعديل" });
    }

    const transaction = await prisma.transaction.update({
      where: { id: transactionId },
      data: {
        type: updatedType,
        amount: updatedAmount,
        fee: updatedType === "transfer" ? updatedFee : 0,
        paymentMethod: updatedMethod,
        toMethod: updatedType === "transfer" ? updatedToMethod : null,
        note: replacement.note,
      },
    });

    const updatedSession = await prisma.dailySession.findUnique({
      where: { id: existing.sessionId },
      include: { transactions: { orderBy: { createdAt: "desc" } } },
    });

    res.json({
      transaction,
      balances: computeBalances(updatedSession, updatedSession.transactions),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const transactionId = parseId(req.params.id);

    const existing = await prisma.transaction.findUnique({
      where: { id: transactionId },
    });

    if (!existing) {
      return res.status(404).json({ error: 'المعاملة غير موجودة' });
    }

    await prisma.transaction.delete({
      where: { id: transactionId },
    });

    const session = await prisma.dailySession.findUnique({
      where: { id: existing.sessionId },
      include: { transactions: { orderBy: { createdAt: 'asc' } } },
    });

    res.json({ success: true, balances: computeBalances(session, session.transactions) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
