// Хранилище: Postgres, если задан DATABASE_URL (как в reference, для хостинга),
// иначе встроенный PGlite (настоящий Postgres в WASM) в папке ./data — для локального запуска.
const path = require('path');

let impl = null;

async function open() {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = require('pg');
    const pool = new Pool({ connectionString: url, max: 5, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false } });
    impl = {
      kind: 'postgres',
      query: (sql, p) => pool.query(sql, p),
      async tx(fn) {
        const c = await pool.connect();
        try { await c.query('BEGIN'); const r = await fn((s, p) => c.query(s, p)); await c.query('COMMIT'); return r; }
        catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; }
        finally { c.release(); }
      },
    };
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    const dir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
    const db = new PGlite(dir === ':memory:' ? undefined : dir);
    await db.waitReady;
    impl = {
      kind: 'pglite (' + dir + ')',
      query: (sql, p) => db.query(sql, p),
      tx: fn => db.transaction(t => fn((s, p) => t.query(s, p))),
    };
  }
  await migrate();
  return impl;
}

// Все числа-времена храним в DOUBLE PRECISION (мс), чтобы pg и PGlite отдавали обычные number.
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS players(
    id SERIAL PRIMARY KEY,
    kid TEXT UNIQUE NOT NULL,            -- id пользователя в Калтенте (или dev-...)
    mid_hash TEXT,                       -- sha256 проверенного marketing_id
    name TEXT NOT NULL, av TEXT,
    coins INTEGER NOT NULL DEFAULT 0, xp INTEGER NOT NULL DEFAULT 0, level INTEGER NOT NULL DEFAULT 1,
    plots_free INTEGER NOT NULL DEFAULT 6, plots_paid INTEGER NOT NULL DEFAULT 0,
    tutorial INTEGER NOT NULL DEFAULT 0, plants INTEGER NOT NULL DEFAULT 0, harvests INTEGER NOT NULL DEFAULT 0,
    frame_until DOUBLE PRECISION NOT NULL DEFAULT 0,
    trinkets TEXT NOT NULL DEFAULT '[]',
    grease_day INTEGER NOT NULL DEFAULT 0,
    created DOUBLE PRECISION NOT NULL, seen DOUBLE PRECISION NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions(th TEXT PRIMARY KEY, player_id INTEGER NOT NULL, created DOUBLE PRECISION NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS plots(
    player_id INTEGER NOT NULL, idx INTEGER NOT NULL,
    key TEXT, planted_at DOUBLE PRECISION, grow_ms DOUBLE PRECISION, boost_ms DOUBLE PRECISION NOT NULL DEFAULT 0,
    self_watered INTEGER NOT NULL DEFAULT 0, nb_watered INTEGER NOT NULL DEFAULT 0,
    yield INTEGER NOT NULL DEFAULT 0, taken INTEGER NOT NULL DEFAULT 0, fx_done INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY(player_id, idx))`,
  `CREATE TABLE IF NOT EXISTS inventory(player_id INTEGER NOT NULL, item TEXT NOT NULL, qty INTEGER NOT NULL, PRIMARY KEY(player_id, item))`,
  `CREATE TABLE IF NOT EXISTS collection(player_id INTEGER NOT NULL, key TEXT NOT NULL, first_at DOUBLE PRECISION NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(player_id, key))`,
  // журнал: и социальные события (видны хозяину), и служебные (harvest — для будущего недельного рейтинга)
  `CREATE TABLE IF NOT EXISTS events(id SERIAL PRIMARY KEY, owner INTEGER NOT NULL, actor INTEGER, type TEXT NOT NULL, data TEXT, at DOUBLE PRECISION NOT NULL, seen INTEGER NOT NULL DEFAULT 0)`,
  `CREATE INDEX IF NOT EXISTS events_owner ON events(owner, id)`,
  // дневные лимиты соц-действий: actor сделал type по отношению к target в день day
  `CREATE TABLE IF NOT EXISTS actions(actor INTEGER NOT NULL, target INTEGER NOT NULL, type TEXT NOT NULL, day INTEGER NOT NULL, at DOUBLE PRECISION NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS actions_day ON actions(actor, day, type)`,
  `CREATE TABLE IF NOT EXISTS lying(id SERIAL PRIMARY KEY, owner INTEGER NOT NULL, actor INTEGER NOT NULL, at DOUBLE PRECISION NOT NULL, x DOUBLE PRECISION NOT NULL, y DOUBLE PRECISION NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS purchases(
    id SERIAL PRIMARY KEY, player_id INTEGER NOT NULL, kid TEXT, item TEXT NOT NULL, price INTEGER NOT NULL,
    signature TEXT UNIQUE NOT NULL, sig_time DOUBLE PRECISION, status TEXT NOT NULL, detail TEXT,
    created DOUBLE PRECISION NOT NULL, updated DOUBLE PRECISION NOT NULL)`,
];

async function migrate() {
  for (const s of SCHEMA) await impl.query(s);
  await require('./migrations').run({ query: (s, p) => impl.query(s, p), tx: fn => impl.tx(fn) });
}

module.exports = {
  open,
  query: (s, p) => impl.query(s, p),
  tx: fn => impl.tx(fn),
  kind: () => impl && impl.kind,
};
