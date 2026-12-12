// v5 — механики этапа 4: гномы, металлоискатель, сундуки, задания и серия входов, обмен; костюмы героя.
module.exports = add => add(5, 'mechanics', ['players'], async q => {
  for (const col of ['gnome_until DOUBLE PRECISION NOT NULL DEFAULT 0', 'gnome_last DOUBLE PRECISION NOT NULL DEFAULT 0', 'dig_at DOUBLE PRECISION NOT NULL DEFAULT 0',
    'chest_at DOUBLE PRECISION NOT NULL DEFAULT 0', 'login_day INTEGER NOT NULL DEFAULT 0', 'streak INTEGER NOT NULL DEFAULT 0', `costumes TEXT NOT NULL DEFAULT '["default"]'`])
    await q(`ALTER TABLE players ADD COLUMN IF NOT EXISTS ${col}`);
  await q(`CREATE TABLE IF NOT EXISTS chests(id SERIAL PRIMARY KEY, player_id INTEGER NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL,
           lock_key TEXT NOT NULL, tier TEXT NOT NULL, created DOUBLE PRECISION NOT NULL, opened INTEGER NOT NULL DEFAULT 0)`);
  await q(`CREATE INDEX IF NOT EXISTS chests_player ON chests(player_id)`);
  await q(`CREATE TABLE IF NOT EXISTS quests(player_id INTEGER NOT NULL, day INTEGER NOT NULL, slot INTEGER NOT NULL, qid TEXT NOT NULL,
           progress INTEGER NOT NULL DEFAULT 0, claimed INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(player_id, day, slot))`);
  await q(`CREATE TABLE IF NOT EXISTS trades(id SERIAL PRIMARY KEY, from_id INTEGER NOT NULL, to_id INTEGER NOT NULL, give_item TEXT NOT NULL,
           want_key TEXT NOT NULL, status TEXT NOT NULL, created DOUBLE PRECISION NOT NULL)`);
  await q(`CREATE INDEX IF NOT EXISTS trades_to ON trades(to_id, status)`);
});
