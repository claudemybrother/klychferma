// v11 — достижения: счётчики событий, полученные достижения, медали в профиле и титулы.
// Прошлые заслуги частично переносятся: посадки — из players.plants, сборы — из players.harvests (по одному ключу за сбор, нижняя оценка).
module.exports = add => add(11, 'achievements', ['players'], async q => {
  await q('CREATE TABLE IF NOT EXISTS player_stats(player_id INTEGER NOT NULL, stat TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(player_id, stat))');
  await q('CREATE TABLE IF NOT EXISTS achievements(player_id INTEGER NOT NULL, ach TEXT NOT NULL, at DOUBLE PRECISION NOT NULL, PRIMARY KEY(player_id, ach))');
  for (const col of [`medals TEXT NOT NULL DEFAULT '[]'`, `titles TEXT NOT NULL DEFAULT '[]'`, 'title_sel TEXT'])
    await q(`ALTER TABLE players ADD COLUMN IF NOT EXISTS ${col}`);
  await q(`INSERT INTO player_stats(player_id, stat, n) SELECT id, 'plant', plants FROM players WHERE plants > 0 ON CONFLICT DO NOTHING`);
  await q(`INSERT INTO player_stats(player_id, stat, n) SELECT id, 'harvest', harvests FROM players WHERE harvests > 0 ON CONFLICT DO NOTHING`);
});
