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


function normalizePhoneForWhatsApp(phoneNumber, defaultCountryCode = '20') {
  const digitsOnly = String(phoneNumber || '').replace(/[^0-9+]/g, '')

  if (!digitsOnly) {
    return ''
  }

  if (digitsOnly.startsWith('+')) {
    return digitsOnly.slice(1)
  }

  if (digitsOnly.startsWith('00')) {
    return digitsOnly.slice(2)
  }

  if (digitsOnly.startsWith('0')) {
    return `${defaultCountryCode}${digitsOnly.slice(1)}`
  }

  return `${defaultCountryCode}${digitsOnly}`
}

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

function formatTransactionDate(value) {
  return new Intl.DateTimeFormat('ar-EG', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

function getStatusLabel(netBalance) {
  if (netBalance > 0) {
    return 'دائن'
  }

  if (netBalance < 0) {
    return 'مدين'
  }

  return 'متوازن'
}

function getTypeLabel(type) {
  return type === 'deposit' ? 'إيداع' : 'سحب'
}

function summarizeCustomer(customer) {
  if (
    Number.isFinite(customer?.totalDeposits) &&
    Number.isFinite(customer?.totalWithdrawals) &&
    Number.isFinite(customer?.netBalance)
  ) {
    return {
      totalDeposits: Number(customer.totalDeposits),
      totalWithdrawals: Number(customer.totalWithdrawals),
      netBalance: Number(customer.netBalance),
    }
  }

  const totals = (customer?.transactions || []).reduce(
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

  return {
    ...totals,
    netBalance: totals.totalDeposits - totals.totalWithdrawals,
  }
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

function createArabicPdfDocument(customer) {
  const summary = summarizeCustomer(customer);
  const netBalance = Number(summary.netBalance || 0);
  const reportDate = formatReportDate();

  const theme = {
    bg: "#f0f4fa",
    surface: "#ffffff",
    surfaceStrong: "#e8eef7",
    text: "#1a2236",
    textSoft: "#4a5a78",
    textMuted: "#6b7a96",
    textHeading: "#0d1526",
    border: "#c8d4e8",
    accent: "#0284c7",
    success: "#059669",
    danger: "#e11d48",
    header: "#e4ecf7",
    shadowEdge: "#b8c8e0",
    rowAlt: "#f5f8fd",
    rowBase: "#ffffff",
  };

  const transactions = customer.transactions || [];
  const summaryStatus = getStatusLabel(netBalance);

  const summaryRows = [
    { label: "إجمالي الإيداع", value: formatMoney(summary.totalDeposits) },
    { label: "إجمالي السحب", value: formatMoney(summary.totalWithdrawals) },
    {
      label: "صافي الرصيد",
      value: formatSignedMoney(netBalance),
      highlight: true,
    },
    { label: "الحالة", value: summaryStatus, highlight: true },
  ];

  const infoRows = [
    {
      label: "رقم العميل",
      value: customer.id != null ? String(customer.id) : "—",
    },
    { label: "رقم الهاتف", value: customer.phoneNumber || "—" },
    {
      label: "الرصيد المسجل",
      value:
        customer.balanceAmount != null
          ? formatSignedMoney(customer.balanceAmount)
          : formatSignedMoney(netBalance),
    },
    { label: "الملاحظات", value: customer.notes || "—" },
  ];

  const summaryRowsHtml = summaryRows
    .map(
      (row) => `
        <tr>
          <td style="padding: 10px 12px; border-bottom: 1px solid var(--border); color: ${row.highlight ? "var(--accent)" : "var(--text)"}; font-weight: ${row.highlight ? "700" : "500"}; text-align: left; direction: rtl;">${formatValue(row.value)}</td>
          <td style="padding: 10px 12px; border-bottom: 1px solid var(--border); color: var(--text-muted); font-weight: 700;">${formatValue(row.label)}</td>
        </tr>
      `,
    )
    .join("");

  const infoRowsHtml = infoRows
    .map(
      (row, index) => `
        <div style="display: grid; grid-template-columns: 1fr 1.6fr; gap: 14px; padding: 10px 12px; background: ${index % 2 === 0 ? "var(--row-base)" : "var(--row-alt)"}; border-bottom: 1px solid var(--border);">
          <div style="color: var(--text-muted); font-weight: 700;">${formatValue(row.label)}</div>
          <div style="color: var(--text); text-align: left; direction: rtl;">${formatValue(row.value)}</div>
        </div>
      `,
    )
    .join("");

  const transactionRowsHtml = transactions.length
    ? transactions
        .map(
          (transaction, index) => `
            <tr style="background: ${index % 2 === 0 ? "var(--row-base)" : "var(--row-alt)"};">
              <td style="padding: 10px 10px; border-bottom: 1px solid var(--border);">${formatValue(getTypeLabel(transaction.type))}</td>
              <td style="padding: 10px 10px; border-bottom: 1px solid var(--border); text-align: left; direction: rtl;">${formatValue(formatMoney(transaction.amount))}</td>
              <td style="padding: 10px 10px; border-bottom: 1px solid var(--border);">${formatValue(formatTransactionDate(transaction.createdAt))}</td>
              <td style="padding: 10px 10px; border-bottom: 1px solid var(--border);">${formatValue(transaction.note || "—")}</td>
            </tr>
          `,
        )
        .join("")
    : `
      <tr>
        <td colspan="4" style="padding: 14px; text-align: center; color: var(--text-soft); background: var(--row-base);">
          لا توجد معاملات مسجلة لهذا العميل.
        </td>
      </tr>
    `;

  return `
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>تقرير</title>

  <style>
    @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap');

    :root {
      --bg: ${theme.bg};
      --surface: ${theme.surface};
      --surface-strong: ${theme.surfaceStrong};
      --text: ${theme.text};
      --text-soft: ${theme.textSoft};
      --text-muted: ${theme.textMuted};
      --text-h: ${theme.textHeading};
      --border: ${theme.border};
      --accent: ${theme.accent};
      --success: ${theme.success};
      --danger: ${theme.danger};
      --header: ${theme.header};
      --row-base: ${theme.rowBase};
      --row-alt: ${theme.rowAlt};
      --radius-lg: 20px;
      --radius-md: 16px;
      --shadow-elevated: 0 22px 48px rgba(2, 6, 23, 0.45), 0 8px 18px rgba(15, 23, 42, 0.38);
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    .page,
    .page * {
      color: var(--text);
      font-family: 'Cairo', sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    html, body {
      width: 100%;
      min-height: 100vh;
      margin: 0;
      padding: 0;
      background: var(--bg);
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
      background: var(--bg);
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
      color: var(--accent);
    ">
      الجمل
    </div>

    <!-- content -->
    <div style="position: relative; z-index: 1;">

      <!-- HEADER -->
      <header style="
        background: var(--header);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
        box-shadow: var(--shadow-elevated);
        padding: 14px 16px;
        display: flex;
        justify-content: space-between;
        margin-bottom: 12px;
      ">
        <div>
          <div style="font-size: 10px; color: var(--text-soft);">تاريخ الإصدار</div>
          <div style="font-size: 12px; font-weight: 600;">
            ${formatValue(reportDate)}
          </div>
        </div>

        <div style="text-align: right;">
          <div style="font-size: 24px; font-weight: 800;">الجمل</div>
          <div style="font-size: 13px; color: var(--text-muted);">تقرير بيانات العميل</div>
        </div>
      </header>

      <!-- separator -->
      <div style="
        height: 3px;
        background: linear-gradient(90deg, transparent, var(--accent), transparent);
        margin: 10px 0 14px;
      "></div>

      <!-- CUSTOMER -->
      <section style="
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
        box-shadow: var(--shadow-elevated);
        margin-bottom: 14px;
        overflow: hidden;
      ">
        <div style="
          display: flex;
          justify-content: space-between;
          padding: 14px 16px;
          border-bottom: 1px solid var(--border);
          background: var(--surface-strong);
        ">
          <h2 style="margin: 0; color: var(--accent); font-weight: 800;">
            ${formatValue(customer.fullName || "-")}
          </h2>

          <span style="
            padding: 5px 12px;
            border-radius: 999px;
            font-size: 12px;
            font-weight: 700;
            background: ${netBalance > 0 ? "#e8f5e9" : netBalance < 0 ? "#ffebee" : "#eceff1"};
            color: ${netBalance > 0 ? "#2e7d32" : netBalance < 0 ? "#c62828" : "#455a64"};
          ">
            ${formatValue(summaryStatus)}
          </span>
        </div>

        <div>
          ${infoRowsHtml}
        </div>
      </section>

      <!-- SUMMARY -->
      <section style="margin-bottom: 14px;">
        <h3 style="margin-bottom: 8px;">ملخص الحساب</h3>

        <table style="
          width: 100%;
          border-collapse: separate;
          border-spacing: 0;
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          overflow: hidden;
        ">
          <thead>
            <tr style="background: var(--header);">
              <th style="padding: 10px;">القيمة</th>
              <th style="padding: 10px;">البند</th>
            </tr>
          </thead>
          <tbody>
            ${summaryRowsHtml}
          </tbody>
        </table>
      </section>

      <!-- TRANSACTIONS -->
      <section>
        <h3 style="margin-bottom: 8px;">سجل المعاملات</h3>

        <table style="
          width: 100%;
          border-collapse: separate;
          border-spacing: 0;
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          overflow: hidden;
        ">
          <thead>
            <tr style="background: var(--header);">
              <th style="padding: 10px;">نوع المعاملة</th>
              <th style="padding: 10px;">المبلغ</th>
              <th style="padding: 10px;">التاريخ والوقت</th>
              <th style="padding: 10px;">ملاحظة</th>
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
`;
}

function buildWhatsAppMessage(customer, summary, downloadUrl) {
  const netBalance = Number(summary.netBalance || 0)
  const lines = [
    'تقرير حساب عميل',
    '',
    `الاسم: ${customer.fullName || '-'}`,
    `رقم الهاتف: ${customer.phoneNumber || '-'}`,
    `صافي الرصيد: ${formatSignedMoney(netBalance)}`,
  ]

  if (downloadUrl) {
    lines.push('', 'تحميل كشف الحساب:', downloadUrl)
  }

  return lines.join('\n')
}

function createPdfFile(pdfBlob, fileName) {
  try {
    return new File([pdfBlob], fileName, { type: 'application/pdf' })
  } catch {
    return null
  }
}

function openWhatsAppWithText(phoneNumber, message) {
  const whatsappUrl = `https://wa.me/${phoneNumber}?text=${encodeURIComponent(message)}`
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
      title: 'تقرير حساب العميل',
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
    title: 'تقرير حساب العميل',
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

// Helper function to create a Promise with timeout protection
function createTimeoutPromise(promise, timeoutMs = 15000, errorMessage = 'انتهت مهلة التنفيذ') {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(errorMessage)), timeoutMs)
    ),
  ])
}

