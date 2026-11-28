import { one, all, run } from './db.js';
import { randInt } from './util.js';
import {
  UPGRADES, BASE_CAPACITY, ACHIEVEMENTS, ECONOMY, RARITIES, SPECIES,
} from './catalog.js';

export const levelFromXp = (xp) => Math.floor(Math.sqrt(xp / 40)) + 1;
export const xpForLevel = (lvl) => 40 * (lvl - 1) ** 2;

export function upgradeLevels(userId) {
  const o = Object.fromEntries(UPGRADES.map((u) => [u.key, 0]));
  for (const r of all('SELECT key, level FROM upgrades WHERE user_id = ?', userId)) o[r.key] = r.level;
  return o;
}
export const capacityOf = (ups) => BASE_CAPACITY + 25 * ups.backpack;
export const petCount = (userId) => one('SELECT COUNT(*) AS n FROM pets WHERE user_id = ?', userId).n;
export const isBoosted = (u) => u.loss_streak >= u.pity_threshold;

export function statsOf(u, ups = upgradeLevels(u.id), pets = petCount(u.id)) {
  return {
    games: u.games_played, earned: u.gems_earned, pets, best: u.best_rarity,
    biggest: u.biggest_win, level: levelFromXp(u.xp),
    upgrades: Object.values(ups).reduce((a, b) => a + b, 0),
  };
}
export const achievementsOf = (stats) => ACHIEVEMENTS.filter((a) => a.check(stats)).map((a) => a.id);

function levelInfo(xp) {
  const level = levelFromXp(xp);
  return { level, xp, xpFloor: xpForLevel(level), xpNext: xpForLevel(level + 1) };
}

/** Everything the signed-in player may see about themselves. */
export function privateUser(u) {
  const ups = upgradeLevels(u.id);
  const pets = petCount(u.id);
  const stats = statsOf(u, ups, pets);
  const t = Date.now();
  return {
    id: u.id, username: u.username, createdAt: u.created_at, gems: u.gems,
    ...levelInfo(u.xp),
    gamesPlayed: u.games_played, wins: u.wins, gemsEarned: u.gems_earned, wagered: u.wagered,
    biggestWin: u.biggest_win, bestRarity: u.best_rarity,
    lossStreak: u.loss_streak, boosted: isBoosted(u),
    upgrades: ups, capacity: capacityOf(ups), petCount: pets,
    achievements: achievementsOf(stats),
    cosmetics: { avatarSpecies: u.avatar_species, avatarColor: u.avatar_color, banner: u.banner,
      badge: u.badge, aura: u.aura, bio: u.bio },
    dailyReadyAt: u.last_daily + ECONOMY.dailyCooldownMs,
    dailyAmount: dailyAmount(u),
    refillReadyAt: u.last_refill + ECONOMY.refillCooldownMs,
    serverTime: t,
  };
}

export const dailyAmount = (u) => ECONOMY.dailyBase + ECONOMY.dailyPerLevel * (levelFromXp(u.xp) - 1);

/** What anyone may see on a profile. */
export function publicProfile(u) {
  const ups = upgradeLevels(u.id);
  const pets = petCount(u.id);
  const stats = statsOf(u, ups, pets);
  const showcase = all(
    'SELECT id, species, rarity, level, value FROM pets WHERE user_id = ? ORDER BY value DESC LIMIT 8', u.id);
  return {
    username: u.username, createdAt: u.created_at, ...levelInfo(u.xp),
    gamesPlayed: u.games_played, wins: u.wins, gemsEarned: u.gems_earned,
    biggestWin: u.biggest_win, bestRarity: u.best_rarity, petCount: pets, isBot: !!u.is_bot,
    achievements: achievementsOf(stats),
    cosmetics: { avatarSpecies: u.avatar_species, avatarColor: u.avatar_color, banner: u.banner,
      badge: u.badge, aura: u.aura, bio: u.bio },
    showcase,
  };
}

/**
 * Apply a finished round to the player. Must be called inside tx().
 * bet has already been validated against the balance.
 */
export function settle(u, game, bet, payout, { streak = true } = {}) {
  const ups = upgradeLevels(u.id);
  if (payout > bet && ups.gem_magnet) payout += Math.floor((payout - bet) * 0.02 * ups.gem_magnet);
  const win = payout > bet;
  const xp = Math.round((5 + Math.floor(Math.sqrt(bet))) * (1 + 0.15 * ups.fast_learner));
  const newStreak = !streak ? u.loss_streak : win ? 0 : u.loss_streak + 1;
  const newThreshold = streak && win ? randInt(ECONOMY.pityMin, ECONOMY.pityMax) : u.pity_threshold;
  run(`UPDATE users SET gems = gems - ? + ?, xp = xp + ?, games_played = games_played + 1,
         wagered = wagered + ?, gems_earned = gems_earned + ?, wins = wins + ?,
         loss_streak = ?, pity_threshold = ?, biggest_win = MAX(biggest_win, ?)
       WHERE id = ?`,
  bet, payout, xp, bet, Math.max(0, payout - bet), win ? 1 : 0,
  newStreak, newThreshold, Math.max(0, payout - bet), u.id);
  run('INSERT INTO rounds (user_id, game, bet, payout, created_at) VALUES (?, ?, ?, ?, ?)',
    u.id, game, bet, payout, Date.now());
  const before = levelFromXp(u.xp);
  const after = levelFromXp(u.xp + xp);
  return { payout, win, xp, leveledUp: after > before ? after : null };
}

export const userById = (id) => one('SELECT * FROM users WHERE id = ?', id);
export const userByName = (name) => one('SELECT * FROM users WHERE username = ?', name);

export function validSpecies(id) { return Object.hasOwn(SPECIES, id); }
export function rarityName(r) { return RARITIES[r]?.name ?? '—'; }
