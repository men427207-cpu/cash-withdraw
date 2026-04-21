# Server API (Backend)

Express + Prisma backend for the cash management system.

This service powers authentication, daily session accounting, customer ledgers, and temporary PDF endpoints.

## Features

- PIN-based authentication endpoints with signed token sessions.
- Daily sessions CRUD with computed balances and summaries.
- Transaction validation and balance safety checks.
- Customer accounts CRUD with per-customer transaction ledger.
- Server-side temporary PDF storage and download endpoints.
- SQLite + Prisma migrations.

## Tech Stack

- Node.js
- Express 4
- Prisma ORM 6
- SQLite
- Multer (file uploads)
- UUID (file naming)

## Prerequisites

- Node.js 18+ (LTS recommended)
- npm 9+

## Installation

From repository root:

```bash
npm install --prefix server
```

Or from this folder:

```bash
npm install
```

## Environment Variables

Create a `server/.env` file with at least:

```env
SESSION_SECRET=your_secure_random_secret
```

Notes:
- `SESSION_SECRET` is required for token signing.
- `JWT_SECRET` is accepted as fallback by auth utility.

## Database Setup

Apply migrations:

```bash
npm run migrate
```

Generate Prisma client manually if needed:

```bash
npm run generate
```

Open Prisma Studio:

```bash
npm run studio
```

## Usage

Run backend in dev watch mode:

```bash
npm run dev
```

Default server URL: http://localhost:5000

Health endpoint:

```http
GET /api/health
```

## API Overview

Base path: `/api`

### Auth
- `POST /auth/login`
- `POST /auth/logout`

### Sessions
- `GET /sessions`
- `GET /sessions/today`
- `GET /sessions/previous-balances?date=YYYY-MM-DD`
- `POST /sessions`
- `PUT /sessions/:id`
- `DELETE /sessions/:id`
- `GET /sessions/:id/transactions`
- `GET /sessions/:id/balances`
- `GET /sessions/:id/summary`
- `POST /sessions/:id/transactions`

### Transactions
- `PUT /transactions/:id`
- `DELETE /transactions/:id`

### Customers
- `GET /customers`
- `GET /customers/:id`
- `POST /customers`
- `PUT /customers/:id`
- `DELETE /customers/:id`
- `POST /customers/:id/transactions`

### PDFs
- `POST /pdfs/upload`
- `GET /pdfs/download/:filename`

## Project Structure

```text
server/
├─ package.json
├─ .env
├─ migrate-users.js
├─ prisma/
│  ├─ schema.prisma
│  └─ migrations/
├─ scripts/
│  ├─ seedDummyHistory.js
│  └─ seedDummyCustomers.js
├─ src/
│  ├─ server.js
│  ├─ lib/
│  │  ├─ prisma.js
│  │  └─ authToken.js
│  ├─ middleware/
│  │  └─ requireAuth.js
│  └─ routes/
│     ├─ auth.js
│     ├─ sessions.js
│     ├─ transactions.js
│     ├─ customers.js
│     └─ pdfs.js
└─ uploads/
```

## Seed & Utility Scripts

Initialize/reset local auth users table:

```bash
node migrate-users.js
```

Generate sample historical session data:

```bash
node scripts/seedDummyHistory.js
```

Generate sample customers and transactions:

```bash
node scripts/seedDummyCustomers.js
```

## Contributing

1. Keep route validation strict and explicit.
2. Preserve existing response shape unless versioning API changes.
3. For schema changes, include Prisma migration files.
4. Document any new env vars in this README.

## License

No standalone license file is currently present in this repository.
