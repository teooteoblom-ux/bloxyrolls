import { api, state, subscribe, setMe, fmt, esc, sleep, settings, speciesName, rarityKey, rarityName } from '../core.js';
import { icon, gemIcon, petSVG } from '../art.js';
import { button, toast, betControl, wireBet, luckMeter, gems, modal, petCard, rarityChip, confirmDialog } from '../ui.js';
import { GAMES, gameCard } from './home.js';

const ms = (t) => (settings.reduceMotion ? Math.min(t, 250) : t);
const boosted = () => !!state.me?.boosted;
const withBoost = (p) => (boosted() ? Math.min(p * 1.25, 0.97) : p);

/* ---------- shared helpers ---------- */
async function post(path, body) {
  const res = await fetch('/api' + path, {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-BloxyRolls': '1' }, body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}

/** One-shot rounds: show the stake leaving now, land the real balance after the reveal. */
async function playRound(game, params, cost) {
  if (!state.me) { window.dispatchEvent(new CustomEvent('br-auth', { detail: 'login' })); return null; }
  if (cost > state.me.gems) { toast('Not enough gems. Open your wallet to claim free gems.', 'error'); return null; }
  try {
    const data = await post('/games/' + game, params);
    if (cost) setMe({ ...state.me, gems: state.me.gems - cost });
    return { result: data.result, finish: () => setMe(data.me) };
  } catch (e) { toast(e.message, 'error'); return null; }
}

/** Multi-step rounds (Mines, Blackjack): balance updates straight away. */
async function step(game, params) {
  if (!state.me) { window.dispatchEvent(new CustomEvent('br-auth', { detail: 'login' })); return null; }
  try { const data = await post('/games/' + game, params); setMe(data.me); return data.result; } catch (e) { toast(e.message, 'error'); return null; }
}

function shell(g, controls, stage, { back = '#/games', backLabel = 'All games', luck = true } = {}) {
  return `<div class="container page">
    <a class="back-link" href="${back}">${icon('play', 12)} ${backLabel}</a>
    <div class="page-head"><h1>${g.name}</h1><p class="muted">${g.desc}</p></div>
    <div class="game-layout">
      <aside class="game-controls card">${controls}${luck ? `<div class="luck-slot">${luckMeter()}</div>` : ''}</aside>
      <section class="game-stage card">${stage}
        ${state.me ? '' : `<div class="gate"><div class="gate-box">${icon('lock', 28)}<h3>Log in to play</h3><p class="muted">Make a free account and get 5,000 gems to start.</p>
          <div class="gate-actions">${button('Log in', { variant: 'secondary', attrs: 'data-auth="login"' })}${button('Sign up free', { attrs: 'data-auth="register"' })}</div></div></div>`}
      </section>
    </div>
  </div>`;
}
function setResult(el, html, kind) { el.className = 'stage-result show ' + (kind || ''); el.innerHTML = html; }
function addHistory(el, html, cls, color) {
  const c = document.createElement('span');
  c.className = 'hist-chip ' + cls;
  c.innerHTML = html;
  if (color) c.style.setProperty('--c', color);
  el.prepend(c);
  while (el.children.length > 12) el.lastChild.remove();
}
function burst(el, color = '#FACC15') {
  if (settings.reduceMotion || !el) return;
  for (let i = 0; i < 24; i++) {
    const s = document.createElement('span');
    s.className = 'spark';
    const a = (i / 24) * Math.PI * 2, r = 120 + Math.random() * 80;
    s.style.background = color;
    el.appendChild(s);
    s.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
      { transform: `translate(calc(-50% + ${Math.cos(a) * r}px), calc(-50% + ${Math.sin(a) * r}px)) scale(.2)`, opacity: 0 }],
    { duration: 900 + Math.random() * 300, easing: 'cubic-bezier(.2,.8,.2,1)' }).finished.then(() => s.remove());
  }
}
const gain = (payout, bet) => `${payout - bet >= 0 ? '+' : '−'}${fmt(Math.abs(payout - bet))} ${gemIcon(16)}`;

/* =========================================================
   COLOR DICE
   ========================================================= */
const COLOR_HEX = { red: '#EF4444', orange: '#F97316', yellow: '#FACC15', green: '#10B981', blue: '#3B82F6', purple: '#8B5CF6' };
// face → rotation that brings it to the front
const FACE = { red: [0, 0], orange: [0, -90], yellow: [0, 180], green: [0, 90], blue: [-90, 0], purple: [90, 0] };

function dice(view) {
  const g = GAMES.find((x) => x.id === 'dice');
  const colors = state.catalog.diceColors;
  const picked = new Set(['red', 'blue']);
  view.innerHTML = shell(g, `
    ${betControl('dBet')}
    <div class="field"><span class="field-label">Pick 1–5 colors</span>
      <div class="swatches" id="swatches">${colors.map((c) => `<button type="button" class="swatch" data-c="${c}" style="--c:${COLOR_HEX[c]}" aria-pressed="false"><span>${c}</span></button>`).join('')}</div>
    </div>
    <div class="odds"><span>Win chance <b id="dChance"></b></span><span>Payout <b id="dMult"></b></span></div>
    ${button('Roll dice', { size: 'lg', cls: 'w-full', icon: 'play', attrs: 'id="dPlay"' })}`, `
    <div class="dice-stage">
      <div class="die-wrap"><div class="die" id="die">${colors.map((c) => `<div class="die-face f-${c}" style="--c:${COLOR_HEX[c]}"><i></i></div>`).join('')}</div></div>
      <div class="die-shadow"></div>
    </div>
    <div class="stage-result" id="dResult"></div>
    <div class="history" id="dHist"></div>`);
  const getBet = wireBet(view, 'dBet');
  const die = view.querySelector('#die');
  let rx = -20, ry = 30;
  die.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`;
  function sync() {
    view.querySelectorAll('.swatch').forEach((b) => { b.classList.toggle('on', picked.has(b.dataset.c)); b.setAttribute('aria-pressed', picked.has(b.dataset.c)); });
    const k = picked.size;
    view.querySelector('#dChance').textContent = k ? (withBoost(k / 6) * 100).toFixed(2) + '%' : '–';
    view.querySelector('#dMult').textContent = k ? (Math.floor((0.97 * 6 / k) * 100) / 100).toFixed(2) + '×' : '–';
    view.querySelector('#dPlay').disabled = !k;
  }
  view.querySelectorAll('.swatch').forEach((b) => b.onclick = () => {
    const c = b.dataset.c;
    if (picked.has(c)) picked.delete(c); else if (picked.size < 5) picked.add(c); else return toast('You can pick up to 5 colors.', 'error');
    sync();
  });
  sync();
  let busy = false;
  view.querySelector('#dPlay').onclick = async () => {
    if (busy || !picked.size) return;
    const bet = getBet();
    busy = true; view.querySelector('#dPlay').disabled = true;
    const round = await playRound('dice', { bet, colors: [...picked] }, bet);
    if (!round) { busy = false; sync(); return; }
    const { rolled, mult, win, payout } = round.result;
    const [fx, fy] = FACE[rolled];
    rx = Math.ceil(rx / 360) * 360 + 720 + fx;
    ry = Math.ceil(ry / 360) * 360 + 1080 + fy;
    die.style.transition = `transform ${ms(1500)}ms cubic-bezier(.15,.75,.2,1)`;
    die.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`;
    await sleep(ms(1550));
    round.finish();
    setResult(view.querySelector('#dResult'), win
      ? `${icon('check', 18)} Landed on <b style="color:${COLOR_HEX[rolled]}">${rolled}</b> · ${mult}× · <b>${gain(payout, bet)}</b>`
      : `Landed on <b style="color:${COLOR_HEX[rolled]}">${rolled}</b> · <b>${gain(0, bet)}</b>`, win ? 'win' : 'lose');
    addHistory(view.querySelector('#dHist'), '', `dot ${win ? 'good' : 'bad'}`, COLOR_HEX[rolled]);
    busy = false; sync();
  };
}

