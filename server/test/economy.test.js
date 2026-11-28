process.env.DB_PATH = ':memory:';
const { test } = await import('node:test');
const assert = (await import('node:assert/strict')).default;
const { tx, run, one } = await import('../db.js');
const { playGame } = await import('../games.js');
const { PLINKO, WHEEL, EGGS, SPECIES, RARITIES, LEVEL_WEIGHTS, levelValueFactor } = await import('../catalog.js');

const mkUser = (gems = 1e12) => Number(run(`INSERT INTO users (username, pass_hash, created_at, gems) VALUES (?, 'x', 0, ?)`, 'u' + Math.random(), gems).lastInsertRowid);
const user = (id) => one('SELECT * FROM users WHERE id = ?', id);
const play = (id, g, p) => tx(() => playGame(user(id), g, p));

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

test('luck boost raises win chance by ~25% only after the losing streak', () => {
  const id = mkUser();
  let boostedN = 0, boostedW = 0, n = 0, w = 0;
  for (let i = 0; i < 40000; i++) {
    const r = play(id, 'clash', { bet: 10, pick: 'violet' });
    if (r.boosted) { boostedN++; boostedW += r.win; } else { n++; w += r.win; }
  }
  assert.ok(Math.abs(w / n - 0.5) < 0.015, 'normal ' + w / n);
  assert.ok(Math.abs(boostedW / boostedN - 0.625) < 0.04, 'boosted ' + boostedW / boostedN);
  const u = user(id);
  assert.ok(u.pity_threshold >= 4 && u.pity_threshold <= 7);
});

test('boost also works for multi-outcome games (redraw method)', () => {
  const id = mkUser();
  run('UPDATE users SET loss_streak = 99, pity_threshold = 4 WHERE id = ?', id);
  let w = 0; const N = 20000;
  for (let i = 0; i < N; i++) {
    run('UPDATE users SET loss_streak = 99 WHERE id = ?', id);
    w += play(id, 'mystery', { bet: 10 }).win;
  }
  assert.ok(Math.abs(w / N - 0.45 * 1.25) < 0.02, 'boosted wheel ' + w / N);
});

test('server rejects bad input and never lets balance go negative', () => {
  const id = mkUser(50);
  assert.throws(() => play(id, 'clash', { bet: 51, pick: 'violet' }), /Not enough gems/);
  assert.throws(() => play(id, 'clash', { bet: -5, pick: 'violet' }), /whole number/);
  assert.throws(() => play(id, 'clash', { bet: 10.5, pick: 'violet' }), /whole number/);
  assert.throws(() => play(id, 'clash', { bet: '20', pick: 'violet' }), /whole number/);
  assert.throws(() => play(id, 'clash', { bet: 10, pick: 'gold' }), /Pick a crystal/);
  assert.throws(() => play(id, 'rush', { bet: 10, target: 1 }), /between/);
  assert.throws(() => play(id, 'hatch', { egg: 'starter', amount: 1 }), /Not enough gems/);
  assert.throws(() => play(id, '__proto__', {}), /Unknown game/);
  assert.equal(user(id).gems, 50);
});

test('hatching respects inventory capacity', () => {
  const id = mkUser();
  for (let i = 0; i < 16; i++) play(id, 'hatch', { egg: 'starter', amount: 3 });
  play(id, 'hatch', { egg: 'starter', amount: 1 });
  play(id, 'hatch', { egg: 'starter', amount: 1 });
  assert.throws(() => play(id, 'hatch', { egg: 'starter', amount: 1 }), /inventory is full/);
});
