// v4 — «Большая карта»: грядки получают координаты тайлов, у игрока появляются участки огорода,
// купленные зоны, костюм героя; новая таблица decor; подброшенные ржавые ключи → тайлы.
// Число грядок игрока сохраняется (в т.ч. купленные за монеты и голоса).
const MAP = require('../config/map');

module.exports = add => add(4, 'map', ['players', 'plots', 'lying'], async q => {
  await q(`ALTER TABLE plots ADD COLUMN IF NOT EXISTS x INTEGER`);
  await q(`ALTER TABLE plots ADD COLUMN IF NOT EXISTS y INTEGER`);
  await q(`ALTER TABLE players ADD COLUMN IF NOT EXISTS parcels TEXT NOT NULL DEFAULT '[0,1]'`);
  await q(`ALTER TABLE players ADD COLUMN IF NOT EXISTS zones TEXT NOT NULL DEFAULT '[]'`);
  await q(`ALTER TABLE players ADD COLUMN IF NOT EXISTS costume TEXT NOT NULL DEFAULT 'default'`);
  await q(`CREATE TABLE IF NOT EXISTS decor(id SERIAL PRIMARY KEY, player_id INTEGER NOT NULL, item TEXT NOT NULL,
           x INTEGER NOT NULL, y INTEGER NOT NULL, rot INTEGER NOT NULL DEFAULT 0, created DOUBLE PRECISION NOT NULL)`);
  await q(`CREATE INDEX IF NOT EXISTS decor_player ON decor(player_id)`);

  const spots = MAP.defaultPlotSpots();
  const players = await q(`SELECT id, plots_free, plots_paid FROM players`);
  let moved = 0;
  for (const p of players.rows) {
    const n = Number(p.plots_free) + Number(p.plots_paid);
    const rows = await q(`SELECT idx FROM plots WHERE player_id=$1`, [p.id]);
    const have = new Set(rows.rows.map(r => Number(r.idx)));
    const parcels = new Set(MAP.GARDEN.start);
    for (let i = 0; i < n; i++) {
      const [x, y, parcel] = spots[i % spots.length];
      parcels.add(parcel);
      if (have.has(i)) await q(`UPDATE plots SET x=$3, y=$4 WHERE player_id=$1 AND idx=$2 AND x IS NULL`, [p.id, i, x, y]);
      else await q(`INSERT INTO plots(player_id, idx, x, y) VALUES($1,$2,$3,$4)`, [p.id, i, x, y]);
      moved++;
    }
    await q(`UPDATE players SET parcels=$2 WHERE id=$1`, [p.id, JSON.stringify([...parcels].sort((a, b) => a - b))]);
  }
  // ржавые ключи на газоне: старые координаты в пикселях → свободные тайлы травы у домика
  const lawn = [];
  for (let y = 7; y < 16; y++) for (let x = 1; x < 6; x++) if (MAP.tileAt(x, y) === '.') lawn.push([x, y]);
  const lying = await q(`SELECT id FROM lying`);
  for (const l of lying.rows) { const [x, y] = lawn[Number(l.id) % lawn.length]; await q(`UPDATE lying SET x=$2, y=$3 WHERE id=$1`, [l.id, x, y]); }
  return `грядок с координатами: ${moved}`;
});
