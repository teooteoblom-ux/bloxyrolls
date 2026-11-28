/* =========================================================
   Server-side game logic. The client only sends choices
   (bet, colors, tile, action...). Every outcome and balance
   change is decided and written here, inside a transaction.
   Mines and Blackjack keep their in-progress round in the
   game_state table, so hidden information (the dealer's hole
   card) never reaches the browser.
   ========================================================= */
import { HttpError, rng, randInt, weighted } from './util.js';
import { ECONOMY, EGGS, LEVEL_WEIGHTS, petValue, DICE_COLORS, RULES, SPECIES, RARITIES } from './catalog.js';
import { settle, isBoosted, upgradeLevels, capacityOf, petCount } from './players.js';

function readBet(u, v) {
  if (!Number.isInteger(v) || v < ECONOMY.minBet || v > ECONOMY.maxBet) {
    throw new HttpError(400, `Bet must be a whole number from ${ECONOMY.minBet} to ${ECONOMY.maxBet.toLocaleString('en-US')}.`);
  }
  if (v > u.gems) throw new HttpError(400, 'Not enough gems for that bet.');
  return v;
}

/** Luck boost: after 4–7 losses in a row, win chance × 1.25 until the next win. */
const boost = (boosted, p) => (boosted ? Math.min(p * ECONOMY.pityBoost, ECONOMY.maxWinChance) : p);
const pick = (arr) => arr[randInt(0, arr.length - 1)];

/* ---------- saved rounds (Mines, Blackjack) ---------- */
async function loadState(q, userId, game) {
  const row = await q.one('SELECT data FROM game_state WHERE user_id = ? AND game = ?', userId, game);
  return row ? JSON.parse(row.data) : null;
}
const saveState = (q, userId, game, data) => q.run(
  `INSERT INTO game_state (user_id, game, data) VALUES (?, ?, ?)
   ON CONFLICT(user_id, game) DO UPDATE SET data = excluded.data`, userId, game, JSON.stringify(data));
const clearState = (q, userId, game) => q.run('DELETE FROM game_state WHERE user_id = ? AND game = ?', userId, game);
const takeGems = (q, u, n) => q.run('UPDATE users SET gems = gems - ? WHERE id = ? AND gems >= ?', n, u.id, n)
  .then((r) => { if (!r.changes) throw new HttpError(400, 'Not enough gems for that bet.'); });

/* =========================================================
   COLOR DICE: pick 1–5 of 6 colors, win if the die lands on one.
   ========================================================= */
async function dice(q, u, { bet, colors }) {
  bet = readBet(u, bet);
  if (!Array.isArray(colors)) throw new HttpError(400, 'Pick your colors.');
  const picked = [...new Set(colors)];
  if (!picked.length || picked.length > 5 || !picked.every((c) => DICE_COLORS.includes(c))) {
    throw new HttpError(400, 'Pick between 1 and 5 colors.');
  }
  const boosted = isBoosted(u);
  const mult = Math.floor((RULES.diceEdge * 6 / picked.length) * 100) / 100;
  const win = rng() < boost(boosted, picked.length / 6);
  const rolled = win ? pick(picked) : pick(DICE_COLORS.filter((c) => !picked.includes(c)));
  const s = await settle(q, u, 'dice', bet, win ? Math.floor(bet * mult) : 0);
  return { rolled, mult, boosted, ...s };
}

/* =========================================================
   COINFLIP: heads or tails, pays 1.96×.
   ========================================================= */
async function coinflip(q, u, { bet, side }) {
  bet = readBet(u, bet);
  if (side !== 'heads' && side !== 'tails') throw new HttpError(400, 'Pick heads or tails.');
  const boosted = isBoosted(u);
  const win = rng() < boost(boosted, 0.5);
  const landed = win ? side : side === 'heads' ? 'tails' : 'heads';
  const s = await settle(q, u, 'coinflip', bet, win ? Math.floor(bet * RULES.coinflipPayout) : 0);
  return { landed, boosted, ...s };
}

/* =========================================================
   UPGRADER: stake pets for a chance at a more valuable pet.
   Win chance = 0.95 × stake value / target value.
   ========================================================= */
