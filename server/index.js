import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, normalize, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { db, tx, ready, close, isRemote } from './db.js';
import { HttpError, limiter, randInt } from './util.js';
import {
  ECONOMY, UPGRADES, upgradeCost, BANNERS, AVATAR_COLORS, AURAS, ACHIEVEMENTS, publicCatalog,
} from './catalog.js';
import {
  privateUser, publicProfile, userById, userByName, upgradeLevels, capacityOf, levelFromXp,
  statsOf, achievementsOf, dailyAmount, validSpecies, petCount,
} from './players.js';
import { playGame, activeRound } from './games.js';
import {
  hashPassword, verifyPassword, createSession, destroySession, sessionUser, parseCookies,
  cookieHeader, SESSION_COOKIE, SESSION_MS,
} from './auth.js';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const PORT = Number(process.env.PORT) || 3000;
const SECURE_COOKIES = process.env.COOKIE_SECURE === '1';
// Behind a hosting proxy (Render, Railway, nginx…) the socket address is the proxy's.
// With TRUST_PROXY=1 we use the address the proxy appended last to X-Forwarded-For,
// which the visitor can't forge (they can only prepend entries).
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
function clientIp(req) {
  if (TRUST_PROXY) {
    const xff = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (xff.length) return xff[xff.length - 1];
  }
  return req.socket.remoteAddress || '?';
}

/* ---------- rate limits ---------- */
const authLimit = limiter(10, 10 * 60_000);   // per IP: 10 auth attempts / 10 min
const actionLimit = limiter(150, 60_000);     // per user: 150 actions / min
const readLimit = limiter(300, 60_000);       // per IP: 300 reads / min
const chatBurst = limiter(1, 2_500);          // per user: 1 message / 2.5 s
const chatMinute = limiter(12, 60_000);       // per user: 12 messages / min

/* ---------- tiny router ---------- */
const routes = [];
const route = (method, path, handler, opts = {}) => {
  const keys = [];
  const re = new RegExp('^' + path.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '$');
  routes.push({ method, re, keys, handler, ...opts });
};

const requireUser = (ctx) => {
  if (!ctx.user) throw new HttpError(401, 'Please log in first.');
  actionLimit('u' + ctx.user.id);
  return ctx.user;
};
const str = (v, name) => {
  if (typeof v !== 'string') throw new HttpError(400, `${name} is required.`);
  return v;
};

/* ---------- auth ---------- */
const USERNAME_RE = /^[A-Za-z0-9_]{3,16}$/;

route('POST', '/api/auth/register', async (ctx) => {
  authLimit('a' + ctx.ip);
  const username = str(ctx.body.username, 'Username').trim();
  const password = str(ctx.body.password, 'Password');
  if (!USERNAME_RE.test(username)) throw new HttpError(400, 'Usernames are 3–16 letters, numbers or underscores.');
  if (password.length < 8 || password.length > 128) throw new HttpError(400, 'Passwords need 8–128 characters.');
  if (await userByName(db, username)) throw new HttpError(409, 'That username is taken.');
  const hash = await hashPassword(password);
  return tx(async (q) => {
    if (await userByName(q, username)) throw new HttpError(409, 'That username is taken.');
    const { lastInsertRowid: id } = await q.run(
      `INSERT INTO users (username, pass_hash, created_at, gems, pity_threshold, avatar_color)
       VALUES (?, ?, ?, ?, ?, ?)`, username, hash, Date.now(), ECONOMY.startGems,
      randInt(ECONOMY.pityMin, ECONOMY.pityMax), AVATAR_COLORS[randInt(0, 3)]);
    ctx.setCookie(await createSession(q, id));
    return { me: await privateUser(q, await userById(q, id)) };
  });
});

route('POST', '/api/auth/login', async (ctx) => {
  authLimit('a' + ctx.ip);
  const username = str(ctx.body.username, 'Username').trim();
  const password = str(ctx.body.password, 'Password');
  const u = await userByName(db, username);
  // verify against a dummy hash when the user doesn't exist, to keep timing similar
  const ok = await verifyPassword(password, u?.pass_hash ?? 's1$AAAAAAAAAAAAAAAAAAAAAA==$' + 'A'.repeat(86));
  if (!u || !ok || u.is_bot) throw new HttpError(401, 'Wrong username or password.');
  ctx.setCookie(await createSession(db, u.id));
  return { me: await privateUser(db, u) };
});

