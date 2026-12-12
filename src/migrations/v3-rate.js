// v3 — «Ключевая ставка»: накопленное соседями повышение цены продажи (доля, 0.3 = +30%).
module.exports = add => add(3, 'key-rate', ['players'], async q => {
  await q(`ALTER TABLE players ADD COLUMN IF NOT EXISTS rate_raise DOUBLE PRECISION NOT NULL DEFAULT 0`);
});
