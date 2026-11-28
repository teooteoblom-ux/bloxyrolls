import { api, state, esc, compact, speciesName, rarityKey } from '../core.js';
import { petSVG, gameArt, icon, gemIcon } from '../art.js';
import { button, gems, rarityChip, skeletonCards } from '../ui.js';

export const GAMES = [
  { id: 'rush', name: 'Gem Rush', tag: 'Up to 1000×', desc: 'Set your cash-out, then watch the multiplier climb before it crashes.' },
  { id: 'hatch', name: 'Pet Collection', tag: 'Collect pets', desc: 'Crack open eggs to hatch Huge, Titanic and Gargantuan pets.' },
  { id: 'drops', name: 'Lucky Drops', tag: 'Up to 170×', desc: 'Drop a gem through the pegs and see where it lands.' },
  { id: 'clash', name: 'Crystal Clash', tag: '1.96× · 50/50', desc: 'Back the violet or azure crystal in a head-to-head clash.' },
  { id: 'mystery', name: 'Mystery Rewards', tag: 'Up to 5×', desc: 'Spin the prize wheel for a mystery multiplier.' },
];

export function gameCard(g, { big = false } = {}) {
  return `<a class="game-card ${big ? 'game-card-big' : ''}" href="#/games/${g.id}">
    <div class="game-card-art">${gameArt(g.id)}</div>
    <div class="game-card-body">
      <div class="game-card-top"><h3>${g.name}</h3><span class="pill pill-accent">${g.tag}</span></div>
      <p>${g.desc}</p>
      <span class="btn btn-primary btn-sm game-card-play">${icon('play', 14)}<span>Play</span></span>
    </div>
  </a>`;
}

export default async function home(view) {
  const floaters = [
    ['storm_dragon', 3, 'f1'], ['nebula_cat', 2, 'f2'], ['crystal_fox', 1, 'f3'],
    ['cosmic_bunny', 1, 'f4'], ['void_axolotl', 2, 'f5'],
  ];
  view.innerHTML = `
  <section class="hero">
    <div class="container hero-inner">
      <div class="hero-copy">
        <span class="eyebrow">${icon('sparkle', 14)} Free to play · Virtual gems only</span>
        <h1 class="hero-title">BLOXY<span>ROLLS</span></h1>
        <p class="hero-sub">Your next big adventure starts here.</p>
        <p class="hero-text">Play luck-based games, hatch rare pets, power up your account and climb the leaderboard. All with free virtual gems.</p>
        <div class="hero-cta">
          <a href="#/games" class="btn btn-primary btn-xl">${icon('play', 18)}<span>PLAY NOW</span></a>
          <a href="#games-section" class="btn btn-secondary btn-xl" id="exploreBtn"><span>EXPLORE GAMES</span></a>
        </div>
        <div class="hero-stats" id="heroStats">
          <div><b class="skeleton sk-text"></b><span>Players</span></div>
          <div><b class="skeleton sk-text"></b><span>Pets hatched</span></div>
          <div><b class="skeleton sk-text"></b><span>Games played</span></div>
        </div>
      </div>
      <div class="hero-stage" aria-hidden="true">
        <div class="orb orb-a"></div><div class="orb orb-b"></div>
        <div class="stage-ring"></div>
        ${floaters.map(([s, r, c]) => `<div class="floater ${c} fr-${rarityKey(r)}">${petSVG(s, { rarity: r })}</div>`).join('')}
      </div>
    </div>
  </section>

  <section class="container section" id="games-section">
    <div class="section-head">
      <div><span class="kicker">Featured</span><h2>Pick your game</h2></div>
      <a href="#/games" class="link-arrow">All games ${icon('play', 12)}</a>
    </div>
    <div class="featured-grid">
      ${GAMES.map((g, i) => gameCard(g, { big: i < 2 })).join('')}
    </div>
  </section>

  <section class="container section">
    <div class="section-head"><div><span class="kicker">Live</span><h2>Top drops</h2></div></div>
    <div class="drops-row" id="drops">${skeletonCards(6, 'sk-drop')}</div>
  </section>

  <section class="container section">
    <div class="section-head"><div><span class="kicker">Collect</span><h2>Three tiers of legendary</h2></div></div>
    <div class="tiers">
      ${[[1, 'cosmic_bunny', 'The backbone of every collection. Big, bold and full of personality.'],
    [2, 'shadow_wolf', 'Rare giants that shimmer with stored-up starlight.'],
    [3, 'storm_dragon', 'The rarest pets in BloxyRolls. Crowned, glowing and unforgettable.']]
    .map(([r, s, t]) => `<div class="tier-card tc-${rarityKey(r)}">
        <div class="tier-art">${petSVG(s, { rarity: r })}</div>
        <div>${rarityChip(r)}<h3>${['', 'Huge', 'Titanic', 'Gargantuan'][r]}</h3><p>${t}</p></div>
      </div>`).join('')}
    </div>
  </section>

  <section class="container section">
    <div class="cta-band">
      <div><h2>Start with 5,000 free gems</h2><p>Make an account to save your pets, upgrades and progress. No payment, ever.</p></div>
      ${state.me ? '<a class="btn btn-gold btn-lg" href="#/games"><span>Jump back in</span></a>' : button('Create free account', { variant: 'gold', size: 'lg', attrs: 'id="ctaSignup"' })}
    </div>
  </section>`;

  view.querySelector('#exploreBtn').addEventListener('click', (e) => {
    e.preventDefault();
    view.querySelector('#games-section').scrollIntoView({ behavior: 'smooth' });
  });
  view.querySelector('#ctaSignup')?.addEventListener('click', () => window.dispatchEvent(new CustomEvent('br-auth', { detail: 'register' })));

  try {
    const { drops, totals } = await api('/feed');
    view.querySelector('#heroStats').innerHTML = `
      <div><b>${compact(totals.players)}</b><span>Players</span></div>
      <div><b>${compact(totals.hatched)}</b><span>Pets hatched</span></div>
      <div><b>${compact(totals.games)}</b><span>Games played</span></div>`;
    view.querySelector('#drops').innerHTML = drops.length ? drops.map((d) => `
      <a class="drop pr-${rarityKey(d.rarity)}" href="#/profile/${encodeURIComponent(d.username)}">
        <span class="drop-art">${petSVG(d.species, { rarity: d.rarity })}</span>
        <span class="drop-info"><b>${esc(speciesName(d.species))}</b><span class="drop-row2">${rarityChip(d.rarity)}${gems(d.value, { size: 13 })}</span><span class="drop-user">by ${esc(d.username)}</span></span>
      </a>`).join('') : '<p class="muted">No pets hatched yet. Be the first!</p>';
  } catch { view.querySelector('#drops').innerHTML = '<p class="muted">Couldn’t load live drops.</p>'; }
}

export { gemIcon };
