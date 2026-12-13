// Достижения: счётчики, проверка, награды, медали в профиле, титулы. Всё решает сервер.
const C = require('./config');
const { ACHIEVEMENTS, ACH_BY_ID, ACH_TIERS, MEDALS_MAX } = require('./config/achievements');
const { TITLES } = require('./config/titles');

const jsonList = s => { try { const v = JSON.parse(s || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
const byStat = {};
for (const a of ACHIEVEMENTS) if (a.stat) (byStat[a.stat] = byStat[a.stat] || []).push(a);

async function unlockedSet(q, p) {
  if (!p._achSet) p._achSet = new Set((await q('SELECT ach FROM achievements WHERE player_id=$1', [p.id])).rows.map(r => r.ach));
  return p._achSet;
}
async function unlock(q, p, a) {
  const set = await unlockedSet(q, p);
  if (set.has(a.id)) return;
  set.add(a.id);
  await q('INSERT INTO achievements(player_id,ach,at) VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [p.id, a.id, Date.now()]);
  const G = require('./game'), r = a.reward || {}, got = {};
  if (r.coins) { p.coins += r.coins; got.coins = r.coins; }
  if (r.seeds) { got.seeds = {}; for (const [id, n] of Object.entries(r.seeds)) { await G.invAdd(q, p.id, 'seed:' + id, n); got.seeds[id] = n; } }
  if (r.decor) { await G.invAdd(q, p.id, 'decor:' + r.decor, 1); got.decor = r.decor; }
  if (r.title) { const t = jsonList(p.titles); if (!t.includes(r.title)) t.push(r.title); p.titles = JSON.stringify(t); if (!p.title_sel) p.title_sel = r.title; got.title = r.title; }
  // медаль — сама встаёт в профиль, если там есть место
  const m = jsonList(p.medals); if (m.length < MEDALS_MAX) { m.push(a.id); p.medals = JSON.stringify(m); }
  (p._ach = p._ach || []).push({ id: a.id, name: a.name, desc: a.desc, tier: a.tier, icon: a.icon, reward: got });
  if (a.tier !== 'bronze' || a.hidden) (p._brag = p._brag || []).push({ event: 'medal', data: { name: a.name } });   // бронзой не хвастаемся (кроме скрытых)
}
// счётчик от событий игры (вызывается из Mech.track)
async function bump(q, p, stat, n = 1) {
  if (!p || !n || !p.id) return;
  const r = await q(`INSERT INTO player_stats(player_id,stat,n) VALUES($1,$2,$3) ON CONFLICT(player_id,stat) DO UPDATE SET n = player_stats.n + $3 RETURNING n`, [p.id, stat, n]);
  const v = Number(r.rows[0].n);
  for (const a of byStat[stat] || []) if (v >= a.goal) await unlock(q, p, a);
}
// вычисляемые достижения: уровень, коллекция, особые ключи, серия входов
async function computed(q, p) {
  const col = new Set((await q('SELECT key FROM collection WHERE player_id=$1', [p.id])).rows.map(r => r.key));
  return {
    level: p.level, collection: col.size, streak: p.streak || 0,
    has: a => (col.has(a.key) ? 1 : 0), hasAll: a => a.keys.filter(k => col.has(k)).length,
  };
}
const valueOf = (a, cv, stats) => a.stat ? (stats[a.stat] || 0) : typeof cv[a.check] === 'function' ? cv[a.check](a) : (cv[a.check] || 0);
async function afterRequest(q, p) {
  const set = await unlockedSet(q, p);
  const todo = ACHIEVEMENTS.filter(a => a.check && !set.has(a.id));
  if (!todo.length) return;
  const cv = await computed(q, p);
  for (const a of todo) if (valueOf(a, cv, {}) >= a.goal) await unlock(q, p, a);
}
// экран достижений
async function list(q, p) {
  const set = await unlockedSet(q, p), cv = await computed(q, p);
  const stats = Object.fromEntries((await q('SELECT stat, n FROM player_stats WHERE player_id=$1', [p.id])).rows.map(r => [r.stat, Number(r.n)]));
  const at = Object.fromEntries((await q('SELECT ach, at FROM achievements WHERE player_id=$1', [p.id])).rows.map(r => [r.ach, Number(r.at)]));
  return {
    tiers: ACH_TIERS, medalsMax: MEDALS_MAX, medals: jsonList(p.medals),
    titles: jsonList(p.titles).map(id => ({ id, name: (TITLES[id] || {}).name || id })), titleSel: p.title_sel || null,
    list: ACHIEVEMENTS.map(a => {
      const got = set.has(a.id), secret = a.hidden && !got;
      return { id: a.id, tier: a.tier, hidden: !!a.hidden, got, at: at[a.id] || null,
        name: secret ? '???' : a.name, desc: secret ? 'Скрытое достижение. Как получить — догадайся сам 🙂' : a.desc, icon: secret ? null : a.icon,
        progress: secret ? null : Math.min(a.goal, valueOf(a, cv, stats)), goal: secret ? null : a.goal, reward: secret ? null : a.reward };
    }),
  };
}
async function setMedals(q, p, ids) {
  const G = require('./game');
  if (!Array.isArray(ids)) G.fail('Выбери медали');
  const set = await unlockedSet(q, p), clean = [...new Set(ids.map(String))].filter(id => ACH_BY_ID[id]);
  if (clean.length > MEDALS_MAX) G.fail(`Можно выставить не больше ${MEDALS_MAX} медалей`);
  if (clean.some(id => !set.has(id))) G.fail('Эту медаль ты ещё не заработал');
  p.medals = JSON.stringify(clean);
  return { medals: clean };
}
async function setTitle(q, p, id) {
  const G = require('./game');
  if (id && !jsonList(p.titles).includes(id)) G.fail('Этого титула у тебя нет');
  p.title_sel = id || null;
  return { title: p.title_sel };
}
// медали для профиля/подсказки (публично)
const medalsOf = p => jsonList(p.medals).map(id => ACH_BY_ID[id]).filter(Boolean).map(a => ({ id: a.id, name: a.name, tier: a.tier, icon: a.icon }));

module.exports = { bump, afterRequest, list, setMedals, setTitle, medalsOf };
