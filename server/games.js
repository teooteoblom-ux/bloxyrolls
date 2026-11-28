/* =========================================================
   Server-side game logic. The client only sends choices
   (bet, side, target...). Every outcome and balance change
   is decided and written here, inside a DB transaction.
   ========================================================= */
import { HttpError, rng, randInt, weighted } from './util.js';
import { ECONOMY, EGGS, PLINKO, WHEEL, LEVEL_WEIGHTS, petValue } from './catalog.js';
import { settle, isBoosted, upgradeLevels, capacityOf, petCount } from './players.js';

function readBet(u, v) {
  if (!Number.isInteger(v) || v < ECONOMY.minBet || v > ECONOMY.maxBet) {
    throw new HttpError(400, `Bet must be a whole number from ${ECONOMY.minBet} to ${ECONOMY.maxBet.toLocaleString('en-US')}.`);
  }
  if (v > u.gems) throw new HttpError(400, 'Not enough gems for that bet.');
  return v;
}

/** Luck boost: after 4–7 losses in a row, win chance × 1.25 until the next win. */
const chance = (u, p) => (isBoosted(u) ? Math.min(p * ECONOMY.pityBoost, ECONOMY.maxWinChance) : p);

/**
 * For games with many outcomes: if boosted and the first draw loses,
 * redraw with probability q so overall P(win) becomes 1.25·p.
 *   p' = p + (1-p)·q·p  →  q = 0.25 / (1-p)
 */
function boostedDraw(u, draw, isWin, p) {
  let r = draw();
  if (isBoosted(u) && !isWin(r) && rng() < Math.min(1, (ECONOMY.pityBoost - 1) / (1 - p))) r = draw();
  return r;
}

/* ---------- win probabilities for the multi-outcome games ---------- */
const binom = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };
const PLINKO_ROWS = 12;
const PLINKO_P = Object.fromEntries(Object.entries(PLINKO).map(([k, t]) =>
  [k, t.reduce((a, m, i) => a + (m > 1 ? binom(PLINKO_ROWS, i) : 0), 0) / 2 ** PLINKO_ROWS]));
const WHEEL_P = WHEEL.filter((m) => m > 1).length / WHEEL.length;

/* ---------- games ---------- */
const GAMES = {
  /** Crystal Clash: pick violet or azure, 50/50, pays 1.96×. */
  async clash(q, u, { bet, pick }) {
    bet = readBet(u, bet);
    if (pick !== 'violet' && pick !== 'azure') throw new HttpError(400, 'Pick a crystal.');
    const boosted = isBoosted(u);
    const win = rng() < chance(u, 0.5);
    const winner = win ? pick : pick === 'violet' ? 'azure' : 'violet';
    const loser = winner === 'violet' ? 'azure' : 'violet';
    const wp = randInt(60, 100);
    const power = { [winner]: wp, [loser]: randInt(10, wp - 8) };
    const s = await settle(q, u, 'clash', bet, win ? Math.floor(bet * 1.96) : 0);
    return { winner, power, boosted, ...s };
  },

  /** Gem Rush: crash game with a pre-set auto cash-out target. P(reach t) = 0.98 / t. */
  async rush(q, u, { bet, target }) {
    bet = readBet(u, bet);
    target = Math.round(Number(target) * 100) / 100;
    if (!(target >= 1.01 && target <= 1000)) throw new HttpError(400, 'Cash-out target must be between 1.01× and 1000×.');
    const boosted = isBoosted(u);
    const win = rng() < chance(u, 0.98 / target);
    let crash;
    if (win) crash = target / Math.max(rng(), 1e-9);
    else do { crash = 0.98 / Math.max(rng(), 1e-12); } while (crash >= target);
    crash = Math.min(100_000, Math.max(1, Math.floor(crash * 100) / 100));
    const s = await settle(q, u, 'rush', bet, win ? Math.floor(bet * target) : 0);
    return { crash, target, boosted, ...s };
  },

  /** Lucky Drops: 12-row peg board. */
  async drops(q, u, { bet, risk }) {
    bet = readBet(u, bet);
    const table = PLINKO[risk];
    if (!table) throw new HttpError(400, 'Pick a risk level.');
    const boosted = isBoosted(u);
    const draw = () => Array.from({ length: PLINKO_ROWS }, () => (rng() < 0.5 ? 0 : 1));
    const slot = (path) => path.reduce((a, b) => a + b, 0);
    const path = boostedDraw(u, draw, (p) => table[slot(p)] > 1, PLINKO_P[risk]);
    const mult = table[slot(path)];
    const s = await settle(q, u, 'drops', bet, Math.floor(bet * mult));
    return { path, slot: slot(path), mult, boosted, ...s };
  },

  /** Mystery Rewards: 20-segment prize wheel. */
  async mystery(q, u, { bet }) {
    bet = readBet(u, bet);
    const boosted = isBoosted(u);
    const index = boostedDraw(u, () => randInt(0, WHEEL.length - 1), (i) => WHEEL[i] > 1, WHEEL_P);
    const mult = WHEEL[index];
    const s = await settle(q, u, 'mystery', bet, Math.floor(bet * mult));
    return { index, mult, boosted, ...s };
  },

  /** Pet Collection: hatch eggs into virtual pets. Does not affect the luck streak. */
  async hatch(q, u, { egg, amount }) {
    const e = EGGS.find((x) => x.id === egg);
    if (!e) throw new HttpError(400, 'Unknown egg.');
    if (amount !== 1 && amount !== 3) throw new HttpError(400, 'You can hatch 1 or 3 eggs at a time.');
    const cost = e.cost * amount;
    if (cost > u.gems) throw new HttpError(400, 'Not enough gems for that egg.');
    const cap = capacityOf(await upgradeLevels(q, u.id));
    if ((await petCount(q, u.id)) + amount > cap) throw new HttpError(400, 'Your inventory is full. Sell some pets or upgrade your backpack.');
    const t = Date.now();
    const pets = [];
    let best = u.best_rarity;
    for (let i = 0; i < amount; i++) {
      const sp = e.species[weighted(e.species.map((s) => s.weight))];
      const rarity = weighted(e.odds) + 1;
      const level = weighted(LEVEL_WEIGHTS) + 1;
      const value = petValue(sp.id, rarity, level);
      const { lastInsertRowid } = await q.run(
        'INSERT INTO pets (user_id, species, rarity, level, value, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        u.id, sp.id, rarity, level, value, t);
      pets.push({ id: lastInsertRowid, species: sp.id, rarity, level, value, created_at: t });
      best = Math.max(best, rarity);
    }
    await q.run('UPDATE users SET best_rarity = ? WHERE id = ?', best, u.id);
    const s = await settle(q, u, 'hatch', cost, 0, { streak: false });
    return { pets, xp: s.xp, leveledUp: s.leveledUp };
  },
};

export function playGame(q, u, id, params) {
  const g = Object.hasOwn(GAMES, id) ? GAMES[id] : null;
  if (!g) throw new HttpError(404, 'Unknown game.');
  return g(q, u, params || {});
}

export { PLINKO_P, WHEEL_P };
