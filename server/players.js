import { randInt } from './util.js';
import { UPGRADES, BASE_CAPACITY, ACHIEVEMENTS, ECONOMY, SPECIES } from './catalog.js';

/* Every function that touches the database takes `q`: either `db` or a transaction handle from tx(). */

export const levelFromXp = (xp) => Math.floor(Math.sqrt(xp / 40)) + 1;
export const xpForLevel = (lvl) => 40 * (lvl - 1) ** 2;

export async function upgradeLevels(q, userId) {
  const o = Object.fromEntries(UPGRADES.map((u) => [u.key, 0]));
  for (const r of await q.all('SELECT key, level FROM upgrades WHERE user_id = ?', userId)) o[r.key] = r.level;
  return o;
}
export const capacityOf = (ups) => BASE_CAPACITY + 25 * ups.backpack;
export const petCount = async (q, userId) => (await q.one('SELECT COUNT(*) AS n FROM pets WHERE user_id = ?', userId)).n;
export const isBoosted = (u) => u.loss_streak >= u.pity_threshold;

export function statsOf(u, ups, pets) {
  return {
    games: u.games_played, earned: u.gems_earned, pets, best: u.best_rarity,
    biggest: u.biggest_win, level: levelFromXp(u.xp),
    upgrades: Object.values(ups).reduce((a, b) => a + b, 0),
  };
}
export const achievementsOf = (stats) => ACHIEVEMENTS.filter((a) => a.check(stats)).map((a) => a.id);
export const dailyAmount = (u) => ECONOMY.dailyBase + ECONOMY.dailyPerLevel * (levelFromXp(u.xp) - 1);

function levelInfo(xp) {
  const level = levelFromXp(xp);
  return { level, xp, xpFloor: xpForLevel(level), xpNext: xpForLevel(level + 1) };
}
const cosmetics = (u) => ({ avatarSpecies: u.avatar_species, avatarColor: u.avatar_color, banner: u.banner,
  badge: u.badge, aura: u.aura, bio: u.bio });

/** Everything the signed-in player may see about themselves. */
export async function privateUser(q, u) {
  const [ups, pets] = await Promise.all([upgradeLevels(q, u.id), petCount(q, u.id)]);
  return {
    id: u.id, username: u.username, createdAt: u.created_at, gems: u.gems,
    ...levelInfo(u.xp),
    gamesPlayed: u.games_played, wins: u.wins, gemsEarned: u.gems_earned, wagered: u.wagered,
    biggestWin: u.biggest_win, bestRarity: u.best_rarity,
    lossStreak: u.loss_streak, boosted: isBoosted(u),
    upgrades: ups, capacity: capacityOf(ups), petCount: pets,
    achievements: achievementsOf(statsOf(u, ups, pets)),
    cosmetics: cosmetics(u),
    dailyReadyAt: u.last_daily + ECONOMY.dailyCooldownMs,
    dailyAmount: dailyAmount(u),
    refillReadyAt: u.last_refill + ECONOMY.refillCooldownMs,
    serverTime: Date.now(),
  };
}

/** What anyone may see on a profile. */
export async function publicProfile(q, u) {
  const [ups, pets, showcase] = await Promise.all([
    upgradeLevels(q, u.id), petCount(q, u.id),
    q.all('SELECT id, species, rarity, level, value FROM pets WHERE user_id = ? ORDER BY value DESC LIMIT 8', u.id),
  ]);
  return {
    username: u.username, createdAt: u.created_at, ...levelInfo(u.xp),
    gamesPlayed: u.games_played, wins: u.wins, gemsEarned: u.gems_earned,
    biggestWin: u.biggest_win, bestRarity: u.best_rarity, petCount: pets, isBot: !!u.is_bot,
    achievements: achievementsOf(statsOf(u, ups, pets)),
    cosmetics: cosmetics(u),
    showcase,
  };
}

/**
 * Apply a finished round to the player. Must run inside tx().
 * `bet` has already been validated against the balance.
 */
/**
 * Options: streak=false leaves the luck streak alone (eggs); prepaid=true when the bet
 * was already taken from the balance (Mines, Blackjack); gems=false when nothing moves
 * in gems because pets were staked (Upgrader). A push (payout === bet) keeps the streak.
 */
export async function settle(q, u, game, bet, payout, { streak = true, prepaid = false, gems = true } = {}) {
  const ups = await upgradeLevels(q, u.id);
  if (gems && payout > bet && ups.gem_magnet) payout += Math.floor((payout - bet) * 0.02 * ups.gem_magnet);
  const win = payout > bet;
  const xp = Math.round((5 + Math.floor(Math.sqrt(bet))) * (1 + 0.15 * ups.fast_learner));
  const keep = !streak || payout === bet;
  const newStreak = keep ? u.loss_streak : win ? 0 : u.loss_streak + 1;
  const newThreshold = streak && win ? randInt(ECONOMY.pityMin, ECONOMY.pityMax) : u.pity_threshold;
  const debit = gems && !prepaid ? bet : 0;
  const credit = gems ? payout : 0;
  await q.run(`UPDATE users SET gems = gems - ? + ?, xp = xp + ?, games_played = games_played + 1,
         wagered = wagered + ?, gems_earned = gems_earned + ?, wins = wins + ?,
         loss_streak = ?, pity_threshold = ?, biggest_win = MAX(biggest_win, ?)
       WHERE id = ?`,
  debit, credit, xp, bet, Math.max(0, payout - bet), win ? 1 : 0,
  newStreak, newThreshold, Math.max(0, payout - bet), u.id);
  await q.run('INSERT INTO rounds (user_id, game, bet, payout, created_at) VALUES (?, ?, ?, ?, ?)',
    u.id, game, bet, payout, Date.now());
  const before = levelFromXp(u.xp);
  const after = levelFromXp(u.xp + xp);
  return { payout, win, xp, leveledUp: after > before ? after : null };
}

export const userById = (q, id) => q.one('SELECT * FROM users WHERE id = ?', id);
export const userByName = (q, name) => q.one('SELECT * FROM users WHERE username = ?', name);
export const validSpecies = (id) => Object.hasOwn(SPECIES, id);
