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
const { playGame, handValue } = await import('../games.js');
const { EGGS, SPECIES, RARITIES, LEVEL_WEIGHTS, levelValueFactor, petValue } = await import('../catalog.js');

const mkUser = async (gems = 1e12) => (await db.run(`INSERT INTO users (username, pass_hash, created_at, gems) VALUES (?, 'x', 0, ?)`, 'u' + Math.random(), gems)).lastInsertRowid;
const user = (id) => db.one('SELECT * FROM users WHERE id = ?', id);
const play = (id, g, p) => tx(async (q) => playGame(q, await q.one('SELECT * FROM users WHERE id = ?', id), g, p));
const addPet = async (uid, species, rarity, level = 1) => (await db.run(
  'INSERT INTO pets (user_id, species, rarity, level, value, created_at) VALUES (?, ?, ?, ?, ?, 0)',
  uid, species, rarity, level, petValue(species, rarity, level))).lastInsertRowid;

test('eggs return about 85% of their price in pet value', () => {
  const lw = LEVEL_WEIGHTS.reduce((a, b) => a + b, 0);
  for (const e of EGGS) {
    const ws = e.species.reduce((a, s) => a + s.weight, 0);
    let ev = 0;
    e.species.forEach((s) => e.odds.forEach((p, r) => LEVEL_WEIGHTS.forEach((w, l) =>
      ev += (s.weight / ws) * p * (w / lw) * SPECIES[s.id].base * RARITIES[r + 1].mult * levelValueFactor(l + 1))));
    assert.ok(Math.abs(ev / e.cost - 0.85) < 0.02, `${e.id} egg returns ${ev / e.cost}`);
  }
});

test('coinflip is 50/50 normally and ~62.5% while the luck boost is on', async () => {
  const id = await mkUser();
  let bN = 0, bW = 0, n = 0, w = 0;
  for (let i = 0; i < 12000; i++) {
    const r = await play(id, 'coinflip', { bet: 10, side: 'heads' });
    if (r.boosted) { bN++; bW += r.win; } else { n++; w += r.win; }
  }
  assert.ok(Math.abs(w / n - 0.5) < 0.02, 'normal ' + w / n);
  assert.ok(Math.abs(bW / bN - 0.625) < 0.06, 'boosted ' + bW / bN);
  const u = await user(id);
  assert.ok(u.pity_threshold >= 4 && u.pity_threshold <= 7);
});

test('color dice pays 0.97 × 6 / colors and lands on a picked color when it wins', async () => {
  const id = await mkUser();
  let wins = 0; const N = 6000;
  for (let i = 0; i < N; i++) {
    await db.run('UPDATE users SET loss_streak = 0 WHERE id = ?', id);
    const r = await play(id, 'dice', { bet: 100, colors: ['red', 'blue'] });
    assert.equal(r.mult, 2.91);
    assert.equal(r.win, ['red', 'blue'].includes(r.rolled));
    wins += r.win;
  }
  assert.ok(Math.abs(wins / N - 1 / 3) < 0.025, 'dice win rate ' + wins / N);
  await assert.rejects(() => play(id, 'dice', { bet: 100, colors: ['red', 'orange', 'yellow', 'green', 'blue', 'purple'] }), /between 1 and 5/);
  await assert.rejects(() => play(id, 'dice', { bet: 100, colors: ['pink'] }), /between 1 and 5/);
});

test('mines: bet taken at start, cash-out pays the shown multiplier, a mine loses the bet', async () => {
  const id = await mkUser(10_000);
  const start = await play(id, 'mines', { action: 'start', bet: 1000, mines: 3 });
  assert.equal((await user(id)).gems, 9000);
  assert.equal(start.round.multiplier, 1);
  await assert.rejects(() => play(id, 'mines', { action: 'start', bet: 10, mines: 3 }), /Finish your current/);
  await assert.rejects(() => play(id, 'mines', { action: 'cashout' }), /at least one tile/);
  let tile = 0, r;
  do { r = await play(id, 'mines', { action: 'reveal', tile: tile++ }); } while (!r.hit && tile < 3);
  if (r.hit) {
    assert.equal((await user(id)).gems, 9000);
    assert.equal(r.minesAt.length, 3);
    assert.ok(r.minesAt.includes(r.tile));
  } else {
    const shown = r.round.multiplier;
    const out = await play(id, 'mines', { action: 'cashout' });
    assert.equal(out.multiplier, shown);
    assert.equal((await user(id)).gems, 9000 + Math.floor(1000 * shown));
  }
  assert.equal(await db.one("SELECT 1 AS x FROM game_state WHERE user_id = ? AND game = 'mines'", id), undefined);
});