/* =========================================================
   COINFLIP
   ========================================================= */
function coinflip(view) {
  const g = GAMES.find((x) => x.id === 'coinflip');
  let side = 'heads';
  view.innerHTML = shell(g, `
    ${betControl('cBet')}
    <div class="field"><span class="field-label">Pick a side</span>
      <div class="side-pick">
        <button type="button" class="side-opt active" data-side="heads"><span class="mini-coin heads">H</span>Heads</button>
        <button type="button" class="side-opt" data-side="tails"><span class="mini-coin tails">T</span>Tails</button>
      </div>
    </div>
    <div class="odds"><span>Win chance <b id="cChance"></b></span><span>Payout <b>1.96×</b></span></div>
    ${button('Flip coin', { size: 'lg', cls: 'w-full', icon: 'play', attrs: 'id="cPlay"' })}`, `
    <div class="coin-stage">
      <div class="coin" id="coin"><div class="coin-face heads"><b>H</b></div><div class="coin-face tails"><b>T</b></div></div>
      <div class="die-shadow"></div>
    </div>
    <div class="stage-result" id="cResult"></div>
    <div class="history" id="cHist"></div>`);
  const getBet = wireBet(view, 'cBet');
  const sync = () => (view.querySelector('#cChance').textContent = (withBoost(0.5) * 100).toFixed(2) + '%');
  sync();
  view.querySelectorAll('.side-opt').forEach((b) => b.onclick = () => {
    side = b.dataset.side;
    view.querySelectorAll('.side-opt').forEach((x) => x.classList.toggle('active', x === b));
  });
  const coin = view.querySelector('#coin');
  let rot = 0, busy = false;
  view.querySelector('#cPlay').onclick = async () => {
    if (busy) return;
    const bet = getBet();
    busy = true; view.querySelector('#cPlay').disabled = true;
    const round = await playRound('coinflip', { bet, side }, bet);
    if (!round) { busy = false; view.querySelector('#cPlay').disabled = false; return; }
    const { landed, win, payout } = round.result;
    const target = landed === 'tails' ? 180 : 0;
    rot += 1800 + ((target - (rot % 360)) + 360) % 360;
    coin.classList.add('flipping');
    coin.style.transition = `transform ${ms(1600)}ms cubic-bezier(.2,.7,.2,1)`;
    coin.style.transform = `rotateY(${rot}deg)`;
    await sleep(ms(1650));
    coin.classList.remove('flipping');
    round.finish();
    setResult(view.querySelector('#cResult'), `${win ? icon('check', 18) : ''} ${landed === 'heads' ? 'Heads' : 'Tails'} · <b>${win ? gain(payout, bet) : gain(0, bet)}</b>`, win ? 'win' : 'lose');
    addHistory(view.querySelector('#cHist'), landed === 'heads' ? 'H' : 'T', win ? 'good' : 'bad');
    busy = false; view.querySelector('#cPlay').disabled = false; sync();
  };
}

