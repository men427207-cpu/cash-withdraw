
  import { useEffect, useMemo, useState } from 'react'
  import { api } from './services/api'
  import { shareCustomerReportViaWhatsApp } from './services/customerWhatsAppShare'
  import './CustomerAccountsPage.css'

  // Edit transaction state
  // ...existing code for edit/delete transaction handlers...

const EMPTY_CUSTOMER_FORM = {
  fullName: '',
  phoneNumber: '',
  notes: '',
}

const EMPTY_TRANSACTION_FORM = {
  type: '',
  amount: '',
  note: '',
}

const FLASH_KEY = 'customerAccounts.flashMessage'

function formatMoney(amount) {
  const formatter = new Intl.NumberFormat('ar-EG', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  })

  return `${formatter.format(Number(amount || 0))} ج.م`
}

function formatSignedMoney(amount) {
  const formatter = new Intl.NumberFormat('ar-EG', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
    signDisplay: 'always',
  })

  return `${formatter.format(Number(amount || 0))} ج.م`
}

function formatDateTime(value) {
  return new Intl.DateTimeFormat('ar-EG', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

function formatDateKey(value) {
  const parsedDate = new Date(value)

  if (Number.isNaN(parsedDate.getTime())) {
    return ''
  }

  const localDate = new Date(parsedDate.getTime() - parsedDate.getTimezoneOffset() * 60000)
  return localDate.toISOString().slice(0, 10)
}

function normalizeArabicDigits(value) {
  return String(value)
    .replace(/[٠١٢٣٤٥٦٧٨٩]/g, (digit) => String(digit.charCodeAt(0) - 1632))
    .replace(/٫/g, '.')
    .replace(/٬/g, ',')
}

function normalizeMoneyInput(value) {
  return normalizeArabicDigits(value).replace(/,/g, '').trim()
}

function normalizePhoneInput(value) {
  return String(value).replace(/[^0-9+]/g, '')
}

function ensureInternationalPhone(phoneNumber, defaultCountryCode = '+20') {
  const normalized = normalizePhoneInput(phoneNumber)
  const cleanCode = String(defaultCountryCode || '+20').replace(/[^0-9+]/g, '')

  if (!normalized) {
    return ''
  }

  if (normalized.startsWith('00')) {
    return `+${normalized.slice(2)}`
  }

  if (normalized.startsWith('+')) {
    return normalized
  }

  if (normalized.startsWith('0')) {
    return `${cleanCode}${normalized.slice(1)}`
  }

  return `${cleanCode}${normalized}`
}

function isValidPhoneNumber(phoneNumber) {
  const digitsOnly = String(phoneNumber || '').replace(/[^0-9]/g, '')
  return digitsOnly.length >= 10 && digitsOnly.length <= 15
}

function parsePositiveAmount(value) {
  const parsed = Number(normalizeMoneyInput(value))
  return Number.isFinite(parsed) ? parsed : Number.NaN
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

function getCustomerStatusLabel(balanceStatus) {
  if (balanceStatus === 'creditor') {
    return 'دائن'
  }

  if (balanceStatus === 'debtor') {
    return 'مدين'
  }

  return 'متوازن'
}

function getCustomerStatusClass(balanceStatus) {
  if (balanceStatus === 'creditor') {
    return 'is-creditor'
  }

  if (balanceStatus === 'debtor') {
    return 'is-debtor'
  }

  return 'is-neutral'
}

function getTransactionTypeLabel(type) {
  return type === 'deposit' ? 'إيداع' : 'سحب'
}

function getTransactionTypeClass(type) {
  return type === 'deposit' ? 'is-deposit' : 'is-withdrawal'
}

function trimTrailingSlashes(pathname) {
  let value = pathname || '/'

  while (value.length > 1 && value.endsWith('/')) {
    value = value.slice(0, -1)
  }

  return value
}

function parseRoute(pathname) {
  const normalizedPath = trimTrailingSlashes(pathname)
  const segments = normalizedPath.split('/').filter(Boolean)

  if (segments.length === 1 && segments[0] === 'customers') {
    return { view: 'list' }
  }

  if (segments.length === 2 && segments[0] === 'customers' && segments[1] === 'new') {
    return { view: 'create-customer' }
  }

  if (segments.length === 4 && segments[0] === 'customers' && segments[2] === 'transactions' && segments[3] === 'new') {
    return { view: 'create-transaction', customerId: Number(segments[1]) }
  }

  if (segments.length === 2 && segments[0] === 'customers') {
    return { view: 'details', customerId: Number(segments[1]) }
  }

  return { view: 'list' }
}

function setFlashMessage(message) {
  window.sessionStorage.setItem(FLASH_KEY, message)
}

function consumeFlashMessage() {
  const message = window.sessionStorage.getItem(FLASH_KEY)

  if (message) {
    window.sessionStorage.removeItem(FLASH_KEY)
  }

  return message || ''
}

function navigate(path, flashMessage = '') {
  if (flashMessage) {
    setFlashMessage(flashMessage)
  }

  window.location.assign(path)
}

function SummaryCard({ label, value, tone, caption }) {
  return (
    <article className={`summary-card ${tone || ''}`}>
      <span className="summary-card__label">{label}</span>
      <strong className="summary-card__value">{value}</strong>
      {caption ? <span className="summary-card__caption">{caption}</span> : null}
    </article>
  )
}

function StatusPill({ balanceStatus }) {
  return <span className={`status-pill ${getCustomerStatusClass(balanceStatus)}`}>{getCustomerStatusLabel(balanceStatus)}</span>
}

function SectionHeader({ title, description, action }) {
  return (
    <div className="section-header">
      <div>
        <h2>{title}</h2>
        {description ? <p>{description}</p> : null}
      </div>
      {action}
    </div>
  )
}

function EmptyState({ message, action }) {
  return (
    <div className="empty-state">
      <p>{message}</p>
      {action}
    </div>
  )
}

function FlashBanner({ message, tone = 'success' }) {
  if (!message) {
    return null
  }

  return <div className={`flash-banner flash-banner--${tone}`}>{message}</div>
}

export default function CustomerAccountsPage() {
  const route = useMemo(() => parseRoute(window.location.pathname), [])
  const [customers, setCustomers] = useState([])
  const [customer, setCustomer] = useState(null)
  const [customerSearchQuery, setCustomerSearchQuery] = useState('')
  const [transactionDateSearch, setTransactionDateSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [toast, setToast] = useState('')
  const [sharingCustomerId, setSharingCustomerId] = useState(null)
  const [customerForm, setCustomerForm] = useState(EMPTY_CUSTOMER_FORM)
  const [transactionForm, setTransactionForm] = useState(EMPTY_TRANSACTION_FORM)

  // Edit/delete transaction state and handlers
  const [editingTransaction, setEditingTransaction] = useState(null)
  const [editTransactionForm, setEditTransactionForm] = useState(EMPTY_TRANSACTION_FORM)
  const [editFormError, setEditFormError] = useState('')

  function handleEditTransaction(transaction) {
    setEditingTransaction(transaction)
    setEditTransactionForm({
      type: transaction.type,
      amount: String(transaction.amount),
      note: transaction.note || '',
    })
    setEditFormError('')
  }

  function handleEditTransactionCancel() {
    setEditingTransaction(null)
    setEditFormError('')
  }

  async function handleEditTransactionSave(event) {
    event.preventDefault()
    setEditFormError('')
    if (!editingTransaction) return

    // Validate
    if (!editTransactionForm.type) {
      setEditFormError('نوع المعاملة مطلوب')
      return
    }
    const amount = parsePositiveAmount(editTransactionForm.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setEditFormError('المبلغ يجب أن يكون رقمًا أكبر من صفر')
      return
    }

    setSaving(true)
    try {
      await api.updateCustomerTransaction(customer.id, editingTransaction.id, {
        type: editTransactionForm.type,
        amount: Number(normalizeMoneyInput(editTransactionForm.amount)),
        note: editTransactionForm.note.trim() || null,
      })
      // Refresh customer data
      const updated = await api.getCustomer(customer.id)
      setCustomer(updated)
      setEditingTransaction(null)
      setToast('تم تعديل المعاملة بنجاح')
    } catch (err) {
      setEditFormError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteTransaction(transaction) {
    if (!window.confirm('هل تريد حذف هذه المعاملة؟')) return
    setSaving(true)
    try {
      await api.deleteCustomerTransaction(customer.id, transaction.id)
      // Refresh customer data
      const updated = await api.getCustomer(customer.id)
      setCustomer(updated)
      setToast('تم حذف المعاملة بنجاح')
    } catch (err) {
      setToast(err.message)
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    setToast(consumeFlashMessage())
  }, [])

  useEffect(() => {
    let mounted = true

    async function loadPageData() {
      if (route.view === 'create-customer') {
        if (mounted) {
          setCustomer(null)
          setCustomers([])
          setLoading(false)
        }

        return
      }

      try {
        setLoading(true)
        setError('')

        if (route.view === 'list') {
          const response = await api.listCustomers()
          if (!mounted) {
            return
          }

          setCustomers(response)
        } else {
          const response = await api.getCustomer(route.customerId)
          if (!mounted) {
            return
          }

          setCustomer(response)
        }
      } catch (requestError) {
        if (mounted) {
          setError(requestError.message)
        }
      } finally {
        if (mounted) {
          setLoading(false)
        }
      }
    }

    loadPageData()

    return () => {
      mounted = false
    }
  }, [route.customerId, route.view])

  useEffect(() => {
    if (route.view === 'create-customer') {
      setCustomerForm(EMPTY_CUSTOMER_FORM)
      setFormError('')
      setCustomer(null)
    }

    if (route.view === 'create-transaction') {
      setTransactionForm(EMPTY_TRANSACTION_FORM)
      setFormError('')
    }
  }, [route.view])

  useEffect(() => {
    if (!toast) {
      return undefined
    }

    const timer = window.setTimeout(() => setToast(''), 3500)
    return () => window.clearTimeout(timer)
  }, [toast])

  const customerSummary = useMemo(() => {
    if (!customer) {
      return summarizeTransactions([])
    }

    if (
      Number.isFinite(customer.totalDeposits) &&
      Number.isFinite(customer.totalWithdrawals) &&
      Number.isFinite(customer.netBalance)
    ) {
      return {
        totalDeposits: Number(customer.totalDeposits),
        totalWithdrawals: Number(customer.totalWithdrawals),
        netBalance: Number(customer.netBalance),
        balanceAmount: Math.abs(Number(customer.netBalance)),
        balanceStatus: customer.balanceStatus || (Number(customer.netBalance) > 0 ? 'creditor' : Number(customer.netBalance) < 0 ? 'debtor' : 'neutral'),
      }
    }

    return summarizeTransactions(customer.transactions || [])
  }, [customer])

  const listSummary = useMemo(
    () =>
      customers.reduce(
        (accumulator, currentCustomer) => {
          const netBalance = Number(currentCustomer.netBalance || 0)

          if (netBalance > 0) {
            accumulator.creditors += netBalance
          } else if (netBalance < 0) {
            accumulator.debtors += Math.abs(netBalance)
          }

          accumulator.netTotal += netBalance
          return accumulator
        },
        {
          debtors: 0,
          creditors: 0,
          netTotal: 0,
        },
      ),
    [customers],
  )

  const filteredCustomers = useMemo(() => {
    const normalizedQuery = normalizeArabicDigits(customerSearchQuery).trim().toLowerCase()
    const normalizedQueryDigits = normalizedQuery.replace(/[^0-9+]/g, '')

    if (!normalizedQuery) {
      return customers
    }

    return customers.filter((currentCustomer) => {
      const normalizedName = normalizeArabicDigits(currentCustomer.fullName || '').toLowerCase()
      const normalizedPhone = normalizeArabicDigits(currentCustomer.phoneNumber || '')
        .replace(/[^0-9+]/g, '')
        .toLowerCase()

      return (
        normalizedName.includes(normalizedQuery) ||
        (normalizedQueryDigits.length > 0 && normalizedPhone.includes(normalizedQueryDigits)) ||
        (normalizedQueryDigits.length > 0 && normalizedPhone.includes(normalizedQuery))
      )
    })
  }, [customers, customerSearchQuery])

  const filteredCustomerTransactions = useMemo(() => {
    const allTransactions = customer?.transactions || []

    if (!transactionDateSearch) {
      return allTransactions
    }

    return allTransactions.filter((transaction) => formatDateKey(transaction.createdAt) === transactionDateSearch)
  }, [customer, transactionDateSearch])

  function validateCustomerForm() {
    if (!customerForm.fullName.trim()) {
      return 'اسم العميل مطلوب'
    }

    const normalizedPhone = ensureInternationalPhone(customerForm.phoneNumber)
    if (!isValidPhoneNumber(normalizedPhone)) {
      return 'رقم الهاتف غير صالح'
    }

    return ''
  }

  function validateTransactionForm() {
    if (!transactionForm.type) {
      return 'نوع المعاملة مطلوب'
    }

    const amount = parsePositiveAmount(transactionForm.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      return 'المبلغ يجب أن يكون رقمًا أكبر من صفر'
    }

    return ''
  }

  async function handleCreateCustomer(event) {
    event.preventDefault()
    setFormError('')

    const validationError = validateCustomerForm()
    if (validationError) {
      setFormError(validationError)
      return
    }

    setSaving(true)

    try {
      await api.createCustomer({
        fullName: customerForm.fullName.trim(),
        phoneNumber: ensureInternationalPhone(customerForm.phoneNumber),
        notes: customerForm.notes.trim() || null,
      })

      navigate('/customers', 'تمت إضافة العميل بنجاح')
    } catch (requestError) {
      setFormError(requestError.message)
      setSaving(false)
    }
  }

  async function handleCreateTransaction(event) {
    event.preventDefault()
    setFormError('')

    const validationError = validateTransactionForm()
    if (validationError) {
      setFormError(validationError)
      return
    }

    if (!customer) {
      setFormError('العميل غير موجود')
      return
    }

    setSaving(true)

    try {
      await api.createCustomerTransaction(customer.id, {
        type: transactionForm.type,
        amount: Number(normalizeMoneyInput(transactionForm.amount)),
        note: transactionForm.note.trim() || null,
      })

      navigate(`/customers/${customer.id}`, 'تمت إضافة المعاملة بنجاح')
    } catch (requestError) {
      setFormError(requestError.message)
      setSaving(false)
    }
  }

  async function handleDeleteCustomer() {
    if (!customer) {
      return
    }

    const confirmed = window.confirm(`هل تريد حذف العميل ${customer.fullName}؟`)
    if (!confirmed) {
      return
    }

    setSaving(true)

    try {
      await api.deleteCustomer(customer.id)
      navigate('/customers', 'تم حذف العميل بنجاح')
    } catch (requestError) {
      setFormError(requestError.message)
      setSaving(false)
    }
  }

  async function handleShareCustomer(targetCustomer, event) {
    event?.preventDefault()
    event?.stopPropagation()

    if (!targetCustomer?.id) {
      setToast('تعذر تحديد العميل للمشاركة')
      return
    }

    setSharingCustomerId(targetCustomer.id)

    try {
      const customerDetails = targetCustomer.transactions ? targetCustomer : await api.getCustomer(targetCustomer.id)
      await shareCustomerReportViaWhatsApp(customerDetails)
      setToast('تم إنشاء التقرير وفتح واتساب بنجاح')
    } catch (shareError) {
      // Show appropriate error message based on error type
      let errorMessage = shareError.message || 'تعذر مشاركة التقرير عبر واتساب'
      if (errorMessage.includes('مهلة') || errorMessage.includes('انتهت')) {
        errorMessage = 'Error generating the report'  // Timeout error
      }
      setToast(errorMessage)
    } finally {
      setSharingCustomerId(null)
    }
  }

  function renderListPage() {
    return (
      <>
        <header className="customers-hero">
          <div>
            <p className="customers-kicker">إدارة حسابات العملاء</p>
            <h1>حسابات العملاء</h1>
          </div>
          <div className="hero-actions">
            <a className="customers-btn customers-btn--secondary" href="/">
              العودة للنظام الرئيسي
            </a>
            <button type="button" className="customers-btn customers-btn--primary" onClick={() => navigate('/customers/new')}>
              إضافة عميل
            </button>
          </div>
        </header>

        <FlashBanner message={toast} />
        {error ? <FlashBanner message={error} tone="error" /> : null}

        <section className="summary-grid">
          <SummaryCard label="إجمالي ما على العملاء" value={formatMoney(listSummary.debtors)} tone="is-debtor" caption="عملاء مدينون" />
          <SummaryCard label="إجمالي ما لنا" value={formatMoney(listSummary.creditors)} tone="is-creditor" caption="عملاء دائنون" />
          <SummaryCard label="الصافي الكلي" value={formatSignedMoney(listSummary.netTotal)} tone={listSummary.netTotal >= 0 ? 'is-creditor' : 'is-debtor'} caption="إجمالي المحفظة" />
        </section>

        <section className="content-panel content-panel--customers-list">
          <SectionHeader
            title="قائمة العملاء"
            description="اختر أي عميل لعرض تفاصيله ومعاملاته الحالية."
            action={
              <label className="table-search" htmlFor="customer-search-input">
                <span className="table-search__label">بحث بالاسم أو الهاتف</span>
                <input
                  id="customer-search-input"
                  className="table-search__input"
                  type="search"
                  value={customerSearchQuery}
                  onChange={(event) => setCustomerSearchQuery(event.target.value)}
                  placeholder="ابحث عن عميل..."
                />
              </label>
            }
          />

          {loading ? (
            <div className="loading-state">جاري تحميل العملاء...</div>
          ) : filteredCustomers.length ? (
            <div className="table-wrap table-wrap--scroll">
              <table className="customers-table">
                <thead>
                  <tr>
                    <th>الاسم</th>
                    <th>رقم الهاتف</th>
                    <th>الرصيد الصافي</th>
                    <th>الحالة</th>
                    <th>عدد المعاملات</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCustomers.map((currentCustomer) => {
                    const netBalance = Number(currentCustomer.netBalance || 0)
                    const balanceStatus =
                      currentCustomer.balanceStatus || (netBalance > 0 ? 'creditor' : netBalance < 0 ? 'debtor' : 'neutral')

                    return (
                      <tr key={currentCustomer.id} onClick={() => navigate(`/customers/${currentCustomer.id}`)} role="button" tabIndex={0}>
                        <td>
                          <div className="customer-name-cell">
                            <strong>{currentCustomer.fullName}</strong>
                            <span>آخر تحديث: {currentCustomer.updatedAt ? formatDateTime(currentCustomer.updatedAt) : 'غير متاح'}</span>
                            <button
                              type="button"
                              className="customers-btn customers-btn--whatsapp"
                              onClick={(event) => handleShareCustomer(currentCustomer, event)}
                              disabled={sharingCustomerId === currentCustomer.id}
                            >
                            {sharingCustomerId === currentCustomer.id ? 'جارٍ تجهيز التقرير...' : 'مشاركة عبر واتساب'}
                            </button>
                          </div>
                        </td>
                        <td className="phone-cell">
                          <span className="phone-value" dir="ltr">
                            {currentCustomer.phoneNumber}
                          </span>
                        </td>
                        <td className={balanceStatus === 'creditor' ? 'text-creditor' : balanceStatus === 'debtor' ? 'text-debtor' : 'text-neutral'}>
                          {formatSignedMoney(netBalance)}
                        </td>
                        <td>
                          <StatusPill balanceStatus={balanceStatus} />
                        </td>
                        <td>{currentCustomer.transactionsCount ?? currentCustomer.transactions?.length ?? 0}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              message={customers.length ? 'لا توجد نتائج مطابقة لبحثك.' : 'لا توجد حسابات عملاء بعد. ابدأ بإضافة أول عميل.'}
              action={
                <button type="button" className="customers-btn customers-btn--primary" onClick={() => navigate('/customers/new')}>
                  إضافة عميل
                </button>
              }
            />
          )}
        </section>
      </>
    )
  }

  function renderCustomerDetails() {
    if (!customer) {
      return null
    }

    return (
      <>
        <header className="customers-hero">
          <div>
            <p className="customers-kicker">تفاصيل العميل</p>
            <h1>{customer.fullName}</h1>
            <p>عرض المعاملات والحسابات المرتبطة بهذا العميل.</p>
          </div>
          <div className="hero-actions">
            <a className="customers-btn customers-btn--secondary" href="/customers">
              العودة للقائمة
            </a>
            <button type="button" className="customers-btn customers-btn--primary" onClick={() => navigate(`/customers/${customer.id}/transactions/new`)}>
              إضافة معاملة
            </button>
            <button
              type="button"
              className="customers-btn customers-btn--whatsapp"
              onClick={(event) => handleShareCustomer(customer, event)}
              disabled={sharingCustomerId === customer.id}
            >
              {sharingCustomerId === customer.id ? 'جارٍ تجهيز التقرير...' : 'مشاركة عبر واتساب'}
            </button>
            <button type="button" className="customers-btn customers-btn--danger" onClick={handleDeleteCustomer} disabled={saving}>
              حذف العميل
            </button>
          </div>
        </header>

        <FlashBanner message={toast} />
        {error ? <FlashBanner message={error} tone="error" /> : null}

        <section className="summary-grid">
          <SummaryCard label="اسم العميل" value={customer.fullName} caption="الاسم الكامل" />
          <SummaryCard
            label="رقم الهاتف"
            value={
              <span className="phone-value" dir="ltr">
                {customer.phoneNumber}
              </span>
            }
            caption="وسيلة الاتصال"
          />
          <SummaryCard
            label="الحالة"
            value={getCustomerStatusLabel(customerSummary.balanceStatus)}
            tone={customerSummary.balanceStatus === 'creditor' ? 'is-creditor' : customerSummary.balanceStatus === 'debtor' ? 'is-debtor' : 'is-neutral'}
            caption="الحالة المحاسبية"
          />
          <SummaryCard
            label="الرصيد الصافي"
            value={formatSignedMoney(customerSummary.netBalance)}
            tone={customerSummary.balanceStatus === 'creditor' ? 'is-creditor' : customerSummary.balanceStatus === 'debtor' ? 'is-debtor' : 'is-neutral'}
            caption="إجمالي الإيداعات - إجمالي السحوبات"
          />
          <SummaryCard label="عدد المعاملات" value={customer.transactionsCount ?? customer.transactions?.length ?? 0} caption="إجمالي الحركات المسجلة" />
        </section>

        <section className="content-panel">
          <SectionHeader title="ملخص الحساب" description="يتم حساب الرصيد تلقائيًا من جميع المعاملات المسجلة." />

          <div className="summary-mini-grid">
            <SummaryCard label="إجمالي الإيداعات" value={formatMoney(customerSummary.totalDeposits)} tone="is-creditor" />
            <SummaryCard label="إجمالي السحوبات" value={formatMoney(customerSummary.totalWithdrawals)} tone="is-debtor" />
            <SummaryCard label="الصافي" value={formatSignedMoney(customerSummary.netBalance)} tone={customerSummary.netBalance >= 0 ? 'is-creditor' : 'is-debtor'} />
            <SummaryCard label="الحالة" value={getCustomerStatusLabel(customerSummary.balanceStatus)} tone={customerSummary.balanceStatus === 'creditor' ? 'is-creditor' : customerSummary.balanceStatus === 'debtor' ? 'is-debtor' : 'is-neutral'} />
          </div>
        </section>

        <section className="content-panel">
          <SectionHeader
            title="جدول المعاملات"
            description="الإيداع يزيد رصيد العميل والدائن، والسحب يقلله ويجعل العميل مدينًا."
            action={
              <label className="table-search" htmlFor="transaction-date-search-input">
                <span className="table-search__label">بحث بالتاريخ</span>
                <input
                  id="transaction-date-search-input"
                  className="table-search__input"
                  type="date"
                  value={transactionDateSearch}
                  onChange={(event) => setTransactionDateSearch(event.target.value)}
                />
              </label>
            }
          />

          {filteredCustomerTransactions.length ? (
            <>
              {editingTransaction && (
                <div className="modal-overlay">
                  <div className="modal">
                    <h3>تعديل المعاملة</h3>
                    {editFormError ? <FlashBanner message={editFormError} tone="error" /> : null}
                    <form onSubmit={handleEditTransactionSave} className="customer-form" style={{ marginBottom: 24 }}>
                      <label>
                        <span>نوع المعاملة *</span>
                        <select
                          value={editTransactionForm.type}
                          onChange={e => setEditTransactionForm(f => ({ ...f, type: e.target.value }))}
                          required
                        >
                          <option value="">اختر النوع</option>
                          <option value="deposit">إيداع</option>
                          <option value="withdrawal">سحب</option>
                        </select>
                      </label>
                      <label>
                        <span>المبلغ *</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={editTransactionForm.amount}
                          onChange={e => setEditTransactionForm(f => ({ ...f, amount: normalizeMoneyInput(e.target.value) }))}
                          placeholder="0.00"
                          required
                        />
                      </label>
                      <label>
                        <span>ملاحظات اختيارية</span>
                        <textarea
                          rows="4"
                          value={editTransactionForm.note}
                          onChange={e => setEditTransactionForm(f => ({ ...f, note: e.target.value }))}
                          placeholder="ملاحظة قصيرة عن هذه المعاملة"
                        />
                      </label>
                      <div className="action-row">
                        <button type="submit" className="customers-btn customers-btn--primary" disabled={saving}>
                          {saving ? 'جارٍ الحفظ...' : 'حفظ التعديلات'}
                        </button>
                        <button type="button" className="customers-btn customers-btn--secondary" onClick={handleEditTransactionCancel} disabled={saving}>
                          إلغاء
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
              <div className="table-wrap">
                <table className="customers-table customers-table--transactions">
                  <thead>
                    <tr>
                      <th>نوع المعاملة</th>
                      <th>المبلغ</th>
                      <th>التاريخ والوقت</th>
                      <th>ملاحظات</th>
                      <th>إجراءات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCustomerTransactions.map((transaction) => (
                      <tr key={transaction.id}>
                        <td>
                          <span className={`transaction-pill ${getTransactionTypeClass(transaction.type)}`}>
                            {getTransactionTypeLabel(transaction.type)}
                          </span>
                        </td>
                        <td className={transaction.type === 'deposit' ? 'text-creditor' : 'text-debtor'}>{formatMoney(transaction.amount)}</td>
                        <td>{formatDateTime(transaction.createdAt)}</td>
                        <td>{transaction.note || 'لا توجد ملاحظات'}</td>
                        <td>
                          <button
                            type="button"
                            className="customers-btn customers-btn--small customers-btn--primary"
                            onClick={() => handleEditTransaction(transaction)}
                            style={{ marginInlineEnd: 8 }}
                          >
                            تعديل
                          </button>
                          <button
                            type="button"
                            className="customers-btn customers-btn--small customers-btn--danger"
                            onClick={() => handleDeleteTransaction(transaction)}
                          >
                            حذف
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <EmptyState
              message={
                customer.transactions?.length
                  ? 'لا توجد معاملات في التاريخ المحدد.'
                  : 'لا توجد معاملات مسجلة لهذا العميل حتى الآن.'
              }
              action={
                <button type="button" className="customers-btn customers-btn--primary" onClick={() => navigate(`/customers/${customer.id}/transactions/new`)}>
                  إضافة معاملة
                </button>
              }
            />
          )}
        </section>
      </>
    )
  }

  function renderCreateCustomerPage() {
    return (
      <>
        <header className="customers-hero">
          <div>
            <p className="customers-kicker">إضافة عميل جديد</p>
            <h1>إضافة عميل</h1>
            <p>استخدم هذا النموذج لإنشاء حساب عميل جديد قبل إضافة أي معاملات.</p>
          </div>
          <a className="customers-btn customers-btn--secondary" href="/customers">
            العودة للقائمة
          </a>
        </header>

        {formError ? <FlashBanner message={formError} tone="error" /> : null}

        <section className="content-panel form-panel">
          <form className="customer-form" onSubmit={handleCreateCustomer}>
            <label>
              <span>اسم العميل *</span>
              <input
                value={customerForm.fullName}
                onChange={(event) => setCustomerForm((current) => ({ ...current, fullName: event.target.value }))}
                placeholder="مثال: أحمد مصطفى"
                required
              />
            </label>

            <label>
              <span>رقم الهاتف *</span>
              <input
                className="phone-input"
                dir="ltr"
                type="tel"
                value={customerForm.phoneNumber}
                onChange={(event) => setCustomerForm((current) => ({ ...current, phoneNumber: event.target.value }))}
                placeholder="+201001234567"
                required
              />
            </label>

            <label>
              <span>ملاحظات اختيارية</span>
              <textarea
                rows="4"
                value={customerForm.notes}
                onChange={(event) => setCustomerForm((current) => ({ ...current, notes: event.target.value }))}
                placeholder="أي تفاصيل إضافية عن العميل"
              />
            </label>

            <div className="action-row">
              <button type="submit" className="customers-btn customers-btn--primary" disabled={saving}>
                {saving ? 'جارٍ الحفظ...' : 'حفظ العميل'}
              </button>
              <a className="customers-btn customers-btn--secondary" href="/customers">
                إلغاء
              </a>
            </div>
          </form>
        </section>
      </>
    )
  }

  function renderCreateTransactionPage() {
    if (!customer) {
      return <EmptyState message="تعذر تحميل العميل المطلوب." action={<a className="customers-btn customers-btn--secondary" href="/customers">العودة للقائمة</a>} />
    }

    return (
      <>
        <header className="customers-hero">
          <div>
            <p className="customers-kicker">إضافة معاملة</p>
            <h1>{customer.fullName}</h1>
            <p>أضف إيداعًا أو سحبًا جديدًا وسيتم تحديث الرصيد تلقائيًا.</p>
          </div>
          <a className="customers-btn customers-btn--secondary" href={`/customers/${customer.id}`}>
            العودة للتفاصيل
          </a>
        </header>

        {formError ? <FlashBanner message={formError} tone="error" /> : null}

        <section className="content-panel form-panel">
          <div className="customer-summary-line">
            <span>
              رقم الهاتف:{' '}
              <span className="phone-value" dir="ltr">
                {customer.phoneNumber}
              </span>
            </span>
            <StatusPill balanceStatus={customerSummary.balanceStatus} />
          </div>

          <form className="customer-form" onSubmit={handleCreateTransaction}>
            <label>
              <span>نوع المعاملة *</span>
              <select value={transactionForm.type} onChange={(event) => setTransactionForm((current) => ({ ...current, type: event.target.value }))} required>
                <option value="">اختر النوع</option>
                <option value="deposit">إيداع</option>
                <option value="withdrawal">سحب</option>
              </select>
            </label>

            <label>
              <span>المبلغ *</span>
              <input
                type="text"
                inputMode="decimal"
                value={transactionForm.amount}
                onChange={(event) => setTransactionForm((current) => ({ ...current, amount: normalizeMoneyInput(event.target.value) }))}
                placeholder="0.00"
                required
              />
            </label>

            <label>
              <span>ملاحظات اختيارية</span>
              <textarea
                rows="4"
                value={transactionForm.note}
                onChange={(event) => setTransactionForm((current) => ({ ...current, note: event.target.value }))}
                placeholder="ملاحظة قصيرة عن هذه المعاملة"
              />
            </label>

            <div className="action-row">
              <button type="submit" className="customers-btn customers-btn--primary" disabled={saving}>
                {saving ? 'جارٍ الحفظ...' : 'حفظ المعاملة'}
              </button>
              <a className="customers-btn customers-btn--secondary" href={`/customers/${customer.id}`}>
                إلغاء
              </a>
            </div>
          </form>
        </section>
      </>
    )
  }

  function renderContent() {
    if (loading) {
      return <div className="loading-state">جاري التحميل...</div>
    }

    if (route.view === 'create-customer') {
      return renderCreateCustomerPage()
    }

    if (route.view === 'create-transaction') {
      return renderCreateTransactionPage()
    }

    if (route.view === 'details') {
      return renderCustomerDetails()
    }

    return renderListPage()
  }

  return <div className="customers-page">{renderContent()}</div>
}
