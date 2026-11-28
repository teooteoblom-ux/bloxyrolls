import { api, state, esc, fmt, compact, dateStr, speciesName } from '../core.js';
import { icon, petSVG, gemIcon } from '../art.js';
import { avatar, button, modal, toast, petCard, rarityChip } from '../ui.js';
import { loginGate } from './shared.js';

export default async function profile(view, [name]) {
  if (!name) {
    if (!state.me) return loginGate(view, 'Profile', 'Log in to see your profile.');
    location.replace('#/profile/' + encodeURIComponent(state.me.username));
    return;
  }
  view.innerHTML = `<div class="container page"><div class="skeleton sk-banner"></div><div class="stat-grid">${'<div class="skeleton sk-stat"></div>'.repeat(6)}</div></div>`;
  let p;
  try { ({ profile: p } = await api('/profile/' + encodeURIComponent(name))); } catch (e) {
    view.innerHTML = `<div class="container page"><div class="empty-state card">${icon('user', 34)}<h2>Player not found</h2><p class="muted">${esc(e.message)}</p><a class="btn btn-primary" href="#/leaderboard"><span>Browse the leaderboard</span></a></div></div>`;
    return;
  }
  const own = state.me && state.me.username.toLowerCase() === p.username.toLowerCase();
  const C = state.catalog;
  const badge = p.cosmetics.badge && C.achievements.find((a) => a.id === p.cosmetics.badge);
  const xpPct = Math.min(100, ((p.xp - p.xpFloor) / (p.xpNext - p.xpFloor)) * 100);
  const winRate = p.gamesPlayed ? Math.round((p.wins / p.gamesPlayed) * 100) : 0;

  view.innerHTML = `<div class="container page">
    <section class="profile-hero banner-${esc(p.cosmetics.banner)}">
      <div class="banner-art" aria-hidden="true"></div>
      <div class="profile-id">
        <div class="profile-avatar">${avatar(p.cosmetics, 112)}<span class="lvl-badge">${p.level}</span></div>
        <div class="profile-text">
          <div class="profile-name"><h1>${esc(p.username)}</h1>
            ${badge ? `<span class="badge-pill" title="${esc(badge.desc)}">${icon(badge.icon, 14)} ${esc(badge.name)}</span>` : ''}
            ${p.isBot ? '<span class="tag-demo">DEMO</span>' : ''}</div>
          ${p.cosmetics.bio ? `<p class="bio">${esc(p.cosmetics.bio)}</p>` : ''}
          <p class="muted joined">Joined ${dateStr(p.createdAt)}${p.cosmetics.aura ? ` · ${esc(C.auras[p.cosmetics.aura].name)} aura` : ''}</p>
          <div class="xp"><div class="xp-top"><span>Level ${p.level}</span><span class="muted">${fmt(p.xp - p.xpFloor)} / ${fmt(p.xpNext - p.xpFloor)} XP</span></div>
            <div class="progress"><div class="progress-fill" style="width:0%" data-w="${xpPct}"></div></div></div>
        </div>
        ${own ? button('Customize', { variant: 'secondary', icon: 'edit', attrs: 'id="customize"', cls: 'profile-edit' }) : ''}
      </div>
    </section>

    <div class="stat-grid">
      ${[['gem', 'Gems earned', `${gemIcon(18)} ${compact(p.gemsEarned)}`], ['games', 'Games played', fmt(p.gamesPlayed)],
    ['trophy', 'Win rate', winRate + '%'], ['sparkle', 'Biggest win', `${gemIcon(18)} ${compact(p.biggestWin)}`],
    ['paw', 'Pets collected', fmt(p.petCount)], ['crown', 'Best rarity', rarityChip(p.bestRarity)]]
    .map(([ic, l, v]) => `<div class="stat card"><span class="stat-ic">${icon(ic, 18)}</span><span class="muted">${l}</span><b>${v}</b></div>`).join('')}
    </div>

    <section class="section-tight">
      <div class="section-head"><div><h2>Pet showcase</h2></div>${own ? '<a class="link-arrow" href="#/inventory">Inventory ' + icon('play', 12) + '</a>' : ''}</div>
      ${p.showcase.length ? `<div class="pet-grid">${p.showcase.map((x) => petCard(x)).join('')}</div>` : `<div class="empty-state card"><p class="muted">No pets yet.</p></div>`}
    </section>

    <section class="section-tight">
      <div class="section-head"><div><h2>Achievements</h2><p class="muted">${p.achievements.length} of ${C.achievements.length} unlocked. Each one unlocks a profile badge.</p></div></div>
      <div class="ach-grid">${C.achievements.map((a) => {
    const got = p.achievements.includes(a.id);
    return `<div class="ach card ${got ? 'got' : 'locked'}"><span class="ach-ic">${icon(got ? a.icon : 'lock', 22)}</span><div><b>${esc(a.name)}</b><p class="muted">${esc(a.desc)}</p></div></div>`;
  }).join('')}</div>
    </section>
  </div>`;
  requestAnimationFrame(() => view.querySelectorAll('.progress-fill').forEach((f) => (f.style.width = f.dataset.w + '%')));
  view.querySelectorAll('.pet-card').forEach((c) => (c.tabIndex = -1));
  view.querySelector('#customize')?.addEventListener('click', () => openCustomize(() => profile(view, [state.me.username])));
}