/* =========================================================
   UPGRADER
   ========================================================= */
function upgrader(view) {
  const g = GAMES.find((x) => x.id === 'upgrader');
  const C = state.catalog;
  const R = C.rules;
  let mine = [], target = null, busy = false;
  const chosen = new Set();
  const allTargets = Object.values(C.species).flatMap((s) => C.rarities.map((r) => ({
    species: s.id, rarity: r.id, value: Math.round(s.base * r.mult),
  }))).sort((a, b) => a.value - b.value);

  view.innerHTML = `<div class="container page">
    <a class="back-link" href="#/games">${icon('play', 12)} All games</a>
    <div class="page-head"><h1>${g.name}</h1><p class="muted">${g.desc}</p></div>
    <section class="up-arena card">
      <div class="up-side" id="upStake"></div>
      <div class="up-gauge-wrap">
        <svg viewBox="0 0 200 200" class="up-gauge" aria-hidden="true">
          <defs><linearGradient id="upg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#A78BFA"/><stop offset="1" stop-color="#3B82F6"/></linearGradient></defs>
          <circle cx="100" cy="100" r="86" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="14"/>
          <circle id="upArc" cx="100" cy="100" r="86" fill="none" stroke="url(#upg)" stroke-width="14" stroke-linecap="round" transform="rotate(-90 100 100)" stroke-dasharray="0 1000"/>
        </svg>
        <div class="up-needle" id="upNeedle"><span></span></div>
        <div class="up-center"><b id="upChance">0.00%</b><span>win chance</span></div>
      </div>
      <div class="up-side" id="upTarget"></div>
      <div class="up-actions">
        ${button('Upgrade', { size: 'lg', icon: 'upgrade', attrs: 'id="upGo" disabled' })}
        <p class="fine" id="upNote">Pick pets from your inventory, then pick a pet to upgrade into.</p>
      </div>
      ${state.me ? '' : `<div class="gate"><div class="gate-box">${icon('lock', 28)}<h3>Log in to play</h3><p class="muted">Make a free account and get 5,000 gems to start.</p>
        <div class="gate-actions">${button('Log in', { variant: 'secondary', attrs: 'data-auth="login"' })}${button('Sign up free', { attrs: 'data-auth="register"' })}</div></div></div>`}
    </section>
    <div class="up-pickers">
      <section class="card up-pick">
        <div class="up-pick-head"><h3>Your pets</h3><span class="muted" id="upMineInfo">Pick up to ${R.upgraderMaxPets}</span></div>
        <div class="up-grid" id="upMine"><p class="muted pad">Loading…</p></div>
      </section>
      <section class="card up-pick">
        <div class="up-pick-head"><h3>Upgrade into</h3>
          <div class="seg" id="upRarity"><button data-r="0" class="active">All</button><button data-r="1">Huge</button><button data-r="2">Titanic</button><button data-r="3">Gargantuan</button></div></div>
        <div class="up-grid" id="upTargets"></div>
      </section>
    </div>
    <div class="luck-wide card">${luckMeter()}</div>
  </div>`;

  const $ = (s) => view.querySelector(s);
  let rarityFilter = 0;
  const stake = () => mine.filter((p) => chosen.has(p.id)).reduce((a, p) => a + p.value, 0);
  const chanceFor = (t) => { const s = stake(); return s && t ? withBoost(Math.min(R.upgraderEdge * s / t.value, 0.95)) : 0; };

  function renderSides() {
    const s = stake();
    const sel = mine.filter((p) => chosen.has(p.id));
    $('#upStake').innerHTML = `<span class="up-label">Your stake</span>
      <div class="up-stack">${sel.slice(0, 4).map((p) => `<span class="up-mini pr-${rarityKey(p.rarity)}">${petSVG(p.species, { rarity: p.rarity })}</span>`).join('') || `<span class="up-empty">${icon('paw', 26)}</span>`}</div>
      <b>${gems(s)}</b><span class="muted">${sel.length} pet${sel.length === 1 ? '' : 's'}</span>`;
    $('#upTarget').innerHTML = target
      ? `<span class="up-label">Target</span><div class="up-target-art pr-${rarityKey(target.rarity)}">${petSVG(target.species, { rarity: target.rarity })}</div>
         <b>${gems(target.value)}</b><span class="muted">${esc(speciesName(target.species))} · ${rarityName(target.rarity)}</span>`
      : `<span class="up-label">Target</span><span class="up-empty big">${icon('upgrade', 30)}</span><b>—</b><span class="muted">Pick a pet below</span>`;
    const p = chanceFor(target);
    $('#upChance').textContent = (p * 100).toFixed(2) + '%';
    const circ = 2 * Math.PI * 86;
    $('#upArc').setAttribute('stroke-dasharray', `${circ * p} ${circ}`);
    $('#upArc').style.opacity = p ? 1 : 0;
    $('#upGo').disabled = busy || !s || !target;
    $('#upMineInfo').textContent = chosen.size ? `${chosen.size} selected · ${fmt(s)} gems` : `Pick up to ${R.upgraderMaxPets}`;
  }

  function renderMine() {
    const el = $('#upMine');
    if (!mine.length) {
      el.innerHTML = `<div class="inv-empty">${icon('egg', 30)}<p>You have no pets to upgrade.</p><a class="btn btn-secondary" href="#/eggs"><span>Hatch some eggs</span></a></div>`;
      return;
    }
    el.innerHTML = mine.map((p) => petCard(p, { selectable: true, selected: chosen.has(p.id) })).join('');
    el.querySelectorAll('[data-pet]').forEach((c) => c.onclick = () => {
      if (busy) return;
      const id = Number(c.dataset.pet);
      if (chosen.has(id)) chosen.delete(id);
      else if (chosen.size >= R.upgraderMaxPets) return toast(`You can stake up to ${R.upgraderMaxPets} pets.`, 'error');
      else chosen.add(id);
      c.classList.toggle('selected', chosen.has(id));
      if (target && !validTarget(target)) target = null;
      renderTargets(); renderSides();
    });
  }

  const validTarget = (t) => { const s = stake(); return s && t.value >= s * R.upgraderMinRatio && t.value <= s * R.upgraderMaxRatio; };
  function renderTargets() {
    const s = stake();
    const list = allTargets.filter((t) => (!rarityFilter || t.rarity === rarityFilter) && (!s || validTarget(t)));
    $('#upTargets').innerHTML = !s
      ? `<div class="inv-empty"><p>Select pets on the left to see what you can upgrade into.</p></div>`
      : list.length ? list.map((t) => `<button class="pet-card up-t pr-${rarityKey(t.rarity)} ${target && t.species === target.species && t.rarity === target.rarity ? 'selected' : ''}" data-ts="${t.species}" data-tr="${t.rarity}">
          <span class="pet-glow"></span><span class="pet-lvl">${(chanceFor(t) * 100).toFixed(1)}%</span>
          <span class="pet-art">${petSVG(t.species, { rarity: t.rarity })}</span>
          <span class="pet-name">${esc(speciesName(t.species))}</span>
          <span class="pet-meta">${rarityChip(t.rarity)}${gems(t.value, { size: 13 })}</span></button>`).join('')
        : `<div class="inv-empty"><p>No targets in this rarity for that stake.</p></div>`;
    $('#upTargets').querySelectorAll('[data-ts]').forEach((b) => b.onclick = () => {
      if (busy) return;
      target = allTargets.find((t) => t.species === b.dataset.ts && t.rarity === Number(b.dataset.tr));
      $('#upTargets').querySelectorAll('[data-ts]').forEach((x) => x.classList.toggle('selected', x === b));
      renderSides();
    });
  }
  view.querySelectorAll('#upRarity button').forEach((b) => b.onclick = () => {
    view.querySelectorAll('#upRarity button').forEach((x) => x.classList.toggle('active', x === b));
    rarityFilter = Number(b.dataset.r); renderTargets();
  });

  const needle = $('#upNeedle');
  let needleRot = 0;
  $('#upGo').onclick = async () => {
    if (busy || !target || !stake()) return;
    const sel = mine.filter((p) => chosen.has(p.id));
    const rare = sel.filter((p) => p.rarity >= 2).length;
    const ok = await confirmDialog({
      title: 'Upgrade these pets?',
      body: `<p>You'll stake <b>${sel.length} pet${sel.length > 1 ? 's' : ''}</b> worth ${gems(stake())} for a <b>${(chanceFor(target) * 100).toFixed(2)}%</b> chance at a ${rarityName(target.rarity)} ${esc(speciesName(target.species))} worth ${gems(target.value)}.</p>
        <p class="warn">${icon('sparkle', 16)} If it fails, the staked pets are gone for good.${rare ? ` This includes ${rare} Titanic or Gargantuan pet${rare > 1 ? 's' : ''}.` : ''}</p>`,
      confirmLabel: 'Upgrade',
    });
    if (!ok) return;
    busy = true; renderSides();
    const round = await playRound('upgrader', { petIds: [...chosen], target: { species: target.species, rarity: target.rarity } }, 0);
    if (!round) { busy = false; renderSides(); return; }
    const r = round.result;
    needleRot += 360 * 5 + ((r.roll * 360 - (needleRot % 360)) + 360) % 360;
    needle.style.transition = `transform ${ms(3200)}ms cubic-bezier(.12,.75,.15,1)`;
    needle.style.transform = `rotate(${needleRot}deg)`;
    await sleep(ms(3300));
    round.finish();
    mine = mine.filter((p) => !chosen.has(p.id));
    chosen.clear();
    if (r.win) {
      mine.unshift(r.pet);
      burst(view.querySelector('.up-gauge-wrap'), r.pet.rarity >= 3 ? '#FACC15' : '#60A5FA');
      toast(`Upgrade succeeded! You got a ${rarityName(r.pet.rarity)} ${speciesName(r.pet.species)}.`, 'gold');
    } else toast('Upgrade failed. The staked pets are gone.', 'error');
    view.querySelector('.up-arena').classList.remove('won', 'lost'); void view.offsetWidth;
    view.querySelector('.up-arena').classList.add(r.win ? 'won' : 'lost');
    target = null; busy = false;
    renderMine(); renderTargets(); renderSides();
    const slot = view.querySelector('.luck-wide'); if (slot) slot.innerHTML = luckMeter();
  };

  renderSides(); renderTargets();
  if (state.me) api('/inventory').then((r) => { mine = r.pets.sort((a, b) => b.value - a.value); renderMine(); }).catch((e) => ($('#upMine').innerHTML = `<p class="muted pad">${esc(e.message)}</p>`));
  else $('#upMine').innerHTML = '<p class="muted pad">Log in to see your pets.</p>';
}

