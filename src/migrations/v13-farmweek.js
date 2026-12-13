// v13 — «Ферма недели»: лайки за неделю, победители (Зал славы), титул на неделю.
module.exports = add => add(13, 'farmweek', ['players'], async q => {
  await q(`CREATE TABLE IF NOT EXISTS farm_likes(week INTEGER NOT NULL, liker INTEGER NOT NULL, target INTEGER NOT NULL, at DOUBLE PRECISION NOT NULL, PRIMARY KEY(week, liker, target))`);
  await q('CREATE INDEX IF NOT EXISTS farm_likes_target ON farm_likes(week, target)');
  await q(`CREATE TABLE IF NOT EXISTS farm_week(week INTEGER PRIMARY KEY, player_id INTEGER, likes INTEGER NOT NULL DEFAULT 0, decided DOUBLE PRECISION NOT NULL)`);
  await q('ALTER TABLE players ADD COLUMN IF NOT EXISTS fw_until DOUBLE PRECISION NOT NULL DEFAULT 0');
});
