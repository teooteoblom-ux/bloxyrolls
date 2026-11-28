import { settings } from './core.js';

/** Subtle drifting lights behind the page. Pauses when hidden or disabled. */
export function startParticles(canvas) {
  const ctx = canvas.getContext('2d');
  let w, h, dpr, parts = [], raf = 0;
  const colors = ['139,92,246', '59,130,246', '196,181,253', '250,204,21'];
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = canvas.width = innerWidth * dpr;
    h = canvas.height = innerHeight * dpr;
    canvas.style.width = innerWidth + 'px';
    canvas.style.height = innerHeight + 'px';
    const n = Math.round(Math.min(60, (innerWidth * innerHeight) / 26000));
    parts = Array.from({ length: n }, () => ({
      x: Math.random() * w, y: Math.random() * h, r: (Math.random() * 1.6 + 0.4) * dpr,
      vx: (Math.random() - 0.5) * 0.12 * dpr, vy: -(Math.random() * 0.18 + 0.04) * dpr,
      a: Math.random() * 0.5 + 0.15, c: colors[Math.random() < 0.06 ? 3 : Math.floor(Math.random() * 3)],
      t: Math.random() * Math.PI * 2,
    }));
  }
  function frame() {
    ctx.clearRect(0, 0, w, h);
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy; p.t += 0.01;
      if (p.y < -10) { p.y = h + 10; p.x = Math.random() * w; }
      if (p.x < -10) p.x = w + 10; else if (p.x > w + 10) p.x = -10;
      const a = p.a * (0.6 + 0.4 * Math.sin(p.t));
      ctx.beginPath();
      ctx.fillStyle = `rgba(${p.c},${a})`;
      ctx.shadowColor = `rgba(${p.c},${a})`;
      ctx.shadowBlur = 8 * dpr;
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    raf = requestAnimationFrame(frame);
  }
  function sync() {
    cancelAnimationFrame(raf);
    const on = settings.particles && !document.hidden;
    canvas.style.opacity = settings.particles ? 1 : 0;
    if (!on) return;
    if (settings.reduceMotion) { frame(); cancelAnimationFrame(raf); return; } // single static frame
    raf = requestAnimationFrame(frame);
  }
  resize();
  addEventListener('resize', () => { resize(); sync(); });
  document.addEventListener('visibilitychange', sync);
  addEventListener('br-settings', sync);
  sync();
}