/* =========================================================
   MINES
   ========================================================= */
function mines(view) {
  const g = GAMES.find((x) => x.id === 'mines');
  view.innerHTML = shell(g, `
    ${betControl('mBet')}
    <div class="field"><label class="field-label" for="mCount">Mines</label>
      <select id="mCount">${Array.from({ length: 24 }, (_, i) => `<option value="${i + 1}" ${i + 1 === 3 ? 'selected' : ''}>${i + 1} mine${i ? 's' : ''}</option>`).join('')}</select>
    </div>
    <div class="odds"><span>Multiplier <b id="mMult">1.00×</b></span><span>Next <b id="mNext">–</b></span></div>
    ${button('Start game', { size: 'lg', cls: 'w-full', icon: 'play', attrs: 'id="mStart"' })}
    ${button('Cash out', { variant: 'gold', size: 'lg', cls: 'w-full hidden', attrs: 'id="mCash"' })}`, `
    <div class="mines-board" id="mBoard">${Array.from({ length: 25 }, (_, i) => `<button class="tile" data-i="${i}" disabled aria-label="Tile ${i + 1}"></button>`).join('')}</div>
    <div class="stage-result" id="mResult"></div>`);
  const getBet = wireBet(view, 'mBet');
  const $ = (s) => view.querySelector(s);
  const tiles = [...view.querySelectorAll('.tile')];
  const gemTile = `<span class="t-gem">${gemIcon(34)}</span>`;
  const bombTile = '<span class="t-bomb"></span>';
  let round = null, busy = false;

  function paint() {
    const active = !!round;
    $('#mStart').classList.toggle('hidden', active);
    $('#mCash').classList.toggle('hidden', !active);
    $('#mCount').disabled = active;
    view.querySelectorAll('[data-bet]').forEach((b) => (b.disabled = active));
    $('#mBet').disabled = active;
    $('#mMult').textContent = (round?.multiplier ?? 1).toFixed(2) + '×';
    $('#mNext').textContent = round?.next ? round.next.toFixed(2) + '×' : '–';
    const cash = round ? Math.floor(round.bet * round.multiplier) : 0;
    $('#mCash').querySelector('span').textContent = round?.revealed.length ? `Cash out ${fmt(cash)}` : 'Cash out';
    $('#mCash').disabled = !round?.revealed.length || busy;
    tiles.forEach((t, i) => { t.disabled = !active || busy || round.revealed.includes(i); });
  }
  function resetBoard(revealed = []) {
    tiles.forEach((t, i) => { t.className = 'tile'; t.innerHTML = revealed.includes(i) ? gemTile : ''; if (revealed.includes(i)) t.classList.add('gem'); });
  }
  function showAll(minesAt, revealed, hit) {
    tiles.forEach((t, i) => {
      if (revealed.includes(i)) return;
      t.classList.add(i === hit ? 'mine' : 'dim');
      t.innerHTML = minesAt.includes(i) ? bombTile : gemTile;
    });
  }

  $('#mStart').onclick = async () => {
    if (busy) return;
    busy = true;
    const r = await step('mines', { action: 'start', bet: getBet(), mines: Number($('#mCount').value) });
    busy = false;
    if (!r) return paint();
    round = r.round; resetBoard();
    $('#mResult').className = 'stage-result';
    paint();
  };
  tiles.forEach((t, i) => t.onclick = async () => {
    if (!round || busy || round.revealed.includes(i)) return;
    busy = true; paint();
    t.classList.add('opening');
    const r = await step('mines', { action: 'reveal', tile: i });
    t.classList.remove('opening');
    busy = false;
    if (!r) return paint();
    if (r.hit) {
      t.classList.add('mine'); t.innerHTML = bombTile;
      showAll(r.minesAt, r.revealed, i);
      setResult($('#mResult'), `Boom! You hit a mine · <b>${gain(0, round.bet)}</b>`, 'lose');
      view.querySelector('.mines-board').classList.add('shake');
      setTimeout(() => view.querySelector('.mines-board')?.classList.remove('shake'), 500);
      round = null;
    } else if (r.cashedOut) {
      t.classList.add('gem'); t.innerHTML = gemTile;
      showAll(r.minesAt, r.revealed);
      setResult($('#mResult'), `${icon('check', 18)} Board cleared! ${r.multiplier.toFixed(2)}× · <b>${gain(r.payout, round.bet)}</b>`, 'win');
      round = null;
    } else {
      t.classList.add('gem'); t.innerHTML = gemTile;
      round = r.round;
    }
    paint();
  });
  $('#mCash').onclick = async () => {
    if (!round || busy) return;
    busy = true; paint();
    const bet = round.bet;
    const r = await step('mines', { action: 'cashout' });
    busy = false;
    if (!r) return paint();
    showAll(r.minesAt, r.revealed);
    setResult($('#mResult'), `${icon('check', 18)} Cashed out at ${r.multiplier.toFixed(2)}× · <b>${gain(r.payout, bet)}</b>`, 'win');
    round = null; paint();
  };
  paint();
  if (state.me) api('/games/mines/state').then((r) => { if (r.round) { round = r.round; resetBoard(round.revealed); paint(); toast('Resumed your unfinished Mines round.'); } }).catch(() => {});
}

