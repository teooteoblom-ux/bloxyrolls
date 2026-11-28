import { api, state, subscribe, setMe, fmt, esc, sleep, settings, speciesName, rarityKey, rarityName } from '../core.js';
import { icon, gemIcon, petSVG } from '../art.js';
import { button, toast, betControl, wireBet, luckMeter, gems, modal, petCard, rarityChip } from '../ui.js';
import { GAMES, gameCard } from './home.js';

const ms = (t) => (settings.reduceMotion ? Math.min(t, 250) : t);

/* ---------- shared round runner ---------- */
async function playRound(game, params, cost) {
  if (!state.me) { window.dispatchEvent(new CustomEvent('br-auth', { detail: 'login' })); return null; }
  if (cost > state.me.gems) { toast('Not enough gems. Open your wallet to claim free gems.', 'error'); return null; }
  try {
    const res = await fetch('/api/games/' + game, {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-BloxyRolls': '1' }, body: JSON.stringify(params),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Something went wrong.');
    // show the bet leaving the balance now; the real balance lands when the reveal finishes
    setMe({ ...state.me, gems: state.me.gems - cost });
    return { result: data.result, finish: () => setMe(data.me) };
  } catch (e) {
    toast(e.message, 'error');
    return null;
  }
}

function shell(g, controls, stage) {
  return `<div class="container page">
    <a class="back-link" href="#/games">${icon('play', 12)} All games</a>
    <div class="page-head"><h1>${g.name}</h1><p class="muted">${g.desc}</p></div>
    <div class="game-layout">
      <aside class="game-controls card">${controls}<div class="luck-slot">${luckMeter()}</div></aside>
      <section class="game-stage card">${stage}
        ${state.me ? '' : `<div class="gate"><div class="gate-box">${icon('lock', 28)}<h3>Log in to play</h3><p class="muted">Make a free account and get 5,000 gems to start.</p>
          <div class="gate-actions">${button('Log in', { variant: 'secondary', attrs: 'data-auth="login"' })}${button('Sign up free', { attrs: 'data-auth="register"' })}</div></div></div>`}
      </section>
    </div>
  </div>`;
}

function setResult(el, html, kind) {
  el.className = 'stage-result show ' + (kind || '');
  el.innerHTML = html;
}

/* =========================================================
   GEM RUSH (crash)
   ========================================================= */
function rush(view) {
  const g = GAMES.find((x) => x.id === 'rush');
  view.innerHTML = shell(g, `
    ${betControl('rBet')}
    <div class="field"><label class="field-label" for="rTarget">Auto cash-out</label>
      <div class="bet-input"><span class="suffix-x">×</span><input id="rTarget" type="number" min="1.01" max="1000" step="0.01" value="2.00"></div>
      <div class="chips">${[1.5, 2, 3, 5, 10].map((v) => `<button type="button" class="chip" data-t="${v}">${v}×</button>`).join('')}</div>
    </div>
    <div class="odds"><span>Win chance <b id="rChance">49.00%</b></span><span>Payout <b id="rPayout">200</b></span></div>
    ${button('Start rush', { size: 'lg', cls: 'w-full', icon: 'rocket', attrs: 'id="rPlay"' })}`, `
    <div class="rush-stage">
      <canvas id="rCanvas"></canvas>
      <div class="rush-center"><div class="rush-mult" id="rMult">1.00×</div><div class="rush-sub" id="rSub">Set a target and start the rush</div></div>
    </div>
    <div class="stage-result" id="rResult"></div>
    <div class="history" id="rHist"></div>`);
  const getBet = wireBet(view, 'rBet');
  const tIn = view.querySelector('#rTarget');
  const canvas = view.querySelector('#rCanvas');
  const ctx = canvas.getContext('2d');
  let busy = false, raf = 0;

  const target = () => Math.round(Number(tIn.value) * 100) / 100;
  function updateOdds() {
    const t = target();
    const base = t >= 1.01 ? 0.98 / t : 0;
    const p = state.me?.boosted ? Math.min(base * 1.25, 0.97) : base;
    view.querySelector('#rChance').textContent = (p * 100).toFixed(2) + '%';
    view.querySelector('#rPayout').innerHTML = fmt(Math.floor((getBet() || 0) * (t || 0)));
  }
  tIn.addEventListener('input', updateOdds);
  view.querySelector('#rBet').addEventListener('input', updateOdds);
  view.querySelectorAll('[data-t]').forEach((c) => c.onclick = () => { tIn.value = Number(c.dataset.t).toFixed(2); updateOdds(); });
  view.querySelectorAll('[data-bet]').forEach((b) => b.addEventListener('click', updateOdds));
  updateOdds();

  function size() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = r.width * dpr; canvas.height = r.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return r;
  }
  function draw(points, m, tgt, state_) {
    const { width: W, height: H } = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, W, H);
    const maxY = Math.max(2, m * 1.2, tgt && tgt < 20 ? tgt * 1.1 : 0);
    const maxX = Math.max(4, points.length ? points[points.length - 1][0] * 1.1 : 4);
    const X = (t) => 40 + (t / maxX) * (W - 60);
    const Y = (v) => H - 30 - ((v - 1) / (maxY - 1)) * (H - 60);
    // grid
    ctx.strokeStyle = 'rgba(255,255,255,.05)'; ctx.lineWidth = 1; ctx.font = '12px Inter, sans-serif'; ctx.fillStyle = 'rgba(146,146,165,.8)';
    for (let i = 0; i <= 4; i++) {
      const v = 1 + ((maxY - 1) * i) / 4, y = Y(v);
      ctx.beginPath(); ctx.moveTo(40, y); ctx.lineTo(W - 10, y); ctx.stroke();
      ctx.fillText(v.toFixed(1) + '×', 4, y + 4);
    }
    // target line
    if (tgt && tgt <= maxY) {
      ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(250,204,21,.6)';
      ctx.beginPath(); ctx.moveTo(40, Y(tgt)); ctx.lineTo(W - 10, Y(tgt)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#FACC15'; ctx.fillText('cash out ' + tgt.toFixed(2) + '×', W - 120, Y(tgt) - 6);
    }
    if (!points.length) return;
    const grad = ctx.createLinearGradient(0, 0, W, 0);
    const crashed = state_ === 'crashed';
    grad.addColorStop(0, crashed ? '#7f1d1d' : '#8B5CF6'); grad.addColorStop(1, crashed ? '#EF4444' : '#3B82F6');
    // fill
    ctx.beginPath(); ctx.moveTo(X(0), Y(1));
    points.forEach(([t, v]) => ctx.lineTo(X(t), Y(v)));
    const [lt, lv] = points[points.length - 1];
    ctx.lineTo(X(lt), H - 30); ctx.lineTo(X(0), H - 30); ctx.closePath();
    ctx.fillStyle = crashed ? 'rgba(239,68,68,.10)' : 'rgba(139,92,246,.12)'; ctx.fill();
    // line
    ctx.beginPath(); ctx.moveTo(X(0), Y(1));
    points.forEach(([t, v]) => ctx.lineTo(X(t), Y(v)));
    ctx.strokeStyle = grad; ctx.lineWidth = 4; ctx.shadowColor = crashed ? '#EF4444' : '#8B5CF6'; ctx.shadowBlur = 16; ctx.stroke(); ctx.shadowBlur = 0;
    // tip
    ctx.beginPath(); ctx.arc(X(lt), Y(lv), 7, 0, Math.PI * 2); ctx.fillStyle = crashed ? '#EF4444' : '#fff'; ctx.fill();
  }
  size(); draw([], 1, target());
  const onResize = () => { size(); if (!busy) draw([], 1, target()); };
  addEventListener('resize', onResize);

  view.querySelector('#rPlay').onclick = async () => {
    if (busy) return;
    const bet = getBet(), t = target();
    if (!(t >= 1.01 && t <= 1000)) return toast('Cash-out target must be between 1.01× and 1000×.', 'error');
    busy = true; view.querySelector('#rPlay').disabled = true;
    const round = await playRound('rush', { bet, target: t }, bet);
    if (!round) { busy = false; view.querySelector('#rPlay').disabled = false; return; }
    const { crash, win, payout, boosted } = round.result;
    const multEl = view.querySelector('#rMult'), subEl = view.querySelector('#rSub');
    view.querySelector('#rResult').className = 'stage-result';
    multEl.className = 'rush-mult live';
    subEl.textContent = boosted ? 'Luck boost active' : 'Rushing…';
    const k = Math.max(0.22, Math.log(crash) / 7);
    const dur = ms(Math.log(crash) / k * 1000);
    const pts = [];
    let cashed = false;
    const t0 = performance.now();
    await new Promise((resolve) => {
      const step = (now) => {
        const el = Math.min(dur, now - t0);
        const m = Math.exp(k * (el / 1000));
        pts.push([el / 1000, m]);
        multEl.textContent = m.toFixed(2) + '×';
        if (win && !cashed && m >= t) {
          cashed = true;
          subEl.innerHTML = `Cashed out at ${t.toFixed(2)}× · +${fmt(payout)} gems`;
          multEl.classList.add('cashed');
        }
        draw(pts, m, t, 'live');
        if (el < dur) raf = requestAnimationFrame(step); else resolve();
      };
      raf = requestAnimationFrame(step);
    });
    multEl.textContent = crash.toFixed(2) + '×';
    multEl.className = 'rush-mult crashed';
    pts.push([dur / 1000, crash]);
    draw(pts, crash, t, 'crashed');
    subEl.textContent = `Crashed at ${crash.toFixed(2)}×`;
    round.finish();
    setResult(view.querySelector('#rResult'), win
      ? `${icon('check', 18)} Cashed out at ${t.toFixed(2)}× · <b>+${fmt(payout)}</b> ${gemIcon(16)}`
      : `Crashed before ${t.toFixed(2)}× · <b>−${fmt(bet)}</b> ${gemIcon(16)}`, win ? 'win' : 'lose');
    addHistory(view.querySelector('#rHist'), crash.toFixed(2) + '×', crash >= t);
    busy = false; view.querySelector('#rPlay').disabled = false;
    updateOdds();
  };
  return () => { cancelAnimationFrame(raf); removeEventListener('resize', onResize); };
}

