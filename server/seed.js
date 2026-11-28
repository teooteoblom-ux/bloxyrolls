/* Adds clearly-labelled DEMO players so the leaderboard isn't empty on a fresh install.
   They can't log in (no valid password hash). Run: npm run seed */
import { tx, ready, close } from './db.js';
import { randInt, weighted, rng } from './util.js';
import { EGGS, LEVEL_WEIGHTS, petValue, AVATAR_COLORS, BANNERS } from './catalog.js';

const NAMES = ['NovaBlaze', 'PixelPaws', 'GemGoblin', 'LunaRolls', 'TurboToast', 'StarlitFox', 'ByteBunny',
  'CrystalKai', 'VoidVibes', 'MintyMoss', 'EchoDrift', 'ZapZebra', 'CosmoCleo', 'RiftRunner'];

await ready;
await tx(async (q) => {
  for (const name of NAMES) {
    if (await q.one('SELECT 1 AS ok FROM users WHERE username = ?', name)) continue;
    const games = randInt(40, 4000);
    const earned = Math.round(games * randInt(80, 2400) * (0.5 + rng()));
    const { lastInsertRowid: id } = await q.run(
      `INSERT INTO users (username, pass_hash, created_at, gems, xp, games_played, wins, gems_earned, wagered,
                          avatar_color, banner, is_bot)
       VALUES (?, '!', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      name, Date.now() - randInt(1, 120) * 86400_000, randInt(1000, 200000), games * randInt(20, 60), games,
      Math.round(games * 0.48), earned, earned * 2, AVATAR_COLORS[randInt(0, 5)], BANNERS[randInt(0, 4)].id);
    let best = 0;
    let bestSpecies = 'nebula_cat';
    const n = randInt(3, 30);
    for (let i = 0; i < n; i++) {
      const egg = EGGS[weighted([60, 30, 10])];
      const sp = egg.species[weighted(egg.species.map((s) => s.weight))];
      const rarity = weighted([egg.odds[0], egg.odds[1] * 3, egg.odds[2] * 3]) + 1;
      const level = weighted(LEVEL_WEIGHTS) + 1;
      await q.run('INSERT INTO pets (user_id, species, rarity, level, value, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        id, sp.id, rarity, level, petValue(sp.id, rarity, level), Date.now() - randInt(1, 900) * 60_000);
      if (rarity >= best) { best = rarity; bestSpecies = sp.id; }
    }
    await q.run('UPDATE users SET best_rarity = ?, avatar_species = ?, aura = ? WHERE id = ?', best, bestSpecies, randInt(0, 4), id);
  }
});
close();
console.log('Seeded demo players.');
