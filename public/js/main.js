import { api, state, subscribe, settings, saveSettings, esc, fmt } from './core.js';
import { logoMark, icon, gemIcon } from './art.js';
import { modal, toast, button, countTo, avatar, confirmDialog } from './ui.js';
import { startParticles } from './particles.js';

import home from './pages/home.js';
import games from './pages/games.js';
import upgrades from './pages/upgrades.js';
import inventory from './pages/inventory.js';
import leaderboard from './pages/leaderboard.js';
import profile from './pages/profile.js';
import { openInventoryModal } from './pages/inventory.js';

/* ---------- navigation ---------- */
const LINKS = [
  ['home', 'Home', '#/'], ['games', 'Games', '#/games'], ['upgrades', 'Upgrades', '#/upgrades'],
  ['inventory', 'Inventory', '#/inventory'], ['leaderboard', 'Leaderboard', '#/leaderboard'],
];

function renderNav() {
  const nav = document.getElementById('nav');
  nav.innerHTML = `<div class="container nav-inner">
    <a class="brand" href="#/" aria-label="BloxyRolls home">${logoMark(34)}<span class="wordmark">BLOXY<span>ROLLS</span></span></a>
    <nav class="nav-links" id="navLinks">
      ${LINKS.map(([k, l, h]) => `<a href="${h}" data-nav="${k}">${l}</a>`).join('')}
    </nav>
    <div class="nav-right" id="navRight"></div>
    <button class="icon-btn nav-burger" id="burger" aria-label="Open menu" aria-expanded="false">${icon('menu', 22)}</button>
  </div>`;
  document.getElementById('footerBrand').innerHTML = `${logoMark(28)}<span class="wordmark sm">BLOXY<span>ROLLS</span></span>`;
  const burger = document.getElementById('burger');
  burger.onclick = () => {
    const open = nav.classList.toggle('menu-open');
    burger.setAttribute('aria-expanded', open);
    burger.innerHTML = icon(open ? 'close' : 'menu', 22);
  };
  window.addEventListener('scroll', () => nav.classList.toggle('scrolled', scrollY > 8), { passive: true });
  renderNavRight();
}

function renderNavRight() {
  const r = document.getElementById('navRight');
  const me = state.me;
  r.innerHTML = me
    ? `<div class="wallet-group">
         <button class="balance" id="balanceBtn" title="Daily gems and refills">${gemIcon(18)}<span class="gems-n" id="navGems" data-value="${me.gems}">${fmt(me.gems)}</span><span class="balance-chev">${icon('chevron', 14)}</span></button>
         <button class="wallet-btn" id="walletBtn" title="Your pets and gems">${icon('wallet', 17)}<span>Wallet</span></button>
       </div>
       <a class="nav-avatar" href="#/profile/${encodeURIComponent(me.username)}" title="Your profile">${avatar(me.cosmetics, 38)}</a>
       <button class="icon-btn" id="settingsBtn" aria-label="Settings">${icon('settings', 20)}</button>`
    : `${button('Log in', { variant: 'ghost', size: 'sm', attrs: 'id="loginBtn"' })}
       ${button('Sign up', { variant: 'primary', size: 'sm', attrs: 'id="signupBtn"' })}
       <button class="icon-btn" id="settingsBtn" aria-label="Settings">${icon('settings', 20)}</button>`;
  r.querySelector('#balanceBtn')?.addEventListener('click', openWallet);
  r.querySelector('#walletBtn')?.addEventListener('click', openInventoryModal);
  r.querySelector('#loginBtn')?.addEventListener('click', () => openAuth('login'));
  r.querySelector('#signupBtn')?.addEventListener('click', () => openAuth('register'));
  r.querySelector('#settingsBtn').addEventListener('click', openSettings);
}

