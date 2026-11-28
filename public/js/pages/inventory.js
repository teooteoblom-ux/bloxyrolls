import { api, state, subscribe, fmt, esc, speciesName, rarityName, dateStr } from '../core.js';
import { icon, petSVG, gemIcon } from '../art.js';
import { button, toast, confirmDialog, gems, petCard, skeletonCards, modal, rarityChip, countTo } from '../ui.js';
import { loginGate } from './shared.js';

const SORTS = [
  ['value-desc', 'High → Low', (a, b) => b.value - a.value],
  ['value-asc', 'Low → High', (a, b) => a.value - b.value],
  ['rarity', 'Rarity', (a, b) => b.rarity - a.rarity || b.value - a.value],
  ['new', 'Newest', (a, b) => b.id - a.id],
  ['name', 'A → Z', (a, b) => speciesName(a.species).localeCompare(speciesName(b.species))],
];
const RARITY_FILTERS = [[0, 'All'], [1, 'Huge'], [2, 'Titanic'], [3, 'Gargantuan']];

/**
 * The inventory panel. Used both as the Inventory page and inside the Wallet modal.
 * Click pets to select them; the footer sells the selection for virtual gems.
 */
export function inventoryPanel(root, { onClose } = {}) {
  let pets = [], capacity = 0, rarity = 0, sortIdx = 0, q = '';
  const selected = new Set();

  root.innerHTML = `<div class="inv-panel">
    <div class="inv-top">
      <span class="inv-brand">${gemIcon(18)}<b>Pets</b></span>
      <label class="inv-search">${icon('search', 16)}<input id="invQ" type="search" placeholder="Search for a pet…" aria-label="Search pets" autocomplete="off"></label>
      <button class="inv-tool" id="invSort" title="Change sort order">${icon('sort', 15)}<span></span></button>
      <button class="inv-tool" id="invRarity" title="Filter by rarity"><span></span></button>
      ${onClose ? `<button class="inv-tool inv-x" id="invClose" aria-label="Close">${icon('close', 18)}</button>` : ''}
    </div>
    <div class="inv-box">
      <div class="inv-stats-bar">
        <div class="inv-stat"><span>Selected value</span><b>${gemIcon(15)}<em id="invSelVal">0</em></b></div>
        <div class="inv-stat"><span>Items</span><b><em id="invCount">0</em><i>/<em id="invCap">–</em></i></b></div>
        <a class="btn btn-primary btn-sm inv-hatch" href="#/games/hatch">${icon('egg', 16)}<span>Hatch</span></a>
        <div class="inv-stat inv-stat-right"><span>Gems available</span><b>${gemIcon(15)}<em id="invGems">${fmt(state.me?.gems ?? 0)}</em></b></div>
      </div>
      <div class="inv-grid" id="invGrid">${skeletonCards(10, 'sk-pet')}</div>
      <div class="inv-foot">
        <span class="inv-hint" id="invHint">Click pets to select them.</span>
        ${button('Select All', { variant: 'secondary', attrs: 'id="invAll"' })}
        ${button('Sell', { variant: 'gold', icon: 'sell', attrs: 'id="invSell" disabled' })}
      </div>
    </div>
  </div>`;
  const $ = (s) => root.querySelector(s);

  const visible = () => pets
    .filter((p) => (!rarity || p.rarity === rarity) && (!q || speciesName(p.species).toLowerCase().includes(q)))
    .sort(SORTS[sortIdx][2]);

  function renderTools() {
    $('#invSort span').textContent = SORTS[sortIdx][1];
    $('#invRarity span').textContent = RARITY_FILTERS[rarity][1];
    $('#invRarity').classList.toggle('on', rarity > 0);
  }

  function renderFooter() {
    const val = pets.filter((p) => selected.has(p.id)).reduce((a, p) => a + p.value, 0);
    countTo($('#invSelVal'), val, { duration: 300 });
    $('#invSell').disabled = !selected.size;
    $('#invSell span').textContent = selected.size ? `Sell ${selected.size}` : 'Sell';
    const list = visible();
    const allOn = list.length && list.every((p) => selected.has(p.id));
    $('#invAll span').textContent = allOn ? 'Deselect All' : 'Select All';
    $('#invAll').disabled = !list.length;
    $('#invHint').textContent = selected.size ? `${selected.size} selected` : 'Click pets to select them.';
  }

  function render() {
    $('#invCount').textContent = pets.length;
    $('#invCap').textContent = capacity;
    $('#invCount').parentElement.classList.toggle('full', pets.length >= capacity);
    const list = visible();
    const grid = $('#invGrid');
    if (!list.length) {
      grid.innerHTML = `<div class="inv-empty">${icon('box', 34)}
        <p>${pets.length ? 'No pets match your search.' : 'No pets yet.'}</p>
        ${pets.length ? '' : '<a class="btn btn-secondary" href="#/games/hatch"><span>Hatch your first pets</span></a>'}</div>`;
    } else {
      grid.innerHTML = list.map((p) => `<div class="inv-cell">
        ${petCard(p, { selectable: true, selected: selected.has(p.id) })}
        <button class="pet-info" data-info="${p.id}" aria-label="Pet details">${icon('info', 14)}</button>
      </div>`).join('');
      grid.querySelectorAll('[data-pet]').forEach((c) => c.onclick = () => {
        const id = Number(c.dataset.pet);
        selected.has(id) ? selected.delete(id) : selected.add(id);
        c.classList.toggle('selected', selected.has(id));
        renderFooter();
      });
      grid.querySelectorAll('[data-info]').forEach((b) => b.onclick = () => openPet(pets.find((p) => p.id === Number(b.dataset.info))));
    }
    renderFooter();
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
    if (!ok) return;
    try {
      const r = await api('/inventory/sell', { ids });
      pets = pets.filter((p) => !ids.includes(p.id));
      ids.forEach((id) => selected.delete(id));
      toast(`Sold for ${fmt(r.total)} gems.`, 'gold');
      render();
    } catch (e) { toast(e.message, 'error'); }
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

  $('#invQ').oninput = (e) => { q = e.target.value.trim().toLowerCase(); render(); };
  $('#invSort').onclick = () => { sortIdx = (sortIdx + 1) % SORTS.length; renderTools(); render(); };
  $('#invRarity').onclick = () => { rarity = (rarity + 1) % RARITY_FILTERS.length; renderTools(); render(); };
  $('#invAll').onclick = () => {
    const list = visible();
    const allOn = list.every((p) => selected.has(p.id));
    list.forEach((p) => (allOn ? selected.delete(p.id) : selected.add(p.id)));
    render();
  };
  $('#invSell').onclick = () => selected.size && sell([...selected]);
  $('#invClose')?.addEventListener('click', onClose);
  root.querySelector('.inv-hatch').addEventListener('click', () => onClose?.());
  root.querySelectorAll('.inv-empty a').forEach((a) => a.addEventListener('click', () => onClose?.()));

  const unsub = subscribe((me) => { if (me) countTo($('#invGems'), me.gems); });
  renderTools();

  (async () => {
    try {
      const r = await api('/inventory');
      pets = r.pets; capacity = r.capacity;
      render();
    } catch (e) { $('#invGrid').innerHTML = `<div class="inv-empty"><p>${esc(e.message)}</p></div>`; }
  })();
  return unsub;
}

/** Inventory as a modal (opened from the Wallet button). */
export function openInventoryModal() {
  let unsub;
  const m = modal('<div class="inv-modal-body"></div>', { cls: 'modal-inv', onClose: () => unsub?.() });
  m.el.querySelector('.modal-x').remove();
  unsub = inventoryPanel(m.el.querySelector('.inv-modal-body'), { onClose: () => m.close() });
}

export default async function inventory(view) {
  if (!state.me) return loginGate(view, 'Inventory', 'Log in to see the pets you’ve collected.');
  view.innerHTML = `<div class="container page">
    <div class="page-head"><span class="kicker">Collection</span><h1>Inventory</h1><p class="muted">Every pet you’ve hatched. Select pets to sell them for gems.</p></div>
    <div id="invRoot"></div>
  </div>`;
  return inventoryPanel(view.querySelector('#invRoot'));
}
