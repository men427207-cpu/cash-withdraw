import { useEffect, useRef, useState } from 'react'
import { api } from './services/api'
import { shareDashboardReportViaWhatsApp } from './services/dashboardWhatsAppShare'
import { clearSession, getStoredSession, logoutSession } from './services/auth'
import './App.css'

const METHOD_OPTIONS = [
  { key: 'cash', label: 'Cash', arLabel: 'الفلوس', icon: '💵', accentClass: 'is-cash' },
  { key: 'vodafone', label: 'Vodafone Cash', arLabel: 'فودافون كاش', icon: '📲', accentClass: 'is-vodafone' },
  { key: 'instapay', label: 'InstaPay', arLabel: 'إنستا باي', icon: '📱', accentClass: 'is-instapay' },
  { key: 'fawry', label: 'Fawry', arLabel: 'فوري', icon: '🏪', accentClass: 'is-fawry' },
]

const TRANSACTION_TYPES = [
  { key: 'withdrawal', label: 'سحب', icon: '↘', tone: 'danger' },
  { key: 'deposit', label: 'إيداع', icon: '↗', tone: 'success' },
  { key: 'transfer', label: 'تحويل', icon: '↔', tone: 'info' },
  { key: 'expense', label: 'مصاريف', icon: '💸', tone: 'warning' },
]

const INITIAL_BALANCES = {
  cash: '',
  instapay: '',
  vodafone: '',
  fawry: '',
}

const INITIAL_TRANSACTION = {
  type: 'withdrawal',
  paymentMethod: 'cash',
  toMethod: 'vodafone',
  amount: '',
  fee: '',
  note: '',
}

function getTodayKey() {
  const now = new Date()
  const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
  return localDate.toISOString().slice(0, 10)
}

function normalizeArabicDigits(value) {
  return String(value)
    .replace(/[٠١٢٣٤٥٦٧٨٩]/g, (digit) => String(digit.charCodeAt(0) - 1632))
    .replace(/٬/g, ',')
    .replace(/٫/g, '.')
}

function normalizeMoneyInput(value) {
  return normalizeArabicDigits(value).replace(/,/g, '').trim()
}

function toNumber(value) {
  const parsed = Number.parseFloat(normalizeMoneyInput(value))
  return Number.isFinite(parsed) ? parsed : 0
}

function formatMoney(value) {
  const formatter = new Intl.NumberFormat('ar-EG', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  })

  return `${formatter.format(Number(value || 0))} ج.م`
}

function formatDateLabel(value) {
  return new Intl.DateTimeFormat('ar-EG', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date(value))
}

function formatTimeLabel(value) {
  return new Intl.DateTimeFormat('ar-EG', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

function createBalancesFromSession(session) {
  if (!session) {
    return { cash: 0, instapay: 0, vodafone: 0, fawry: 0 }
  }

  return {
    cash: session.initialCash || 0,
    instapay: session.initialInstaPay || 0,
    vodafone: session.initialVodafone || 0,
    fawry: session.initialFawry || 0,
  }
}

function cloneInitialBalances(session) {
  return {
    cash: String(session?.initialCash ?? ''),
    vodafone: String(session?.initialVodafone ?? ''),
    instapay: String(session?.initialInstaPay ?? ''),
    fawry: String(session?.initialFawry ?? ''),
  }
}

function sumBalanceValues(balances) {
  return METHOD_OPTIONS.reduce((total, method) => total + Number(balances?.[method.key] || 0), 0)
}

function getMethodMeta(methodKey) {
  return METHOD_OPTIONS.find((option) => option.key === methodKey) || METHOD_OPTIONS[0]
}

function useAnimatedNumber(target) {
  const [value, setValue] = useState(Number(target || 0))
  const valueRef = useRef(value)

  useEffect(() => {
    valueRef.current = value
  }, [value])

  useEffect(() => {
    const startValue = valueRef.current
    const targetValue = Number(target || 0)

    if (startValue === targetValue) {
      return undefined
    }

    let frameId = 0
    const startTime = performance.now()
    const duration = 400

    const tick = (timestamp) => {
      const progress = Math.min((timestamp - startTime) / duration, 1)
      const eased = 1 - (1 - progress) ** 3
      setValue(startValue + (targetValue - startValue) * eased)

      if (progress < 1) {
        frameId = window.requestAnimationFrame(tick)
      }
    }

    frameId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frameId)
  }, [target])

  return value
}

function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) {
      return undefined
    }

    const timer = window.setTimeout(onClose, 2800)
    return () => window.clearTimeout(timer)
  }, [toast, onClose])

  if (!toast) {
    return null
  }

  return (
    <div className={`toast toast--${toast.variant}`} role="status" aria-live="polite">
      <span>{toast.message}</span>
      <button type="button" className="icon-button" onClick={onClose} aria-label="إغلاق الإشعار">
        ×
      </button>
    </div>
  )
}

