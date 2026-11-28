import { api, state, subscribe, setMe, settings, saveSettings, esc, fmt } from './core.js';
import { logoMark, icon, gemIcon } from './art.js';
import { modal, toast, button, countTo, avatar, confirmDialog } from './ui.js';
import { startParticles } from './particles.js';

import home from './pages/home.js';
import games from './pages/games.js';
import upgrades from './pages/upgrades.js';
import inventory from './pages/inventory.js';
import leaderboard from './pages/leaderboard.js';
import profile from './pages/profile.js';
import { eggsPage } from './pages/games.js';
import { openInventoryModal } from './pages/inventory.js';
import { startChat } from './chat.js';

/* ---------- layout: top bar, sidebar, chat ---------- */
const MENU = [
  ['Games', [
    ['home', 'Home', '#/', 'home'],
    ['dice', 'Color Dice', '#/games/dice', 'dice'],
    ['coinflip', 'Coinflip', '#/games/coinflip', 'coin'],
    ['upgrader', 'Upgrader', '#/games/upgrader', 'upgrade'],
    ['mines', 'Mines', '#/games/mines', 'bomb'],
    ['blackjack', 'Blackjack', '#/games/blackjack', 'cards'],
  ]],
  ['Community', [
    ['eggs', 'Eggs', '#/eggs', 'egg'],
    ['leaderboard', 'Leaderboard', '#/leaderboard', 'trophy'],
    ['upgrades', 'Upgrades', '#/upgrades', 'upgrade'],
    ['inventory', 'Inventory', '#/inventory', 'inventory'],
    ['profile', 'Profile', '#/profile', 'user'],
  ]],
  ['More', [
    ['games', 'All Games', '#/games', 'games'],
    ['settings', 'Settings', '#settings', 'settings'],
  ]],
];
const isMobile = () => matchMedia('(max-width: 960px)').matches;

function renderShell() {
  const top = document.getElementById('topbar');
  top.innerHTML = `
    <div class="tb-left">
      <button class="icon-btn tb-menu" id="menuBtn" aria-label="Toggle menu">${icon('menu', 20)}</button>
      <a class="brand" href="#/" aria-label="BloxyRolls home">${logoMark(32)}<span class="wordmark">BLOXY<span>ROLLS</span></span></a>
    </div>
    <div class="tb-center" id="tbCenter"></div>
    <div class="tb-right" id="tbRight"></div>`;
  document.getElementById('footerBrand').innerHTML = `${logoMark(28)}<span class="wordmark sm">BLOXY<span>ROLLS</span></span>`;

  document.getElementById('sidebar').innerHTML = `
    <div class="sb-head"><button class="sb-toggle" id="sbToggle">${icon('menu', 18)}<span>Menu</span></button></div>
    ${MENU.map(([title, items]) => `<div class="sb-section"><span class="sb-title">${title}</span>
      ${items.map(([k, l, h, ic]) => `<a class="sb-link" href="${h}" data-nav="${k}" title="${l}">${icon(ic, 18)}<span>${l}</span></a>`).join('')}
    </div>`).join('')}`;
  document.querySelector('[data-nav="settings"]').addEventListener('click', (e) => { e.preventDefault(); closeDrawers(); openSettings(); });

  const shell = document.getElementById('shell');
  try { if (localStorage.getItem('br_sb_collapsed') === '1') shell.classList.add('sb-collapsed'); } catch {}
  const toggleSidebar = () => {
    if (isMobile()) { shell.classList.toggle('sb-open'); shell.classList.remove('chat-open'); return; }
    shell.classList.toggle('sb-collapsed');
    try { localStorage.setItem('br_sb_collapsed', shell.classList.contains('sb-collapsed') ? '1' : '0'); } catch {}
  };
  document.getElementById('menuBtn').onclick = toggleSidebar;
  document.getElementById('sbToggle').onclick = toggleSidebar;
  document.getElementById('scrim').onclick = closeDrawers;
  window.addEventListener('scroll', () => top.classList.toggle('scrolled', scrollY > 8), { passive: true });

  startChat(document.getElementById('chat'), {
    onToggle: () => { shell.classList.toggle('chat-open'); shell.classList.remove('sb-open'); },
  });
  renderTopRight();
}

function closeDrawers() { document.getElementById('shell').classList.remove('sb-open', 'chat-open'); }

