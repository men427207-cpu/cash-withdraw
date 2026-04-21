let html2PdfLibraryPromise = null

function loadHtml2PdfLibrary() {
  if (window.html2pdf) {
    return Promise.resolve(window.html2pdf)
  }

  if (!html2PdfLibraryPromise) {
    html2PdfLibraryPromise = new Promise((resolve, reject) => {
      const existingScript = document.querySelector('script[data-html2pdf="true"]')
      if (existingScript) {
        existingScript.addEventListener('load', () => resolve(window.html2pdf), { once: true })
        existingScript.addEventListener('error', () => reject(new Error('تعذر تحميل مكتبة html2pdf.js')), { once: true })
        return
      }

      const script = document.createElement('script')
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js'
      script.async = true
      script.setAttribute('data-html2pdf', 'true')
      script.onload = () => {
        if (window.html2pdf) {
          resolve(window.html2pdf)
          return
        }
        reject(new Error('تم تحميل html2pdf.js ولكن الواجهة غير متاحة'))
      }
      script.onerror = () => reject(new Error('تعذر تحميل مكتبة html2pdf.js'))
      document.head.appendChild(script)
    })
  }

  return html2PdfLibraryPromise
}

const numberFormatter = new Intl.NumberFormat('ar-EG', {
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
})

const signedNumberFormatter = new Intl.NumberFormat('ar-EG', {
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
  signDisplay: 'always',
})

function formatMoney(value) {
  return `${numberFormatter.format(Number(value || 0))} ج.م`
}

function formatSignedMoney(value) {
  return `${signedNumberFormatter.format(Number(value || 0))} ج.م`
}

function formatReportDate(value = new Date()) {
  return new Intl.DateTimeFormat('ar-EG', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date(value))
}

