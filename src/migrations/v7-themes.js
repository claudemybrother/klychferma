// v7 — темы ферм и табличка с названием фермы.
module.exports = add => add(7, 'themes', ['players'], async q => {
  await q(`ALTER TABLE players ADD COLUMN IF NOT EXISTS theme TEXT NOT NULL DEFAULT 'village'`);
  await q(`ALTER TABLE players ADD COLUMN IF NOT EXISTS themes TEXT NOT NULL DEFAULT '["village"]'`);
  await q(`ALTER TABLE players ADD COLUMN IF NOT EXISTS farm_sign TEXT NOT NULL DEFAULT ''`);
});
