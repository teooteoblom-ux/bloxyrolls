import { api, state, fmt, esc, speciesName, rarityName, dateStr } from '../core.js';
import { icon, petSVG } from '../art.js';
import { button, toast, confirmDialog, gems, petCard, skeletonCards, modal, rarityChip, countTo } from '../ui.js';
import { loginGate } from './shared.js';

export default async function inventory(view) {
  if (!state.me) return loginGate(view, 'Inventory', 'Log in to see the pets you’ve collected.');
  view.innerHTML = `<div class="container page">
    <div class="page-head row">
      <div><span class="kicker">Collection</span><h1>Inventory</h1><p class="muted">Every pet you’ve hatched. Click a pet for details.</p></div>
      <div class="inv-stats">
        <div class="card stat-mini"><span class="muted">Pets</span><b id="invCount">–</b><div class="progress"><div class="progress-fill" id="capFill"></div></div></div>
        <div class="card stat-mini"><span class="muted">Collection value</span><b>${gems(0, { cls: 'invValue' })}</b></div>
      </div>
    </div>
    <div class="toolbar card">
      <div class="seg" id="fRarity">
        <button data-r="0" class="active">All</button><button data-r="1">Huge</button><button data-r="2">Titanic</button><button data-r="3">Gargantuan</button>
      </div>
      <input class="search" id="fSearch" type="search" placeholder="Search pets…" aria-label="Search pets">
      <select id="fSort" aria-label="Sort pets">
        <option value="value">Highest value</option><option value="rarity">Rarity</option>
        <option value="level">Level</option><option value="new">Newest</option><option value="name">Name</option>
      </select>
      ${button('Select', { variant: 'secondary', size: 'sm', icon: 'sell', attrs: 'id="selMode"' })}
    </div>
    <div class="sell-bar" id="sellBar"><span id="sellInfo"></span><div>${button('Cancel', { variant: 'ghost', size: 'sm', attrs: 'id="selCancel"' })}${button('Sell selected', { variant: 'gold', size: 'sm', attrs: 'id="selSell"' })}</div></div>
    <div class="pet-grid" id="grid">${skeletonCards(12, 'sk-pet')}</div>
  </div>`;

  let pets = [], capacity = 0, rarity = 0, sort = 'value', q = '', selecting = false;
  const selected = new Set();

  async function load() {
    const r = await api('/inventory');
    pets = r.pets; capacity = r.capacity;
    render();
  }

  function render() {
    view.querySelector('#invCount').textContent = `${pets.length} / ${capacity}`;
    view.querySelector('#capFill').style.width = Math.min(100, (pets.length / capacity) * 100) + '%';
    countTo(view.querySelector('.invValue .gems-n'), pets.reduce((a, p) => a + p.value, 0));
    let list = pets.filter((p) => (!rarity || p.rarity === rarity) && (!q || speciesName(p.species).toLowerCase().includes(q)));
    const by = {
      value: (a, b) => b.value - a.value, rarity: (a, b) => b.rarity - a.rarity || b.value - a.value,
      level: (a, b) => b.level - a.level || b.value - a.value, new: (a, b) => b.id - a.id,
      name: (a, b) => speciesName(a.species).localeCompare(speciesName(b.species)),
    }[sort];
    list = list.sort(by);
    const grid = view.querySelector('#grid');
    grid.innerHTML = list.length
      ? list.map((p) => petCard(p, { selectable: selecting, selected: selected.has(p.id) })).join('')
      : `<div class="empty-state">${icon('egg', 34)}<h3>${pets.length ? 'No pets match these filters' : 'No pets yet'}</h3>
          <p class="muted">${pets.length ? 'Try another rarity or search.' : 'Hatch eggs in Pet Collection to start your collection.'}</p>
          ${pets.length ? '' : '<a class="btn btn-primary" href="#/games/hatch"><span>Hatch an egg</span></a>'}</div>`;
    grid.classList.toggle('selecting', selecting);
    grid.querySelectorAll('[data-pet]').forEach((c) => c.onclick = () => {
      const id = Number(c.dataset.pet);
      if (selecting) {
        selected.has(id) ? selected.delete(id) : selected.add(id);
        c.classList.toggle('selected');
        updateSellBar();
      } else openPet(pets.find((p) => p.id === id));
    });
    updateSellBar();
  }

  function updateSellBar() {
    const bar = view.querySelector('#sellBar');
    bar.classList.toggle('show', selecting);
    const total = pets.filter((p) => selected.has(p.id)).reduce((a, p) => a + p.value, 0);
    view.querySelector('#sellInfo').innerHTML = `${selected.size} selected · ${gems(total)}`;
    view.querySelector('#selSell').disabled = !selected.size;
  }

  async function sell(ids) {
    const list = pets.filter((p) => ids.includes(p.id));
    const total = list.reduce((a, p) => a + p.value, 0);
    const rare = list.filter((p) => p.rarity >= 2).length;
    const ok = await confirmDialog({
      title: `Sell ${list.length} pet${list.length > 1 ? 's' : ''}?`,
      body: `<p>${list.length === 1 ? `${esc(speciesName(list[0].species))} (${rarityName(list[0].rarity)}, Lv ${list[0].level})` : `${list.length} pets`} will be removed from your inventory for good.</p>
        ${rare ? `<p class="warn">${icon('sparkle', 16)} This includes ${rare} Titanic or Gargantuan pet${rare > 1 ? 's' : ''}.</p>` : ''}
        <div class="confirm-cost"><span>You receive</span>${gems(total)}</div>`,
      confirmLabel: 'Sell', variant: 'gold',
    });
    if (!ok) return false;
    try {
      const r = await api('/inventory/sell', { ids });
      pets = pets.filter((p) => !ids.includes(p.id));
      ids.forEach((id) => selected.delete(id));
      toast(`Sold for ${fmt(r.total)} gems.`, 'gold');
      render();
      return true;
    } catch (e) { toast(e.message, 'error'); return false; }
  }

  function openPet(p) {
    const isAvatar = state.me.cosmetics.avatarSpecies === p.species;
    const m = modal(`<div class="pet-detail pr-${['', 'huge', 'titanic', 'gargantuan'][p.rarity]}">
      <div class="pet-detail-art"><span class="pet-glow"></span>${petSVG(p.species, { rarity: p.rarity })}</div>
      <div class="pet-detail-info">
        ${rarityChip(p.rarity)}
        <h3 class="modal-title">${esc(speciesName(p.species))}</h3>
        <dl class="kv">
          <div><dt>Level</dt><dd>${p.level}</dd></div>
          <div><dt>Value</dt><dd>${gems(p.value)}</dd></div>
          <div><dt>Hatched</dt><dd>${dateStr(p.created_at)}</dd></div>
          <div><dt>Egg</dt><dd>${esc(state.catalog.eggs.find((e) => e.id === state.catalog.species[p.species].egg)?.name || '')}</dd></div>
        </dl>
        <div class="modal-actions">
          ${button(isAvatar ? 'Current avatar' : 'Set as avatar', { variant: 'secondary', icon: 'user', attrs: `data-avatar ${isAvatar ? 'disabled' : ''}` })}
          ${button('Sell', { variant: 'gold', icon: 'sell', attrs: 'data-sell' })}
        </div>
      </div></div>`, { cls: 'modal-pet' });
    m.el.querySelector('[data-avatar]').onclick = async () => {
      try { await api('/profile', { avatarSpecies: p.species }); toast('Avatar updated.', 'success'); m.close(); } catch (e) { toast(e.message, 'error'); }
    };
    m.el.querySelector('[data-sell]').onclick = async () => { m.close(); await sell([p.id]); };
  }

  view.querySelectorAll('#fRarity button').forEach((b) => b.onclick = () => {
    view.querySelectorAll('#fRarity button').forEach((x) => x.classList.toggle('active', x === b));
    rarity = Number(b.dataset.r); render();
  });
  view.querySelector('#fSearch').oninput = (e) => { q = e.target.value.trim().toLowerCase(); render(); };
  view.querySelector('#fSort').onchange = (e) => { sort = e.target.value; render(); };
  view.querySelector('#selMode').onclick = () => { selecting = !selecting; selected.clear(); render(); };
  view.querySelector('#selCancel').onclick = () => { selecting = false; selected.clear(); render(); };
  view.querySelector('#selSell').onclick = async () => { if (await sell([...selected])) { selecting = false; render(); } };

  try { await load(); } catch (e) { view.querySelector('#grid').innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
}
