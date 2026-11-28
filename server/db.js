import { createClient } from '@libsql/client';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/*
 * Database: libSQL (SQLite-compatible).
 *  - Production: set TURSO_DATABASE_URL (libsql://…) and TURSO_AUTH_TOKEN → hosted Turso database.
 *  - Local dev:  nothing to set → file data/bloxyrolls.db (or DB_PATH; ':memory:' for tests).
 */
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const remoteUrl = process.env.TURSO_DATABASE_URL;
let url = remoteUrl;
if (!url) {
  const path = process.env.DB_PATH || join(root, 'data', 'bloxyrolls.db');
  if (path === ':memory:') url = ':memory:';
  else { mkdirSync(dirname(path), { recursive: true }); url = 'file:' + path; }
}
export const isRemote = !!remoteUrl;
const client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
// Local files: a dedicated connection for write transactions. (libsql's transaction()
// opens a new file connection each time and leaks its handles, so locally we use
// plain BEGIN/COMMIT on this connection instead; the queue below keeps them serial.)
const writer = isRemote ? null : createClient({ url });

const SCHEMA = `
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
CREATE TABLE IF NOT EXISTS game_state (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game    TEXT NOT NULL,
  data    TEXT NOT NULL,
  PRIMARY KEY (user_id, game)
);
CREATE TABLE IF NOT EXISTS chat (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body       TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
`;

/** Resolves once the schema exists. Await before serving requests. */
export const ready = (async () => {
  if (!isRemote && url !== ':memory:') await client.execute('PRAGMA journal_mode = WAL');
  await client.executeMultiple(SCHEMA);
  if (writer) await writer.execute('PRAGMA busy_timeout = 5000');
})();

const plain = (rs) => rs.rows.map((r) => Object.fromEntries(rs.columns.map((c, i) => [c, r[i]])));

/** Query helpers bound to an executor (the client, or an open transaction). */
function helpers(ex) {
  const exec = (sql, args) => ex.execute({ sql, args });
  return {
    one: async (sql, ...args) => plain(await exec(sql, args))[0],
    all: async (sql, ...args) => plain(await exec(sql, args)),
    run: async (sql, ...args) => {
      const r = await exec(sql, args);
      return { changes: r.rowsAffected, lastInsertRowid: r.lastInsertRowid == null ? null : Number(r.lastInsertRowid) };
    },
  };
}

/** Non-transactional queries (reads, single statements). */
export const db = helpers(client);

/*
 * Write transactions. They're queued in-process so balance changes from one
 * server never interleave, and each runs as a real database transaction:
 * if fn throws, everything it did is rolled back.
 */
let queue = Promise.resolve();
export function tx(fn) {
  const job = queue.then(writer ? () => localTx(fn) : async () => {
    const t = await client.transaction('write');
    try {
      const out = await fn(helpers(t));
      await t.commit();
      return out;
    } catch (e) {
      await t.rollback().catch(() => {});
      throw e;
    } finally {
      t.close();
    }
  });
  queue = job.catch(() => {});
  return job;
}

async function localTx(fn) {
  await writer.execute('BEGIN IMMEDIATE');
  try {
    const out = await fn(helpers(writer));
    await writer.execute('COMMIT');
    return out;
  } catch (e) {
    await writer.execute('ROLLBACK').catch(() => {});
    throw e;
  }
}

export function close() { client.close(); writer?.close(); }
