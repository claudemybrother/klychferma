// v9 — мини-игры: сессии взлома замков и состояние рыбалки (наживка, заброс, счётчик улова).
const { FISHING } = require('../config/minigames');
module.exports = add => add(9, 'minigames', ['players'], async q => {
  await q(`CREATE TABLE IF NOT EXISTS lockpicks(id SERIAL PRIMARY KEY, player_id INTEGER NOT NULL, chest_id INTEGER NOT NULL,
           pins TEXT NOT NULL, pos TEXT NOT NULL, done TEXT NOT NULL, started DOUBLE PRECISION NOT NULL, moves INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL)`);
  await q(`CREATE INDEX IF NOT EXISTS lockpicks_player ON lockpicks(player_id, state)`);
  await q(`CREATE TABLE IF NOT EXISTS fishing(player_id INTEGER PRIMARY KEY, bait INTEGER NOT NULL DEFAULT ${Number(FISHING.baitMax)},
           bait_at DOUBLE PRECISION NOT NULL DEFAULT 0, cast_data TEXT, caught INTEGER NOT NULL DEFAULT 0)`);
});