async function upgrader(q, u, { petIds, target }) {
  if (!Array.isArray(petIds) || !petIds.length || petIds.length > RULES.upgraderMaxPets || !petIds.every(Number.isInteger)) {
    throw new HttpError(400, `Pick 1 to ${RULES.upgraderMaxPets} pets to upgrade.`);
  }
  const ids = [...new Set(petIds)];
  if (!target || !Object.hasOwn(SPECIES, target.species) || ![1, 2, 3].includes(target.rarity)) {
    throw new HttpError(400, 'Pick a pet to upgrade into.');
  }
  const pets = [];
  for (const id of ids) {
    const p = await q.one('SELECT id, value FROM pets WHERE id = ? AND user_id = ?', id, u.id);
    if (!p) throw new HttpError(404, 'One of those pets is not in your inventory.');
    pets.push(p);
  }
  const stake = pets.reduce((a, p) => a + p.value, 0);
  const targetValue = petValue(target.species, target.rarity, 1);
  const ratio = targetValue / stake;
  if (ratio < RULES.upgraderMinRatio) throw new HttpError(400, `Pick a target worth at least ${RULES.upgraderMinRatio}× your pets.`);
  if (ratio > RULES.upgraderMaxRatio) throw new HttpError(400, 'That target is too far out of reach. Add more pets or pick a smaller one.');
  const boosted = isBoosted(u);
  const chance = boost(boosted, Math.min(RULES.upgraderEdge / ratio, 0.95));
  const roll = rng();
  const win = roll < chance;
  for (const p of pets) await q.run('DELETE FROM pets WHERE id = ?', p.id);
  let pet = null;
  if (win) {
    const t = Date.now();
    const { lastInsertRowid } = await q.run(
      'INSERT INTO pets (user_id, species, rarity, level, value, created_at) VALUES (?, ?, ?, 1, ?, ?)',
      u.id, target.species, target.rarity, targetValue, t);
    pet = { id: lastInsertRowid, species: target.species, rarity: target.rarity, level: 1, value: targetValue, created_at: t };
    if (target.rarity > u.best_rarity) await q.run('UPDATE users SET best_rarity = ? WHERE id = ?', target.rarity, u.id);
  }
  const s = await settle(q, u, 'upgrader', stake, win ? targetValue : 0, { gems: false });
  return { win, roll, chance, pet, stake, targetValue, boosted, xp: s.xp, leveledUp: s.leveledUp };
}

/* =========================================================
   MINES: 5×5 grid. Each safe tile raises the multiplier;
   cash out any time. Safety is decided per click with the
   true odds (remaining safe / remaining tiles), boosted
   if the luck boost was active when the round started.
   ========================================================= */
const minesMult = (mines, safeFound) => {
  let m = 1;
  for (let i = 0; i < safeFound; i++) m *= (RULES.minesTiles - i) / (RULES.minesTiles - i - mines);
  return m;
};
const minesView = (st) => st && {
  active: true, bet: st.bet, mines: st.mines, revealed: st.revealed,
  multiplier: st.revealed.length ? Math.floor(RULES.minesEdge * minesMult(st.mines, st.revealed.length) * 100) / 100 : 1,
  next: st.revealed.length < RULES.minesTiles - st.mines
    ? Math.floor(RULES.minesEdge * minesMult(st.mines, st.revealed.length + 1) * 100) / 100 : null,
};
function placeMines(st, hit) {
  const closed = [...Array(RULES.minesTiles).keys()].filter((k) => !st.revealed.includes(k) && k !== hit);
  for (let i = closed.length - 1; i > 0; i--) { const j = randInt(0, i); [closed[i], closed[j]] = [closed[j], closed[i]]; }
  return [...(hit == null ? [] : [hit]), ...closed.slice(0, hit == null ? st.mines : st.mines - 1)];
}
async function mines(q, u, params) {
  const st = await loadState(q, u.id, 'mines');
  switch (params.action) {
    case 'start': {
      if (st) throw new HttpError(409, 'Finish your current Mines round first.');
      const bet = readBet(u, params.bet);
      const count = params.mines;
      if (!Number.isInteger(count) || count < 1 || count > 24) throw new HttpError(400, 'Pick 1 to 24 mines.');
      await takeGems(q, u, bet);
      const next = { bet, mines: count, revealed: [], boosted: isBoosted(u) };
      await saveState(q, u.id, 'mines', next);
      return { round: minesView(next) };
    }
    case 'reveal': {
      if (!st) throw new HttpError(409, 'Start a round first.');
      const tile = params.tile;
      if (!Number.isInteger(tile) || tile < 0 || tile >= RULES.minesTiles) throw new HttpError(400, 'Pick a tile.');
      if (st.revealed.includes(tile)) throw new HttpError(400, 'That tile is already open.');
      const left = RULES.minesTiles - st.revealed.length;
      const safe = rng() < boost(st.boosted, (left - st.mines) / left);
      if (!safe) {
        await clearState(q, u.id, 'mines');
        const s = await settle(q, u, 'mines', st.bet, 0, { prepaid: true });
        return { hit: true, tile, minesAt: placeMines(st, tile), revealed: st.revealed, round: null, ...s };
      }
      st.revealed.push(tile);
      if (st.revealed.length === RULES.minesTiles - st.mines) return finishMines(q, u, st); // board cleared
      await saveState(q, u.id, 'mines', st);
      return { hit: false, tile, round: minesView(st) };
    }
    case 'cashout': {
      if (!st) throw new HttpError(409, 'No round to cash out.');
      if (!st.revealed.length) throw new HttpError(400, 'Open at least one tile first.');
      return finishMines(q, u, st);
    }
    default: throw new HttpError(400, 'Unknown action.');
  }
}
async function finishMines(q, u, st) {
  await clearState(q, u.id, 'mines');
  const view = minesView(st);
  const s = await settle(q, u, 'mines', st.bet, Math.floor(st.bet * view.multiplier), { prepaid: true });
  return { cashedOut: true, multiplier: view.multiplier, minesAt: placeMines(st, null), revealed: st.revealed, round: null, ...s };
}

