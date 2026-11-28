/* =========================================================
   BloxyRolls – demo game logic (virtual credits only)
   ========================================================= */

/* ---------- CONFIG: tweak game rules here ---------- */
const CONFIG = {
  startBalance: 1000,      // credits a new player starts with
  refillAmount: 1000,      // "+ Free Credits" amount
  pityMin: 4,              // luck boost triggers after this many losses in a row...
  pityMax: 7,              // ...up to this many (picked at random per streak)
  boostMultiplier: 1.25,   // win chance × 1.25 (= +25%) while the boost is active
  maxWinChance: 0.97,      // cap so a boosted bet is never a guaranteed win
};

/* ---------- IMAGES: drop files in /images and set paths ----------
   Any key left empty keeps its striped placeholder.            */
const IMAGES = {
  "logo": "",            // e.g. "images/logo.png"
  "hero-banner": "",     // 1600×500
  "card-coinflip": "",   // ~440×300
  "card-dice": "",
  "card-mines": "",
  "icon-coinflip": "",   // 64×64
  "icon-dice": "",
  "icon-mines": "",
  "coin-heads": "",      // square, round artwork
  "coin-tails": "",
  "tile-gem": "",        // square
  "tile-mine": "",
};

/* ---------- RNG (cryptographically secure) ---------- */
function rng() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] / 4294967296; // [0,1)
}
const randInt = (min, max) => min + Math.floor(rng() * (max - min + 1));

/* ---------- state + storage ---------- */
const STORE_KEY = "bloxyrolls_v1";
function freshState() {
  return {
    balance: CONFIG.startBalance,
    lossStreak: 0,
    pityThreshold: randInt(CONFIG.pityMin, CONFIG.pityMax),
    stats: { bets: 0, wins: 0, wagered: 0, profit: 0 },
    history: [],
  };
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY));
    if (s && typeof s.balance === "number") return s;
  } catch (e) {}
  return freshState();
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
}
let state = load();

/* ---------- luck boost ---------- */
const isBoosted = () => state.lossStreak >= state.pityThreshold;
function winChance(base) {
  return isBoosted() ? Math.min(base * CONFIG.boostMultiplier, CONFIG.maxWinChance) : base;
}

/* record a finished bet. payout = credits returned (0 on loss) */
function settle(game, bet, payout, boosted) {
  const win = payout > 0;
  const wasBoosted = isBoosted();
  if (win) {
    state.lossStreak = 0;
    state.pityThreshold = randInt(CONFIG.pityMin, CONFIG.pityMax);
    state.stats.wins++;
  } else {
    state.lossStreak++;
  }
  state.balance += payout;
  state.stats.bets++;
  state.stats.wagered += bet;
  state.stats.profit += payout - bet;
  state.history.unshift({ game, bet, mult: bet ? payout / bet : 0, payout, boosted });
  state.history = state.history.slice(0, 15);
  save();
  render();
  if (!wasBoosted && isBoosted()) toast("🍀 Luck Boost activated! +25% win chance until your next win.", true);
  return win;
}

function takeBet(inputId) {
  const el = document.getElementById(inputId);
  const bet = Math.floor(Number(el.value));
  if (!bet || bet < 1) { toast("Enter a bet of at least 1."); return null; }
  if (bet > state.balance) { toast("Not enough credits. Grab some free ones!"); return null; }
  state.balance -= bet;
  render();
  return bet;
}

/* ---------- UI helpers ---------- */
const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(n).toLocaleString();
let toastTimer;
function toast(msg, gold) {
  const t = $("toast");
  t.textContent = msg;
  t.className = "toast show" + (gold ? " gold" : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.className = "toast"), 3200);
}
function setResult(id, text, win) {
  const r = $(id);
  r.textContent = text;
  r.className = "result " + (win == null ? "" : win ? "win" : "lose");
}

function render() {
  $("balance").textContent = fmt(state.balance);
  const s = state.stats;
  $("stBets").textContent = fmt(s.bets);
  $("stWins").textContent = fmt(s.wins);
  $("stWagered").textContent = fmt(s.wagered);
  const p = $("stProfit");
  p.textContent = (s.profit >= 0 ? "+" : "") + fmt(s.profit);
  p.style.color = s.profit >= 0 ? "var(--win)" : "var(--lose)";

  // luck meter: fills toward the max possible trigger (threshold stays hidden)
  const boosted = isBoosted();
  $("luckbar").classList.toggle("boosted", boosted);
  $("luckText").textContent = `Loss streak: ${state.lossStreak}`;
  $("luckFill").style.width = boosted ? "100%" : Math.min(100, (state.lossStreak / CONFIG.pityMax) * 100) + "%";
  $("luckBadge").textContent = boosted ? "🍀 +25% BOOST ACTIVE" : "Boost inactive";

  // odds displays
  $("cfChance").textContent = (winChance(0.5) * 100).toFixed(2) + "%";
  updateDiceOdds();

  // history
  const rows = $("betRows");
  if (!state.history.length) {
    rows.innerHTML = '<tr class="empty"><td colspan="5">No bets yet. Pick a game.</td></tr>';
  } else {
    rows.innerHTML = state.history.map((h) => `
      <tr>
        <td>${h.game}</td>
        <td>${fmt(h.bet)}</td>
        <td>${h.mult.toFixed(2)}×</td>
        <td class="${h.payout > 0 ? "pos" : "neg"}">${h.payout > 0 ? "+" + fmt(h.payout) : "-" + fmt(h.bet)}</td>
        <td>${h.boosted ? '<span class="boost-tag">BOOST</span>' : "–"}</td>
      </tr>`).join("");
  }
}

