# Fawry Cash Management

A full-stack cash operations dashboard for daily treasury tracking and customer account management.

The project helps small finance/cash-desk teams manage:
- Daily opening balances across multiple payment channels (Cash, InstaPay, Vodafone Cash, Fawry)
- Day-to-day transactions (withdrawal, deposit, transfer)
- Historical session summaries
- Customer accounts with per-customer ledgers
- Shareable customer PDF reports for WhatsApp workflows

The UI is Arabic-first (RTL) and built for operational use with quick data entry and balance visibility.

## Features

### Daily Cash Operations
- Create one session per day with opening balances
- Optionally carry forward previous day balances
- Record withdrawals, deposits, and transfers between methods
- Automatic running balance calculation per payment method
- Daily summary with totals and variance from opening balances
- Historical day browsing with read-only protection for past sessions

### Customer Accounts Module
- Create, view, update, and delete customer profiles
- Record deposit/withdrawal transactions per customer
- Automatic customer status calculation:
  - Creditor (دائن)
  - Debtor (مدين)
  - Neutral (متوازن)
- Search customers by name or phone
- Quick account summaries and detailed transaction history

### Reporting & Sharing
- Generate Arabic PDF customer report in the browser
- Share report flow optimized for WhatsApp:
  - Native share API on supported mobile devices
  - Desktop fallback (download PDF + open WhatsApp message)
- Server-side temporary PDF upload/download endpoint (with timed cleanup)

### Authentication
- PIN-based login (6 digits)
- Signed session tokens with expiration (default 30 minutes)
- Logout + token revocation support
- Auto-bootstrap of a local users table if missing

## Tech Stack

### Frontend
- React 19
- Vite 8
- JavaScript (ES Modules)
- CSS (custom styles)
- Tailwind CSS dependency present
- Cairo and Arabic-friendly font assets
- html2pdf.js (loaded from CDN at runtime for customer report generation)

### Backend
- Node.js + Express 4
- Prisma ORM 6
- SQLite database (local file)
- Multer for PDF uploads
- UUID for uploaded file naming

### Tooling
- ESLint 9 (frontend)
- Concurrently (run client + server together)

## Prerequisites

Install the following:
- Node.js 18+ (recommended: latest LTS)
- npm 9+

No external database server is required (SQLite is used locally).

## Installation

1. Clone the repository.
2. Install root dependencies:

```bash
npm install
```

3. Install frontend dependencies:

```bash
npm install --prefix client
```

4. Install backend dependencies:

```bash
npm install --prefix server
```

5. Create backend environment file:

```bash
copy server\.env.example server\.env
```

6. Run Prisma migrations:

```bash
npm run db:migrate
```

Optional (seed/demo helpers):

```bash
node server/migrate-users.js
node server/scripts/seedDummyHistory.js
node server/scripts/seedDummyCustomers.js
```

## Usage

### Run Full Stack (recommended)

```bash
npm run dev
```

This starts:
- Frontend: Vite dev server on http://localhost:5173
- Backend: Express API on http://localhost:5000

Vite proxy forwards /api to backend in development.

### Run Services Separately

Frontend only:

```bash
npm run client
```

Backend only:

```bash
npm run server
```

### Login

Use a user PIN to login
  - For test the app use : { "pin": "123456" }

### Database Utilities

Run migrations:

```bash
npm run db:migrate
```

Open Prisma Studio:

```bash
npm run db:studio
```

## Project Structure

```text
cash-withdraw/
├─ package.json                     # Root scripts to run client/server together
├─ README.md                        # Project documentation
├─ client/
│  ├─ package.json                  # Frontend scripts/dependencies
│  ├─ vite.config.js                # Dev server + /api proxy to backend
│  ├─ index.html                    # Main app entry document
│  ├─ login.html                    # Login page entry document
│  └─ src/
│     ├─ main.jsx                   # App bootstrap + route gate by auth/session
│     ├─ App.jsx                    # Daily cash session and transaction dashboard
│     ├─ CustomerAccountsPage.jsx   # Customer ledger module screens
│     ├─ login.jsx                  # Login entry bootstrap
│     ├─ pages/Login.jsx            # PIN login UI
│     └─ services/
│        ├─ api.js                  # Frontend API client
│        ├─ auth.js                 # Session storage + auth API helpers
│        └─ customerWhatsAppShare.js# PDF generation and WhatsApp share flow
└─ server/
   ├─ package.json                  # Backend scripts/dependencies
   ├─ .env.example                  # Required auth secret example
   ├─ migrate-users.js              # Creates/seeds users table (legacy helper)
   ├─ prisma/
   │  ├─ schema.prisma              # DB schema (sessions, transactions, customers)
   │  └─ migrations/                # SQL migrations
   ├─ scripts/
   │  ├─ seedDummyHistory.js        # Seeds historical session data
   │  └─ seedDummyCustomers.js      # Seeds customer accounts + transactions
   ├─ src/
   │  ├─ server.js                  # Express entrypoint + route wiring
   │  ├─ lib/
   │  │  ├─ prisma.js               # Prisma client singleton
   │  │  └─ authToken.js            # Token creation/verification/revocation
   │  ├─ middleware/
   │  │  └─ requireAuth.js          # Auth guard middleware (available)
   │  └─ routes/
   │     ├─ auth.js                 # Login/logout endpoints
   │     ├─ sessions.js             # Daily sessions + embedded transaction create/read
   │     ├─ transactions.js         # Update/delete session transactions
   │     ├─ customers.js            # Customer accounts + customer transactions
   │     └─ pdfs.js                 # PDF upload/download endpoints
   └─ uploads/                      # Temporary uploaded PDFs
```

