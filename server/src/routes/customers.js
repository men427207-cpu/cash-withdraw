const express = require('express')
const router = express.Router()
const prisma = require('../lib/prisma')

const TRANSACTION_TYPES = new Set(['withdrawal', 'deposit'])

function parseId(value) {
  return Number.parseInt(value, 10)
}

function normalizePhoneNumber(value = '') {
  const normalized = String(value).replace(/[^0-9+]/g, '')

  if (normalized.startsWith('00')) {
    return `+${normalized.slice(2)}`
  }

  if (normalized.startsWith('+')) {
    return normalized
  }

  return normalized
}

function isValidPhoneNumber(phoneNumber) {
  const digitsOnly = String(phoneNumber || '').replace(/[^0-9]/g, '')
  return digitsOnly.length >= 10 && digitsOnly.length <= 15
}

function toNumericAmount(value) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : Number.NaN
}

function sanitizeCustomerPayload(payload) {
  return {
    fullName: String(payload.fullName || '').trim(),
    phoneNumber: normalizePhoneNumber(payload.phoneNumber || ''),
    notes: payload.notes === undefined || payload.notes === null ? null : String(payload.notes).trim() || null,
  }
}

function validateCustomerPayload(payload, isPartial = false) {
  const errors = []

  if (!isPartial || payload.fullName !== undefined) {
    if (!payload.fullName || !String(payload.fullName).trim()) {
      errors.push('اسم العميل مطلوب')
    }
  }

  if (!isPartial || payload.phoneNumber !== undefined) {
    const phone = normalizePhoneNumber(payload.phoneNumber || '')
    if (!isValidPhoneNumber(phone)) {
      errors.push('رقم الهاتف غير صالح')
    }
  }

  return errors
}

function validateTransactionPayload(payload) {
  const errors = []
  const type = String(payload.type || '').toLowerCase()
  const amount = toNumericAmount(payload.amount)

  if (!TRANSACTION_TYPES.has(type)) {
    errors.push('نوع المعاملة يجب أن يكون إيداعًا أو سحبًا')
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    errors.push('المبلغ يجب أن يكون رقمًا أكبر من صفر')
  }

  return errors
}

function summarizeTransactions(transactions = []) {
  const totals = transactions.reduce(
    (accumulator, transaction) => {
      if (transaction.type === 'deposit') {
        accumulator.totalDeposits += Number(transaction.amount || 0)
      } else if (transaction.type === 'withdrawal') {
        accumulator.totalWithdrawals += Number(transaction.amount || 0)
      }

      return accumulator
    },
    {
      totalDeposits: 0,
      totalWithdrawals: 0,
    },
  )

  const netBalance = totals.totalDeposits - totals.totalWithdrawals

  return {
    ...totals,
    netBalance,
    balanceAmount: Math.abs(netBalance),
    balanceStatus: netBalance > 0 ? 'creditor' : netBalance < 0 ? 'debtor' : 'neutral',
  }
}

function serializeTransaction(transaction) {
  return {
    id: transaction.id,
    type: transaction.type,
    amount: transaction.amount,
    note: transaction.note,
    createdAt: transaction.createdAt,
    updatedAt: transaction.updatedAt,
  }
}

function serializeCustomer(customer, includeTransactions = false) {
  const transactions = customer.transactions || []
  const summary = summarizeTransactions(transactions)

  return {
    id: customer.id,
    fullName: customer.fullName,
    phoneNumber: customer.phoneNumber,
    notes: customer.notes,
    createdAt: customer.createdAt,
    updatedAt: customer.updatedAt,
    totalDeposits: summary.totalDeposits,
    totalWithdrawals: summary.totalWithdrawals,
    netBalance: summary.netBalance,
    balanceAmount: summary.balanceAmount,
    balanceStatus: summary.balanceStatus,
    transactionsCount: transactions.length,
    lastTransactionAt: transactions[0]?.createdAt || null,
    ...(includeTransactions
      ? {
          transactions: transactions.map(serializeTransaction),
        }
      : {}),
  }
}

