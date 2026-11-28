import { api, esc, fmt, compact, state } from '../core.js';
import { icon, gemIcon } from '../art.js';
import { avatar, rarityChip, skeletonRows } from '../ui.js';

export default async function leaderboard(view) {
  let by = 'earned';
  view.innerHTML = `<div class="container page">
    <div class="page-head row">
      <div><span class="kicker">Community</span><h1>Leaderboard</h1><p class="muted">The top 50 BloxyRolls players.</p></div>
      <div class="seg" id="lbBy"><button data-by="earned" class="active">Gems earned</button><button data-by="games">Games played</button></div>
    </div>
    <div id="lb"><div class="podium">${'<div class="skeleton sk-podium"></div>'.repeat(3)}</div><div class="card lb-table">${skeletonRows(8)}</div></div>
  </div>`;

  const name = (p) => `<a href="#/profile/${encodeURIComponent(p.username)}" class="lb-name">${esc(p.username)}${p.isBot ? '<span class="tag-demo">DEMO</span>' : ''}${state.me?.username === p.username ? '<span class="tag-you">YOU</span>' : ''}</a>`;

  async function load() {
    const { players } = await api('/leaderboard?by=' + by);
    const top = players.slice(0, 3);
    const order = [top[1], top[0], top[2]].filter(Boolean);
    const medal = ['gold', 'silver', 'bronze'];
    view.querySelector('#lb').innerHTML = `
      <div class="podium">${order.map((p) => `<a class="pod pod-${medal[p.rank - 1]}" href="#/profile/${encodeURIComponent(p.username)}">
        <span class="pod-rank">${p.rank}</span>
        ${p.rank === 1 ? `<span class="pod-crown">${icon('crown', 26)}</span>` : ''}
        ${avatar(p.cosmetics, p.rank === 1 ? 84 : 68)}
        <b class="pod-name">${esc(p.username)}${p.isBot ? '<span class="tag-demo">DEMO</span>' : ''}</b>
        <span class="pod-val">${by === 'games' ? `${fmt(p.gamesPlayed)} games` : `${gemIcon(16)} ${compact(p.gemsEarned)}`}</span>
        <span class="pod-meta">Lv ${p.level} · ${rarityChip(p.bestRarity)}</span>
      </a>`).join('')}</div>
      <div class="card lb-table" role="table">
        <div class="lb-row lb-headrow" role="row"><span>#</span><span>Player</span><span>Gems earned</span><span>Games</span><span>Best pet</span></div>
        ${players.slice(3).map((p) => `<div class="lb-row ${state.me?.username === p.username ? 'me' : ''}" role="row">
          <span class="lb-rank">${p.rank}</span>
          <span class="lb-player">${avatar(p.cosmetics, 34)}${name(p)}<span class="lb-lvl">Lv ${p.level}</span></span>
          <span class="lb-gems">${gemIcon(14)} ${fmt(p.gemsEarned)}</span>
          <span>${fmt(p.gamesPlayed)}</span>
          <span>${rarityChip(p.bestRarity)}</span>
        </div>`).join('') || '<p class="muted pad">Only the podium so far!</p>'}
      </div>`;
  }
  view.querySelectorAll('#lbBy button').forEach((b) => b.onclick = () => {
    view.querySelectorAll('#lbBy button').forEach((x) => x.classList.toggle('active', x === b));
    by = b.dataset.by; load();
  });
  try { await load(); } catch (e) { view.querySelector('#lb').innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
}