## Environment Variables

Create server/.env from server/.env.example.

Required:

```env
SESSION_SECRET=your_secure_random_secret
```

Notes:
- SESSION_SECRET is used to sign authentication tokens.
- JWT_SECRET is also accepted as a fallback by the auth utility.
- Prisma uses SQLite with a file datasource configured in schema.prisma, so DATABASE_URL is not required for current setup.

## API Documentation

Base URL: /api

### Health
- GET /health
  - Returns service status and timestamp.

### Auth
- POST /auth/login
  - Body: { "pin": "123456" }
  - Returns token, expiry, and user profile.
- POST /auth/logout
  - Optional Bearer token/body token to revoke active session.

### Daily Sessions
- GET /sessions
  - List all sessions (newest first) with computed balances and summary.
- GET /sessions/today
  - Get today session or null.
- GET /sessions/previous-balances?date=YYYY-MM-DD
  - Compute carry-forward balances from previous session.
- POST /sessions
  - Create a new day session.
  - Body example:
    {
      "date": "2026-04-04",
      "initialCash": 1200,
      "initialInstaPay": 800,
      "initialVodafone": 500,
      "initialFawry": 300,
      "carryForward": false
    }
- PUT /sessions/:id
  - Update opening balances for a session.
- DELETE /sessions/:id
  - Delete a session.
- GET /sessions/:id/transactions
  - List transactions for a session.
- GET /sessions/:id/balances
  - Get computed method balances.
- GET /sessions/:id/summary
  - Get summary totals.
- POST /sessions/:id/transactions
  - Create transaction in a session.
  - Body example:
    {
      "type": "withdrawal",
      "amount": 150,
      "paymentMethod": "cash",
      "toMethod": null,
      "note": "sample"
    }

### Transactions
- PUT /transactions/:id
  - Update existing transaction.
- DELETE /transactions/:id
  - Delete transaction.

### Customers
- GET /customers
  - List customers with computed totals and status.
- GET /customers/:id
  - Get customer details with transaction history.
- POST /customers
  - Create customer.
  - Body: { "fullName": "...", "phoneNumber": "+201...", "notes": "..." }
- PUT /customers/:id
  - Update customer profile.
- DELETE /customers/:id
  - Delete customer and related transactions.
- POST /customers/:id/transactions
  - Add customer transaction.
  - Body: { "type": "deposit" | "withdrawal", "amount": 500, "note": "..." }

### PDFs
- POST /pdfs/upload
  - Multipart form-data, field name: pdf
  - Returns temporary download URL.
- GET /pdfs/download/:filename
  - Downloads a stored PDF file.

## Entry Points & Core Logic

### Frontend
- client/index.html -> src/main.jsx
- client/login.html -> src/login.jsx

Core flows:
- src/main.jsx decides whether to render login, dashboard, or customer module based on session + path.
- src/App.jsx manages daily sessions, balances, transaction CRUD, and historical review.
- src/CustomerAccountsPage.jsx handles customer CRUD, per-customer transaction logging, and report sharing.

### Backend
- server/src/server.js is the API entrypoint and route registrar.
- server/src/routes/sessions.js contains business logic for balance calculations and summary aggregation.
- server/src/routes/transactions.js validates update/delete behavior and prevents invalid post-edit balances.
- server/src/routes/customers.js computes customer financial status from ledger transactions.
- server/src/lib/authToken.js provides token signing/verification/revocation.

## Contributing

1. Fork the repository and create a feature branch.
2. Keep changes focused and small.
3. Run lint/build checks before opening a PR:

```bash
npm run lint --prefix client
npm run build --prefix client
```

4. Include clear PR notes:
- Problem addressed
- Approach taken
- Any migration or environment impact
- Screenshots for UI changes (if applicable)

Suggested contribution areas:
- Add backend route protection using the existing auth middleware
- Add automated tests (frontend + API)
- Improve error localization consistency (Arabic/English)

## License

No license file is currently present in this repository.

If this project is intended to be open source, add a LICENSE file (for example MIT) and update this section accordingly.