route('POST', '/api/auth/logout', async (ctx) => {
  await destroySession(ctx.token);
  ctx.clearCookie();
  return { ok: true };
});

route('GET', '/api/me', async (ctx) => ({ me: ctx.user ? await privateUser(db, ctx.user) : null }));
route('GET', '/api/catalog', () => publicCatalog());

/* ---------- wallet ---------- */
route('POST', '/api/wallet/daily', (ctx) => {
  const u0 = requireUser(ctx);
  return tx(async (q) => {
    const u = await userById(q, u0.id);
    const t = Date.now();
    if (t < u.last_daily + ECONOMY.dailyCooldownMs) throw new HttpError(400, 'Your daily gems are not ready yet.');
    const amount = dailyAmount(u);
    await q.run('UPDATE users SET gems = gems + ?, last_daily = ? WHERE id = ?', amount, t, u.id);
    return { amount, me: await privateUser(q, await userById(q, u.id)) };
  });
});

route('POST', '/api/wallet/refill', (ctx) => {
  const u0 = requireUser(ctx);
  return tx(async (q) => {
    const u = await userById(q, u0.id);
    const t = Date.now();
    if (u.gems >= ECONOMY.refillBelow) throw new HttpError(400, `Refills are for balances under ${ECONOMY.refillBelow} gems.`);
    if (t < u.last_refill + ECONOMY.refillCooldownMs) throw new HttpError(400, 'Refill is cooling down.');
    await q.run('UPDATE users SET gems = gems + ?, last_refill = ? WHERE id = ?', ECONOMY.refillAmount, t, u.id);
    return { amount: ECONOMY.refillAmount, me: await privateUser(q, await userById(q, u.id)) };
  });
});

/* ---------- games ---------- */
route('POST', '/api/games/:id', (ctx) => {
  const u0 = requireUser(ctx);
  return tx(async (q) => {
    const result = await playGame(q, await userById(q, u0.id), ctx.params.id, ctx.body);
    return { result, me: await privateUser(q, await userById(q, u0.id)) };
  });
});

route('GET', '/api/games/:id/state', async (ctx) => {
  const u = requireUser(ctx);
  return activeRound(db, u.id, ctx.params.id);
});

/* ---------- inventory ---------- */
route('GET', '/api/inventory', async (ctx) => {
  const u = requireUser(ctx);
  const [pets, ups] = await Promise.all([
    db.all('SELECT id, species, rarity, level, value, created_at FROM pets WHERE user_id = ? ORDER BY id DESC', u.id),
    upgradeLevels(db, u.id),
  ]);
  return { pets, capacity: capacityOf(ups) };
});

route('POST', '/api/inventory/sell', (ctx) => {
  const u0 = requireUser(ctx);
  const ids = ctx.body.ids;
  if (!Array.isArray(ids) || !ids.length || ids.length > 500 || !ids.every(Number.isInteger)) {
    throw new HttpError(400, 'Choose which pets to sell.');
  }
  return tx(async (q) => {
    let total = 0;
    const unique = [...new Set(ids)];
    for (const id of unique) {
      const p = await q.one('SELECT value FROM pets WHERE id = ? AND user_id = ?', id, u0.id);
      if (!p) throw new HttpError(404, 'One of those pets is not in your inventory.');
      await q.run('DELETE FROM pets WHERE id = ?', id);
      total += p.value;
    }
    await q.run('UPDATE users SET gems = gems + ? WHERE id = ?', total, u0.id);
    return { sold: unique.length, total, me: await privateUser(q, await userById(q, u0.id)) };
  });
});

