const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const SESSION_TTL_SECONDS = 30 * 60;
const revokedTokens = new Map();

function loadDotEnvFile() {
  const envPath = path.resolve(__dirname, '../../.env');

  if (!fs.existsSync(envPath)) {
    return;
  }

  const content = fs.readFileSync(envPath, 'utf8');

  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const separatorIndex = trimmed.indexOf('=');

    if (separatorIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    let value = trimmed.slice(separatorIndex + 1).trim();

    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }

    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

function getSessionSecret() {
  if (process.env.SESSION_SECRET || process.env.JWT_SECRET) {
    return process.env.SESSION_SECRET || process.env.JWT_SECRET;
  }

  loadDotEnvFile();

  const secret = process.env.SESSION_SECRET || process.env.JWT_SECRET;

  if (!secret) {
    throw new Error('Missing SESSION_SECRET. Add it to server/.env or your shell environment.');
  }

  return secret;
}

function toBase64Url(value) {
  return Buffer.from(value).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(value) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padding = '='.repeat((4 - (normalized.length % 4)) % 4);

  return Buffer.from(normalized + padding, 'base64').toString('utf8');
}

function sign(input) {
  return crypto.createHmac('sha256', getSessionSecret()).update(input).digest('base64url');
}

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function pruneRevokedTokens(nowSeconds = Math.floor(Date.now() / 1000)) {
  for (const [signature, expiresAt] of revokedTokens.entries()) {
    if (expiresAt <= nowSeconds) {
      revokedTokens.delete(signature);
    }
  }
}

function createSessionToken(user) {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const header = {
    alg: 'HS256',
    typ: 'JWT',
  };
  const payload = {
    sub: String(user.id),
    name: user.name,
    iat: nowSeconds,
    exp: nowSeconds + SESSION_TTL_SECONDS,
  };

  const encodedHeader = toBase64Url(JSON.stringify(header));
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const signature = sign(`${encodedHeader}.${encodedPayload}`);

  return `${encodedHeader}.${encodedPayload}.${signature}`;
}

function verifySessionToken(token) {
  if (!token || typeof token !== 'string') {
    return null;
  }

  const parts = token.split('.');

  if (parts.length !== 3) {
    return null;
  }

  const [encodedHeader, encodedPayload, signature] = parts;
  const expectedSignature = sign(`${encodedHeader}.${encodedPayload}`);

  if (!safeEqual(signature, expectedSignature)) {
    return null;
  }

  try {
    const payload = JSON.parse(fromBase64Url(encodedPayload));
    const nowSeconds = Math.floor(Date.now() / 1000);

    pruneRevokedTokens(nowSeconds);

    if (revokedTokens.has(signature)) {
      return null;
    }

    if (!payload.exp || payload.exp <= nowSeconds) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader = '') {
  return cookieHeader.split(';').reduce((cookies, segment) => {
    const [rawKey, ...rawValueParts] = segment.trim().split('=');

    if (!rawKey) {
      return cookies;
    }

    cookies[rawKey] = decodeURIComponent(rawValueParts.join('='));
    return cookies;
  }, {});
}

function getTokenFromRequest(req) {
  const authorization = req.headers.authorization || '';

  if (authorization.startsWith('Bearer ')) {
    return authorization.slice(7).trim();
  }

  const cookies = parseCookies(req.headers.cookie || '');

  return cookies.session_token || cookies.auth_token || null;
}

function revokeSessionToken(token) {
  const parts = token.split('.');

  if (parts.length !== 3) {
    return false;
  }

  const payload = verifySessionToken(token);

  if (!payload) {
    return false;
  }

  const signature = parts[2];
  revokedTokens.set(signature, payload.exp || Math.floor(Date.now() / 1000));

  return true;
}

module.exports = {
  SESSION_TTL_SECONDS,
  createSessionToken,
  getTokenFromRequest,
  getSessionSecret,
  revokeSessionToken,
  verifySessionToken,
};
