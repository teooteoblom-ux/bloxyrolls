/* =========================================================
   BloxyRolls game catalog: the single source of truth for
   pets, eggs, upgrades, cosmetics and achievements.
   All values are fictional virtual gems with no real-world value.
   ========================================================= */

export const RARITIES = [
  null,
  { id: 1, key: 'huge', name: 'Huge', mult: 1 },
  { id: 2, key: 'titanic', name: 'Titanic', mult: 8 },
  { id: 3, key: 'gargantuan', name: 'Gargantuan', mult: 50 },
];

export const LEVEL_WEIGHTS = [40, 25, 18, 12, 5]; // pet level 1..5 on hatch
export const levelValueFactor = (lvl) => 1 + (lvl - 1) * 0.05;

/** Fraction of an egg's price returned on average if every pet is sold. */
const EGG_RETURN = 0.85;

// [id, name, value factor within egg, hatch weight]
export const EGGS = [
  {
    id: 'starter', name: 'Starter Egg', cost: 1_000, odds: [0.94, 0.055, 0.005],
    species: [['ember_pup', 'Ember Pup', 0.35, 40], ['sunny_bee', 'Sunny Bee', 0.45, 30],
      ['candy_panda', 'Candy Panda', 0.6, 20], ['cosmic_bunny', 'Cosmic Bunny', 0.9, 10]],
  },
  {
    id: 'cosmic', name: 'Cosmic Egg', cost: 10_000, odds: [0.925, 0.065, 0.01],
    species: [['frost_owl', 'Frost Owl', 0.35, 40], ['crystal_fox', 'Crystal Fox', 0.45, 30],
      ['nebula_cat', 'Nebula Cat', 0.6, 20], ['prism_unicorn', 'Prism Unicorn', 0.9, 10]],
  },
  {
    id: 'void', name: 'Void Egg', cost: 75_000, odds: [0.9, 0.085, 0.015],
    species: [['glitch_slime', 'Glitch Slime', 0.35, 40], ['shadow_wolf', 'Shadow Wolf', 0.45, 30],
      ['void_axolotl', 'Void Axolotl', 0.6, 20], ['storm_dragon', 'Storm Dragon', 0.9, 10]],
  },
];

export const SPECIES = {};
{
  const lw = LEVEL_WEIGHTS.reduce((a, b) => a + b, 0);
  const lvlEV = LEVEL_WEIGHTS.reduce((a, w, i) => a + w * levelValueFactor(i + 1), 0) / lw;
  for (const egg of EGGS) {
    const ws = egg.species.reduce((a, s) => a + s[3], 0);
    const avgF = egg.species.reduce((a, s) => a + s[2] * s[3], 0) / ws;
    const rarEV = egg.odds.reduce((a, p, i) => a + p * RARITIES[i + 1].mult, 0);
    const k = EGG_RETURN / (avgF * rarEV * lvlEV);
    egg.species = egg.species.map(([id, name, f, weight]) => {
      const s = { id, name, egg: egg.id, weight, base: Math.max(1, Math.round(egg.cost * f * k)) };
      SPECIES[id] = s;
      return s;
    });
  }
}

export const petValue = (species, rarity, level) =>
  Math.round(SPECIES[species].base * RARITIES[rarity].mult * levelValueFactor(level));

/* ---------- upgrades ---------- */
export const BASE_CAPACITY = 50;
export const UPGRADES = [
  { key: 'gem_magnet', name: 'Gem Magnet', icon: 'magnet', max: 10, base: 5_000, growth: 1.75,
    desc: 'Earn bonus gems on the profit of every winning round.',
    effect: (l) => `+${l * 2}% win bonus` },
  { key: 'fast_learner', name: 'Fast Learner', icon: 'rocket', max: 5, base: 3_000, growth: 1.8,
    desc: 'Gain account XP faster from every game you play.',
    effect: (l) => `+${l * 15}% XP` },
  { key: 'backpack', name: 'Bigger Backpack', icon: 'backpack', max: 8, base: 4_000, growth: 1.6,
    desc: 'Carry more pets in your inventory.',
    effect: (l) => `${BASE_CAPACITY + l * 25} pet slots` },
  { key: 'aura', name: 'Aura Forge', icon: 'sparkle', max: 4, base: 15_000, growth: 2.5,
    desc: 'Unlock an exclusive cosmetic aura for your avatar each level.',
    effect: (l) => (l ? AURAS[l].name : 'No aura') },
];
export const upgradeCost = (u, level) => Math.round((u.base * u.growth ** level) / 100) * 100;