/* ---------- upgrades ---------- */
route('POST', '/api/upgrades/:key', (ctx) => {
  const u0 = requireUser(ctx);
  const up = UPGRADES.find((x) => x.key === ctx.params.key);
  if (!up) throw new HttpError(404, 'Unknown upgrade.');
  return tx(async (q) => {
    const u = await userById(q, u0.id);
    const level = (await upgradeLevels(q, u.id))[up.key];
    if (level >= up.max) throw new HttpError(400, 'That upgrade is already maxed.');
    const cost = upgradeCost(up, level);
    // the client states the price it showed the player; refuse if it no longer matches
    if (ctx.body.expectedCost !== cost) throw new HttpError(409, 'The price changed. Please review it and confirm again.');
    if (u.gems < cost) throw new HttpError(400, 'Not enough gems for this upgrade.');
    await q.run('UPDATE users SET gems = gems - ? WHERE id = ?', cost, u.id);
    await q.run(`INSERT INTO upgrades (user_id, key, level) VALUES (?, ?, 1)
         ON CONFLICT(user_id, key) DO UPDATE SET level = level + 1`, u.id, up.key);
    return { key: up.key, level: level + 1, cost, me: await privateUser(q, await userById(q, u.id)) };
  });
});

/* ---------- profiles ---------- */
route('GET', '/api/profile/:name', async (ctx) => {
  readLimit('r' + ctx.ip);
  const u = await userByName(db, decodeURIComponent(ctx.params.name));
  if (!u) throw new HttpError(404, 'Player not found.');
  return { profile: await publicProfile(db, u) };
});

route('POST', '/api/profile', (ctx) => {
  const u0 = requireUser(ctx);
  return tx(async (q) => {
    const u = await userById(q, u0.id);
    const b = ctx.body;
    const level = levelFromXp(u.xp);
    const ups = await upgradeLevels(q, u.id);
    const unlocked = achievementsOf(statsOf(u, ups, await petCount(q, u.id)));
    const next = {
      banner: u.banner, badge: u.badge, aura: u.aura, avatar_species: u.avatar_species,
      avatar_color: u.avatar_color, bio: u.bio,
    };
    if (b.banner !== undefined) {
      const ban = BANNERS.find((x) => x.id === b.banner);
      if (!ban) throw new HttpError(400, 'Unknown banner.');
      if (level < ban.minLevel) throw new HttpError(403, `That banner unlocks at level ${ban.minLevel}.`);
      next.banner = ban.id;
    }
    if (b.badge !== undefined) {
      if (b.badge !== null && !(ACHIEVEMENTS.some((a) => a.id === b.badge) && unlocked.includes(b.badge))) {
        throw new HttpError(403, 'Unlock that achievement first.');
      }
      next.badge = b.badge;
    }
    if (b.aura !== undefined) {
      if (!Number.isInteger(b.aura) || !AURAS[b.aura]) throw new HttpError(400, 'Unknown aura.');
      if (b.aura > ups.aura) throw new HttpError(403, 'Forge that aura in Upgrades first.');
      next.aura = b.aura;
    }
    if (b.avatarSpecies !== undefined) {
      if (!validSpecies(b.avatarSpecies)) throw new HttpError(400, 'Unknown pet.');
      const owns = b.avatarSpecies === 'nebula_cat' ||
        await q.one('SELECT 1 AS ok FROM pets WHERE user_id = ? AND species = ? LIMIT 1', u.id, b.avatarSpecies);
      if (!owns) throw new HttpError(403, 'Hatch that pet first to use it as your avatar.');
      next.avatar_species = b.avatarSpecies;
    }
    if (b.avatarColor !== undefined) {
      if (!AVATAR_COLORS.includes(b.avatarColor)) throw new HttpError(400, 'Unknown color.');
      next.avatar_color = b.avatarColor;
    }
    if (b.bio !== undefined) {
      if (typeof b.bio !== 'string' || b.bio.length > 120) throw new HttpError(400, 'Bios can be up to 120 characters.');
      next.bio = b.bio.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
    }
    await q.run(`UPDATE users SET banner = ?, badge = ?, aura = ?, avatar_species = ?, avatar_color = ?, bio = ?
         WHERE id = ?`, next.banner, next.badge, next.aura, next.avatar_species, next.avatar_color, next.bio, u.id);
    return { me: await privateUser(q, await userById(q, u.id)) };
  });
});

