/* =========================================================
   Reusable UI components: buttons, modals, toasts, counters,
   skeletons, pet cards, avatars, bet controls.
   ========================================================= */
import { esc, fmt, state, rarityKey, rarityName, speciesName, settings, compact } from './core.js';
import { petSVG, gemIcon, icon } from './art.js';

/* ---------- button ---------- */
export function button(label, { variant = 'primary', size = '', icon: ic = '', attrs = '', cls = '' } = {}) {
  return `<button class="btn btn-${variant} ${size ? 'btn-' + size : ''} ${cls}" ${attrs}>${ic ? icon(ic, 18) : ''}<span>${label}</span></button>`;
}

export const gems = (n, { size = 16, cls = '' } = {}) =>
  `<span class="gems ${cls}">${gemIcon(size)}<span class="gems-n">${fmt(n)}</span></span>`;

/* ---------- toast ---------- */
export function toast(msg, kind = 'info') {
  const root = document.getElementById('toasts');
  const t = document.createElement('div');
  t.className = `toast toast-${kind}`;
  t.innerHTML = `<span class="toast-dot"></span><span>${esc(msg)}</span>`;
  root.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 3600);
}

/* ---------- modal ---------- */
export function modal(html, { cls = '', onClose } = {}) {
  const root = document.getElementById('modals');
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="modal-backdrop"></div>
    <div class="modal ${cls}" role="dialog" aria-modal="true">
      <button class="modal-x" aria-label="Close">${icon('close', 20)}</button>
      ${html}
    </div>`;
  root.appendChild(wrap);
  const prevFocus = document.activeElement;
  requestAnimationFrame(() => wrap.classList.add('open'));
  const close = () => {
    if (!wrap.isConnected) return;
    wrap.classList.remove('open');
    document.removeEventListener('keydown', onKey);
    setTimeout(() => { wrap.remove(); prevFocus?.focus?.(); }, 220);
    onClose?.();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  wrap.querySelector('.modal-backdrop').addEventListener('click', close);
  wrap.querySelector('.modal-x').addEventListener('click', close);
  const el = wrap.querySelector('.modal');
  setTimeout(() => (el.querySelector('input, [data-autofocus]') || el.querySelector('.modal-x')).focus(), 60);
  return { el, close };
}

/** Promise<boolean> confirmation dialog. */
export function confirmDialog({ title, body, confirmLabel = 'Confirm', variant = 'primary' }) {
  return new Promise((resolve) => {
    let done = false;
    const m = modal(`
      <h3 class="modal-title">${title}</h3>
      <div class="modal-body">${body}</div>
      <div class="modal-actions">
        ${button('Cancel', { variant: 'secondary', attrs: 'data-no' })}
        ${button(confirmLabel, { variant, attrs: 'data-yes data-autofocus' })}
      </div>`, { cls: 'modal-sm', onClose: () => { if (!done) resolve(false); } });
    m.el.querySelector('[data-no]').onclick = () => { done = true; resolve(false); m.close(); };
    m.el.querySelector('[data-yes]').onclick = () => { done = true; resolve(true); m.close(); };
  });
}

/* ---------- animated number ---------- */
const running = new WeakMap();
export function countTo(el, to, { duration = 700 } = {}) {
  if (!el) return;
  const from = Number(el.dataset.value ?? to);
  el.dataset.value = to;
  cancelAnimationFrame(running.get(el));
  if (settings.reduceMotion || from === to) { el.textContent = fmt(to); return; }
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / duration);
    const e = 1 - (1 - k) ** 3;
    el.textContent = fmt(from + (to - from) * e);
    if (k < 1) running.set(el, requestAnimationFrame(step));
  };
  running.set(el, requestAnimationFrame(step));
}

/* ---------- skeletons ---------- */
export const skeletonCards = (n, cls = 'sk-card') => Array.from({ length: n }, () => `<div class="skeleton ${cls}"></div>`).join('');
export const skeletonRows = (n) => Array.from({ length: n }, () => '<div class="skeleton sk-row"></div>').join('');

/* ---------- avatar ---------- */
export function avatar(c = {}, size = 40, { ring = true } = {}) {
  const color = c.avatarColor || 'violet';
  return `<span class="avatar av-${esc(color)} ${ring && c.aura ? 'aura-' + Number(c.aura) : ''}" style="--s:${size}px">${petSVG(c.avatarSpecies || 'nebula_cat')}</span>`;
}

/* ---------- rarity chip ---------- */
export const rarityChip = (r) => r ? `<span class="rarity-chip rc-${rarityKey(r)}">${rarityName(r)}</span>` : '<span class="muted">—</span>';

/* ---------- pet card ---------- */
export function petCard(p, { selectable = false, selected = false, compactCard = false } = {}) {
  return `<button class="pet-card pr-${rarityKey(p.rarity)} ${selected ? 'selected' : ''} ${compactCard ? 'pet-compact' : ''}" data-pet="${p.id ?? ''}">
    <span class="pet-glow"></span>
    ${selectable ? `<span class="pet-check">${icon('check', 14)}</span>` : ''}
    <span class="pet-lvl">Lv ${p.level}</span>
    <span class="pet-art">${petSVG(p.species, { rarity: p.rarity })}</span>
    <span class="pet-name">${esc(speciesName(p.species))}</span>
    <span class="pet-meta">${rarityChip(p.rarity)}${gems(p.value, { size: 13 })}</span>
  </button>`;
}

/* ---------- bet input ---------- */
export function betControl(id, initial = 100) {
  return `<div class="field">
    <label class="field-label" for="${id}">Bet amount</label>
    <div class="bet-input">
      ${gemIcon(18)}
      <input id="${id}" type="number" inputmode="numeric" min="10" step="1" value="${initial}">
      <button type="button" data-bet="half">½</button>
      <button type="button" data-bet="double">2×</button>
      <button type="button" data-bet="max">Max</button>
    </div>
  </div>`;
}
export function wireBet(root, id) {
  const input = root.querySelector('#' + id);
  root.querySelectorAll('[data-bet]').forEach((b) => b.addEventListener('click', () => {
    let v = Math.floor(Number(input.value)) || 10;
    const bal = state.me?.gems ?? 0;
    if (b.dataset.bet === 'half') v = Math.floor(v / 2);
    if (b.dataset.bet === 'double') v *= 2;
    if (b.dataset.bet === 'max') v = bal;
    input.value = Math.max(10, Math.min(v, Math.max(10, bal), 10_000_000));
  }));
  return () => Math.floor(Number(input.value));
}

/* ---------- luck meter ---------- */
export function luckMeter() {
  const me = state.me;
  if (!me) return '';
  const max = state.catalog?.economy.pityMax ?? 7;
  const pct = me.boosted ? 100 : Math.min(100, (me.lossStreak / max) * 100);
  return `<div class="luck ${me.boosted ? 'boosted' : ''}">
    <div class="luck-head"><span>${icon('sparkle', 16)} Luck Meter</span><b>${me.boosted ? '+25% WIN CHANCE' : `Loss streak ${me.lossStreak}`}</b></div>
    <div class="luck-track"><div class="luck-fill" style="width:${pct}%"></div></div>
    <p class="luck-note">${me.boosted ? 'Boost active until your next win.' : 'Lose 4–7 in a row and your win chance rises by 25%.'}</p>
  </div>`;
}

export { compact };
