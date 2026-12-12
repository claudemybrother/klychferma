// v2 — «Семена вместо ключей».
// • заготовки «seed:<id ключа>» в инвентаре → семена по таблице MIGRATE_V2_SEEDS;
// • каждая посаженная грядка → такое же семя в инвентарь, грядка освобождается;
// • ключи (key:*), коллекция, монеты, опыт, уровень, покупки не трогаются;
// • новые колонки: скрытый ролл исхода, удобрение, ночные семена, счётчик гарантии.
const { MIGRATE_V2_SEEDS, KEY_BY_ID } = require('../config');

module.exports = add => add(2, 'seeds', ['players', 'plots', 'inventory'], async q => {
  for (const col of [
    'seed TEXT', 'roll_r DOUBLE PRECISION', 'roll_k DOUBLE PRECISION', 'fert INTEGER NOT NULL DEFAULT 0',
    'spring_near INTEGER NOT NULL DEFAULT 0', 'night INTEGER NOT NULL DEFAULT 0', 'tz INTEGER NOT NULL DEFAULT 180', 'out_key TEXT',
  ]) await q(`ALTER TABLE plots ADD COLUMN IF NOT EXISTS ${col}`);
  await q(`ALTER TABLE players ADD COLUMN IF NOT EXISTS pity INTEGER NOT NULL DEFAULT 0`);
  await q(`ALTER TABLE players ADD COLUMN IF NOT EXISTS tz INTEGER NOT NULL DEFAULT 180`);

  const give = async (pid, keyId, n) => {
    const [seed, per] = MIGRATE_V2_SEEDS[keyId] || ['plain', 1];
    await q(`INSERT INTO inventory(player_id,item,qty) VALUES($1,$2,$3)
             ON CONFLICT(player_id,item) DO UPDATE SET qty = inventory.qty + EXCLUDED.qty`, [pid, 'seed:' + seed, per * n]);
  };
  // посаженные грядки (старая колонка key — какой ключ рос)
  const planted = await q(`SELECT player_id, idx, key FROM plots WHERE key IS NOT NULL AND seed IS NULL`);
  for (const r of planted.rows) await give(r.player_id, r.key, 1);
  await q(`UPDATE plots SET key=NULL, planted_at=NULL, grow_ms=NULL, boost_ms=0, self_watered=0, nb_watered=0, yield=0, taken=0, fx_done=0 WHERE key IS NOT NULL AND seed IS NULL`);
  // старые заготовки
  const old = await q(`SELECT player_id, item, qty FROM inventory WHERE item LIKE 'seed:%'`);
  let conv = 0;
  for (const r of old.rows) {
    const id = r.item.slice(5);
    if (!KEY_BY_ID[id]) continue;                 // уже семя нового вида
    await q(`DELETE FROM inventory WHERE player_id=$1 AND item=$2`, [r.player_id, r.item]);
    await give(r.player_id, id, Number(r.qty));
    conv++;
  }
  return `грядок→семена: ${planted.rows.length}, стопок заготовок→семена: ${conv}`;
});
