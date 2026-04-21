const API_BASE = "/api";

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  const text = await response.text();
  const data = text ? JSON.parse(text) : null;

  if (!response.ok) {
    throw new Error(data?.error || "حدث خطأ غير متوقع");
  }

  return data;
}

export const api = {
  listSessions: () => request("/sessions"),
  getTodaySession: () => request("/sessions/today"),
  getSession: (id) => request(`/sessions/${id}`),
  createSession: (payload) =>
    request("/sessions", { method: "POST", body: JSON.stringify(payload) }),
  updateSession: (id, payload) =>
    request(`/sessions/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteSession: (id) => request(`/sessions/${id}`, { method: "DELETE" }),
  getSessionTransactions: (id) => request(`/sessions/${id}/transactions`),
  createTransaction: (sessionId, payload) =>
    request(`/sessions/${sessionId}/transactions`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getSessionBalances: (id) => request(`/sessions/${id}/balances`),
  getSessionSummary: (id) => request(`/sessions/${id}/summary`),
  updateTransaction: (id, payload) =>
    request(`/transactions/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteTransaction: (id) =>
    request(`/transactions/${id}`, { method: "DELETE" }),
  getPreviousBalances: (date) =>
    request(`/sessions/previous-balances?date=${encodeURIComponent(date)}`),
  listCustomers: () => request("/customers"),
  getCustomer: (id) => request(`/customers/${id}`),
  createCustomer: (payload) =>
    request("/customers", { method: "POST", body: JSON.stringify(payload) }),
  createCustomerTransaction: (customerId, payload) =>
    request(`/customers/${customerId}/transactions`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateCustomer: (id, payload) =>
    request(`/customers/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteCustomer: (id) => request(`/customers/${id}`, { method: "DELETE" }),
  updateCustomerTransaction: (customerId, transactionId, payload) =>
    request(`/customers/${customerId}/transactions/${transactionId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteCustomerTransaction: (customerId, transactionId) =>
    request(`/customers/${customerId}/transactions/${transactionId}`, {
      method: "DELETE",
    }),
  uploadPdfForSharing: (pdfBlob) => {
    const formData = new FormData();
    formData.append("pdf", pdfBlob, "report.pdf");

    return fetch(`${API_BASE}/pdfs/upload`, {
      method: "POST",
      body: formData,
    }).then(async (response) => {
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || "تعذر رفع ملف التقرير");
      }
      return data;
    });
  },
};