/* =========================================================
   BLACKJACK
   ========================================================= */
const SUITS = ['♠', '♥', '♦', '♣'];
const RANK = (r) => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' })[r] || String(r);
const cardHTML = (c, i, fresh) => !c
  ? `<div class="pcard back ${fresh ? 'fresh' : ''}" style="--i:${i}"></div>`
  : `<div class="pcard ${c.s === 1 || c.s === 2 ? 'red' : ''} ${fresh ? 'fresh' : ''}" style="--i:${i}">
      <span class="pc-tl">${RANK(c.r)}<i>${SUITS[c.s]}</i></span><span class="pc-mid">${SUITS[c.s]}</span><span class="pc-br">${RANK(c.r)}<i>${SUITS[c.s]}</i></span></div>`;

function blackjack(view) {
  const g = GAMES.find((x) => x.id === 'blackjack');
  view.innerHTML = shell(g, `
    ${betControl('bBet')}
    ${button('Deal', { size: 'lg', cls: 'w-full', icon: 'play', attrs: 'id="bDeal"' })}
    <div class="bj-actions hidden" id="bActions">
      ${button('Hit', { size: 'lg', attrs: 'id="bHit"' })}
      ${button('Stand', { variant: 'secondary', size: 'lg', attrs: 'id="bStand"' })}
      ${button('Double', { variant: 'gold', size: 'lg', attrs: 'id="bDouble"' })}
    </div>
    <p class="fine">Dealer stands on 17. Blackjack pays 3:2. Double on your first two cards. The luck boost doesn't apply to Blackjack.</p>`, `
    <div class="bj-table">
      <div class="bj-row"><span class="bj-label">Dealer <b id="bDealerV"></b></span><div class="bj-hand" id="bDealer"></div></div>
      <div class="bj-mid"><span>BLACKJACK PAYS 3 TO 2</span></div>
      <div class="bj-row"><div class="bj-hand" id="bPlayer"></div><span class="bj-label">You <b id="bPlayerV"></b></span></div>
    </div>
    <div class="stage-result" id="bResult"></div>`, { luck: false });
  const getBet = wireBet(view, 'bBet');
  const $ = (s) => view.querySelector(s);
  let hand = null, busy = false, shown = { player: 0, dealer: 0 };

  function renderHand(h, reveal = false) {
    const draw = (el, cards, key) => {
      el.innerHTML = cards.map((c, i) => cardHTML(c, i, i >= shown[key] || (reveal && key === 'dealer' && i === 1))).join('');
      shown[key] = cards.length;
    };
    draw($('#bPlayer'), h ? h.player : [], 'player');
    draw($('#bDealer'), h ? h.dealer : [], 'dealer');
    $('#bPlayerV').textContent = h ? h.playerValue : '';
    $('#bDealerV').textContent = h ? h.dealerValue : '';
  }
  function paint() {
    const active = !!hand?.active;
    $('#bDeal').classList.toggle('hidden', active);
    $('#bActions').classList.toggle('hidden', !active);
    $('#bBet').disabled = active;
    view.querySelectorAll('[data-bet]').forEach((b) => (b.disabled = active));
    ['#bHit', '#bStand', '#bDouble'].forEach((s) => ($(s).disabled = busy));
    if (active) $('#bDouble').disabled = busy || !hand.canDouble;
    $('#bDeal').disabled = busy;
  }
  function finish(r) {
    hand = r.hand;
    renderHand(r.hand, true);
    const text = { blackjack: 'Blackjack!', win: 'You win!', push: 'Push. Your bet is returned.', lose: 'Dealer wins.', bust: 'Bust!' }[r.outcome];
    setResult($('#bResult'), `${['blackjack', 'win'].includes(r.outcome) ? icon('check', 18) : ''} ${text} · <b>${gain(r.payout, r.hand.bet)}</b>`,
      ['blackjack', 'win'].includes(r.outcome) ? 'win' : r.outcome === 'push' ? '' : 'lose');
    if (r.outcome === 'blackjack') burst(view.querySelector('.bj-table'));
    hand = null; paint();
  }
  async function act(params) {
    busy = true; paint();
    const r = await step('blackjack', params);
    busy = false;
    if (!r) return paint();
    if (r.outcome) {
      if (r.hand.dealer.length > 2 && !settings.reduceMotion) { // let the dealer's draws land one by one
        const full = r.hand.dealer;
        for (let n = 2; n <= full.length; n++) { renderHand({ ...r.hand, dealer: full.slice(0, n), dealerValue: '…' }, n === 2); await sleep(380); }
      }
      return finish(r);
    }
    hand = r.hand; renderHand(hand); paint();
  }
  $('#bDeal').onclick = () => { shown = { player: 0, dealer: 0 }; $('#bResult').className = 'stage-result'; act({ action: 'deal', bet: getBet() }); };
  $('#bHit').onclick = () => act({ action: 'hit' });
  $('#bStand').onclick = () => act({ action: 'stand' });
  $('#bDouble').onclick = () => act({ action: 'double' });
  renderHand(null); paint();
  if (state.me) api('/games/blackjack/state').then((r) => { if (r.hand) { hand = r.hand; renderHand(hand); paint(); toast('Resumed your unfinished hand.'); } }).catch(() => {});
}

