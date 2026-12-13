// Версионные миграции БД. Запускаются при старте сервера (src/db.js → run()).
// Правила:
//  • номер версии только растёт; применённая версия пишется в schema_version;
//  • перед каждой миграцией делается бэкап затронутых таблиц ВНУТРИ той же БД:
//    bak_v<версия>_<таблица> (переживает хостинги, которые стирают диск);
//  • миграция идёт одной транзакцией: либо вся, либо никак;
//  • повторный запуск безопасен: применённая версия пропускается, бэкап не перезаписывается.
const MIGRATIONS = [];
const add = (version, name, backup, up) => MIGRATIONS.push({ version, name, backup, up });

// v1 — исходная схема (создаётся в db.js). Миграция-«отметка», ничего не меняет.
add(1, 'baseline', [], async () => {});

// Последующие версии подключаются из отдельных файлов, чтобы этот список оставался коротким.
require('./migrations/v2-seeds')(add);
require('./migrations/v3-rate')(add);
require('./migrations/v4-map')(add);
require('./migrations/v5-mechanics')(add);
require('./migrations/v6-lying')(add);
require('./migrations/v7-themes')(add);
require('./migrations/v8-social')(add);
require('./migrations/v9-minigames')(add);
require('./migrations/v10-weather')(add);
require('./migrations/v11-achievements')(add);
require('./migrations/v12-clans')(add);
require('./migrations/v13-farmweek')(add);

async function tableExists(q, name) {
  const r = await q(`SELECT 1 FROM information_schema.tables WHERE table_name=$1`, [name]);
  return r.rows.length > 0;
}

async function run(db, log = console.log) {
  await db.query(`CREATE TABLE IF NOT EXISTS schema_version(version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied DOUBLE PRECISION NOT NULL)`);
  const done = new Set((await db.query('SELECT version FROM schema_version')).rows.map(r => Number(r.version)));
  // свежая БД: игроков нет — бэкапы не нужны
  const fresh = !done.size && Number((await db.query('SELECT COUNT(*) AS n FROM players')).rows[0].n) === 0;
  for (const m of MIGRATIONS.sort((a, b) => a.version - b.version)) {
    if (done.has(m.version)) continue;
    await db.tx(async q => {
      const again = await q('SELECT 1 FROM schema_version WHERE version=$1', [m.version]);
      if (again.rows.length) return;
      if (!fresh) {
        for (const t of m.backup) {
          const bak = `bak_v${m.version}_${t}`;
          if (await tableExists(q, t) && !(await tableExists(q, bak))) await q(`CREATE TABLE ${bak} AS SELECT * FROM ${t}`);
        }
      }
      const info = await m.up(q, { fresh }) || '';
      await q('INSERT INTO schema_version(version,name,applied) VALUES($1,$2,$3)', [m.version, m.name, Date.now()]);
      log(`  миграция v${m.version} «${m.name}» применена${m.backup.length && !fresh ? ` (бэкап: bak_v${m.version}_*)` : ''}${info ? ' — ' + info : ''}`);
    });
  }
}

module.exports = { run, MIGRATIONS };
