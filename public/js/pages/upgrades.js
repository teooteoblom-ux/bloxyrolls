import { api, state, subscribe, fmt } from '../core.js';
import { icon, gemIcon } from '../art.js';
import { button, toast, confirmDialog, gems } from '../ui.js';
import { loginGate } from './shared.js';

export default async function upgrades(view) {
  if (!state.me) return loginGate(view, 'Upgrades', 'Log in to spend your gems on upgrades and cosmetics.');
  const list = state.catalog.upgrades;

  function card(u) {
    const lvl = state.me.upgrades[u.key];
    const maxed = lvl >= u.max;
    const cost = maxed ? 0 : u.costs[lvl];
    const afford = state.me.gems >= cost;
    return `<article class="up-card card ${maxed ? 'maxed' : ''}" data-key="${u.key}">
      <div class="up-top">
        <div class="up-icon">${icon(u.icon, 28)}</div>
        <div class="up-title"><h3>${u.name}</h3><span class="up-lvl">Level <b>${lvl}</b> / ${u.max}</span></div>
      </div>
      <p class="up-desc">${u.desc}</p>
      <div class="up-bar">${Array.from({ length: u.max }, (_, i) => `<span class="${i < lvl ? 'on' : ''}"></span>`).join('')}</div>
      <div class="up-effect">
        <div><span class="muted">Now</span><b>${u.effects[lvl]}</b></div>
        ${maxed ? '' : `${icon('play', 12)}<div><span class="muted">Next</span><b class="txt-accent">${u.effects[lvl + 1]}</b></div>`}
      </div>
      ${maxed
    ? `<div class="up-max">${icon('check', 16)} Fully upgraded</div>`
    : button(`<span class="up-cost">${gemIcon(16)} ${fmt(cost)}</span>`, { cls: 'w-full', variant: afford ? 'primary' : 'secondary', attrs: `data-buy="${u.key}" ${afford ? '' : 'aria-disabled="true"'}` })}
    </article>`;
  }

  function render() {
    const total = Object.values(state.me.upgrades).reduce((a, b) => a + b, 0);
    const maxTotal = list.reduce((a, u) => a + u.max, 0);
    view.innerHTML = `<div class="container page">
      <div class="page-head row">
        <div><span class="kicker">Progression</span><h1>Upgrades</h1><p class="muted">Spend gems to power up your account. Every upgrade is permanent.</p></div>
        <div class="up-summary card"><span class="muted">Total progress</span><b>${total} / ${maxTotal}</b>
          <div class="progress"><div class="progress-fill" style="width:0%" data-w="${(total / maxTotal) * 100}"></div></div></div>
      </div>
      <div class="up-grid">${list.map(card).join('')}</div>
    </div>`;
    requestAnimationFrame(() => view.querySelectorAll('.progress-fill').forEach((f) => (f.style.width = f.dataset.w + '%')));
    view.querySelectorAll('[data-buy]').forEach((b) => (b.onclick = () => buy(b.dataset.buy)));
  }

  async function buy(key) {
    const u = list.find((x) => x.key === key);
    const lvl = state.me.upgrades[key];
    const cost = u.costs[lvl];
    if (state.me.gems < cost) return toast(`You need ${fmt(cost - state.me.gems)} more gems for this upgrade.`, 'error');
    const ok = await confirmDialog({
      title: `Upgrade ${u.name}?`,
      body: `<div class="confirm-up"><div class="up-icon">${icon(u.icon, 26)}</div>
        <div><p>Level ${lvl} → <b>${lvl + 1}</b></p><p class="muted">${u.effects[lvl]} → <b class="txt-accent">${u.effects[lvl + 1]}</b></p></div></div>
        <div class="confirm-cost"><span>Cost</span>${gems(cost)}</div>
        <div class="confirm-cost"><span>Balance after</span>${gems(state.me.gems - cost)}</div>`,
      confirmLabel: 'Upgrade',
    });
    if (!ok) return;
    try {
      await api('/upgrades/' + key, { expectedCost: cost });
      render();
      const c = view.querySelector(`[data-key="${key}"]`);
      c.classList.add('just-upgraded');
      const seg = c.querySelectorAll('.up-bar span.on');
      seg[seg.length - 1]?.classList.add('pop');
      toast(`${u.name} upgraded to level ${lvl + 1}!`, 'success');
    } catch (e) { toast(e.message, 'error'); }
  }

  render();
  return subscribe((me, prev) => { if (me && prev && me.gems !== prev.gems) {
    view.querySelectorAll('[data-buy]').forEach((b) => {
      const u = list.find((x) => x.key === b.dataset.buy);
      const afford = me.gems >= u.costs[me.upgrades[u.key]];
      b.classList.toggle('btn-primary', afford); b.classList.toggle('btn-secondary', !afford);
    });
  } });
}