/* =========================================================
   BLACKJACK: dealer stands on all 17s, blackjack pays 3:2,
   double down on the first two cards, no splitting.
   Cards are drawn from an infinite shoe. The luck boost
   does not change card draws.
   ========================================================= */
const draw = () => ({ r: randInt(1, 13), s: randInt(0, 3) });
function handValue(cards) {
  let total = 0, aces = 0;
  for (const c of cards) { const v = c.r === 1 ? 11 : Math.min(c.r, 10); total += v; if (c.r === 1) aces++; }
  while (total > 21 && aces) { total -= 10; aces--; }
  return total;
}
const isBJ = (cards) => cards.length === 2 && handValue(cards) === 21;
const bjView = (st, reveal) => ({
  active: !reveal, bet: st.bet, doubled: !!st.doubled,
  player: st.player, playerValue: handValue(st.player),
  dealer: reveal ? st.dealer : [st.dealer[0], null],
  dealerValue: reveal ? handValue(st.dealer) : handValue([st.dealer[0]]),
  canDouble: !reveal && st.player.length === 2,
});
async function finishBJ(q, u, st, outcome) {
  await clearState(q, u.id, 'blackjack');
  const pay = { blackjack: 2.5, win: 2, push: 1, lose: 0, bust: 0 }[outcome];
  const s = await settle(q, u, 'blackjack', st.bet, Math.floor(st.bet * pay), { prepaid: true });
  return { outcome, hand: bjView(st, true), ...s };
}
function dealerPlay(st) { while (handValue(st.dealer) < 17) st.dealer.push(draw()); }
function compare(st) {
  const p = handValue(st.player), d = handValue(st.dealer);
  if (d > 21 || p > d) return 'win';
  if (p === d) return 'push';
  return 'lose';
}
async function blackjack(q, u, params) {
  const st = await loadState(q, u.id, 'blackjack');
  switch (params.action) {
    case 'deal': {
      if (st) throw new HttpError(409, 'Finish your current hand first.');
      const bet = readBet(u, params.bet);
      await takeGems(q, u, bet);
      const next = { bet, player: [draw(), draw()], dealer: [draw(), draw()] };
      if (isBJ(next.player) || isBJ(next.dealer)) {
        const outcome = isBJ(next.player) && isBJ(next.dealer) ? 'push' : isBJ(next.player) ? 'blackjack' : 'lose';
        return finishBJ(q, u, next, outcome);
      }
      await saveState(q, u.id, 'blackjack', next);
      return { hand: bjView(next, false) };
    }
    case 'hit': {
      if (!st) throw new HttpError(409, 'Deal a hand first.');
      st.player.push(draw());
      const v = handValue(st.player);
      if (v > 21) return finishBJ(q, u, st, 'bust');
      if (v === 21) { dealerPlay(st); return finishBJ(q, u, st, compare(st)); }
      await saveState(q, u.id, 'blackjack', st);
      return { hand: bjView(st, false) };
    }
    case 'stand': {
      if (!st) throw new HttpError(409, 'Deal a hand first.');
      dealerPlay(st);
      return finishBJ(q, u, st, compare(st));
    }
    case 'double': {
      if (!st) throw new HttpError(409, 'Deal a hand first.');
      if (st.player.length !== 2) throw new HttpError(400, 'You can only double on your first two cards.');
      await takeGems(q, u, st.bet);
      st.bet *= 2; st.doubled = true;
      st.player.push(draw());
      if (handValue(st.player) > 21) return finishBJ(q, u, st, 'bust');
      dealerPlay(st);
      return finishBJ(q, u, st, compare(st));
    }
    default: throw new HttpError(400, 'Unknown action.');
  }
}

/* =========================================================
   EGGS: hatch virtual pets. Does not affect the luck streak.
   ========================================================= */
async function hatch(q, u, { egg, amount }) {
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
}

const GAMES = { dice, coinflip, upgrader, mines, blackjack, hatch };

export function playGame(q, u, id, params) {
  const g = Object.hasOwn(GAMES, id) ? GAMES[id] : null;
  if (!g) throw new HttpError(404, 'Unknown game.');
  return g(q, u, params || {});
}

/** The player's unfinished Mines / Blackjack round, if any (so a refresh can resume it). */
export async function activeRound(q, userId, id) {
  if (id === 'mines') return { round: minesView(await loadState(q, userId, 'mines')) };
  if (id === 'blackjack') {
    const st = await loadState(q, userId, 'blackjack');
    return { hand: st ? bjView(st, false) : null };
  }
  throw new HttpError(404, 'This game has no saved rounds.');
}

export { handValue, RARITIES };
