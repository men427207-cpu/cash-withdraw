# Client App (Frontend)

Arabic-first React dashboard for daily cash operations and customer account tracking.

This app provides two main experiences:
- Main treasury dashboard for daily opening balances, transactions, and history.
- Customer accounts module for per-customer ledger management and report sharing.

## Features

- PIN-gated access flow with client-side session persistence.
- Daily session setup across payment methods:
	- Cash
	- InstaPay
	- Vodafone Cash
	- Fawry
- Transaction workflows:
	- Withdrawal
	- Deposit
	- Transfer between methods
- Automatic balance and summary visualization.
- Historical day browsing with read-only mode for non-current days.
- Customer accounts:
	- Create/list/view/delete customers
	- Customer deposit/withdrawal logging
	- Computed debtor/creditor/neutral status
- WhatsApp sharing flow for customer reports via generated PDF.

## Tech Stack

- React 19
- Vite 8
- JavaScript (ES Modules)
- CSS modules/files
- ESLint 9
- html2pdf.js (runtime CDN loading in report flow)

## Prerequisites

- Node.js 18+ (LTS recommended)
- npm 9+
- Running backend API (default: http://localhost:5000)

## Installation

From repository root:

```bash
npm install --prefix client
```

Or from this folder:

```bash
npm install
```

## Usage

Run in development:

```bash
npm run dev
```

Default app URL: http://localhost:5173

The Vite config proxies `/api` to `http://localhost:5000`.

Other scripts:

```bash
npm run build
npm run preview
npm run lint
```

## Routing & Entry Points

- `index.html` -> `src/main.jsx`
	- Renders main app (`src/App.jsx`) or customer module (`src/CustomerAccountsPage.jsx`) based on path.
- `login.html` -> `src/login.jsx`
	- Renders login screen (`src/pages/Login.jsx`).

Primary paths:
- `/` -> cash operations dashboard
- `/customers` -> customers list
- `/customers/new` -> create customer
- `/customers/:id` -> customer details
- `/customers/:id/transactions/new` -> create customer transaction
- `/login.html` -> login

## API Integration

All API calls are centralized in `src/services/api.js` using base path `/api`.

Key endpoint groups used by the frontend:
- `/api/auth` for login/logout
- `/api/sessions` and `/api/transactions` for treasury flows
- `/api/customers` for customer ledgers
- `/api/pdfs` for optional PDF upload/download

## Environment Notes

No required frontend `.env` variables are currently defined.

If you need custom API targets outside local proxy mode, add Vite env vars and adjust `src/services/api.js` and/or `vite.config.js`.

## Folder Structure

```text
client/
├─ package.json
├─ vite.config.js
├─ eslint.config.js
├─ index.html
├─ login.html
├─ src/
│  ├─ main.jsx
│  ├─ App.jsx
│  ├─ CustomerAccountsPage.jsx
│  ├─ login.jsx
│  ├─ pages/
│  │  └─ Login.jsx
│  ├─ services/
│  │  ├─ api.js
│  │  ├─ auth.js
│  │  └─ customerWhatsAppShare.js
│  └─ *.css
└─ public/
```

## Contributing

1. Keep UI behavior consistent with Arabic RTL layout.
2. Keep API access logic inside `src/services`.
3. Run lint and build before opening PRs.
4. For UX changes, include screenshots/GIFs in PR description.

## License

No standalone license file is currently present in this repository.