/* ---------- community ---------- */
route('GET', '/api/leaderboard', async (ctx) => {
  readLimit('r' + ctx.ip);
  const by = ctx.query.get('by') === 'games' ? 'games_played' : 'gems_earned';
  const rows = await db.all(`SELECT u.username, u.xp, u.gems_earned, u.games_played, u.best_rarity, u.avatar_species,
                           u.avatar_color, u.aura, u.is_bot
                    FROM users u ORDER BY ${by} DESC, u.id ASC LIMIT 50`);
  return {
    players: rows.map((r, i) => ({
      rank: i + 1, username: r.username, level: levelFromXp(r.xp), gemsEarned: r.gems_earned,
      gamesPlayed: r.games_played, bestRarity: r.best_rarity, isBot: !!r.is_bot,
      cosmetics: { avatarSpecies: r.avatar_species, avatarColor: r.avatar_color, aura: r.aura },
    })),
  };
});

route('GET', '/api/feed', async (ctx) => {
  readLimit('r' + ctx.ip);
  const [drops, totals, hatched, wins] = await Promise.all([
    db.all(`SELECT p.species, p.rarity, p.level, p.value, p.created_at, u.username
            FROM pets p JOIN users u ON u.id = p.user_id
            ORDER BY p.rarity DESC, p.id DESC LIMIT 12`),
    db.one(`SELECT COUNT(*) AS players, COALESCE(SUM(gems_earned),0) AS earned,
                   COALESCE(SUM(games_played),0) AS games FROM users`),
    db.one('SELECT COUNT(*) AS n FROM pets'),
    db.all(`SELECT r.game, r.bet, r.payout, r.created_at, u.username, u.avatar_species, u.avatar_color, u.aura
            FROM rounds r JOIN users u ON u.id = r.user_id
            WHERE r.payout > r.bet AND r.game IN ('dice', 'coinflip', 'upgrader', 'mines', 'blackjack')
            ORDER BY r.id DESC LIMIT 10`),
  ]);
  return {
    drops, totals: { ...totals, hatched: hatched.n },
    wins: wins.map((w) => ({ game: w.game, bet: w.bet, payout: w.payout, createdAt: w.created_at, username: w.username,
      cosmetics: { avatarSpecies: w.avatar_species, avatarColor: w.avatar_color, aura: w.aura } })),
  };
});

/* ---------- live chat ---------- */
const seen = new Map(); // visitor key -> last poll time, for the "online" count
setInterval(() => { const t = Date.now() - 60_000; for (const [k, v] of seen) if (v < t) seen.delete(k); }, 30_000).unref();
const URL_RE = /(https?:\/\/|www\.|discord\.gg|\b[a-z0-9-]+\.(com|net|org|gg|io|xyz|me|co|ly|ru|tk)\b)/i;

route('GET', '/api/chat', async (ctx) => {
  readLimit('r' + ctx.ip);
  seen.set(ctx.user ? 'u' + ctx.user.id : 'i' + ctx.ip, Date.now());
  const after = Math.max(0, Number.parseInt(ctx.query.get('after') || '0', 10) || 0);
  const rows = await db.all(`SELECT c.id, c.body, c.created_at, u.username, u.xp, u.avatar_species, u.avatar_color, u.aura
                             FROM chat c JOIN users u ON u.id = c.user_id
                             WHERE c.id > ? ORDER BY c.id DESC LIMIT 50`, after);
  return {
    online: seen.size,
    messages: rows.reverse().map((r) => ({ id: r.id, body: r.body, createdAt: r.created_at, username: r.username,
      level: levelFromXp(r.xp), cosmetics: { avatarSpecies: r.avatar_species, avatarColor: r.avatar_color, aura: r.aura } })),
  };
});

