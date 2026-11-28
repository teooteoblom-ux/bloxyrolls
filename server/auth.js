import { scrypt, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { db } from './db.js';

const scryptAsync = promisify(scrypt);
const PARAMS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export const SESSION_COOKIE = 'br_session';
export const SESSION_MS = 30 * 24 * 3600_000;

export async function hashPassword(pw) {
  const salt = randomBytes(16);
  const h = await scryptAsync(pw, salt, 64, PARAMS);
  return `s1$${salt.toString('base64')}$${h.toString('base64')}`;
}

export async function verifyPassword(pw, stored) {
  const [v, s, h] = String(stored).split('$');
  if (v !== 's1' || !s || !h) return false;
  const hb = Buffer.from(h, 'base64');
  const c = await scryptAsync(pw, Buffer.from(s, 'base64'), hb.length, PARAMS);
  return timingSafeEqual(hb, c);
}

const sha = (t) => createHash('sha256').update(t).digest('hex');

export async function createSession(q, userId) {
  const token = randomBytes(32).toString('base64url');
  await q.run('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)', sha(token), userId, Date.now() + SESSION_MS);
  return token;
}

export async function destroySession(token) {
  if (token) await db.run('DELETE FROM sessions WHERE token_hash = ?', sha(token));
}

export function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export async function sessionUser(token) {
  if (!token) return null;
  return (await db.one(`SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
              WHERE s.token_hash = ? AND s.expires_at > ?`, sha(token), Date.now())) || null;
}

export function cookieHeader(value, { secure, maxAgeMs }) {
  return [
    `${SESSION_COOKIE}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Lax',
    `Max-Age=${Math.floor(maxAgeMs / 1000)}`, secure ? 'Secure' : '',
  ].filter(Boolean).join('; ');
}

// prune expired sessions hourly
setInterval(() => db.run('DELETE FROM sessions WHERE expires_at < ?', Date.now()).catch(() => {}), 3600_000).unref();