subscribe((me, prev) => {
  const sameUser = me && prev && me.id === prev.id;
  if (sameUser && document.getElementById('navGems')) {
    const g = document.getElementById('navGems');
    countTo(g, me.gems);
    if (me.gems !== prev.gems) {
      const b = document.querySelector('.wallet-group');
      b.classList.remove('bump-up', 'bump-down');
      void b.offsetWidth;
      b.classList.add(me.gems > prev.gems ? 'bump-up' : 'bump-down');
    }
    if (me.cosmetics.avatarSpecies !== prev.cosmetics.avatarSpecies || me.cosmetics.aura !== prev.cosmetics.aura || me.cosmetics.avatarColor !== prev.cosmetics.avatarColor) renderNavRight();
    if (me.level > prev.level) toast(`Level up! You reached level ${me.level}.`, 'gold');
  } else renderNavRight();
});

/* ---------- auth ---------- */
export function openAuth(mode = 'login') {
  const m = modal(`
    <div class="auth-head">${logoMark(44)}<h3 class="modal-title">${mode === 'login' ? 'Welcome back' : 'Create your account'}</h3>
    <p class="muted">${mode === 'login' ? 'Log in to keep your gems, pets and progress.' : 'Start with 5,000 free gems. No payment, ever.'}</p></div>
    <div class="tabs auth-tabs"><button data-mode="login" class="${mode === 'login' ? 'active' : ''}">Log in</button><button data-mode="register" class="${mode === 'register' ? 'active' : ''}">Sign up</button></div>
    <form class="auth-form" novalidate>
      <label class="field"><span class="field-label">Username</span><input name="username" autocomplete="username" maxlength="16" required placeholder="3–16 letters, numbers or _"></label>
      <label class="field"><span class="field-label">Password</span><input name="password" type="password" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" minlength="8" maxlength="128" required placeholder="At least 8 characters"></label>
      <p class="form-error" role="alert"></p>
      ${button(mode === 'login' ? 'Log in' : 'Create account', { size: 'lg', cls: 'w-full', attrs: 'type="submit"' })}
      ${mode === 'register' ? '<p class="fine">Gems and pets are virtual and have no real-world value. They can never be bought, sold or withdrawn.</p>' : ''}
    </form>`, { cls: 'modal-auth' });
  m.el.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => { m.close(); setTimeout(() => openAuth(b.dataset.mode), 230); });
  const form = m.el.querySelector('form');
  form.onsubmit = async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true; btn.classList.add('loading');
    try {
      const { me } = await api(`/auth/${mode}`, { username: form.username.value, password: form.password.value });
      m.close();
      toast(mode === 'login' ? `Welcome back, ${me.username}!` : `Welcome to BloxyRolls, ${me.username}! Here are 5,000 gems.`, 'success');
      route();
    } catch (err) {
      form.querySelector('.form-error').textContent = err.message;
      btn.disabled = false; btn.classList.remove('loading');
    }
  };
}
window.addEventListener('br-auth', (e) => openAuth(e.detail || 'login'));

/* ---------- wallet ---------- */
function openWallet() {
  const me = state.me;
  const t = Date.now();
  const offset = me.serverTime - t;
  const dailyIn = me.dailyReadyAt - (t + offset);
  const refillIn = me.refillReadyAt - (t + offset);
  const canRefill = me.gems < (state.catalog?.economy.refillBelow ?? 100) && refillIn <= 0;
  const hrs = (ms) => { const h = Math.floor(ms / 3600_000), m = Math.ceil((ms % 3600_000) / 60_000); return h ? `${h}h ${m}m` : `${m}m`; };
  const m = modal(`
    <h3 class="modal-title">Gem Wallet</h3>
    <div class="wallet-balance">${gemIcon(34)}<span>${fmt(me.gems)}</span></div>
    <div class="wallet-card ${dailyIn <= 0 ? 'ready' : ''}">
      <div><b>Daily gems</b><p class="muted">${fmt(me.dailyAmount)} gems, more as your level rises.</p></div>
      ${dailyIn <= 0 ? button('Claim', { variant: 'gold', attrs: 'id="claimDaily"' }) : `<span class="pill">Ready in ${hrs(dailyIn)}</span>`}
    </div>
    <div class="wallet-card">
      <div><b>Emergency refill</b><p class="muted">1,000 gems when you drop below 100.</p></div>
      ${canRefill ? button('Refill', { variant: 'secondary', attrs: 'id="claimRefill"' }) : `<span class="pill">${refillIn > 0 ? 'Cooling down' : 'Not needed'}</span>`}
    </div>
    <p class="fine">Gems are virtual and free. They can't be bought, sold, withdrawn or exchanged for anything of real-world value.</p>`, { cls: 'modal-sm' });
  const claim = (path, label) => async () => {
    try { const r = await api(path, {}); toast(`+${fmt(r.amount)} gems ${label}`, 'gold'); m.close(); } catch (e) { toast(e.message, 'error'); }
  };
  m.el.querySelector('#claimDaily')?.addEventListener('click', claim('/wallet/daily', 'claimed'));
  m.el.querySelector('#claimRefill')?.addEventListener('click', claim('/wallet/refill', 'refilled'));
}