function formatTransactionTime(value) {
  return new Intl.DateTimeFormat('ar-EG', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatValue(value, fallback = '—') {
  if (value == null || value === '') {
    return fallback
  }
  return escapeHtml(String(value))
}

const METHOD_META = {
  cash: { label: 'الفلوس', labelEn: 'Cash', icon: '💵', color: '#16a34a' },
  vodafone: { label: 'فودافون كاش', labelEn: 'Vodafone Cash', icon: '📲', color: '#dc2626' },
  instapay: { label: 'إنستا باي', labelEn: 'InstaPay', icon: '📱', color: '#7c3aed' },
  fawry: { label: 'فوري', labelEn: 'Fawry', icon: '🏪', color: '#ea580c' },
}

const TRANSACTION_TYPE_LABELS = {
  withdrawal: 'سحب',
  deposit: 'إيداع',
  transfer: 'تحويل',
  expense: 'مصاريف',
}

function createDashboardPdfDocument(session, balances, summary, transactions) {
  const reportDate = formatReportDate(session.date)
  const methodKeys = ['cash', 'instapay', 'vodafone', 'fawry']

  const theme = {
    bg: '#f0f4fa',
    surface: '#ffffff',
    surfaceStrong: '#e8eef7',
    text: '#1a2236',
    textSoft: '#4a5a78',
    textMuted: '#6b7a96',
    textHeading: '#0d1526',
    border: '#c8d4e8',
    accent: '#0284c7',
    success: '#059669',
    danger: '#e11d48',
    info: '#2563eb',
    header: '#e4ecf7',
    rowAlt: '#f5f8fd',
    rowBase: '#ffffff',
  }

  // Balance cards
  const balanceCardsHtml = methodKeys
    .map((key) => {
      const meta = METHOD_META[key]
      const value = balances[key] || 0
      return `
        <div style="
          flex: 1;
          min-width: 100px;
          background: ${theme.surface};
          border: 1px solid ${theme.border};
          border-radius: 12px;
          padding: 12px;
          text-align: center;
        ">
          <div style="font-size: 20px; margin-bottom: 4px;">${meta.icon}</div>
          <div style="font-size: 11px; color: ${meta.color}; font-weight: 700;">${formatValue(meta.label)}</div>
          <div style="font-size: 15px; font-weight: 800; color: ${theme.text}; margin-top: 4px; direction: rtl;">${formatValue(formatMoney(value))}</div>
        </div>
      `
    })
    .join('')

  // Summary rows
  const summaryRows = [
    { label: 'رصيد بداية اليوم', value: formatMoney(summary.startingBalance || 0) },
    { label: 'إجمالي السحب', value: formatMoney(summary.totalWithdrawals || 0), color: theme.danger },
    { label: 'إجمالي الإيداع', value: formatMoney(summary.totalDeposits || 0), color: theme.success },
    { label: 'إجمالي التحويل', value: formatMoney(summary.totalTransfers || 0), color: theme.info },
    { label: 'إجمالي الرسوم ', value: formatMoney(summary.totalFees || 0) },
    { label: 'إجمالي المصاريف', value: formatMoney(summary.totalExpenses || 0), color: '#f59e0b' },
    { label: 'الرصيد الحالي', value: formatMoney(summary.currentBalance || 0), highlight: true },
    {
      label: 'الفرق',
      value: formatSignedMoney(summary.difference || 0),
      highlight: true,
      color: (summary.difference || 0) >= 0 ? theme.success : theme.danger,
    },
  ]

  const summaryRowsHtml = summaryRows
    .map(
      (row, index) => `
        <tr style="background: ${index % 2 === 0 ? theme.rowBase : theme.rowAlt};">
          <td style="padding: 10px 12px; border-bottom: 1px solid ${theme.border}; color: ${row.color || (row.highlight ? theme.accent : theme.text)}; font-weight: ${row.highlight ? '700' : '500'}; text-align: left; direction: rtl;">${formatValue(row.value)}</td>
          <td style="padding: 10px 12px; border-bottom: 1px solid ${theme.border}; color: ${theme.textMuted}; font-weight: 700;">${formatValue(row.label)}</td>
        </tr>
      `,
    )
    .join('')

  // Transaction log rows
  const transactionRowsHtml = transactions.length
    ? transactions
        .map(
          (tx, index) => `
            <tr style="background: ${index % 2 === 0 ? theme.rowBase : theme.rowAlt};">
              <td style="padding: 8px 10px; border-bottom: 1px solid ${theme.border}; font-weight: 600;
                color: ${tx.type === 'deposit' ? theme.success : tx.type === 'withdrawal' ? theme.danger : tx.type === 'expense' ? '#f59e0b' : theme.info};">
                ${formatValue(TRANSACTION_TYPE_LABELS[tx.type] || tx.type)}
              </td>
              <td style="padding: 8px 10px; border-bottom: 1px solid ${theme.border}; text-align: left; direction: rtl;">
                ${formatValue(formatMoney(tx.amount))}
              </td>
              <td style="padding: 8px 10px; border-bottom: 1px solid ${theme.border};">
                ${formatValue(METHOD_META[tx.paymentMethod]?.label || tx.paymentMethod)}
                ${tx.type === 'transfer' && tx.toMethod ? ` ← ${formatValue(METHOD_META[tx.toMethod]?.label || tx.toMethod)}` : ''}
              </td>
              <td style="padding: 8px 10px; border-bottom: 1px solid ${theme.border}; font-size: 11px;">
                ${formatValue(formatTransactionTime(tx.createdAt))}
              </td>
              <td style="padding: 8px 10px; border-bottom: 1px solid ${theme.border}; font-size: 11px; color: ${theme.textSoft};">
                ${tx.type === 'transfer' && Number(tx.fee || 0) > 0 ? `رسوم ${formatValue(formatMoney(tx.fee))}` : ''}
                ${tx.note ? formatValue(tx.note) : '—'}
              </td>
            </tr>
          `,
        )
        .join('')
    : `
      <tr>
        <td colspan="5" style="padding: 14px; text-align: center; color: ${theme.textSoft}; background: ${theme.rowBase};">
          لا توجد عمليات مسجلة لهذا اليوم.
        </td>
      </tr>
    `

  return `
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>تقرير يومي</title>

  <style>
    @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap');

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    .page,
    .page * {
      color: ${theme.text};
      font-family: 'Cairo', sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    html, body {
      width: 100%;
      min-height: 100vh;
      margin: 0;
      padding: 0;
      background: ${theme.bg};
      font-family: 'Cairo', sans-serif;
    }

    @page {
      size: A4;
      margin: 0;
    }

    .page {
      width: 100%;
      min-height: 100vh;
      padding: 12mm;
      background: ${theme.bg};
      position: relative;
      overflow: hidden;
    }
  </style>
</head>

<body>
  <div class="page">

    <!-- watermark -->
    <div style="
      position: absolute;
      inset: 0;
      pointer-events: none;
      opacity: 0.04;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 88px;
      font-weight: 800;
      transform: rotate(-33deg);
      color: ${theme.accent};
    ">
      الجمل
    </div>

    <!-- content -->
    <div style="position: relative; z-index: 1;">

      <!-- HEADER -->
      <header style="
        background: ${theme.header};
        border: 1px solid ${theme.border};
        border-radius: 20px;
        box-shadow: 0 22px 48px rgba(2, 6, 23, 0.45), 0 8px 18px rgba(15, 23, 42, 0.38);
        padding: 14px 16px;
        display: flex;
        justify-content: space-between;
        margin-bottom: 12px;
      ">
        <div>
          <div style="font-size: 10px; color: ${theme.textSoft};">تاريخ التقرير</div>
          <div style="font-size: 12px; font-weight: 600;">
            ${formatValue(reportDate)}
          </div>
        </div>

        <div style="text-align: right;">
          <div style="font-size: 24px; font-weight: 800;">الجمل</div>
          <div style="font-size: 13px; color: ${theme.textMuted};">التقرير اليومي للأرصدة</div>
        </div>
      </header>

      <!-- separator -->
      <div style="
        height: 3px;
        background: linear-gradient(90deg, transparent, ${theme.accent}, transparent);
        margin: 10px 0 14px;
      "></div>

      <!-- TOTAL BALANCE -->
      <section style="
        background: ${theme.accent};
        border-radius: 20px;
        padding: 16px;
        text-align: center;
        margin-bottom: 14px;
        color: white;
      ">
        <div style="font-size: 12px; color: rgba(255,255,255,0.8); font-weight: 600;">إجمالي الرصيد الحالي</div>
        <div style="font-size: 28px; font-weight: 800; color: white; margin-top: 4px; direction: rtl;">
          ${formatValue(formatMoney(balances.total || (balances.cash + balances.instapay + balances.vodafone + balances.fawry)))}
        </div>
        <div style="
          margin-top: 6px;
          font-size: 12px;
          font-weight: 600;
          color: ${(summary.difference || 0) >= 0 ? '#bbf7d0' : '#fecdd3'};
        ">
          ${(summary.difference || 0) >= 0 ? 'فائض' : 'عجز'} ${formatValue(formatMoney(Math.abs(summary.difference || 0)))}
        </div>
      </section>

      <!-- BALANCE CARDS -->
      <section style="
        display: flex;
        gap: 8px;
        margin-bottom: 14px;
      ">
        ${balanceCardsHtml}
      </section>

      <!-- SUMMARY TABLE -->
      <section style="margin-bottom: 14px;">
        <h3 style="margin-bottom: 8px; font-size: 14px;">الملخص اليومي</h3>

        <table style="
          width: 100%;
          border-collapse: separate;
          border-spacing: 0;
          border: 1px solid ${theme.border};
          border-radius: 16px;
          overflow: hidden;
        ">
          <thead>
            <tr style="background: ${theme.header};">
              <th style="padding: 10px;">القيمة</th>
              <th style="padding: 10px;">البند</th>
            </tr>
          </thead>
          <tbody>
            ${summaryRowsHtml}
          </tbody>
        </table>
      </section>

      <!-- TRANSACTIONS TABLE -->
      <section>
        <h3 style="margin-bottom: 8px; font-size: 14px;">سجل العمليات (${transactions.length} عملية)</h3>

        <table style="
          width: 100%;
          border-collapse: separate;
          border-spacing: 0;
          border: 1px solid ${theme.border};
          border-radius: 16px;
          overflow: hidden;
          font-size: 12px;
        ">
          <thead>
            <tr style="background: ${theme.header};">
              <th style="padding: 8px 10px;">النوع</th>
              <th style="padding: 8px 10px;">المبلغ</th>
              <th style="padding: 8px 10px;">الطريقة</th>
              <th style="padding: 8px 10px;">الوقت</th>
              <th style="padding: 8px 10px;">ملاحظة</th>
            </tr>
          </thead>
          <tbody>
            ${transactionRowsHtml}
          </tbody>
        </table>
      </section>

    </div>
  </div>

</body>
</html>
`
}

function buildWhatsAppMessage(session, balances, summary) {
  const totalBalance = balances.total || (balances.cash + balances.instapay + balances.vodafone + balances.fawry)

  const lines = [
    `📊 التقرير اليومي — ${formatReportDate(session.date)}`,
    '',
    `💰 إجمالي الرصيد: ${formatMoney(totalBalance)}`,
    '',
    `💵 الفلوس: ${formatMoney(balances.cash)}`,
    `📲 فودافون كاش:  ${formatMoney(balances.vodafone)}`,
    `📱 إنستا باي: ${formatMoney(balances.instapay)}`,
    `🏪 فوري: ${formatMoney(balances.fawry)}`,
    '',
    `↘ السحب: ${formatMoney(summary.totalWithdrawals || 0)}`,
    `↗ الإيداع: ${formatMoney(summary.totalDeposits || 0)}`,
    `↔ التحويل: ${formatMoney(summary.totalTransfers || 0)}`,
    `💸 المصاريف: ${formatMoney(summary.totalExpenses || 0)}`,
    `🏷️ رسوم التحويل: ${formatMoney(summary.totalFees || 0)}`,
    '',
    `${(summary.difference || 0) >= 0 ? '📈 فائض' : '📉 عجز'}: ${formatMoney(Math.abs(summary.difference || 0))}`,
  ]

  return lines.join('\n')
}

function createPdfFile(pdfBlob, fileName) {
  try {
    return new File([pdfBlob], fileName, { type: 'application/pdf' })
  } catch {
    return null
  }
}

function openWhatsAppWithText(message) {
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`
  window.open(whatsappUrl, '_blank', 'noopener,noreferrer')
  return whatsappUrl
}

async function tryNativePdfShare(pdfBlob, fileName, message) {
  if (!window.isSecureContext || typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return false
  }

  if (typeof navigator.canShare === 'function') {
    const file = createPdfFile(pdfBlob, fileName)
    if (!file || !navigator.canShare({ files: [file] })) {
      return false
    }

    await navigator.share({
      title: 'التقرير اليومي للأرصدة',
      text: message,
      files: [file],
    })

    return true
  }

  const file = createPdfFile(pdfBlob, fileName)
  if (!file) {
    return false
  }

  await navigator.share({
    title: 'التقرير اليومي للأرصدة',
    text: message,
    files: [file],
  })

  return true
}

function downloadPdfLocally(pdfBlob, fileName) {
  const downloadUrl = window.URL.createObjectURL(pdfBlob)
  const anchor = document.createElement('a')
  anchor.href = downloadUrl
  anchor.download = fileName
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()

  window.setTimeout(() => {
    window.URL.revokeObjectURL(downloadUrl)
  }, 60000)

  return downloadUrl
}

function createTimeoutPromise(promise, timeoutMs = 15000, errorMessage = 'انتهت مهلة التنفيذ') {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(errorMessage)), timeoutMs),
    ),
  ])
}

export async function shareDashboardReportViaWhatsApp(session, balances, summary, transactions) {
  try {
    const html2pdf = await loadHtml2PdfLibrary()

    console.log('🔵 Start generating daily dashboard PDF')

    if (!session) {
      throw new Error('لا توجد جلسة نشطة لمشاركتها')
    }

    const fileName = `daily_report_${session.date}.pdf`

    // Generate report HTML
    const htmlString = createDashboardPdfDocument(session, balances, summary, transactions)

    // Render HTML to PDF blob
    const opt = {
      margin: 0,
      filename: fileName,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: {
        scale: 2,
        useCORS: true,
        letterRendering: true,
        scrollX: 0,
        scrollY: 0,
      },
      jsPDF: {
        unit: 'mm',
        format: 'a4',
        orientation: 'portrait',
      },
    }

    const pdfBlob = await createTimeoutPromise(
      html2pdf()
        .set(opt)
        .from(htmlString)
        .outputPdf('blob'),
      20000,
      'انتهت مهلة إنشاء التقرير',
    )

    if (!pdfBlob || pdfBlob.size <= 0) {
      throw new Error('تعذر إنشاء ملف PDF: الملف فارغ أو غير صحيح')
    }

    console.log('✅ Dashboard PDF generated successfully')

    // Build WhatsApp message
    const message = buildWhatsAppMessage(session, balances, summary)

    // Try native share (mobile)
    const sharedViaNativeSheet = await tryNativePdfShare(pdfBlob, fileName, message).catch((shareError) => {
      if (shareError?.name === 'AbortError') {
        return true
      }
      console.warn('⚠️ Native PDF share failed, falling back:', shareError)
      return false
    })

    if (sharedViaNativeSheet) {
      return { fileName, whatsappUrl: '', downloadUrl: '' }
    }

    // Desktop fallback: download PDF + open WhatsApp with text
    const localDownloadUrl = downloadPdfLocally(pdfBlob, fileName)
    const whatsappUrl = openWhatsAppWithText(message)

    console.log('✅ Opening WhatsApp with dashboard summary')

    return { fileName, whatsappUrl, downloadUrl: localDownloadUrl }
  } catch (error) {
    console.error('❌ Error generating dashboard report:', error)

    // Fallback: open WhatsApp with text-only summary
    try {
      console.log('🔵 Attempting fallback: WhatsApp text-only message')
      const fallbackMessage = `📊 التقرير اليومي\n\n💰 إجمالي الرصيد: ${formatMoney((balances?.cash || 0) + (balances?.instapay || 0) + (balances?.vodafone || 0) + (balances?.fawry || 0))}`
      const fallbackUrl = `https://wa.me/?text=${encodeURIComponent(fallbackMessage)}`
      window.open(fallbackUrl, '_blank', 'noopener,noreferrer')
      console.log('✅ Fallback: WhatsApp opened with text-only message')
    } catch (fallbackError) {
      console.error('❌ Fallback failed:', fallbackError)
    }

    throw error
  }
}