async function openCustomize(onSaved) {
  const me = state.me;
  const C = state.catalog;
  const { pets } = await api('/inventory');
  const owned = [...new Set(['nebula_cat', ...pets.map((p) => p.species)])];
  const draft = { ...me.cosmetics };
  const m = modal(`<h3 class="modal-title">Customize profile</h3>
    <div class="cz">
      <div class="cz-preview" id="czPreview"></div>
      <div class="cz-fields">
        <div class="field"><span class="field-label">Banner</span><div class="cz-banners">${C.banners.map((b) => {
    const locked = me.level < b.minLevel;
    return `<button type="button" class="cz-banner banner-${b.id} ${locked ? 'locked' : ''}" data-banner="${b.id}" ${locked ? 'disabled' : ''} title="${locked ? `Unlocks at level ${b.minLevel}` : b.name}"><span>${locked ? icon('lock', 14) + ' Lv ' + b.minLevel : b.name}</span></button>`;
  }).join('')}</div></div>
        <div class="field"><span class="field-label">Avatar pet</span><div class="cz-pets">${owned.map((s) => `<button type="button" class="cz-pet" data-species="${s}" title="${esc(speciesName(s))}">${petSVG(s)}</button>`).join('')}</div></div>
        <div class="field"><span class="field-label">Avatar color</span><div class="cz-colors">${C.avatarColors.map((c) => `<button type="button" class="cz-color av-${c}" data-color="${c}" aria-label="${c}"></button>`).join('')}</div></div>
        <div class="field"><span class="field-label">Aura <span class="muted">(forge more in Upgrades)</span></span><div class="seg wrap">${C.auras.map((a) => `<button type="button" data-aura="${a.id}" ${a.id > me.upgrades.aura ? 'disabled' : ''}>${a.id > me.upgrades.aura ? icon('lock', 12) + ' ' : ''}${esc(a.name)}</button>`).join('')}</div></div>
        <div class="field"><span class="field-label">Badge <span class="muted">(earned from achievements)</span></span><div class="seg wrap"><button type="button" data-badge="">None</button>${C.achievements.filter((a) => me.achievements.includes(a.id)).map((a) => `<button type="button" data-badge="${a.id}">${icon(a.icon, 12)} ${esc(a.name)}</button>`).join('')}</div></div>
        <label class="field"><span class="field-label">Bio</span><input id="czBio" maxlength="120" value="${esc(draft.bio)}" placeholder="Say something about yourself"></label>
      </div>
    </div>
    <div class="modal-actions">${button('Cancel', { variant: 'secondary', attrs: 'data-cancel' })}${button('Save changes', { attrs: 'data-save' })}</div>`, { cls: 'modal-lg' });
  const el = m.el;
  function sync() {
    el.querySelector('#czPreview').innerHTML = `<div class="cz-card banner-${draft.banner}"><div class="banner-art"></div>${avatar(draft, 84)}<b>${esc(me.username)}</b><span class="muted">Level ${me.level}</span></div>`;
    el.querySelectorAll('[data-banner]').forEach((b) => b.classList.toggle('active', b.dataset.banner === draft.banner));
    el.querySelectorAll('[data-species]').forEach((b) => b.classList.toggle('active', b.dataset.species === draft.avatarSpecies));
    el.querySelectorAll('[data-color]').forEach((b) => b.classList.toggle('active', b.dataset.color === draft.avatarColor));
    el.querySelectorAll('[data-aura]').forEach((b) => b.classList.toggle('active', Number(b.dataset.aura) === draft.aura));
    el.querySelectorAll('[data-badge]').forEach((b) => b.classList.toggle('active', (b.dataset.badge || null) === (draft.badge || null)));
  }
  el.querySelectorAll('[data-banner]').forEach((b) => b.onclick = () => { draft.banner = b.dataset.banner; sync(); });
  el.querySelectorAll('[data-species]').forEach((b) => b.onclick = () => { draft.avatarSpecies = b.dataset.species; sync(); });
  el.querySelectorAll('[data-color]').forEach((b) => b.onclick = () => { draft.avatarColor = b.dataset.color; sync(); });
  el.querySelectorAll('[data-aura]').forEach((b) => b.onclick = () => { draft.aura = Number(b.dataset.aura); sync(); });
  el.querySelectorAll('[data-badge]').forEach((b) => b.onclick = () => { draft.badge = b.dataset.badge || null; sync(); });
  el.querySelector('[data-cancel]').onclick = () => m.close();
  el.querySelector('[data-save]').onclick = async () => {
    try {
      await api('/profile', { banner: draft.banner, badge: draft.badge, aura: draft.aura, avatarSpecies: draft.avatarSpecies,
        avatarColor: draft.avatarColor, bio: el.querySelector('#czBio').value });
      toast('Profile updated.', 'success');
      m.close(); onSaved();
    } catch (e) { toast(e.message, 'error'); }
  };
  sync();
}