function addHistory(el, label, good) {
  const c = document.createElement('span');
  c.className = 'hist-chip ' + (good ? 'good' : 'bad');
  c.textContent = label;
  el.prepend(c);
  while (el.children.length > 12) el.lastChild.remove();
}

/* =========================================================
   LUCKY DROPS (peg board)
   ========================================================= */
function drops(view) {
  const g = GAMES.find((x) => x.id === 'drops');
  const ROWS = 12, d = 100 / (ROWS + 2);
  let risk = 'medium';
  view.innerHTML = shell(g, `
    ${betControl('dBet')}
    <div class="field"><span class="field-label">Risk</span>
      <div class="seg" id="dRisk">${['low', 'medium', 'high'].map((r) => `<button type="button" data-r="${r}" class="${r === risk ? 'active' : ''}">${r[0].toUpperCase() + r.slice(1)}</button>`).join('')}</div>
    </div>
    ${button('Drop gem', { size: 'lg', cls: 'w-full', icon: 'gem', attrs: 'id="dPlay"' })}`, `
    <div class="plinko" id="board"></div>
    <div class="stage-result" id="dResult"></div>`);
  const getBet = wireBet(view, 'dBet');
  const board = view.querySelector('#board');
  const rowY = (r) => 6 + r * (78 / (ROWS - 1));

  function tierClass(m) { return m >= 10 ? 't5' : m >= 3 ? 't4' : m >= 1.5 ? 't3' : m >= 1 ? 't2' : 't1'; }
  function renderBoard() {
    let pegs = '';
    for (let r = 0; r < ROWS; r++) {
      for (let i = 0; i < r + 3; i++) pegs += `<span class="peg" style="left:${50 + (i - (r + 2) / 2) * d}%;top:${rowY(r)}%"></span>`;
    }
    const table = state.catalog.plinko[risk];
    const slots = table.map((m, j) => `<span class="slot ${tierClass(m)}" data-slot="${j}" style="left:${50 + (j - 6) * d}%;width:${d - 0.8}%">${m}×</span>`).join('');
    board.innerHTML = pegs + slots;
  }
  renderBoard();
  view.querySelectorAll('#dRisk button').forEach((b) => b.onclick = () => {
    view.querySelectorAll('#dRisk button').forEach((x) => x.classList.toggle('active', x === b));
    risk = b.dataset.r; renderBoard();
  });

  let busy = false;
  view.querySelector('#dPlay').onclick = async () => {
    if (busy) return;
    const bet = getBet();
    busy = true; view.querySelector('#dPlay').disabled = true;
    view.querySelectorAll('#dRisk button').forEach((b) => (b.disabled = true));
    const round = await playRound('drops', { bet, risk }, bet);
    if (!round) { busy = false; view.querySelector('#dPlay').disabled = false; view.querySelectorAll('#dRisk button').forEach((b) => (b.disabled = false)); return; }
    const { path, slot, mult, payout, win } = round.result;
    const ball = document.createElement('span');
    ball.className = 'ball';
    board.appendChild(ball);
    const frames = [{ left: '50%', top: '-3%' }];
    let k = 0;
    for (let r = 0; r < ROWS; r++) {
      const x = 50 + (k - r / 2) * d;
      frames.push({ left: x + '%', top: rowY(r) - 2.2 + '%', easing: 'ease-in' });
      k += path[r];
      const nx = 50 + (k - (r + 1) / 2) * d;
      frames.push({ left: (x + nx) / 2 + '%', top: rowY(r) - 4.2 + '%', easing: 'ease-out' });
    }
    frames.push({ left: 50 + (slot - 6) * d + '%', top: '92%' });
    const anim = ball.animate(frames, { duration: ms(1900), easing: 'linear', fill: 'forwards' });
    await anim.finished.catch(() => {});
    const s = board.querySelector(`[data-slot="${slot}"]`);
    s?.classList.remove('hit'); void s?.offsetWidth; s?.classList.add('hit');
    ball.classList.add('landed');
    setTimeout(() => ball.remove(), 400);
    round.finish();
    setResult(view.querySelector('#dResult'), `${mult}× · <b>${payout >= bet ? '+' : ''}${fmt(payout - bet)}</b> ${gemIcon(16)}`, win ? 'win' : mult >= 1 ? '' : 'lose');
    busy = false; view.querySelector('#dPlay').disabled = false;
    view.querySelectorAll('#dRisk button').forEach((b) => (b.disabled = false));
  };
}

