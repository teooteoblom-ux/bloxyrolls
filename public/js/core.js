/* =========================================================
   Core: API client, shared state, formatting, settings.
   ========================================================= */

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export async function api(path, body) {
  const opts = body === undefined
    ? { credentials: 'same-origin' }
    : { method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-BloxyRolls': '1' }, body: JSON.stringify(body) };
  let res;
  try { res = await fetch('/api' + path, opts); } catch { throw new ApiError(0, 'Connection problem. Check your internet and try again.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error || 'Something went wrong.');
  if (data.me !== undefined) setMe(data.me);
  return data;
}

/* ---------- state ---------- */
export const state = { me: null, catalog: null };
const subs = new Set();
export function subscribe(fn) { subs.add(fn); return () => subs.delete(fn); }
export function setMe(me) {
  const prev = state.me;
  state.me = me;
  subs.forEach((fn) => fn(me, prev));
}

/* ---------- formatting ---------- */
export const fmt = (n) => Math.round(n).toLocaleString('en-US');
export function compact(n) {
  if (n >= 1e9) return (n / 1e9).toFixed(n >= 1e10 ? 0 : 1) + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M';
  if (n >= 1e4) return (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + 'K';
  return fmt(n);
}
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const rarityKey = (r) => ['none', 'huge', 'titanic', 'gargantuan'][r] || 'none';
export const rarityName = (r) => ['—', 'Huge', 'Titanic', 'Gargantuan'][r] || '—';
export const speciesName = (id) => state.catalog?.species[id]?.name || id;
export const dateStr = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- settings (per-browser preferences only) ---------- */
const SETTINGS_KEY = 'bloxyrolls_settings';
export const settings = (() => {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; } catch {}
  const sysReduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return { reduceMotion: s.reduceMotion ?? !!sysReduce, particles: s.particles ?? true };
})();
export function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch {}
  document.documentElement.classList.toggle('reduce-motion', settings.reduceMotion);
  window.dispatchEvent(new Event('br-settings'));
}
export const motionScale = () => (settings.reduceMotion ? 0.15 : 1);
