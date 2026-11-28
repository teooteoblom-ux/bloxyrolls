import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const dir = mkdtempSync(join(tmpdir(), 'bloxyrolls-test-'));
process.env.DB_PATH = join(dir, 'test.db');
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
const { test } = await import('node:test');
const assert = (await import('node:assert/strict')).default;
const { tx, db, ready } = await import('../db.js');
await ready;
const { playGame } = await import('../games.js');
const { PLINKO, WHEEL, EGGS, SPECIES, RARITIES, LEVEL_WEIGHTS, levelValueFactor } = await import('../catalog.js');

const mkUser = async (gems = 1e12) => (await db.run(`INSERT INTO users (username, pass_hash, created_at, gems) VALUES (?, 'x', 0, ?)`, 'u' + Math.random(), gems)).lastInsertRowid;
const user = (id) => db.one('SELECT * FROM users WHERE id = ?', id);
const play = (id, g, p) => tx(async (q) => playGame(q, await q.one('SELECT * FROM users WHERE id = ?', id), g, p));

test('games have a small house edge (RTP below 100%)', () => {
  const binom = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };
  for (const [k, t] of Object.entries(PLINKO)) {
    const rtp = t.reduce((a, m, i) => a + m * binom(12, i), 0) / 4096;
    assert.ok(rtp < 1 && rtp > 0.95, `plinko ${k} rtp ${rtp}`);
  }
  const wheel = WHEEL.reduce((a, b) => a + b, 0) / WHEEL.length;
  assert.ok(wheel < 1 && wheel > 0.95, 'wheel rtp ' + wheel);
  const lw = LEVEL_WEIGHTS.reduce((a, b) => a + b, 0);
  for (const e of EGGS) {
    const ws = e.species.reduce((a, s) => a + s.weight, 0);
    let ev = 0;
    e.species.forEach((s) => e.odds.forEach((p, r) => LEVEL_WEIGHTS.forEach((w, l) =>
      ev += (s.weight / ws) * p * (w / lw) * SPECIES[s.id].base * RARITIES[r + 1].mult * levelValueFactor(l + 1))));
    assert.ok(Math.abs(ev / e.cost - 0.85) < 0.02, `${e.id} egg returns ${ev / e.cost}`);
  }
});

test('luck boost raises win chance by ~25% only after the losing streak', async () => {
  const id = await mkUser();
  let boostedN = 0, boostedW = 0, n = 0, w = 0;
  for (let i = 0; i < 20000; i++) {
    const r = await play(id, 'clash', { bet: 10, pick: 'violet' });
    if (r.boosted) { boostedN++; boostedW += r.win; } else { n++; w += r.win; }
  }
  assert.ok(Math.abs(w / n - 0.5) < 0.015, 'normal ' + w / n);
  assert.ok(Math.abs(boostedW / boostedN - 0.625) < 0.05, 'boosted ' + boostedW / boostedN);
  const u = await user(id);
  assert.ok(u.pity_threshold >= 4 && u.pity_threshold <= 7);
});

test('boost also works for multi-outcome games (redraw method)', async () => {
  const id = await mkUser();
  await db.run('UPDATE users SET loss_streak = 99, pity_threshold = 4 WHERE id = ?', id);
  let w = 0; const N = 10000;
  for (let i = 0; i < N; i++) {
    await db.run('UPDATE users SET loss_streak = 99 WHERE id = ?', id);
    w += (await play(id, 'mystery', { bet: 10 })).win;
  }
  assert.ok(Math.abs(w / N - 0.45 * 1.25) < 0.02, 'boosted wheel ' + w / N);
});

test('server rejects bad input and never lets balance go negative', async () => {
  const id = await mkUser(50);
  await assert.rejects(() => play(id, 'clash', { bet: 51, pick: 'violet' }), /Not enough gems/);
  await assert.rejects(() => play(id, 'clash', { bet: -5, pick: 'violet' }), /whole number/);
  await assert.rejects(() => play(id, 'clash', { bet: 10.5, pick: 'violet' }), /whole number/);
  await assert.rejects(() => play(id, 'clash', { bet: '20', pick: 'violet' }), /whole number/);
  await assert.rejects(() => play(id, 'clash', { bet: 10, pick: 'gold' }), /Pick a crystal/);
  await assert.rejects(() => play(id, 'rush', { bet: 10, target: 1 }), /between/);
  await assert.rejects(() => play(id, 'hatch', { egg: 'starter', amount: 1 }), /Not enough gems/);
  await assert.rejects(() => play(id, '__proto__', {}), /Unknown game/);
  assert.equal((await user(id)).gems, 50);
});

test('hatching respects inventory capacity', async () => {
  const id = await mkUser();
  for (let i = 0; i < 16; i++) await play(id, 'hatch', { egg: 'starter', amount: 3 });
  await play(id, 'hatch', { egg: 'starter', amount: 1 });
  await play(id, 'hatch', { egg: 'starter', amount: 1 });
  await assert.rejects(() => play(id, 'hatch', { egg: 'starter', amount: 1 }), /inventory is full/);
});

test('a failed transaction rolls back every change', async () => {
  const id = await mkUser(1000);
  await assert.rejects(() => tx(async (q) => {
    await q.run('UPDATE users SET gems = gems - 500 WHERE id = ?', id);
    throw new Error('boom');
  }), /boom/);
  assert.equal((await user(id)).gems, 1000);
});

test('concurrent rounds never double-spend the same gems', async () => {
  const id = await mkUser(100);
  const results = await Promise.allSettled(Array.from({ length: 20 }, () => play(id, 'clash', { bet: 100, pick: 'violet' })));
  const played = results.filter((r) => r.status === 'fulfilled').length;
  const u = await user(id);
  assert.ok(u.gems >= 0);
  assert.equal(u.games_played, played);
  assert.ok(played >= 1);
});
