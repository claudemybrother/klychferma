// v10 — погода и торговец: погода, при которой посажена грядка (гроза/снег), и покупки у бродячего торговца.
module.exports = add => add(10, 'weather', ['plots'], async q => {
  await q('ALTER TABLE plots ADD COLUMN IF NOT EXISTS wx TEXT');
  await q(`CREATE TABLE IF NOT EXISTS merchant_buys(player_id INTEGER NOT NULL, visit_id INTEGER NOT NULL, idx INTEGER NOT NULL, n INTEGER NOT NULL DEFAULT 0,
           PRIMARY KEY(player_id, visit_id, idx))`);
});
