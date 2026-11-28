import { randomInt } from 'node:crypto';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const R48 = 2 ** 48 - 1;
/** Cryptographically secure float in [0, 1). */
export const rng = () => randomInt(0, R48) / R48;
/** Secure integer in [a, b] inclusive. */
export const randInt = (a, b) => randomInt(a, b + 1);
/** Index chosen by weight. */
export function weighted(weights) {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < weights.length; i++) if ((r -= weights[i]) < 0) return i;
  return weights.length - 1;
}

/** Simple fixed-window rate limiter. */
export function limiter(max, windowMs) {
  const hits = new Map();
  setInterval(() => {
    const t = Date.now();
    for (const [k, v] of hits) if (v.reset < t) hits.delete(k);
  }, windowMs).unref();
  return (key) => {
    const t = Date.now();
    let h = hits.get(key);
    if (!h || h.reset < t) hits.set(key, (h = { n: 0, reset: t + windowMs }));
    if (++h.n > max) throw new HttpError(429, 'Slow down a little and try again in a moment.');
  };
}