/* =========================================================
   CRYSTAL CLASH
   ========================================================= */
function crystal(side) {
  const c = side === 'violet' ? ['#C4B5FD', '#8B5CF6', '#5B21B6'] : ['#BFDBFE', '#3B82F6', '#1E3A8A'];
  return `<svg viewBox="0 0 120 180" class="crystal-svg" aria-hidden="true">
    <path d="M60 6 L104 64 L60 174 L16 64Z" fill="${c[1]}"/>
    <path d="M60 6 L104 64 L60 84 L16 64Z" fill="${c[0]}" opacity=".85"/>
    <path d="M60 84 L104 64 L60 174Z" fill="${c[2]}" opacity=".7"/>
    <path d="M38 50 L52 28" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/>
  </svg>`;
}
function clash(view) {
  const g = GAMES.find((x) => x.id === 'clash');
  let pick = 'violet';
  view.innerHTML = shell(g, `
    ${betControl('cBet')}
    <div class="field"><span class="field-label">Your crystal</span>
      <div class="seg" id="cPick"><button type="button" data-p="violet" class="active seg-violet">Violet</button><button type="button" data-p="azure" class="seg-azure">Azure</button></div>
    </div>
    <div class="odds"><span>Win chance <b id="cChance">50.00%</b></span><span>Payout <b>1.96×</b></span></div>
    ${button('Clash!', { size: 'lg', cls: 'w-full', icon: 'bolt', attrs: 'id="cPlay"' })}`, `
    <div class="clash">
      ${['violet', 'azure'].map((s) => `<button class="crystal crystal-${s} ${s === pick ? 'picked' : ''}" data-p="${s}">
        <span class="crystal-glow"></span>${crystal(s)}
        <span class="power"><span class="power-fill"></span></span>
        <span class="crystal-label">${s === 'violet' ? 'Violet' : 'Azure'} <b class="power-n">0</b></span>
      </button>`).join('<div class="vs">VS</div>')}
    </div>
    <div class="stage-result" id="cResult"></div>`);
  const getBet = wireBet(view, 'cBet');
  const setPick = (p) => {
    pick = p;
    view.querySelectorAll('[data-p]').forEach((b) => b.classList.toggle(b.classList.contains('crystal') ? 'picked' : 'active', b.dataset.p === p));
  };
  view.querySelectorAll('[data-p]').forEach((b) => b.onclick = () => !busy && setPick(b.dataset.p));
  const updateOdds = () => (view.querySelector('#cChance').textContent = (state.me?.boosted ? 62.5 : 50).toFixed(2) + '%');
  updateOdds();
  let busy = false;
  view.querySelector('#cPlay').onclick = async () => {
    if (busy) return;
    const bet = getBet();
    busy = true; view.querySelector('#cPlay').disabled = true;
    const round = await playRound('clash', { bet, pick }, bet);
    if (!round) { busy = false; view.querySelector('#cPlay').disabled = false; return; }
    const { winner, power, payout, win } = round.result;
    const els = Object.fromEntries(['violet', 'azure'].map((s) => [s, view.querySelector('.crystal-' + s)]));
    Object.values(els).forEach((e) => { e.classList.remove('won', 'lost'); e.classList.add('charging'); e.querySelector('.power-fill').style.width = '0%'; e.querySelector('.power-n').textContent = '0'; });
    await sleep(ms(150));
    const dur = ms(1300);
    for (const s of ['violet', 'azure']) {
      const fill = els[s].querySelector('.power-fill');
      fill.style.transition = `width ${dur}ms cubic-bezier(.3,.7,.2,1)`;
      fill.style.width = power[s] + '%';
      const n = els[s].querySelector('.power-n');
      const t0 = performance.now();
      const tick = (t) => { const k = Math.min(1, (t - t0) / dur); n.textContent = Math.round(power[s] * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    }
    await sleep(dur + ms(150));
    Object.values(els).forEach((e) => e.classList.remove('charging'));
    els[winner].classList.add('won');
    els[winner === 'violet' ? 'azure' : 'violet'].classList.add('lost');
    round.finish();
    setResult(view.querySelector('#cResult'), win
      ? `${icon('check', 18)} ${winner === 'violet' ? 'Violet' : 'Azure'} wins! <b>+${fmt(payout)}</b> ${gemIcon(16)}`
      : `${winner === 'violet' ? 'Violet' : 'Azure'} wins this clash · <b>−${fmt(bet)}</b> ${gemIcon(16)}`, win ? 'win' : 'lose');
    busy = false; view.querySelector('#cPlay').disabled = false;
    updateOdds();
  };
}

/* =========================================================
   MYSTERY REWARDS (prize wheel)
   ========================================================= */
function mystery(view) {
  const g = GAMES.find((x) => x.id === 'mystery');
  const W = state.catalog.wheel;
  const seg = 360 / W.length;
  const color = (m) => ({ 0: '#1E1E30', 0.5: '#34344F', 1.2: '#2E5FD1', 1.5: '#6D45E8', 2: '#8B5CF6', 3: '#0EA5C6', 5: '#FACC15' })[m] || '#444';
  const pt = (a, r) => [100 + r * Math.cos((a - 90) * Math.PI / 180), 100 + r * Math.sin((a - 90) * Math.PI / 180)];
  const slices = W.map((m, i) => {
    const [x1, y1] = pt(i * seg, 96), [x2, y2] = pt((i + 1) * seg, 96), [tx, ty] = pt(i * seg + seg / 2, 74);
    return `<path d="M100 100 L${x1} ${y1} A96 96 0 0 1 ${x2} ${y2}Z" fill="${color(m)}" stroke="#0B0B12" stroke-width="1.2"/>
      <text x="${tx}" y="${ty}" transform="rotate(${i * seg + seg / 2} ${tx} ${ty})" text-anchor="middle" dominant-baseline="middle" fill="${m === 5 ? '#3a2a00' : '#fff'}" font-size="9" font-weight="800" font-family="Sora, sans-serif">${m ? m + '×' : '✕'}</text>`;
  }).join('');
  view.innerHTML = shell(g, `
    ${betControl('mBet')}
    <div class="wheel-legend">${[[5, 1], [3, 1], [2, 2], [1.5, 3], [1.2, 2], [0.5, 1], [0, 10]].map(([m, n]) => `<span><i style="background:${color(m)}"></i>${m ? m + '×' : 'Miss'} <em>${n}/20</em></span>`).join('')}</div>
    ${button('Spin wheel', { size: 'lg', cls: 'w-full', icon: 'gift', attrs: 'id="mPlay"' })}`, `
    <div class="wheel-wrap">
      <div class="wheel-pointer"></div>
      <svg viewBox="0 0 200 200" class="wheel" id="wheel"><circle cx="100" cy="100" r="99" fill="#0B0B12"/>${slices}
        <circle cx="100" cy="100" r="22" fill="#12121D" stroke="#8B5CF6" stroke-width="3"/></svg>
      <div class="wheel-hub">${gemIcon(28)}</div>
    </div>
    <div class="stage-result" id="mResult"></div>`);
  const getBet = wireBet(view, 'mBet');
  const wheel = view.querySelector('#wheel');
  let rot = 0, busy = false;
  view.querySelector('#mPlay').onclick = async () => {
    if (busy) return;
    const bet = getBet();
    busy = true; view.querySelector('#mPlay').disabled = true;
    const round = await playRound('mystery', { bet }, bet);
    if (!round) { busy = false; view.querySelector('#mPlay').disabled = false; return; }
    const { index, mult, payout, win } = round.result;
    const jitter = (Math.random() - 0.5) * seg * 0.6;
    const targetAngle = 360 - (index * seg + seg / 2) + jitter;
    rot += 360 * 5 + ((targetAngle - (rot % 360)) + 360) % 360;
    const dur = ms(4200);
    wheel.style.transition = `transform ${dur}ms cubic-bezier(.12,.75,.15,1)`;
    wheel.style.transform = `rotate(${rot}deg)`;
    await sleep(dur + 100);
    round.finish();
    setResult(view.querySelector('#mResult'), mult
      ? `${mult}× · <b>${payout - bet >= 0 ? '+' : ''}${fmt(payout - bet)}</b> ${gemIcon(16)}`
      : `Miss · <b>−${fmt(bet)}</b> ${gemIcon(16)}`, win ? 'win' : 'lose');
    if (mult >= 5) burst(view.querySelector('.wheel-wrap'));
    busy = false; view.querySelector('#mPlay').disabled = false;
  };
}

function burst(el, color = '#FACC15') {
  if (settings.reduceMotion) return;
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

/* =========================================================
   PET COLLECTION (egg hatching)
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

function hatch(view) {
  const g = GAMES.find((x) => x.id === 'hatch');
  const eggs = state.catalog.eggs;
  let sel = eggs[0].id;
  const pct = (p) => (p * 100).toFixed(p < 0.01 ? 1 : p < 0.1 ? 1 : 0) + '%';
  view.innerHTML = shell(g, `
    <div class="field"><span class="field-label">Choose an egg</span>
      <div class="egg-pick">${eggs.map((e) => `<button type="button" class="egg-opt ${e.id === sel ? 'active' : ''}" data-egg="${e.id}">${eggSVG(e.id)}<span><b>${e.name}</b>${gems(e.cost, { size: 13 })}</span></button>`).join('')}</div>
    </div>
    <div class="egg-odds" id="eggOdds"></div>
    <div class="hatch-btns">
      ${button('Hatch ×1', { size: 'lg', icon: 'egg', attrs: 'id="h1"' })}
      ${button('Hatch ×3', { variant: 'secondary', size: 'lg', attrs: 'id="h3"' })}
    </div>
    <p class="fine" id="capNote"></p>`, `
    <div class="hatch-stage" id="hStage"></div>`);
  const stage = view.querySelector('#hStage');
  function renderEgg() {
    const e = eggs.find((x) => x.id === sel);
    const ws = e.species.reduce((a, s) => a + s.weight, 0);
    view.querySelector('#eggOdds').innerHTML = `
      <div class="odds-rarity">${state.catalog.rarities.map((r, i) => `<span class="rc-${r.key}">${r.name} <b>${pct(e.odds[i])}</b></span>`).join('')}</div>`;
    stage.innerHTML = `
      <div class="egg-hero">${eggSVG(e.id, 'idle')}</div>
      <h3 class="egg-title">${e.name}</h3>
      <div class="egg-species">${e.species.map((s) => `<div class="egg-sp">
        <span class="egg-sp-art">${petSVG(s.id)}</span><b>${esc(s.name)}</b>
        <span class="muted">${Math.round((s.weight / ws) * 100)}%</span>${gems(s.base, { size: 12 })}
      </div>`).join('')}</div>
      <p class="fine center">Values shown are for a level-1 Huge. Titanic pets are worth 8× and Gargantuan 50×.</p>`;
    view.querySelector('#capNote').textContent = state.me ? `Inventory ${state.me.petCount}/${state.me.capacity}` : '';
    view.querySelector('#h1').querySelector('span').textContent = `Hatch ×1`;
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
    slots[i].innerHTML = `<div class="reveal-pet rv-${rarityKey(p.rarity)}" style="animation-delay:${i * 140}ms">
      <span class="rv-rays"></span>${petCard(p)}</div>`;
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
const RENDER = { rush, drops, clash, mystery, hatch };

export default async function games(view, [id]) {
  if (!id || !RENDER[id]) {
    view.innerHTML = `<div class="container page">
      <div class="page-head"><span class="kicker">Play</span><h1>Games</h1><p class="muted">Five luck-based games, all played with free virtual gems.</p></div>
      ${state.me ? `<div class="luck-wide card">${luckMeter()}</div>` : ''}
      <div class="games-grid">${GAMES.map((g) => gameCard(g)).join('')}</div>
    </div>`;
    return;
  }
  const cleanup = RENDER[id](view);
  view.querySelectorAll('[data-auth]').forEach((b) => b.onclick = () => window.dispatchEvent(new CustomEvent('br-auth', { detail: b.dataset.auth })));
  const unsub = subscribe((me) => {
    const slot = view.querySelector('.luck-slot');
    if (slot && me) slot.innerHTML = luckMeter();
  });
  return () => { unsub(); cleanup?.(); };
}

export { rarityChip };