/* =========================================================
   EGGS (pet hatching): its own page, not a game
   ========================================================= */
const EGG_COLORS = { starter: ['#99F6E4', '#14B8A6', '#0F766E'], cosmic: ['#DDD6FE', '#8B5CF6', '#3B82F6'], void: ['#A78BFA', '#4C1D95', '#0B0B12'] };
export function eggSVG(id, cls = '') {
  const [a, b, c] = EGG_COLORS[id] || EGG_COLORS.starter;
  const gid = 'eg' + Math.random().toString(36).slice(2, 8);
  return `<svg viewBox="0 0 100 120" class="egg-svg ${cls}" aria-hidden="true">
    <defs><radialGradient id="${gid}" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient></defs>
    <ellipse cx="50" cy="114" rx="30" ry="4" fill="#000" opacity=".35"/>
    <path d="M50 6 C24 6 10 50 10 72 A40 40 0 0 0 90 72 C90 50 76 6 50 6Z" fill="url(#${gid})"/>
    <path d="M14 70 L26 62 L36 72 L50 60 L64 72 L74 62 L86 70" stroke="#fff" stroke-opacity=".35" stroke-width="3" fill="none" stroke-linejoin="round"/>
    <ellipse cx="34" cy="34" rx="7" ry="12" fill="#fff" opacity=".35" transform="rotate(20 34 34)"/>
    ${id === 'void' ? '<circle cx="64" cy="40" r="2" fill="#fff"/><circle cx="40" cy="86" r="1.6" fill="#fff"/><circle cx="70" cy="80" r="1.2" fill="#fff"/>' : ''}
  </svg>`;
}

