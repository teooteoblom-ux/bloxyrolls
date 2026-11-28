# BloxyRolls

A free-to-play gaming platform built on **virtual gems only**. Gems and pets are fictional, have no monetary value, and can't be bought, sold, withdrawn, traded or transferred.

## Run it

Requires Node.js 22.5 or newer. The only dependency is `@libsql/client` (SQLite / Turso).

```bash
npm install        # once
npm start          # http://localhost:3000  (PORT=8080 npm start to change)
npm run seed       # optional: adds labelled DEMO players to the leaderboard
npm test           # economy + validation tests
```

Behind HTTPS in production, set `COOKIE_SECURE=1` (or have your proxy send `X-Forwarded-Proto: https`).
Locally the database lives in `data/bloxyrolls.db` (override with `DB_PATH`). Online it uses Turso (see below).

## Put it online for free (Render + Turso)

The site runs on Render's free plan. Player data is stored in a free [Turso](https://turso.tech) database, so restarts and redeploys don't erase it. Free Render sites sleep after about 15 minutes without visitors, and the next visit takes 30–60 seconds to wake them.

**1. Create the database (Turso)**
1. Sign up at [turso.tech](https://turso.tech) (GitHub sign-in works).
2. Create a database named `bloxyrolls`. Choose the location closest to Render's Oregon region (AWS us-west-2 / Oregon) if it's offered.
3. On the database page, copy the **URL** (it starts with `libsql://`).
4. Create a **token** for the database and copy it. Treat it like a password: don't share it or commit it.

**2. Create the site (Render)**
1. Sign up at [render.com](https://render.com) with GitHub.
2. Choose **New → Blueprint**, then pick the `bloxyrolls` repository. Give Render access to it if asked.
3. When Render asks for the values, paste the URL into `TURSO_DATABASE_URL` and the token into `TURSO_AUTH_TOKEN`.
4. Click **Apply**. After a few minutes you'll get a public `https://bloxyrolls-xxxx.onrender.com` link. Every push to `main` redeploys automatically.

The server creates its tables on first start. Optional: to add DEMO players, run this once from your own computer:
`TURSO_DATABASE_URL=... TURSO_AUTH_TOKEN=... npm run seed`

**Other hosts:** run `npm ci && npm start` with `PORT`, `COOKIE_SECURE=1`, `TRUST_PROXY=1` (behind HTTPS and a reverse proxy) and the two Turso variables. Without Turso variables it uses a local file (`data/bloxyrolls.db`, or `DB_PATH`), which needs persistent storage.

## Structure

```
server/
  index.js     HTTP server, routes, security headers, rate limits, static files
  auth.js      scrypt password hashing, session tokens (stored hashed), cookies
  db.js        libSQL/Turso connection, schema, transaction helper
  catalog.js   pets, eggs, upgrades, cosmetics, achievements, game tables (edit values here)
  games.js     Color Dice, Coinflip, Upgrader, Mines, Blackjack and egg hatching, all decided server-side
  players.js   levels, stats, achievements, round settlement, luck boost
  seed.js      demo leaderboard players
  test/        node:test suite
public/
  index.html, css/app.css      design system (tokens at the top of app.css)
  js/core.js                   API client, state, formatting, settings
  js/ui.js                     reusable components (buttons, modals, toasts, pet cards, counters…)
  js/art.js                    original SVG pets, logo, icons, game artwork
  js/pages/*.js                Home, Games (5 games + Eggs), Upgrades, Inventory, Leaderboard, Profile
```

## Rules worth knowing

- **Luck boost:** each losing streak gets a hidden trigger between 4 and 7 losses. Once reached, win chance is multiplied by 1.25 until the next win (`ECONOMY.pityBoost` in `catalog.js`).
- **House edge:** games return about 97–98% on average and eggs about 85%. Gems come in through the daily reward and the low-balance refill.
- **Games:** Color Dice (pick 1–5 of 6 colors, pays 0.97 × 6 / colors), Coinflip (1.96×), Upgrader (stake pets; win chance = 0.95 × stake value / target value), Mines (5×5, multiplier = 0.97 × fair odds, cash out any time; rounds survive a page refresh) and Blackjack (dealer stands on 17, blackjack pays 3:2, double on two cards, no split). The luck boost applies to every game except Blackjack. Eggs are hatched on their own page and don't count toward the luck streak.
- **Live chat:** players need level 2 to post. Messages are plain text up to 200 characters, links are blocked, and posting is rate-limited. There are no moderator tools yet.
- **The browser is never trusted:** the client sends only choices (bet, side, target). Balances, outcomes, upgrade prices, inventory and cosmetics unlocks are validated and decided by the server.

## Replacing artwork

Pets, eggs, the logo and game-card art are inline SVG in `public/js/art.js` and `public/js/pages/games.js` (`eggSVG`). To use image files instead, put them in `public/` and return an `<img>` from those functions.
