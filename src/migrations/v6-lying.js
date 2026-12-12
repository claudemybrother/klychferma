// v6 — событие «Лежал ключ»: история всех выпавших ключей (кто нашёл, когда).
module.exports = add => add(6, 'lying-key', [], async q => {
  await q(`CREATE TABLE IF NOT EXISTS lying_events(id SERIAL PRIMARY KEY, owner INTEGER NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL,
           key TEXT NOT NULL, created DOUBLE PRECISION NOT NULL, expires DOUBLE PRECISION NOT NULL,
           taken_by INTEGER, taken_at DOUBLE PRECISION)`);
  await q(`CREATE INDEX IF NOT EXISTS lying_events_active ON lying_events(expires)`);
  await q(`CREATE INDEX IF NOT EXISTS lying_events_taken ON lying_events(taken_at)`);
});