export async function shareCustomerReportViaWhatsApp(customer) {
  try {
    const html2pdf = await loadHtml2PdfLibrary()

    // Step 1: Validate customer data
    console.log('🔵 Start generating PDF')
    if (!customer) {
      throw new Error('بيانات العميل غير متاحة للمشاركة')
    }

    // Step 2: Validate phone number
    const whatsappPhone = normalizePhoneForWhatsApp(customer.phoneNumber)
    if (!whatsappPhone || whatsappPhone.length < 10) {
      throw new Error('رقم هاتف العميل غير صالح للمشاركة عبر واتساب')
    }

    const summary = summarizeCustomer(customer)
    const fileName = `customer_report.pdf`

    // Step 3: Generate report HTML template
    const htmlString = createArabicPdfDocument(customer)

    // Step 4: Render HTML into a PDF blob with timeout protection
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

    console.log('✅ PDF generated successfully')

    // Step 5: Build the WhatsApp message
    const message = buildWhatsAppMessage(customer, summary, '')

    // Step 6: On mobile, share the file directly through the native share sheet
    const sharedViaNativeSheet = await tryNativePdfShare(pdfBlob, fileName, message).catch((shareError) => {
      if (shareError?.name === 'AbortError') {
        return true
      }

      console.warn('⚠️ Native PDF share failed, falling back to WhatsApp:', shareError)
      return false
    })

    if (sharedViaNativeSheet) {
      return {
        fileName,
        whatsappUrl: whatsappPhone ? `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(message)}` : '',
        downloadUrl: '',
      }
    }

    // Step 7: Desktop fallback - download the PDF locally and open WhatsApp with text
    const localDownloadUrl = downloadPdfLocally(pdfBlob, fileName)
    const whatsappUrl = whatsappPhone ? openWhatsAppWithText(whatsappPhone, message) : ''

    console.log('✅ Opening WhatsApp')

    return {
      fileName,
      whatsappUrl,
      downloadUrl: localDownloadUrl,
    }
  } catch (error) {
    // Log the error for debugging
    console.error('❌ Error generating the report:', error)

    // Fallback behavior: Still try to open WhatsApp with basic info
    try {
      console.log('🔵 Attempting fallback: Opening WhatsApp with text-only message')
      const fallbackMessage = `تقرير حساب عميل\n\nالاسم: ${customer?.fullName || '-'}\nرقم الهاتف: ${customer?.phoneNumber || '-'}`
      const fallbackPhone = normalizePhoneForWhatsApp(customer?.phoneNumber)

      if (fallbackPhone && fallbackPhone.length >= 10) {
        const fallbackUrl = `https://wa.me/${fallbackPhone}?text=${encodeURIComponent(fallbackMessage)}`
        window.open(fallbackUrl, '_blank', 'noopener,noreferrer')
        console.log('✅ Fallback: WhatsApp opened with text-only message')
      }
    } catch (fallbackError) {
      console.error('❌ Fallback failed:', fallbackError)
    }

    // Re-throw the original error so the UI handler can show the error message
    throw error
  }
}