export function eggsPage(view) {
  const eggs = state.catalog.eggs;
  let sel = eggs[0].id;
  const pct = (p) => (p * 100).toFixed(p < 0.1 ? 1 : 0) + '%';
  view.innerHTML = shell({ name: 'Eggs', desc: 'Hatch eggs to collect Huge, Titanic and Gargantuan pets. Use them in Upgrader, sell them, or show them off.' }, `
    <div class="field"><span class="field-label">Choose an egg</span>
      <div class="egg-pick">${eggs.map((e) => `<button type="button" class="egg-opt ${e.id === sel ? 'active' : ''}" data-egg="${e.id}">${eggSVG(e.id)}<span><b>${e.name}</b>${gems(e.cost, { size: 13 })}</span></button>`).join('')}</div>
    </div>
    <div class="egg-odds" id="eggOdds"></div>
    <div class="hatch-btns">
      ${button('Hatch ×1', { size: 'lg', icon: 'egg', attrs: 'id="h1"' })}
      ${button('Hatch ×3', { variant: 'secondary', size: 'lg', attrs: 'id="h3"' })}
    </div>
    <p class="fine" id="capNote"></p>`, `<div class="hatch-stage" id="hStage"></div>`, { back: '#/', backLabel: 'Home', luck: false });
  const stage = view.querySelector('#hStage');
  function renderEgg() {
    const e = eggs.find((x) => x.id === sel);
    const ws = e.species.reduce((a, s) => a + s.weight, 0);
    view.querySelector('#eggOdds').innerHTML = `<div class="odds-rarity">${state.catalog.rarities.map((r, i) => `<span class="rc-${r.key}">${r.name} <b>${pct(e.odds[i])}</b></span>`).join('')}</div>`;
    stage.innerHTML = `
      <div class="egg-hero">${eggSVG(e.id, 'idle')}</div>
      <h3 class="egg-title">${e.name}</h3>
      <div class="egg-species">${e.species.map((s) => `<div class="egg-sp"><span class="egg-sp-art">${petSVG(s.id)}</span><b>${esc(s.name)}</b>
        <span class="muted">${Math.round((s.weight / ws) * 100)}%</span>${gems(s.base, { size: 12 })}</div>`).join('')}</div>
      <p class="fine center">Values shown are for a level-1 Huge. Titanic pets are worth 8× and Gargantuan 50×.</p>`;
    view.querySelector('#capNote').textContent = state.me ? `Inventory ${state.me.petCount}/${state.me.capacity}` : '';
  }
  renderEgg();
  view.querySelectorAll('[data-egg]').forEach((b) => b.onclick = () => {
    sel = b.dataset.egg;
    view.querySelectorAll('[data-egg]').forEach((x) => x.classList.toggle('active', x === b));
    renderEgg();
  });
  let busy = false;
  const go = (amount) => async () => {
    if (busy) return;
    const e = eggs.find((x) => x.id === sel);
    busy = true;
    const round = await playRound('hatch', { egg: sel, amount }, e.cost * amount);
    if (!round) { busy = false; return; }
    await revealPets(e, round.result.pets);
    round.finish();
    renderEgg();
    busy = false;
  };
  view.querySelector('#h1').onclick = go(1);
  view.querySelector('#h3').onclick = go(3);
  wireAuth(view);
}

