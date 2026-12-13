// v12 — связки (кланы): связки, участники, заявки/приглашения, общий склад с журналом, очки и задания недели.
module.exports = add => add(12, 'clans', ['players'], async q => {
  await q(`CREATE TABLE IF NOT EXISTS clans(id SERIAL PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL, icon TEXT NOT NULL, descr TEXT NOT NULL DEFAULT '',
           head_id INTEGER NOT NULL, created DOUBLE PRECISION NOT NULL, coins INTEGER NOT NULL DEFAULT 0)`);
  await q('CREATE UNIQUE INDEX IF NOT EXISTS clans_name_key ON clans(name_key)');
  await q(`CREATE TABLE IF NOT EXISTS clan_members(player_id INTEGER PRIMARY KEY, clan_id INTEGER NOT NULL, role TEXT NOT NULL, joined DOUBLE PRECISION NOT NULL)`);
  await q('CREATE INDEX IF NOT EXISTS clan_members_clan ON clan_members(clan_id)');
  await q(`CREATE TABLE IF NOT EXISTS clan_requests(clan_id INTEGER NOT NULL, player_id INTEGER NOT NULL, kind TEXT NOT NULL, by_id INTEGER, at DOUBLE PRECISION NOT NULL,
           PRIMARY KEY(clan_id, player_id))`);
  await q(`CREATE TABLE IF NOT EXISTS clan_storage(clan_id INTEGER NOT NULL, item TEXT NOT NULL, qty INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(clan_id, item))`);
  await q(`CREATE TABLE IF NOT EXISTS clan_log(id SERIAL PRIMARY KEY, clan_id INTEGER NOT NULL, player_id INTEGER, action TEXT NOT NULL, item TEXT, qty INTEGER, at DOUBLE PRECISION NOT NULL)`);
  await q('CREATE INDEX IF NOT EXISTS clan_log_clan ON clan_log(clan_id, id)');
  await q(`CREATE TABLE IF NOT EXISTS clan_week(clan_id INTEGER NOT NULL, week INTEGER NOT NULL, points INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(clan_id, week))`);
  await q(`CREATE TABLE IF NOT EXISTS clan_quests(clan_id INTEGER NOT NULL, week INTEGER NOT NULL, qid TEXT NOT NULL, progress INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(clan_id, week, qid))`);
  await q(`CREATE TABLE IF NOT EXISTS clan_claims(clan_id INTEGER NOT NULL, week INTEGER NOT NULL, qid TEXT NOT NULL, player_id INTEGER NOT NULL, PRIMARY KEY(week, qid, player_id))`);
  await q('ALTER TABLE players ADD COLUMN IF NOT EXISTS clan_id INTEGER');
  await q(`CREATE TABLE IF NOT EXISTS clan_take(player_id INTEGER NOT NULL, day INTEGER NOT NULL, items INTEGER NOT NULL DEFAULT 0, coins INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(player_id, day))`);
});