/* ---------- settings ---------- */
function openSettings() {
  const me = state.me;
  const m = modal(`
    <h3 class="modal-title">Settings</h3>
    <div class="setting"><div><b>Reduce motion</b><p class="muted">Shortens animations and stops floating effects.</p></div>
      <label class="switch"><input type="checkbox" id="setMotion" ${settings.reduceMotion ? 'checked' : ''}><span></span></label></div>
    <div class="setting"><div><b>Background particles</b><p class="muted">Subtle drifting lights behind the page.</p></div>
      <label class="switch"><input type="checkbox" id="setParticles" ${settings.particles ? 'checked' : ''}><span></span></label></div>
    ${me ? `<div class="setting"><div><b>Signed in as ${esc(me.username)}</b><p class="muted">Member since ${new Date(me.createdAt).toLocaleDateString()}</p></div>
      ${button('Log out', { variant: 'secondary', size: 'sm', icon: 'logout', attrs: 'id="logout"' })}</div>` : ''}
    <p class="fine">BloxyRolls uses virtual gems only. Nothing here has, or can be converted to, real-world value.</p>`, { cls: 'modal-sm' });
  m.el.querySelector('#setMotion').onchange = (e) => { settings.reduceMotion = e.target.checked; saveSettings(); };
  m.el.querySelector('#setParticles').onchange = (e) => { settings.particles = e.target.checked; saveSettings(); };
  m.el.querySelector('#logout')?.addEventListener('click', async () => {
    if (!(await confirmDialog({ title: 'Log out?', body: '<p>You can log back in any time. Your progress is saved.</p>', confirmLabel: 'Log out' }))) return;
    await api('/auth/logout', {});
    state.me = null; renderNavRight(); m.close(); location.hash = '#/';
    toast('Logged out.');
  });
}

/* ---------- router with page transitions ---------- */
const PAGES = { '': home, games, upgrades, inventory, leaderboard, profile };
let cleanup = null;
let navToken = 0;

async function route() {
  const token = ++navToken;
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const key = parts[0] || '';
  const page = PAGES[key] || home;
  const view = document.getElementById('view');
  document.getElementById('nav').classList.remove('menu-open');
  document.getElementById('burger').innerHTML = icon('menu', 22);
  document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === (key || 'home')));

  view.classList.add('leaving');
  await new Promise((r) => setTimeout(r, settings.reduceMotion ? 0 : 140));
  if (token !== navToken) return;
  cleanup?.(); cleanup = null;
  view.innerHTML = '';
  view.classList.remove('leaving');
  view.classList.remove('entering'); void view.offsetWidth; view.classList.add('entering');
  window.scrollTo({ top: 0, behavior: 'instant' });
  try {
    cleanup = (await page(view, parts.slice(1))) || null;
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="container page"><div class="empty-state"><h2>Something went wrong</h2><p class="muted">${esc(e.message)}</p></div></div>`;
  }
  document.title = { '': 'BloxyRolls', games: 'Games · BloxyRolls', upgrades: 'Upgrades · BloxyRolls', inventory: 'Inventory · BloxyRolls', leaderboard: 'Leaderboard · BloxyRolls', profile: 'Profile · BloxyRolls' }[key] || 'BloxyRolls';
}
window.addEventListener('hashchange', route);

/* ---------- boot ---------- */
(async function boot() {
  saveSettings();
  renderNav();
  startParticles(document.getElementById('particles'));
  const [catalog] = await Promise.all([api('/catalog'), api('/me').catch(() => null)]);
  state.catalog = catalog;
  renderNavRight();
  route();
})();
