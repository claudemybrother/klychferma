// Список покупок: npm run purchases  (берёт DATABASE_URL или локальную ./data)
const db = require('../src/db');
(async () => {
  await db.open();
  const r = await db.query(`SELECT pu.id, pu.created, pu.status, pu.item, pu.price, pu.kid, p.name, pu.detail
                            FROM purchases pu LEFT JOIN players p ON p.id=pu.player_id ORDER BY pu.id DESC LIMIT 200`);
  console.table(r.rows.map(x => ({ id: x.id, время: new Date(Number(x.created)).toLocaleString('ru-RU'), статус: x.status,
    товар: x.item, голосов: x.price, kid: x.kid, игрок: x.name })));
  const s = await db.query(`SELECT status, COUNT(*) AS n, SUM(price) AS votes FROM purchases GROUP BY status`);
  console.table(s.rows);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