function Modal({ title, description, children, onClose }) {
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div className="modal-card" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <p className="eyebrow">{description}</p>
            <h3>{title}</h3>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="إغلاق النافذة">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

function MethodBadge({ methodKey, compact = false }) {
  const method = getMethodMeta(methodKey)

  return (
    <span className={`method-badge ${method.accentClass} ${compact ? 'is-compact' : ''}`}>
      <span className="method-badge__icon">{method.icon}</span>
      <span>{compact ? method.arLabel : `${method.arLabel} • ${method.label}`}</span>
    </span>
  )
}

function MetricCard({ title, value, caption, tone }) {
  const animated = useAnimatedNumber(value)

  return (
    <article className={`metric-card ${tone || ''}`}>
      <p className="metric-card__label">{title}</p>
      <strong>{formatMoney(animated)}</strong>
      <span>{caption}</span>
    </article>
  )
}

function NumberInput({ label, value, onChange, placeholder }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type="text"
        inputMode="decimal"
        value={value}
        onChange={(event) => onChange(normalizeMoneyInput(event.target.value))}
        placeholder={placeholder || '0.00'}
      />
    </label>
  )
}

function App() {
  const todayKey = getTodayKey()
  const [sessions, setSessions] = useState([])
  const [selectedSessionId, setSelectedSessionId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState(null)
  const [carryForward, setCarryForward] = useState(false)
  const [setupForm, setSetupForm] = useState(INITIAL_BALANCES)
  const [editingSession, setEditingSession] = useState(null)
  const [editingSessionForm, setEditingSessionForm] = useState(INITIAL_BALANCES)
  const [transactionDraft, setTransactionDraft] = useState(INITIAL_TRANSACTION)
  const [editingTransaction, setEditingTransaction] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [transactionFilter, setTransactionFilter] = useState('all')
  const [historySearch, setHistorySearch] = useState('')
  const [sharingDashboard, setSharingDashboard] = useState(false)

  const todaySession = sessions.find((session) => session.date === todayKey) || null
  const activeSession = sessions.find((session) => session.id === selectedSessionId) || todaySession || sessions[0] || null
  const activeBalances = activeSession?.balances || createBalancesFromSession(activeSession)
  const summary = activeSession?.summary || {
    startingBalance: sumBalanceValues(createBalancesFromSession(activeSession)),
    currentBalance: sumBalanceValues(activeBalances),
    difference: sumBalanceValues(activeBalances) - sumBalanceValues(createBalancesFromSession(activeSession)),
    totalWithdrawals: 0,
    totalDeposits: 0,
    totalTransfers: 0,
    totalExpenses: 0,
    totalFees: 0,
    transactionCount: activeSession?.transactions?.length || 0,
  }

  const activeMonthString = activeSession ? activeSession.date.substring(0, 7) : todayKey.substring(0, 7)
  const monthlySessions = sessions.filter((session) => session.date.startsWith(activeMonthString))

  const monthlySummary = monthlySessions.reduce(
    (acc, session) => {
      acc.totalWithdrawals += session.summary?.totalWithdrawals || 0
      acc.totalDeposits += session.summary?.totalDeposits || 0
      acc.totalTransfers += session.summary?.totalTransfers || 0
      acc.totalExpenses += session.summary?.totalExpenses || 0
      acc.totalFees += session.summary?.totalFees || 0
      return acc
    },
    {
      totalWithdrawals: 0,
      totalDeposits: 0,
      totalTransfers: 0,
      totalExpenses: 0,
      totalFees: 0,
    },
  )

  async function handleLogout() {
    const storedSession = getStoredSession()

    try {
      if (storedSession?.token) {
        await logoutSession(storedSession.token)
      }
    } catch {
      // Always clear locally even if the server call fails.
    } finally {
      clearSession()
      window.location.assign('/login.html')
    }
  }
  const isTodayView = Boolean(activeSession && activeSession.date === todayKey)
  const isReadOnly = !isTodayView || !todaySession
  const visibleTransactions = (activeSession?.transactions || []).filter((transaction) => {
    if (transactionFilter === 'all') {
      return true
    }

    return transaction.type === transactionFilter
  })
  const normalizedHistorySearch = normalizeArabicDigits(historySearch).trim()
  const visibleHistorySessions = sessions.filter((session) => {
    if (!normalizedHistorySearch) {
      return true
    }

    return session.date === normalizedHistorySearch
  })

  async function refreshSessions(preserveSelection = true) {
    try {
      setError('')
      const nextSessions = await api.listSessions()
      setSessions(nextSessions)

      if (!preserveSelection) {
        const fallbackSession = nextSessions.find((session) => session.date === todayKey) || nextSessions[0] || null
        setSelectedSessionId(fallbackSession?.id || null)
        return
      }

      setSelectedSessionId((currentId) => {
        if (currentId && nextSessions.some((session) => session.id === currentId)) {
          return currentId
        }

        const fallbackSession = nextSessions.find((session) => session.date === todayKey) || nextSessions[0] || null
        return fallbackSession?.id || null
      })
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  useEffect(() => {
    let mounted = true

    async function loadInitialData() {
      try {
        setLoading(true)
        const nextSessions = await api.listSessions()

        if (!mounted) {
          return
        }

        setSessions(nextSessions)
        const fallbackSession = nextSessions.find((session) => session.date === todayKey) || nextSessions[0] || null
        setSelectedSessionId(fallbackSession?.id || null)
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

    loadInitialData()

    return () => {
      mounted = false
    }
  }, [todayKey])

  useEffect(() => {
    if (todaySession || !carryForward) {
      return undefined
    }

    let mounted = true

    api
      .getPreviousBalances(todayKey)
      .then((balances) => {
        if (!mounted) {
          return
        }

        setSetupForm({
          cash: String(balances.cash ?? 0),
          instapay: String(balances.instapay ?? 0),
          vodafone: String(balances.vodafone ?? 0),
          fawry: String(balances.fawry ?? 0),
        })
      })
      .catch((requestError) => {
        setToast({ message: requestError.message, variant: 'error' })
      })

    return () => {
      mounted = false
    }
  }, [carryForward, todaySession, todayKey])

  function showToast(message, variant = 'success') {
    setToast({ message, variant })
  }

  function openSessionEditor(session) {
    setEditingSession(session)
    setEditingSessionForm(cloneInitialBalances(session))
  }

  function closeSessionEditor() {
    setEditingSession(null)
  }

  function openTransactionEditor(transaction) {
    setEditingTransaction({
      ...transaction,
      amount: String(transaction.amount ?? ''),
      fee: String(transaction.fee ?? ''),
      note: transaction.note || '',
      toMethod: transaction.toMethod || 'instapay',
    })
  }

  function closeTransactionEditor() {
    setEditingTransaction(null)
  }

  async function handleCreateSession(event) {
    event.preventDefault()
    setSaving(true)

    try {
      await api.createSession({
        date: todayKey,
        initialCash: toNumber(setupForm.cash),
        initialInstaPay: toNumber(setupForm.instapay),
        initialVodafone: toNumber(setupForm.vodafone),
        initialFawry: toNumber(setupForm.fawry),
        carryForward,
      })

      showToast('تم بدء اليوم بنجاح')
      setSetupForm(INITIAL_BALANCES)
      setCarryForward(false)
      await refreshSessions(false)
    } catch (requestError) {
      showToast(requestError.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  async function handleUpdateSession(event) {
    event.preventDefault()

    if (!editingSession) {
      return
    }

    setSaving(true)
    try {
      await api.updateSession(editingSession.id, {
        initialCash: toNumber(editingSessionForm.cash),
        initialInstaPay: toNumber(editingSessionForm.instapay),
        initialVodafone: toNumber(editingSessionForm.vodafone),
        initialFawry: toNumber(editingSessionForm.fawry),
      })

      showToast('تم تحديث رصيد بداية اليوم')
      closeSessionEditor()
      await refreshSessions(true)
    } catch (requestError) {
      showToast(requestError.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  async function handleCreateTransaction(event) {
    event.preventDefault()

    if (!activeSession) {
      showToast('ابدأ يومًا جديدًا أولًا', 'error')
      return
    }

    setSaving(true)
    try {
      await api.createTransaction(activeSession.id, {
        type: transactionDraft.type,
        amount: toNumber(transactionDraft.amount),
        paymentMethod: transactionDraft.paymentMethod,
        toMethod: transactionDraft.type === 'transfer' ? transactionDraft.toMethod : null,
        fee: transactionDraft.type === 'transfer' ? toNumber(transactionDraft.fee) : 0,
        note: transactionDraft.note.trim(),
      })

      setTransactionDraft(INITIAL_TRANSACTION)
      showToast('تم حفظ العملية بنجاح')
      await refreshSessions(true)
    } catch (requestError) {
      showToast(requestError.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  async function handleUpdateTransaction(event) {
    event.preventDefault()

    if (!editingTransaction) {
      return
    }

    setSaving(true)
    try {
      await api.updateTransaction(editingTransaction.id, {
        type: editingTransaction.type,
        amount: toNumber(editingTransaction.amount),
        paymentMethod: editingTransaction.paymentMethod,
        toMethod: editingTransaction.type === 'transfer' ? editingTransaction.toMethod : null,
        fee: editingTransaction.type === 'transfer' ? toNumber(editingTransaction.fee) : 0,
        note: editingTransaction.note.trim(),
      })

      showToast('تم تعديل العملية')
      closeTransactionEditor()
      await refreshSessions(true)
    } catch (requestError) {
      showToast(requestError.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteTransaction() {
    if (!deleteTarget) {
      return
    }

    setSaving(true)
    try {
      await api.deleteTransaction(deleteTarget.id)
      showToast('تم حذف العملية')
      setDeleteTarget(null)
      await refreshSessions(true)
    } catch (requestError) {
      showToast(requestError.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  async function handleShareDashboard() {
    if (!activeSession || sharingDashboard) {
      return
    }

    setSharingDashboard(true)
    try {
      await shareDashboardReportViaWhatsApp(
        activeSession,
        activeBalances,
        summary,
        activeSession.transactions || [],
      )
      showToast('تم إنشاء التقرير وفتح واتساب بنجاح')
    } catch (shareError) {
      let errorMessage = shareError.message || 'تعذر مشاركة التقرير'
      if (errorMessage.includes('مهلة') || errorMessage.includes('انتهت')) {
        errorMessage = 'انتهت مهلة إنشاء التقرير'
      }
      showToast(errorMessage, 'error')
    } finally {
      setSharingDashboard(false)
    }
  }

  async function handleSelectHistory(sessionId) {
    setSelectedSessionId(sessionId)
    setTransactionFilter('all')
  }

  const totalBalance = activeBalances.cash + activeBalances.instapay + activeBalances.vodafone + activeBalances.fawry
  const balanceCards = METHOD_OPTIONS.map((method) => ({
    ...method,
    value: activeBalances[method.key] || 0,
  }))

  return (
    <div className="app-shell">
      <div className="app-shell__glow app-shell__glow--one" />
      <div className="app-shell__glow app-shell__glow--two" />

      <header className="hero-panel">
        <div>
          <p className="eyebrow">Cash Withdrawal & Deposit Management</p>
          <h1>نظام إدارة السحب والإيداع</h1>

        </div>

        <div className="hero-panel__status">
          <a className="button button--ghost hero-panel__link" href="/customers" aria-label="فتح صفحة حسابات العملاء">
            العملاء
          </a>
          <button type="button" className="button button--danger hero-panel__link" onClick={() => void handleLogout()}>
            تسجيل الخروج
          </button>

        </div>
      </header>

      {error ? <div className="inline-banner inline-banner--error">{error}</div> : null}

      <main className="dashboard-grid">
        <section className="stack">
          <div className="panel">
            <div className="panel__header">
              <div>
                <p className="eyebrow">1. Initial Balance Setup</p>
                <h2>بدء اليوم</h2>
              </div>
              {/* {todaySession ? (
                <button type="button" className="button button--ghost" onClick={() => openSessionEditor(todaySession)}>
                  تعديل الرصيد
                </button>
              ) : null} */}
            </div>

            {todaySession ? (
              <div className="today-summary">
                <div className="today-summary__top">
                  <div>
                    <p className="today-summary__date">{formatDateLabel(todaySession.date)}</p>
                    <strong>رصيد بداية اليوم محفوظ</strong>
                  </div>
                  <span className="status-pill status-pill--success">جاري العمل</span>
                </div>
                <div className="mini-grid">
                  {METHOD_OPTIONS.map((method) => (
                    <div key={method.key} className="mini-card">
                      <MethodBadge methodKey={method.key} compact />
                      <strong>{formatMoney(todaySession[`initial${method.key === 'instapay' ? 'InstaPay' : method.key.charAt(0).toUpperCase() + method.key.slice(1)}`])}</strong>
                    </div>
                  ))}
                </div>
                <div className="summary-strip">
                  <span>الإجمالي الافتتاحي</span>
                  <strong>{formatMoney(todaySession.summary?.startingBalance || 0)}</strong>
                </div>
              </div>
            ) : (
              <form className="form-grid" onSubmit={handleCreateSession}>
                <div className="form-grid__split">
                  <NumberInput label="Cash" value={setupForm.cash} onChange={(value) => setSetupForm((current) => ({ ...current, cash: value }))} />
                  <NumberInput label="InstaPay" value={setupForm.instapay} onChange={(value) => setSetupForm((current) => ({ ...current, instapay: value }))} />
                  <NumberInput label="Vodafone Cash" value={setupForm.vodafone} onChange={(value) => setSetupForm((current) => ({ ...current, vodafone: value }))} />
                  <NumberInput label="Fawry" value={setupForm.fawry} onChange={(value) => setSetupForm((current) => ({ ...current, fawry: value }))} />
                </div>

                <div className="form-row form-row--between">
                  <label className="toggle-row">
                    <input type="checkbox" checked={carryForward} onChange={(event) => setCarryForward(event.target.checked)} />
                    <span>نسخ إغلاق الأمس كبداية اليوم</span>
                  </label>
                  <div className="summary-strip summary-strip--compact">
                    <span>الإجمالي</span>
                    <strong>{formatMoney(sumBalanceValues(createBalancesFromSession({
                      initialCash: toNumber(setupForm.cash),
                      initialInstaPay: toNumber(setupForm.instapay),
                      initialVodafone: toNumber(setupForm.vodafone),
                      initialFawry: toNumber(setupForm.fawry),
                    })))}
                    </strong>
                  </div>
                </div>

                <button type="submit" className="button button--primary" disabled={saving}>
                  {saving ? 'جارٍ الحفظ...' : 'بدء اليوم'}
                </button>
              </form>
            )}
          </div>

          <div className="panel">
            <div className="panel__header">
              <div>
                <p className="eyebrow">2. Balance Dashboard</p>
                <h2>لوحة الرصيد</h2>
              </div>
              <div className="panel__header-actions">
                {activeSession ? (
                  <button
                    type="button"
                    className="button button--whatsapp"
                    onClick={handleShareDashboard}
                    disabled={sharingDashboard}
                  >
                    <svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                    {sharingDashboard ? 'جارٍ تجهيز التقرير...' : 'مشاركة عبر واتساب'}
                  </button>
                ) : null}
                <span className="status-pill">{activeSession ? formatDateLabel(activeSession.date) : 'لا توجد جلسة'}</span>
              </div>
            </div>

            <div className="total-card">
              <div>
                <p>إجمالي الرصيد الحالي</p>
                <strong>{formatMoney(totalBalance)}</strong>
              </div>
              <span className={summary.difference >= 0 ? 'delta delta--up' : 'delta delta--down'}>
                {summary.difference >= 0 ? '↑' : '↓'} {formatMoney(Math.abs(summary.difference))}
              </span>
            </div>

            <div className="balance-grid">
              {balanceCards.map((method) => (
                <article key={method.key} className={`balance-card ${method.accentClass}`}>
                  <div className="balance-card__top">
                    <MethodBadge methodKey={method.key} compact />
                  </div>
                  <strong>{formatMoney(method.value)}</strong>
                  <span>{method.label}</span>
                </article>
              ))}
            </div>
          </div>

          <div className="panel">
            <div className="panel__header">
              <div>
                <p className="eyebrow">3. Transaction Form</p>
                <h2>العمليات السريعة</h2>
              </div>
              {isReadOnly ? <span className="status-pill status-pill--muted">قراءة فقط لليوم السابق</span> : null}
            </div>

            {activeSession && !isReadOnly ? (
              <form className="form-grid" onSubmit={handleCreateTransaction}>
                <div className="type-switcher">
                  {TRANSACTION_TYPES.map((type) => (
                    <button
                      key={type.key}
                      type="button"
                      className={`type-switcher__button tone-${type.tone} ${transactionDraft.type === type.key ? 'is-active' : ''}`}
                      onClick={() =>
                        setTransactionDraft((current) => ({
                          ...current,
                          type: type.key,
                        }))
                      }
                    >
                      <span>{type.icon}</span>
                      {type.label}
                    </button>
                  ))}
                </div>

                {transactionDraft.type !== 'transfer' ? (
                  <div className="method-grid">
                    {METHOD_OPTIONS.map((method) => (
                      <button
                        key={method.key}
                        type="button"
                        className={`method-card ${method.accentClass} ${transactionDraft.paymentMethod === method.key ? 'is-active' : ''}`}
                        onClick={() =>
                          setTransactionDraft((current) => ({
                            ...current,
                            paymentMethod: method.key,
                          }))
                        }
                      >
                        <span className="method-card__icon">{method.icon}</span>
                        <span>{method.arLabel}</span>
                      </button>
                    ))}
                  </div>
                ) : null}

                {transactionDraft.type === 'transfer' ? (
                  <div className="form-grid__split">
                    <label className="field">
                      <span>من</span>
                      <select
                        value={transactionDraft.paymentMethod}
                        onChange={(event) =>
                          setTransactionDraft((current) => ({
                            ...current,
                            paymentMethod: event.target.value,
                          }))
                        }
                      >
                        {METHOD_OPTIONS.map((method) => (
                          <option key={method.key} value={method.key}>
                            {method.arLabel}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      <span>إلى</span>
                      <select
                        value={transactionDraft.toMethod}
                        onChange={(event) =>
                          setTransactionDraft((current) => ({
                            ...current,
                            toMethod: event.target.value,
                          }))
                        }
                      >
                        {METHOD_OPTIONS.map((method) => (
                          <option key={method.key} value={method.key}>
                            {method.arLabel}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                ) : null}

                <NumberInput
                  label="المبلغ"
                  value={transactionDraft.amount}
                  onChange={(value) => setTransactionDraft((current) => ({ ...current, amount: value }))}
                  placeholder="0"
                />

                {transactionDraft.type === 'transfer' ? (
                  <NumberInput
                    label="الرسوم"
                    value={transactionDraft.fee}
                    onChange={(value) => setTransactionDraft((current) => ({ ...current, fee: value }))}
                    placeholder="0"
                  />
                ) : null}

                <label className="field">
                  <span>ملاحظات اختيارية</span>
                  <textarea
                    rows="3"
                    value={transactionDraft.note}
                    onChange={(event) => setTransactionDraft((current) => ({ ...current, note: event.target.value }))}
                    placeholder="تفاصيل إضافية..."
                  />
                </label>

                <button type="submit" className="button button--primary" disabled={saving}>
                  {saving ? 'جارٍ التنفيذ...' : 'حفظ العملية'}
                </button>
              </form>
            ) : (
              <div className="empty-state">
                <strong>ابدأ جلسة اليوم أولًا لإظهار نموذج العمليات.</strong>
                <p>سيتم تعطيل التعديل عند استعراض يوم سابق.</p>
              </div>
            )}
          </div>
        </section>

        <aside className="stack stack--narrow">
          <div className="panel panel--sticky">
            <div className="panel__header">
              <div>
                <p className="eyebrow">4. Daily Summary</p>
                <h2>الملخص اليومي</h2>
              </div>
            </div>

            <div className="summary-grid">
              <MetricCard title="إجمالي السحب" value={summary.totalWithdrawals || 0} tone="tone-danger" />
              <MetricCard title="إجمالي الإيداع" value={summary.totalDeposits || 0} tone="tone-success" />
              <MetricCard title="إجمالي التحويل" value={summary.totalTransfers || 0} tone="tone-info" />
              <MetricCard title="إجمالي المصاريف" value={summary.totalExpenses || 0} tone="tone-warning" />
              <MetricCard title="إجمالي الرسوم " value={summary.totalFees || 0} />
            </div>

            <div className="comparison-card">
              <div>
                <span>بداية اليوم</span>
                <strong>{formatMoney(summary.startingBalance || 0)}</strong>
              </div>
              <div className="comparison-card__divider" />
              <div>
                <span>الرصيد الحالي</span>
                <strong>{formatMoney(summary.currentBalance || 0)}</strong>
              </div>
              <div className={summary.difference >= 0 ? 'delta delta--up' : 'delta delta--down'}>
                {summary.difference >= 0 ? 'فائض' : 'عجز'} {formatMoney(Math.abs(summary.difference || 0))}
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel__header">
              <div>
                <p className="eyebrow">Monthly Summary</p>
                <h2>الملخص الشهري ({activeMonthString})</h2>
              </div>
            </div>

            <div className="summary-grid">
              <MetricCard title="إجمالي السحب" value={monthlySummary.totalWithdrawals} tone="tone-danger" />
              <MetricCard title="إجمالي الإيداع" value={monthlySummary.totalDeposits} tone="tone-success" />
              <MetricCard title="إجمالي التحويل" value={monthlySummary.totalTransfers} tone="tone-info" />
              <MetricCard title="إجمالي المصاريف" value={monthlySummary.totalExpenses} tone="tone-warning" />
              <MetricCard title="إجمالي الرسوم " value={monthlySummary.totalFees} />
            </div>
          </div>

          <div className="panel">
            <div className="panel__header">
              <div>
                <p className="eyebrow">6. History Panel</p>
                <h2>التاريخ</h2>
              </div>
            </div>

            <label className="field history-search">
              <span>بحث بالتاريخ</span>
              <input
                type="date"
                value={historySearch}
                onChange={(event) => setHistorySearch(event.target.value)}
              />
            </label>

            {visibleHistorySessions.length ? (
              <div className="history-list">
                {visibleHistorySessions.map((session) => {
                  const isSelected = session.id === activeSession?.id

                  return (
                    <button
                      key={session.id}
                      type="button"
                      className={`history-row ${isSelected ? 'is-active' : ''}`}
                      onClick={() => handleSelectHistory(session.id)}
                    >
                      <div>
                        <strong>{formatDateLabel(session.date)}</strong>
                        <span>{session.summary?.transactionCount || 0} عملية</span>
                      </div>
                      <div>
                        <strong>{formatMoney(session.summary?.currentBalance || session.balances?.total || 0)}</strong>
                        <span>{isSelected ? 'معروض الآن' : 'عرض اليوم'}</span>
                      </div>
                    </button>
                  )
                })}
              </div>
            ) : sessions.length ? (
              <div className="empty-state">
                  <strong>لا توجد نتائج مطابقة للبحث.</strong>
                  <p>أتأكد من التاريخ المحدد.</p>
              </div>
            ) : (
              <div className="empty-state">
                <strong>لا توجد جلسات محفوظة بعد.</strong>
                <p>ابدأ اليوم الأول من لوحة البداية.</p>
              </div>
            )}
          </div>
        </aside>
      </main>

      <section className="panel panel--wide">
        <div className="panel__header">
          <div>
            <p className="eyebrow">5. Transaction Log</p>
            <h2>سجل العمليات</h2>
          </div>
          <div className="log-tools">
            <label className="field field--inline">
              <span>فلترة</span>
              <select value={transactionFilter} onChange={(event) => setTransactionFilter(event.target.value)}>
                <option value="all">الكل</option>
                <option value="withdrawal">السحب</option>
                <option value="deposit">الإيداع</option>
                <option value="transfer">التحويل</option>
              </select>
            </label>
          </div>
        </div>

        {visibleTransactions.length ? (
          <div className="transaction-list">
            {visibleTransactions.map((transaction) => {
              const typeMeta = TRANSACTION_TYPES.find((type) => type.key === transaction.type) || TRANSACTION_TYPES[0]
              const canMutate = isTodayView

              return (
                <article key={transaction.id} className={`transaction-row transaction-row--${transaction.type}`}>
                  <div className="transaction-row__main">
                    <span className={`transaction-row__icon tone-${typeMeta.tone}`}>{typeMeta.icon}</span>
                    <div>
                      <div className="transaction-row__title">
                        <strong>{typeMeta.label}</strong>
                        <MethodBadge methodKey={transaction.paymentMethod} compact />
                        {transaction.type === 'transfer' && transaction.toMethod ? <span className="transfer-chip">إلى {getMethodMeta(transaction.toMethod).arLabel}</span> : null}
                      </div>
                      <p>
                        {formatTimeLabel(transaction.createdAt)}
                        {transaction.type === 'transfer' && Number(transaction.fee || 0) > 0 ? ` • رسوم ${formatMoney(transaction.fee)}` : ''}
                        {transaction.note ? ` • ${transaction.note}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="transaction-row__meta">
                    <strong>{formatMoney(transaction.amount)}</strong>
                    {canMutate ? (
                      <div className="row-actions">
                        <button type="button" className="button button--ghost button--small" onClick={() => openTransactionEditor(transaction)}>
                          تعديل
                        </button>
                        <button type="button" className="button button--danger button--small" onClick={() => setDeleteTarget(transaction)}>
                          حذف
                        </button>
                      </div>
                    ) : (
                      <span className="status-pill status-pill--muted">قراءة فقط</span>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          <div className="empty-state empty-state--wide">
            <strong>لا توجد عمليات في هذا اليوم.</strong>
            <p>سجل أول عملية لتظهر هنا.</p>
          </div>
        )}
      </section>

      {editingSession ? (
        <Modal title="تعديل رصيد بداية اليوم" description="Session Setup" onClose={closeSessionEditor}>
          <form className="form-grid" onSubmit={handleUpdateSession}>
            <div className="form-grid__split">
              <NumberInput label="Cash" value={editingSessionForm.cash} onChange={(value) => setEditingSessionForm((current) => ({ ...current, cash: value }))} />
              <NumberInput label="InstaPay" value={editingSessionForm.instapay} onChange={(value) => setEditingSessionForm((current) => ({ ...current, instapay: value }))} />
              <NumberInput label="Vodafone Cash" value={editingSessionForm.vodafone} onChange={(value) => setEditingSessionForm((current) => ({ ...current, vodafone: value }))} />
              <NumberInput label="Fawry" value={editingSessionForm.fawry} onChange={(value) => setEditingSessionForm((current) => ({ ...current, fawry: value }))} />
            </div>

            <div className="modal-actions">
              <button type="button" className="button button--ghost" onClick={closeSessionEditor}>
                إلغاء
              </button>
              <button type="submit" className="button button--primary" disabled={saving}>
                {saving ? 'جارٍ الحفظ...' : 'حفظ التعديل'}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {editingTransaction ? (
        <Modal title="تعديل العملية" description="Edit Transaction" onClose={closeTransactionEditor}>
          <form className="form-grid" onSubmit={handleUpdateTransaction}>
            <div className="type-switcher">
              {TRANSACTION_TYPES.map((type) => (
                <button
                  key={type.key}
                  type="button"
                  className={`type-switcher__button tone-${type.tone} ${editingTransaction.type === type.key ? 'is-active' : ''}`}
                  onClick={() =>
                    setEditingTransaction((current) => ({
                      ...current,
                      type: type.key,
                    }))
                  }
                >
                  <span>{type.icon}</span>
                  {type.label}
                </button>
              ))}
            </div>

            <div className="form-grid__split">
              <label className="field">
                <span>من</span>
                <select
                  value={editingTransaction.paymentMethod}
                  onChange={(event) =>
                    setEditingTransaction((current) => ({
                      ...current,
                      paymentMethod: event.target.value,
                    }))
                  }
                >
                  {METHOD_OPTIONS.map((method) => (
                    <option key={method.key} value={method.key}>
                      {method.arLabel}
                    </option>
                  ))}
                </select>
              </label>

              {editingTransaction.type === 'transfer' ? (
                <label className="field">
                  <span>إلى</span>
                  <select
                    value={editingTransaction.toMethod}
                    onChange={(event) =>
                      setEditingTransaction((current) => ({
                        ...current,
                        toMethod: event.target.value,
                      }))
                    }
                  >
                    {METHOD_OPTIONS.map((method) => (
                      <option key={method.key} value={method.key}>
                        {method.arLabel}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>

            <NumberInput
              label="المبلغ"
              value={editingTransaction.amount}
              onChange={(value) => setEditingTransaction((current) => ({ ...current, amount: value }))}
            />

            {editingTransaction.type === 'transfer' ? (
              <NumberInput
                label="الرسوم"
                value={editingTransaction.fee}
                onChange={(value) => setEditingTransaction((current) => ({ ...current, fee: value }))}
              />
            ) : null}

            <label className="field">
              <span>ملاحظات</span>
              <textarea
                rows="3"
                value={editingTransaction.note}
                onChange={(event) => setEditingTransaction((current) => ({ ...current, note: event.target.value }))}
              />
            </label>

            <div className="modal-actions">
              <button type="button" className="button button--ghost" onClick={closeTransactionEditor}>
                إلغاء
              </button>
              <button type="submit" className="button button--primary" disabled={saving}>
                {saving ? 'جارٍ الحفظ...' : 'تحديث العملية'}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {deleteTarget ? (
        <Modal title="تأكيد الحذف" description="Delete Confirmation" onClose={() => setDeleteTarget(null)}>
          <div className="confirm-copy">
            <p>هل تريد حذف عملية {deleteTarget.type === 'transfer' ? 'التحويل' : deleteTarget.type === 'deposit' ? 'الإيداع' : deleteTarget.type === 'expense' ? 'المصاريف' : 'السحب'} بقيمة {formatMoney(deleteTarget.amount)}؟</p>
            <p>سيُعاد حساب الرصيد تلقائيًا بعد الحذف.</p>
          </div>
          <div className="modal-actions">
            <button type="button" className="button button--ghost" onClick={() => setDeleteTarget(null)}>
              إلغاء
            </button>
            <button type="button" className="button button--danger" onClick={handleDeleteTransaction} disabled={saving}>
              {saving ? 'جارٍ الحذف...' : 'حذف نهائي'}
            </button>
          </div>
        </Modal>
      ) : null}

      <Toast toast={toast} onClose={() => setToast(null)} />

      {loading ? <div className="loading-overlay">جارٍ تحميل بيانات الجلسات...</div> : null}
    </div>
  )
}

export default App