route('POST', '/api/chat', async (ctx) => {
  const u = requireUser(ctx);
  let body = str(ctx.body.body, 'Message').replace(/[\u0000-\u001f\u007f​-‏‪-‮]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!body) throw new HttpError(400, 'Type a message first.');
  if (body.length > 200) throw new HttpError(400, 'Messages can be up to 200 characters.');
  if (URL_RE.test(body)) throw new HttpError(400, 'Links aren’t allowed in chat.');
  if (levelFromXp(u.xp) < 2) throw new HttpError(403, 'Reach level 2 to chat. Play a few games first!');
  chatBurst('c' + u.id);
  chatMinute('m' + u.id);
  const { lastInsertRowid } = await db.run('INSERT INTO chat (user_id, body, created_at) VALUES (?, ?, ?)', u.id, body, Date.now());
  // keep the table small
  if (lastInsertRowid % 100 === 0) await db.run('DELETE FROM chat WHERE id <= ?', lastInsertRowid - 500);
  return { id: lastInsertRowid };
});

/* ---------- HTTP plumbing ---------- */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.json': 'application/json', '.woff2': 'font/woff2',
};
const SECURITY_HEADERS = {
  'Content-Security-Policy': [
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com", "img-src 'self' data:", "connect-src 'self'",
    "frame-ancestors 'none'", "base-uri 'none'", "form-action 'self'", "object-src 'none'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, { ...SECURITY_HEADERS, ...headers });
  res.end(body);
}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > 16_384) throw new HttpError(413, 'Request too large.');
    chunks.push(c);
  }
  if (!size) return {};
  try {
    const v = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch { throw new HttpError(400, 'Invalid JSON.'); }
}

async function serveStatic(req, res, pathname) {
  let rel = normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/, '');
  if (rel.includes('..')) return send(res, 400, 'Bad path');
  let file = join(PUBLIC, rel || 'index.html');
  let st = await stat(file).catch(() => null);
  if (!st || st.isDirectory()) {
    if (extname(rel)) return send(res, 404, 'Not found', { 'Content-Type': 'text/plain' });
    file = join(PUBLIC, 'index.html'); // SPA fallback
  }
  const body = await readFile(file);
  send(res, 200, req.method === 'HEAD' ? undefined : body, {
    'Content-Type': MIME[extname(file)] || 'application/octet-stream',
    'Cache-Control': extname(file) === '.html' ? 'no-cache' : 'public, max-age=300',
  });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const ip = clientIp(req);
  try {
    if (!url.pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
      return await serveStatic(req, res, url.pathname);
    }
    const r = routes.find((x) => x.method === req.method && x.re.test(url.pathname));
    if (!r) throw new HttpError(404, 'Not found.');
    if (req.method !== 'GET') {
      // CSRF defence: browsers can't send this header cross-site without a CORS preflight, which we never allow
      if (req.headers['x-bloxyrolls'] !== '1' || !String(req.headers['content-type']).startsWith('application/json')) {
        throw new HttpError(403, 'Request blocked.');
      }
    }
    const m = url.pathname.match(r.re);
    const params = Object.fromEntries(r.keys.map((k, i) => [k, m[i + 1]]));
    const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    const cookies = [];
    const secure = SECURE_COOKIES || req.headers['x-forwarded-proto'] === 'https';
    const ctx = {
      ip, params, query: url.searchParams, token,
      user: token ? await sessionUser(token) : null,
      body: req.method === 'GET' ? {} : await readJson(req),
      setCookie: (v) => cookies.push(cookieHeader(v, { secure, maxAgeMs: SESSION_MS })),
      clearCookie: () => cookies.push(cookieHeader('', { secure, maxAgeMs: 0 })),
    };
    const out = await r.handler(ctx);
    send(res, 200, JSON.stringify(out), {
      'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
      ...(cookies.length ? { 'Set-Cookie': cookies } : {}),
    });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error(e);
    send(res, status, JSON.stringify({ error: status === 500 ? 'Something went wrong.' : e.message }), {
      'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
    });
  }
});

await ready;
server.listen(PORT, () => console.log(`BloxyRolls running on http://localhost:${PORT} (${isRemote ? 'Turso database' : 'local database file'})`));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { close(); process.exit(0); });
