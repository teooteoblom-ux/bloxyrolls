# BloxyRolls

A free-to-play gaming platform built on **virtual gems only**. Gems and pets are fictional, have no monetary value, and can't be bought, sold, withdrawn, traded or transferred.

## Run it

Requires Node.js 22.5 or newer. There are no npm dependencies; it uses Node's built-in HTTP server and SQLite.

```bash
npm start          # http://localhost:3000  (PORT=8080 npm start to change)
npm run seed       # optional: adds labelled DEMO players to the leaderboard
npm test           # economy + validation tests
```

Behind HTTPS in production, set `COOKIE_SECURE=1` (or have your proxy send `X-Forwarded-Proto: https`).
The database lives in `data/bloxyrolls.db` (override with `DB_PATH`).

## Structure

```
server/
  index.js     HTTP server, routes, security headers, rate limits, static files
  auth.js      scrypt password hashing, session tokens (stored hashed), cookies
  db.js        SQLite schema + transaction helper
  catalog.js   pets, eggs, upgrades, cosmetics, achievements, game tables (edit values here)
  games.js     all game outcomes; decided server-side inside a DB transaction
  players.js   levels, stats, achievements, round settlement, luck boost
  seed.js      demo leaderboard players
  test/        node:test suite
public/
  index.html, css/app.css      design system (tokens at the top of app.css)
  js/core.js                   API client, state, formatting, settings
  js/ui.js                     reusable components (buttons, modals, toasts, pet cards, counters…)
  js/art.js                    original SVG pets, logo, icons, game artwork
  js/pages/*.js                Home, Games (5 games), Upgrades, Inventory, Leaderboard, Profile
```

## Rules worth knowing

- **Luck boost:** each losing streak gets a hidden trigger between 4 and 7 losses. Once reached, win chance is multiplied by 1.25 until the next win (`ECONOMY.pityBoost` in `catalog.js`).
- **House edge:** games return about 97–98% on average and eggs about 85%. Gems come in through the daily reward and the low-balance refill.
- **The browser is never trusted:** the client sends only choices (bet, side, target). Balances, outcomes, upgrade prices, inventory and cosmetics unlocks are validated and decided by the server.

## Replacing artwork

Pets, eggs, the logo and game-card art are inline SVG in `public/js/art.js` and `public/js/pages/games.js` (`eggSVG`). To use image files instead, put them in `public/` and return an `<img>` from those functions.
