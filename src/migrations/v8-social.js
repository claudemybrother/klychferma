// v8 — посты на стену и приглашения: код приглашения, кто пригласил, лимит постов, предложения «похвастаться».
module.exports = add => add(8, 'social', ['players'], async q => {
  for (const col of ['invite_code TEXT', 'invited_by INTEGER', 'invite_rewarded INTEGER NOT NULL DEFAULT 0', 'brag_day INTEGER NOT NULL DEFAULT 0', 'brag_count INTEGER NOT NULL DEFAULT 0'])
    await q(`ALTER TABLE players ADD COLUMN IF NOT EXISTS ${col}`);
  await q(`CREATE UNIQUE INDEX IF NOT EXISTS players_invite_code ON players(invite_code)`);
  await q(`CREATE INDEX IF NOT EXISTS players_invited_by ON players(invited_by)`);
  await q(`CREATE TABLE IF NOT EXISTS brag_offers(id SERIAL PRIMARY KEY, player_id INTEGER NOT NULL, event TEXT NOT NULL, data TEXT,
           created DOUBLE PRECISION NOT NULL, used INTEGER NOT NULL DEFAULT 0)`);
});
