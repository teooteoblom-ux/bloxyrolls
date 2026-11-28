import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const file = process.env.DB_PATH || join(root, 'data', 'bloxyrolls.db');
if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });

export const db = new DatabaseSync(file);

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 3000;

CREATE TABLE IF NOT EXISTS users (
  id             INTEGER PRIMARY KEY,
  username       TEXT NOT NULL UNIQUE COLLATE NOCASE,
  pass_hash      TEXT NOT NULL,
  created_at     INTEGER NOT NULL,
  gems           INTEGER NOT NULL DEFAULT 0 CHECK (gems >= 0),
  xp             INTEGER NOT NULL DEFAULT 0,
  games_played   INTEGER NOT NULL DEFAULT 0,
  wins           INTEGER NOT NULL DEFAULT 0,
  gems_earned    INTEGER NOT NULL DEFAULT 0,
  wagered        INTEGER NOT NULL DEFAULT 0,
  biggest_win    INTEGER NOT NULL DEFAULT 0,
  loss_streak    INTEGER NOT NULL DEFAULT 0,
  pity_threshold INTEGER NOT NULL DEFAULT 5,
  best_rarity    INTEGER NOT NULL DEFAULT 0,
  last_daily     INTEGER NOT NULL DEFAULT 0,
  last_refill    INTEGER NOT NULL DEFAULT 0,
  avatar_species TEXT NOT NULL DEFAULT 'nebula_cat',
  avatar_color   TEXT NOT NULL DEFAULT 'violet',
  banner         TEXT NOT NULL DEFAULT 'nebula',
  badge          TEXT,
  aura           INTEGER NOT NULL DEFAULT 0,
  bio            TEXT NOT NULL DEFAULT '',
  is_bot         INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS pets (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  species    TEXT NOT NULL,
  rarity     INTEGER NOT NULL,
  level      INTEGER NOT NULL,
  value      INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS pets_user ON pets(user_id);

CREATE TABLE IF NOT EXISTS upgrades (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key     TEXT NOT NULL,
  level   INTEGER NOT NULL,
  PRIMARY KEY (user_id, key)
);

CREATE TABLE IF NOT EXISTS rounds (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game       TEXT NOT NULL,
  bet        INTEGER NOT NULL,
  payout     INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS rounds_user ON rounds(user_id, id);
`);

/** Run fn inside a write transaction; rolls back on any thrown error. */
export function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

export const one = (sql, ...p) => db.prepare(sql).get(...p);
export const all = (sql, ...p) => db.prepare(sql).all(...p);
export const run = (sql, ...p) => db.prepare(sql).run(...p);