/* ---------- placeholder images ---------- */
function applyImages(root = document) {
  root.querySelectorAll(".ph[data-img]").forEach((el) => {
    const src = IMAGES[el.dataset.img];
    if (src) { el.style.backgroundImage = `url("${src}")`; el.classList.add("has-img"); }
  });
}

/* ---------- routing ---------- */
const VIEWS = ["home", "coinflip", "dice", "mines"];
function show(view) {
  if (!VIEWS.includes(view)) view = "home";
  VIEWS.forEach((v) => $("view-" + v).classList.toggle("active", v === view));
  document.querySelectorAll("[data-view]").forEach((a) => {
    if (a.closest(".topnav") || a.classList.contains("side-link")) a.classList.toggle("active", a.dataset.view === view);
  });
  window.scrollTo({ top: 0 });
}
window.addEventListener("hashchange", () => show(location.hash.slice(1)));

/* bet modifiers */
document.querySelectorAll("[data-mod]").forEach((b) => b.addEventListener("click", () => {
  const el = $(b.dataset.target);
  let v = Math.floor(Number(el.value)) || 1;
  if (b.dataset.mod === "half") v = Math.max(1, Math.floor(v / 2));
  if (b.dataset.mod === "double") v = v * 2;
  if (b.dataset.mod === "max") v = state.balance;
  el.value = Math.max(1, Math.min(v, Math.max(1, Math.floor(state.balance))));
}));

$("refillBtn").addEventListener("click", () => {
  state.balance += CONFIG.refillAmount;
  save(); render();
  toast(`+${fmt(CONFIG.refillAmount)} free demo credits`);
});
$("resetBtn").addEventListener("click", () => {
  if (minesRound) return toast("Finish your Mines round first.");
  if (!confirm("Reset balance, stats and history?")) return;
  state = freshState(); save(); render();
});

/* =========================================================
   COINFLIP
   ========================================================= */
let cfSide = "heads", cfBusy = false, cfRot = 0;
document.querySelectorAll(".pick").forEach((p) => p.addEventListener("click", () => {
  document.querySelectorAll(".pick").forEach((x) => x.classList.remove("active"));
  p.classList.add("active");
  cfSide = p.dataset.side;
}));

$("cfPlay").addEventListener("click", () => {
  if (cfBusy) return;
  const bet = takeBet("cfBet");
  if (bet == null) return;
  cfBusy = true; $("cfPlay").disabled = true;
  setResult("cfResult", "Flipping…");

  const boosted = isBoosted();
  const win = rng() < winChance(0.5);
  const landed = win ? cfSide : (cfSide === "heads" ? "tails" : "heads");

  // spin: at least 5 full turns, ending on the right face
  const coin = $("coin");
  const target = landed === "tails" ? 180 : 0;
  cfRot += 1800 + ((target - (cfRot % 360) + 360) % 360);
  coin.style.transition = "transform 1.6s cubic-bezier(.2,.7,.2,1)";
  coin.style.transform = `rotateY(${cfRot}deg)`;

  setTimeout(() => {
    const payout = win ? bet * 2 : 0;
    settle("Coinflip", bet, payout, boosted);
    setResult("cfResult", win ? `${landed.toUpperCase()}! You won ${fmt(payout)}` : `${landed.toUpperCase()}. You lost ${fmt(bet)}`, win);
    cfBusy = false; $("cfPlay").disabled = false;
  }, 1650);
});

/* =========================================================
   DICE  (roll under target, fair payout = 1 / base chance)
   ========================================================= */
let diBusy = false;
function updateDiceOdds() {
  const t = Number($("diTarget").value);
  const base = t / 100;
  $("diTargetLbl").textContent = t;
  $("diChance").textContent = (winChance(base) * 100).toFixed(2) + "%";
  $("diPayout").textContent = (1 / base).toFixed(2) + "×";
  $("diWinZone").style.width = t + "%";
}
$("diTarget").addEventListener("input", updateDiceOdds);

$("diPlay").addEventListener("click", () => {
  if (diBusy) return;
  const bet = takeBet("diBet");
  if (bet == null) return;
  diBusy = true; $("diPlay").disabled = true;

  const t = Number($("diTarget").value);
  const base = t / 100;
  const boosted = isBoosted();
  const win = rng() < winChance(base);
  // show a roll consistent with the outcome
  const roll = win ? rng() * t : t + rng() * (100 - t);

  let ticks = 0;
  const spin = setInterval(() => {
    $("diNumber").textContent = (rng() * 100).toFixed(2);
    if (++ticks > 12) {
      clearInterval(spin);
      $("diNumber").textContent = roll.toFixed(2);
      $("diMarker").style.left = roll + "%";
      const payout = win ? Math.floor(bet / base) : 0;
      settle("Dice", bet, payout, boosted);
      setResult("diResult", win ? `Rolled ${roll.toFixed(2)}. You won ${fmt(payout)}` : `Rolled ${roll.toFixed(2)}. You lost ${fmt(bet)}`, win);
      diBusy = false; $("diPlay").disabled = false;
    }
  }, 50);
});