test('mines: 1 mine, first tile safe ~96% of the time', async () => {
  const id = await mkUser();
  let safe = 0; const N = 2000;
  for (let i = 0; i < N; i++) {
    await db.run('UPDATE users SET loss_streak = 0 WHERE id = ?', id);
    await play(id, 'mines', { action: 'start', bet: 10, mines: 1 });
    const r = await play(id, 'mines', { action: 'reveal', tile: 7 });
    if (!r.hit) { safe++; await play(id, 'mines', { action: 'cashout' }); }
  }
  assert.ok(Math.abs(safe / N - 24 / 25) < 0.02, 'safe rate ' + safe / N);
});

test('blackjack hand values and a full hand settles correctly', async () => {
  assert.equal(handValue([{ r: 1 }, { r: 13 }]), 21);
  assert.equal(handValue([{ r: 1 }, { r: 1 }, { r: 9 }]), 21);
  assert.equal(handValue([{ r: 10 }, { r: 6 }, { r: 9 }]), 25);
  const id = await mkUser(10_000);
  for (let i = 0; i < 50; i++) {
    const before = (await user(id)).gems;
    let r = await play(id, 'blackjack', { action: 'deal', bet: 100 });
    if (r.hand.active) {
      assert.equal(r.hand.dealer[1], null, 'hole card stays hidden');
      r = await play(id, 'blackjack', { action: 'stand' });
    }
    const pay = { blackjack: 250, win: 200, push: 100, lose: 0, bust: 0 }[r.outcome];
    assert.equal((await user(id)).gems, before - 100 + pay, r.outcome);
    if (['win', 'lose'].includes(r.outcome) && r.hand.player.length === 2 && r.hand.dealer.length >= 2) {
      const d = r.hand.dealerValue;
      assert.ok(d >= 17, 'dealer draws to 17');
    }
  }
});

test('upgrader swaps staked pets for the target pet on a win and removes them on a loss', async () => {
  const id = await mkUser();
  let wins = 0; const N = 600;
  for (let i = 0; i < N; i++) {
    await db.run('UPDATE users SET loss_streak = 0 WHERE id = ?', id);
    const a = await addPet(id, 'ember_pup', 1), b = await addPet(id, 'sunny_bee', 1);
    const target = { species: 'cosmic_bunny', rarity: 2 };
    const r = await play(id, 'upgrader', { petIds: [a, b], target });
    const left = (await db.all('SELECT id FROM pets WHERE id IN (?, ?)', a, b)).filter((x) => x.id !== r.pet?.id);
    assert.equal(left.length, 0);
    const expected = 0.95 * r.stake / r.targetValue;
    assert.ok(Math.abs(r.chance - expected) < 1e-9);
    if (r.win) { wins++; assert.equal(r.pet.species, 'cosmic_bunny'); await db.run('DELETE FROM pets WHERE id = ?', r.pet.id); }
  }
  const stake = petValue('ember_pup', 1, 1) + petValue('sunny_bee', 1, 1);
  const p = 0.95 * stake / petValue('cosmic_bunny', 2, 1);
  assert.ok(Math.abs(wins / N - p) < 0.06, `upgrader ${wins / N} vs ${p}`);
  const c = await addPet(id, 'storm_dragon', 3);
  await assert.rejects(() => play(id, 'upgrader', { petIds: [c], target: { species: 'ember_pup', rarity: 1 } }), /at least 1.2/);
  const other = await mkUser();
  const theirs = await addPet(other, 'ember_pup', 1);
  await assert.rejects(() => play(id, 'upgrader', { petIds: [theirs], target: { species: 'cosmic_bunny', rarity: 1 } }), /not in your inventory/);
});

test('server rejects bad input and never lets balance go negative', async () => {
  const id = await mkUser(50);
  await assert.rejects(() => play(id, 'coinflip', { bet: 51, side: 'heads' }), /Not enough gems/);
  await assert.rejects(() => play(id, 'coinflip', { bet: -5, side: 'heads' }), /whole number/);
  await assert.rejects(() => play(id, 'coinflip', { bet: 10.5, side: 'heads' }), /whole number/);
  await assert.rejects(() => play(id, 'coinflip', { bet: '20', side: 'heads' }), /whole number/);
  await assert.rejects(() => play(id, 'coinflip', { bet: 10, side: 'edge' }), /heads or tails/);
  await assert.rejects(() => play(id, 'mines', { action: 'start', bet: 10, mines: 25 }), /1 to 24/);
  await assert.rejects(() => play(id, 'blackjack', { action: 'hit' }), /Deal a hand/);
  await assert.rejects(() => play(id, 'hatch', { egg: 'starter', amount: 1 }), /Not enough gems/);
  await assert.rejects(() => play(id, '__proto__', {}), /Unknown game/);
  await assert.rejects(() => play(id, 'rush', { bet: 10, target: 2 }), /Unknown game/);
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
  const results = await Promise.allSettled(Array.from({ length: 20 }, () => play(id, 'coinflip', { bet: 100, side: 'heads' })));
  const played = results.filter((r) => r.status === 'fulfilled').length;
  const u = await user(id);
  assert.ok(u.gems >= 0);
  assert.equal(u.games_played, played);
});
