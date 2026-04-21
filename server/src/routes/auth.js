const express = require('express');
const prisma = require('../lib/prisma');
const {
  SESSION_TTL_SECONDS,
  createSessionToken,
  getTokenFromRequest,
  revokeSessionToken,
} = require('../lib/authToken');

const router = express.Router();
const DEFAULT_USERS = [{ id: 1, name: "test User", pinCode: "123456" }];

let usersBootstrapPromise;

function normalizePin(pin) {
  return String(pin || '').trim();
}

function isValidPin(pin) {
  return /^\d{6}$/.test(pin);
}

async function ensureUsersTableReady() {
  if (!usersBootstrapPromise) {
    usersBootstrapPromise = (async () => {
      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          pin_code TEXT NOT NULL UNIQUE CHECK (length(pin_code) = 6),
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
      `);

      const countRows = await prisma.$queryRawUnsafe('SELECT COUNT(*) AS count FROM users');
      const row = Array.isArray(countRows) ? countRows[0] : null;
      const count = Number(row?.count ?? 0);

      if (count === 0) {
        for (const user of DEFAULT_USERS) {
          await prisma.$executeRaw`
            INSERT INTO users (id, name, pin_code, created_at)
            VALUES (${user.id}, ${user.name}, ${user.pinCode}, CURRENT_TIMESTAMP)
          `;
        }
      }
    })().catch((error) => {
      usersBootstrapPromise = undefined;
      throw error;
    });
  }

  return usersBootstrapPromise;
}

function sendAuthError(res, error) {
  const message = String(error?.message || 'Unknown error');

  if (message.includes('Missing SESSION_SECRET')) {
    return res.status(500).json({
      code: 'AUTH_SECRET_MISSING',
      error: 'Server auth secret is missing. Add SESSION_SECRET in server/.env and restart the server.',
    });
  }

  if (message.includes('no such table: users')) {
    return res.status(503).json({
      code: 'AUTH_STORAGE_NOT_READY',
      error: 'Users storage is not ready yet. Retry login or run node server/migrate-users.js once.',
    });
  }

  return res.status(500).json({
    code: 'AUTH_INTERNAL_ERROR',
    error: 'Authentication failed due to an internal server error.',
  });
}

router.post('/login', async (req, res) => {
  try {
    await ensureUsersTableReady();

    const pin = normalizePin(req.body.pin ?? req.body.pinCode ?? req.body.pin_code);

    if (!isValidPin(pin)) {
      return res.status(400).json({ code: 'PIN_INVALID_FORMAT', error: 'PIN must be a 6-digit code' });
    }

    const matches = await prisma.$queryRaw`
      SELECT id, name, pin_code, created_at
      FROM users
      WHERE pin_code = ${pin}
      LIMIT 1
    `;

    const user = Array.isArray(matches) ? matches[0] : null;

    if (!user) {
      return res.status(401).json({ code: 'PIN_INVALID_CREDENTIALS', error: 'Invalid PIN code' });
    }

    const token = createSessionToken(user);
    const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();

    return res.json({
      expiresAt,
      expiresInSeconds: SESSION_TTL_SECONDS,
      token,
      user: {
        id: user.id,
        name: user.name,
      },
    });
  } catch (error) {
    return sendAuthError(res, error);
  }
});

router.post('/logout', async (req, res) => {
  try {
    const token = getTokenFromRequest(req) || req.body?.token || '';

    if (token) {
      revokeSessionToken(token);
    }

    return res.json({ success: true });
  } catch (error) {
    return sendAuthError(res, error);
  }
});

module.exports = router;