async function revealPets(egg, pets) {
  const best = Math.max(...pets.map((p) => p.rarity));
  const m = modal(`<div class="reveal">
      <div class="reveal-eggs">${pets.map(() => `<div class="reveal-slot">${eggSVG(egg.id, 'shake')}</div>`).join('')}</div>
      <p class="reveal-hint">Hatching…</p>
    </div>`, { cls: 'modal-reveal' });
  await sleep(ms(1500));
  if (!m.el.isConnected) return;
  const slots = m.el.querySelectorAll('.reveal-slot');
  m.el.querySelector('.reveal').classList.add('flash', 'fl-' + rarityKey(best));
  await sleep(ms(260));
  pets.forEach((p, i) => {
    slots[i].innerHTML = `<div class="reveal-pet rv-${rarityKey(p.rarity)}" style="animation-delay:${i * 140}ms"><span class="rv-rays"></span>${petCard(p)}</div>`;
  });
  const hint = m.el.querySelector('.reveal-hint');
  hint.innerHTML = best >= 3 ? '<b class="txt-gold">GARGANTUAN!</b> An incredibly rare hatch.' : best === 2 ? '<b class="txt-blue">TITANIC!</b> What a pull.' : `${pets.length > 1 ? 'Your pets have' : 'Your pet has'} been added to your inventory.`;
  hint.insertAdjacentHTML('afterend', `<div class="reveal-actions">${button('View inventory', { variant: 'secondary', attrs: 'data-inv' })}${button('Hatch again', { attrs: 'data-again data-autofocus' })}</div>`);
  if (best >= 2) burst(m.el.querySelector('.reveal'), best >= 3 ? '#FACC15' : '#60A5FA');
  if (best >= 2) toast(`You hatched a ${rarityName(best)} ${speciesName(pets.find((p) => p.rarity === best).species)}!`, 'gold');
  m.el.querySelector('[data-inv]').onclick = () => { m.close(); location.hash = '#/inventory'; };
  m.el.querySelector('[data-again]').onclick = () => m.close();
}

/* =========================================================
   GAMES LIST + routing
   ========================================================= */
const RENDER = { dice, coinflip, upgrader, mines, blackjack };
const wireAuth = (view) => view.querySelectorAll('[data-auth]').forEach((b) => b.onclick = () => window.dispatchEvent(new CustomEvent('br-auth', { detail: b.dataset.auth })));

export default async function games(view, [id]) {
  if (!id || !RENDER[id]) {
    view.innerHTML = `<div class="container page">
      <div class="page-head"><span class="kicker">Play</span><h1>Games</h1><p class="muted">Five games, all played with free virtual gems and pets.</p></div>
      ${state.me ? `<div class="luck-wide card">${luckMeter()}</div>` : ''}
      <div class="games-grid">${GAMES.map((g) => gameCard(g)).join('')}</div>
    </div>`;
    return;
  }
  RENDER[id](view);
  wireAuth(view);
  return subscribe((me) => {
    const slot = view.querySelector('.luck-slot');
    if (slot && me) slot.innerHTML = luckMeter();
  });
}