/* ---------- cosmetics ---------- */
export const AURAS = [
  { id: 0, name: 'None' },
  { id: 1, name: 'Violet Glow' },
  { id: 2, name: 'Azure Flame' },
  { id: 3, name: 'Golden Halo' },
  { id: 4, name: 'Prismatic' },
];
export const BANNERS = [
  { id: 'nebula', name: 'Nebula', minLevel: 1 },
  { id: 'ocean', name: 'Deep Ocean', minLevel: 1 },
  { id: 'sunset', name: 'Synth Sunset', minLevel: 5 },
  { id: 'aurora', name: 'Aurora', minLevel: 10 },
  { id: 'royal', name: 'Royal Gold', minLevel: 20 },
];
export const AVATAR_COLORS = ['violet', 'azure', 'gold', 'rose', 'mint', 'slate'];

/* ---------- achievements (each unlocks a profile badge) ---------- */
export const ACHIEVEMENTS = [
  { id: 'first_roll', name: 'First Roll', icon: 'star', desc: 'Play your first game.', check: (s) => s.games >= 1 },
  { id: 'regular', name: 'Regular', icon: 'flame', desc: 'Play 100 games.', check: (s) => s.games >= 100 },
  { id: 'veteran', name: 'Veteran', icon: 'shield', desc: 'Play 1,000 games.', check: (s) => s.games >= 1000 },
  { id: 'huge_hunter', name: 'Huge Hunter', icon: 'egg', desc: 'Hatch a Huge pet.', check: (s) => s.best >= 1 },
  { id: 'titanic_tamer', name: 'Titanic Tamer', icon: 'bolt', desc: 'Hatch a Titanic pet.', check: (s) => s.best >= 2 },
  { id: 'gargantuan_legend', name: 'Gargantuan Legend', icon: 'crown', desc: 'Hatch a Gargantuan pet.', check: (s) => s.best >= 3 },
  { id: 'collector', name: 'Collector', icon: 'paw', desc: 'Own 25 pets at once.', check: (s) => s.pets >= 25 },
  { id: 'gem_hoarder', name: 'Gem Hoarder', icon: 'gem', desc: 'Earn 100,000 gems in total.', check: (s) => s.earned >= 100_000 },
  { id: 'gem_tycoon', name: 'Gem Tycoon', icon: 'trophy', desc: 'Earn 10,000,000 gems in total.', check: (s) => s.earned >= 10_000_000 },
  { id: 'big_win', name: 'Jackpot', icon: 'sparkle', desc: 'Win 50,000 gems in a single round.', check: (s) => s.biggest >= 50_000 },
  { id: 'upgrader', name: 'Upgrader', icon: 'rocket', desc: 'Buy 10 upgrade levels.', check: (s) => s.upgrades >= 10 },
  { id: 'level_10', name: 'Rising Star', icon: 'medal', desc: 'Reach account level 10.', check: (s) => s.level >= 10 },
];

/* ---------- game tables ---------- */
export const DICE_COLORS = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'];
export const RULES = {
  diceEdge: 0.97,        // Color Dice pays 0.97 × 6 / colors picked
  coinflipPayout: 1.96,  // Coinflip pays 1.96×
  minesEdge: 0.97,       // Mines multiplier = 0.97 × fair multiplier
  upgraderEdge: 0.95,    // Upgrader win chance = 0.95 × stake value / target value
  upgraderMinRatio: 1.2, // target must be worth at least 1.2× the stake
  upgraderMaxRatio: 100,
  upgraderMaxPets: 10,
  minesTiles: 25,
};

export const ECONOMY = {
  startGems: 5_000,
  minBet: 10,
  maxBet: 10_000_000,
  dailyBase: 2_500,
  dailyPerLevel: 250,
  dailyCooldownMs: 20 * 3600_000,
  refillAmount: 1_000,
  refillBelow: 100,
  refillCooldownMs: 5 * 60_000,
  pityMin: 4,
  pityMax: 7,
  pityBoost: 1.25,
  maxWinChance: 0.97,
};

/** Catalog as sent to the browser (no functions). */
export function publicCatalog() {
  return {
    rarities: RARITIES.slice(1),
    eggs: EGGS.map((e) => ({ id: e.id, name: e.name, cost: e.cost, odds: e.odds,
      species: e.species.map(({ id, name, weight, base }) => ({ id, name, weight, base })) })),
    species: SPECIES,
    upgrades: UPGRADES.map((u) => ({
      key: u.key, name: u.name, icon: u.icon, max: u.max, desc: u.desc,
      effects: Array.from({ length: u.max + 1 }, (_, l) => u.effect(l)),
      costs: Array.from({ length: u.max }, (_, l) => upgradeCost(u, l)),
    })),
    auras: AURAS, banners: BANNERS, avatarColors: AVATAR_COLORS,
    achievements: ACHIEVEMENTS.map(({ id, name, icon, desc }) => ({ id, name, icon, desc })),
    diceColors: DICE_COLORS, rules: RULES,
    economy: { minBet: ECONOMY.minBet, maxBet: ECONOMY.maxBet, refillBelow: ECONOMY.refillBelow,
      pityMin: ECONOMY.pityMin, pityMax: ECONOMY.pityMax },
  };
}