router.get('/', async (req, res) => {
  try {
    const customers = await prisma.customerAccount.findMany({
      orderBy: [
        { fullName: 'asc' },
        { id: 'asc' },
      ],
      include: {
        transactions: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            type: true,
            amount: true,
            createdAt: true,
          },
        },
      },
    })

    res.json(customers.map((customer) => serializeCustomer(customer)))
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

router.get('/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id)
    const customer = await prisma.customerAccount.findUnique({
      where: { id },
      include: {
        transactions: {
          orderBy: { createdAt: 'desc' },
        },
      },
    })

    if (!customer) {
      return res.status(404).json({ error: 'العميل غير موجود' })
    }

    res.json(serializeCustomer(customer, true))
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

router.post('/', async (req, res) => {
  try {
    const errors = validateCustomerPayload(req.body, false)
    if (errors.length) {
      return res.status(400).json({ error: errors.join(' | ') })
    }

    const payload = sanitizeCustomerPayload(req.body)
    const customer = await prisma.customerAccount.create({
      data: {
        ...payload,
        // Legacy columns are still non-null in existing SQLite databases.
        balanceStatus: 'debit',
        balanceAmount: 0,
      },
    })

    res.status(201).json({
      ...customer,
      totalDeposits: 0,
      totalWithdrawals: 0,
      netBalance: 0,
      balanceAmount: 0,
      balanceStatus: 'neutral',
      transactionsCount: 0,
      transactions: [],
    })
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'رقم الهاتف مستخدم بالفعل لعميل آخر' })
    }

    res.status(500).json({ error: error.message })
  }
})

router.post('/:id/transactions', async (req, res) => {
  try {
    const id = parseId(req.params.id)
    const customer = await prisma.customerAccount.findUnique({
      where: { id },
    })

    if (!customer) {
      return res.status(404).json({ error: 'العميل غير موجود' })
    }

    const errors = validateTransactionPayload(req.body)
    if (errors.length) {
      return res.status(400).json({ error: errors.join(' | ') })
    }

    const transaction = await prisma.customerTransaction.create({
      data: {
        customerAccountId: id,
        type: String(req.body.type).toLowerCase(),
        amount: toNumericAmount(req.body.amount),
        note: req.body.note === undefined || req.body.note === null ? null : String(req.body.note).trim() || null,
      },
    })

    res.status(201).json({
      transaction: serializeTransaction(transaction),
      success: true,
    })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

// Edit a customer transaction
router.put('/:customerId/transactions/:transactionId', async (req, res) => {
  try {
    const customerId = parseId(req.params.customerId)
    const transactionId = parseId(req.params.transactionId)

    const customer = await prisma.customerAccount.findUnique({ where: { id: customerId } })
    if (!customer) {
      return res.status(404).json({ error: 'العميل غير موجود' })
    }

    const transaction = await prisma.customerTransaction.findUnique({ where: { id: transactionId } })
    if (!transaction || transaction.customerAccountId !== customerId) {
      return res.status(404).json({ error: 'المعاملة غير موجودة لهذا العميل' })
    }

    const type = String(req.body.type || '').toLowerCase()
    const amount = toNumericAmount(req.body.amount)
    const note = req.body.note === undefined || req.body.note === null ? null : String(req.body.note).trim() || null

    if (!TRANSACTION_TYPES.has(type)) {
      return res.status(400).json({ error: 'نوع المعاملة يجب أن يكون إيداعًا أو سحبًا' })
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'المبلغ يجب أن يكون رقمًا أكبر من صفر' })
    }

    const updated = await prisma.customerTransaction.update({
      where: { id: transactionId },
      data: { type, amount, note },
    })

    res.json({ transaction: serializeTransaction(updated), success: true })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

// Delete a customer transaction
router.delete('/:customerId/transactions/:transactionId', async (req, res) => {
  try {
    const customerId = parseId(req.params.customerId)
    const transactionId = parseId(req.params.transactionId)

    const customer = await prisma.customerAccount.findUnique({ where: { id: customerId } })
    if (!customer) {
      return res.status(404).json({ error: 'العميل غير موجود' })
    }

    const transaction = await prisma.customerTransaction.findUnique({ where: { id: transactionId } })
    if (!transaction || transaction.customerAccountId !== customerId) {
      return res.status(404).json({ error: 'المعاملة غير موجودة لهذا العميل' })
    }

    await prisma.customerTransaction.delete({ where: { id: transactionId } })
    res.json({ success: true })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

router.put('/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id)

    const exists = await prisma.customerAccount.findUnique({ where: { id } })
    if (!exists) {
      return res.status(404).json({ error: 'العميل غير موجود' })
    }

    const errors = validateCustomerPayload(req.body, false)
    if (errors.length) {
      return res.status(400).json({ error: errors.join(' | ') })
    }

    const payload = sanitizeCustomerPayload(req.body)
    const customer = await prisma.customerAccount.update({
      where: { id },
      data: payload,
    })

    res.json({
      ...customer,
      totalDeposits: 0,
      totalWithdrawals: 0,
      netBalance: 0,
      balanceAmount: 0,
      balanceStatus: 'neutral',
    })
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'رقم الهاتف مستخدم بالفعل لعميل آخر' })
    }

    res.status(500).json({ error: error.message })
  }
})

router.delete('/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id)

    const exists = await prisma.customerAccount.findUnique({ where: { id } })
    if (!exists) {
      return res.status(404).json({ error: 'العميل غير موجود' })
    }

    await prisma.customerAccount.delete({ where: { id } })
    res.json({ success: true })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

module.exports = router
