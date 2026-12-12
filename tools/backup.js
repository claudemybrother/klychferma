// Бэкап всей БД в JSON: npm run backup → backups/<дата>/<таблица>.json
// Работает и с DATABASE_URL (продакшен), и с локальной ./data.
// Восстановление при необходимости — вручную (INSERT из JSON) или из таблиц bak_v<N>_* внутри БД.
const fs = require('fs'), path = require('path');
const db = require('../src/db');
(async () => {
  await db.open();
  const dir = path.join(__dirname, '..', 'backups', new Date().toISOString().replace(/[:.]/g, '-'));
  fs.mkdirSync(dir, { recursive: true });
  const t = await db.query(`SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name`);
  for (const { table_name: name } of t.rows) {
    const r = await db.query(`SELECT * FROM ${name}`);
    fs.writeFileSync(path.join(dir, name + '.json'), JSON.stringify(r.rows, null, 1));
    console.log(`${name}: ${r.rows.length}`);
  }
  console.log('Бэкап: ' + dir);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