function renderTopRight() {
  const center = document.getElementById('tbCenter');
  const right = document.getElementById('tbRight');
  const me = state.me;
  center.innerHTML = me ? `<div class="wallet-group">
      <button class="balance" id="balanceBtn" title="Daily gems and refills">${gemIcon(18)}<span class="gems-n" id="navGems" data-value="${me.gems}">${fmt(me.gems)}</span><span class="balance-chev">${icon('chevron', 14)}</span></button>
      <button class="wallet-btn" id="walletBtn" title="Your pets and gems">${icon('wallet', 17)}<span>Wallet</span></button>
    </div>` : '';
  const pct = me ? Math.min(100, ((me.xp - me.xpFloor) / (me.xpNext - me.xpFloor)) * 100) : 0;
  right.innerHTML = me
    ? `<a class="tb-level" href="#/profile/${encodeURIComponent(me.username)}" title="${fmt(me.xp - me.xpFloor)} / ${fmt(me.xpNext - me.xpFloor)} XP">
         <span class="tb-level-ic">${icon('star', 14)}</span>
         <span class="tb-level-body"><b>Lv ${me.level}</b><span class="tb-level-bar"><i id="tbXp" style="width:${pct}%"></i></span></span>
       </a>
       <div class="user-menu">
         <button class="user-btn" id="userBtn" aria-haspopup="menu" aria-expanded="false">${avatar(me.cosmetics, 30)}<span class="user-name">${esc(me.username)}</span>${icon('chevron', 14)}</button>
         <div class="user-drop" id="userDrop" role="menu">
           <a role="menuitem" href="#/profile/${encodeURIComponent(me.username)}">${icon('user', 16)} Profile</a>
           <a role="menuitem" href="#/inventory">${icon('inventory', 16)} Inventory</a>
           <a role="menuitem" href="#/upgrades">${icon('upgrade', 16)} Upgrades</a>
           <button role="menuitem" data-act="settings">${icon('settings', 16)} Settings</button>
           <button role="menuitem" data-act="logout" class="danger">${icon('logout', 16)} Log out</button>
         </div>
       </div>
       <button class="icon-btn tb-chat" id="chatBtn" aria-label="Open chat">${icon('chat', 18)}</button>`
    : `${button('Log in', { variant: 'ghost', size: 'sm', attrs: 'id="loginBtn"' })}
       ${button('Sign up', { variant: 'primary', size: 'sm', attrs: 'id="signupBtn"' })}
       <button class="icon-btn tb-chat" id="chatBtn" aria-label="Open chat">${icon('chat', 18)}</button>`;
  center.querySelector('#balanceBtn')?.addEventListener('click', openWallet);
  center.querySelector('#walletBtn')?.addEventListener('click', openInventoryModal);
  right.querySelector('#loginBtn')?.addEventListener('click', () => openAuth('login'));
  right.querySelector('#signupBtn')?.addEventListener('click', () => openAuth('register'));
  right.querySelector('#chatBtn').addEventListener('click', () => { document.getElementById('shell').classList.toggle('chat-open'); document.getElementById('shell').classList.remove('sb-open'); });
  const ub = right.querySelector('#userBtn');
  if (ub) {
    const drop = right.querySelector('#userDrop');
    const setOpen = (o) => { drop.classList.toggle('open', o); ub.setAttribute('aria-expanded', o); };
    ub.onclick = (e) => { e.stopPropagation(); setOpen(!drop.classList.contains('open')); };
    document.addEventListener('click', () => setOpen(false));
    drop.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setOpen(false)));
    drop.querySelector('[data-act="settings"]').onclick = () => { setOpen(false); openSettings(); };
    drop.querySelector('[data-act="logout"]').onclick = () => { setOpen(false); logout(); };
  }
}

async function logout() {
  if (!(await confirmDialog({ title: 'Log out?', body: '<p>You can log back in any time. Your progress is saved.</p>', confirmLabel: 'Log out' }))) return;
  await api('/auth/logout', {});
  setMe(null); location.hash = '#/';
  toast('Logged out.');
}

subscribe((me, prev) => {
  const sameUser = me && prev && me.id === prev.id;
  if (sameUser && document.getElementById('navGems')) {
    countTo(document.getElementById('navGems'), me.gems);
    if (me.gems !== prev.gems) {
      const b = document.querySelector('.wallet-group');
      b.classList.remove('bump-up', 'bump-down');
      void b.offsetWidth;
      b.classList.add(me.gems > prev.gems ? 'bump-up' : 'bump-down');
    }
    const xp = document.getElementById('tbXp');
    if (xp) xp.style.width = Math.min(100, ((me.xp - me.xpFloor) / (me.xpNext - me.xpFloor)) * 100) + '%';
    const c = me.cosmetics, pc = prev.cosmetics;
    if (me.level !== prev.level || c.avatarSpecies !== pc.avatarSpecies || c.aura !== pc.aura || c.avatarColor !== pc.avatarColor) renderTopRight();
    if (me.level > prev.level) toast(`Level up! You reached level ${me.level}.`, 'gold');
  } else renderTopRight();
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
  m.el.querySelector('#logout')?.addEventListener('click', () => { m.close(); logout(); });
}

/* ---------- router with page transitions ---------- */
const PAGES = { '': home, games, eggs: (v) => eggsPage(v), upgrades, inventory, leaderboard, profile };
let cleanup = null;
let navToken = 0;

async function route() {
  const token = ++navToken;
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const key = parts[0] || '';
  const page = PAGES[key] || home;
  const view = document.getElementById('view');
  closeDrawers();
  const navKey = key === 'games' && parts[1] ? parts[1] : key === 'profile' && parts[1] && parts[1] !== state.me?.username ? 'leaderboard' : (key || 'home');
  document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === navKey));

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
  document.title = { '': 'BloxyRolls', games: 'Games · BloxyRolls', upgrades: 'Upgrades · BloxyRolls', inventory: 'Inventory · BloxyRolls', leaderboard: 'Leaderboard · BloxyRolls', profile: 'Profile · BloxyRolls', eggs: 'Eggs · BloxyRolls' }[key] || 'BloxyRolls';
}
window.addEventListener('hashchange', route);

/* ---------- boot ---------- */
(async function boot() {
  saveSettings();
  renderShell();
  startParticles(document.getElementById('particles'));
  const [catalog] = await Promise.all([api('/catalog'), api('/me').catch(() => null)]);
  state.catalog = catalog;
  renderTopRight();
  route();
})();
