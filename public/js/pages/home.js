import { api, state, esc, fmt, compact, speciesName, rarityKey } from '../core.js';
import { petSVG, gameArt, icon, gemIcon } from '../art.js';
import { button, gems, rarityChip, skeletonCards, skeletonRows, avatar } from '../ui.js';

export const GAMES = [
  { id: 'dice', name: 'Color Dice', tag: 'Up to 5.82×', desc: 'Pick up to five colors and roll the die. Fewer colors means a bigger payout.' },
  { id: 'coinflip', name: 'Coinflip', tag: '1.96× · 50/50', desc: 'Call heads or tails and flip the coin.' },
  { id: 'upgrader', name: 'Upgrader', tag: 'Upgrade pets', desc: 'Stake your pets for a chance to turn them into a far rarer one.' },
  { id: 'mines', name: 'Mines', tag: 'Cash out any time', desc: 'Open gem tiles to grow your multiplier. Avoid the mines and cash out in time.' },
  { id: 'blackjack', name: 'Blackjack', tag: '3:2 Blackjack', desc: 'Beat the dealer to 21 without going bust.' },
]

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

const GAME_META = {
  dice: { sub: 'Pick your colors', icon: 'dice' },
  coinflip: { sub: 'Flip a coin', icon: 'coin' },
  upgrader: { sub: 'Upgrade your pets', icon: 'upgrade' },
  mines: { sub: 'Avoid the mines', icon: 'bomb' },
  blackjack: { sub: 'Beat the dealer', icon: 'cards' },
  hatch: { sub: 'Hatch eggs', icon: 'egg' },
}
const gameName = (id) => GAMES.find((g) => g.id === id)?.name || ({ hatch: 'Eggs' })[id] || id;
function ago(t) {
  const s = Math.max(1, Math.round((Date.now() - t) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export default async function home(view) {
  const me = state.me;
  const pct = me ? Math.min(100, ((me.xp - me.xpFloor) / (me.xpNext - me.xpFloor)) * 100) : 0;
  view.innerHTML = `<div class="page home">
    <section class="home-top">
      <div class="welcome card">
        ${me ? `
          <div class="welcome-id">${avatar(me.cosmetics, 52)}<div><span class="muted">Welcome back,</span><b>${esc(me.username)}</b></div></div>
          <div class="welcome-xp">
            <div class="progress"><div class="progress-fill" style="width:0%" data-w="${pct}"></div></div>
            <div class="welcome-xp-row"><span>${fmt(me.xp - me.xpFloor)} / ${fmt(me.xpNext - me.xpFloor)} XP</span><b>Lv ${me.level}</b></div>
            <span class="fine">${Math.round(pct)}% to level ${me.level + 1}</span>
          </div>
          <a class="btn btn-secondary btn-sm" href="#/profile/${encodeURIComponent(me.username)}"><span>View profile</span></a>`
    : `
          <div class="welcome-id">${avatar({}, 52)}<div><span class="muted">Welcome to</span><b>BloxyRolls</b></div></div>
          <p class="muted">Make a free account to save your gems, pets and progress.</p>
          <div class="welcome-cta">${button('Sign up free', { attrs: 'data-auth="register"' })}${button('Log in', { variant: 'secondary', attrs: 'data-auth="login"' })}</div>`}
      </div>
      <div class="promo">
        <div class="promo-text">
          <h1><span>FREE GEMS</span> EVERY DAY<br>RARE PETS & UPGRADES</h1>
          <p>Claim your daily reward, hatch Gargantuan pets and climb the leaderboard.</p>
          ${me ? button('Claim daily gems', { variant: 'gold', size: 'lg', icon: 'gift', attrs: 'id="promoDaily"' })
    : button('Start with 5,000 gems', { variant: 'gold', size: 'lg', attrs: 'data-auth="register"' })}
        </div>
        <div class="promo-art" aria-hidden="true">
          <div class="orb orb-a"></div><div class="orb orb-b"></div>
          <div class="floater pf1 fr-gargantuan">${petSVG('storm_dragon', { rarity: 3 })}</div>
          <div class="floater pf2 fr-titanic">${petSVG('nebula_cat', { rarity: 2 })}</div>
          <div class="floater pf3 fr-huge">${petSVG('crystal_fox', { rarity: 1 })}</div>
        </div>
      </div>
    </section>

    <section class="home-section">
      <div class="section-label">${icon('games', 18)}<h2>Top Games</h2></div>
      <div class="top-games">
        ${GAMES.map((g) => `<a class="tg-card tg-${g.id}" href="#/games/${g.id}">
          <div class="tg-art">${gameArt(g.id, { tall: true })}</div>
          <div class="tg-label"><b>${g.name.toUpperCase()}</b><span>${GAME_META[g.id].sub.toUpperCase()}</span></div>
        </a>`).join('')}
      </div>
    </section>

    <section class="home-section">
      <div class="section-label">${icon('trophy', 18)}<h2>Recent Wins</h2><span class="live-dot"></span></div>
      <div class="wins card" id="wins">
        <div class="wins-row wins-head"><span>User</span><span>Game</span><span>Bet</span><span>Multiplier</span><span>Payout</span></div>
        ${skeletonRows(5)}
      </div>
    </section>

    <section class="home-section">
      <div class="section-label">${icon('sparkle', 18)}<h2>Top Drops</h2></div>
      <div class="drops-row" id="drops">${skeletonCards(6, 'sk-drop')}</div>
    </section>
  </div>`;

  requestAnimationFrame(() => view.querySelectorAll('.progress-fill').forEach((f) => (f.style.width = f.dataset.w + '%')));
  view.querySelectorAll('[data-auth]').forEach((b) => b.addEventListener('click', () => window.dispatchEvent(new CustomEvent('br-auth', { detail: b.dataset.auth }))));
  view.querySelector('#promoDaily')?.addEventListener('click', () => document.getElementById('balanceBtn')?.click());

  async function loadFeed() {
    const { drops, wins } = await api('/feed');
    const w = view.querySelector('#wins');
    if (!w) return;
    w.innerHTML = `<div class="wins-row wins-head"><span>User</span><span>Game</span><span>Bet</span><span>Multiplier</span><span>Payout</span></div>` +
      (wins.length ? wins.map((r) => `<div class="wins-row">
        <a class="wins-user" href="#/profile/${encodeURIComponent(r.username)}">${avatar(r.cosmetics, 32)}<span><b>${esc(r.username)}</b><small>${ago(r.createdAt)}</small></span></a>
        <span class="wins-game">${icon(GAME_META[r.game]?.icon || 'games', 15)}${esc(gameName(r.game))}</span>
        <span class="wins-num">${gemIcon(13)}${compact(r.bet)}</span>
        <span class="wins-mult">×${(r.payout / r.bet).toFixed(2)}</span>
        <span class="wins-num wins-pay">${gemIcon(13)}${compact(r.payout)}</span>
      </div>`).join('') : '<p class="muted pad">No wins yet. Be the first!</p>');
    view.querySelector('#drops').innerHTML = drops.length ? drops.map((d) => `
      <a class="drop pr-${rarityKey(d.rarity)}" href="#/profile/${encodeURIComponent(d.username)}">
        <span class="drop-art">${petSVG(d.species, { rarity: d.rarity })}</span>
        <span class="drop-info"><b>${esc(speciesName(d.species))}</b><span class="drop-row2">${rarityChip(d.rarity)}${gems(d.value, { size: 13 })}</span><span class="drop-user">by ${esc(d.username)}</span></span>
      </a>`).join('') : '<p class="muted">No pets hatched yet. Be the first!</p>';
  }
  try { await loadFeed(); } catch { view.querySelector('#wins').insertAdjacentHTML('beforeend', '<p class="muted pad">Couldn’t load recent wins.</p>'); }
  const t = setInterval(() => loadFeed().catch(() => {}), 15000);
  return () => clearInterval(t);
}

export { gemIcon };