/* =========================================================
   MINES  (5×5, outcome decided per click; fair multiplier)
   ========================================================= */
const TILES = 25;
let minesRound = null; // { bet, mines, revealed:Set, mult, boosted }

for (let m = 1; m <= 24; m++) {
  const o = document.createElement("option");
  o.value = m; o.textContent = m + (m === 1 ? " mine" : " mines");
  if (m === 3) o.selected = true;
  $("miCount").appendChild(o);
}

function buildGrid() {
  const g = $("minesGrid");
  g.innerHTML = "";
  for (let i = 0; i < TILES; i++) {
    const b = document.createElement("button");
    b.className = "tile"; b.dataset.i = i; b.disabled = !minesRound;
    b.addEventListener("click", () => clickTile(i, b));
    g.appendChild(b);
  }
}
const gemHTML = () => IMAGES["tile-gem"] ? '<div class="ph has-img" data-img="tile-gem"></div>' : "💎";
const mineHTML = () => IMAGES["tile-mine"] ? '<div class="ph has-img" data-img="tile-mine"></div>' : "💣";

function updateMinesInfo() {
  if (!minesRound) { $("miMult").textContent = "1.00×"; $("miNext").textContent = "–"; return; }
  const r = TILES - minesRound.revealed.size, m = minesRound.mines;
  $("miMult").textContent = minesRound.mult.toFixed(2) + "×";
  $("miNext").textContent = r > m ? (minesRound.mult * r / (r - m)).toFixed(2) + "×" : "–";
  $("miCash").textContent = minesRound.revealed.size
    ? `Cash out ${fmt(Math.floor(minesRound.bet * minesRound.mult))}` : "Cash out";
  $("miCash").disabled = minesRound.revealed.size === 0;
}

$("miPlay").addEventListener("click", () => {
  const bet = takeBet("miBet");
  if (bet == null) return;
  minesRound = { bet, mines: Number($("miCount").value), revealed: new Set(), mult: 1, boosted: isBoosted() };
  $("miPlay").classList.add("hidden");
  $("miCash").classList.remove("hidden");
  $("miCount").disabled = true;
  setResult("miResult", "Pick a tile…");
  buildGrid(); updateMinesInfo();
});

function clickTile(i, el) {
  if (!minesRound || minesRound.revealed.has(i)) return;
  const r = TILES - minesRound.revealed.size, m = minesRound.mines;
  const base = (r - m) / r;
  const p = minesRound.boosted ? Math.min(base * CONFIG.boostMultiplier, CONFIG.maxWinChance) : base;
  if (rng() < p) {
    minesRound.revealed.add(i);
    minesRound.mult *= r / (r - m);
    el.classList.add("gem"); el.innerHTML = gemHTML(); el.disabled = true;
    applyImages(el);
    if (minesRound.revealed.size === TILES - m) return cashOut(); // board cleared
    updateMinesInfo();
  } else {
    el.classList.add("mine"); el.innerHTML = mineHTML(); applyImages(el);
    endMines(false, i);
  }
}

function cashOut() {
  if (!minesRound || !minesRound.revealed.size) return;
  endMines(true);
}
$("miCash").addEventListener("click", cashOut);

function endMines(won, hitIndex) {
  const { bet, mines, revealed, mult, boosted } = minesRound;
  const payout = won ? Math.floor(bet * mult) : 0;
  // reveal remaining mines at random among unopened tiles (for display)
  const closed = [...Array(TILES).keys()].filter((k) => !revealed.has(k) && k !== hitIndex);
  for (let k = closed.length - 1; k > 0; k--) { const j = randInt(0, k); [closed[k], closed[j]] = [closed[j], closed[k]]; }
  const extraMines = new Set(closed.slice(0, won ? mines : mines - 1));
  document.querySelectorAll(".tile").forEach((t) => {
    const k = Number(t.dataset.i);
    t.disabled = true;
    if (revealed.has(k) || k === hitIndex) return;
    t.classList.add("dim");
    t.innerHTML = extraMines.has(k) ? mineHTML() : gemHTML();
  });
  applyImages($("minesGrid"));
  minesRound = null;
  settle("Mines", bet, payout, boosted);
  setResult("miResult", won ? `Cashed out ${mult.toFixed(2)}×: +${fmt(payout)}` : `Boom! You lost ${fmt(bet)}`, won);
  $("miPlay").classList.remove("hidden");
  $("miCash").classList.add("hidden");
  $("miCount").disabled = false;
  updateMinesInfo();
}

/* ---------- init ---------- */
applyImages();
buildGrid();
render();
show(location.hash.slice(1) || "home");
