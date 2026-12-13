// Событие «Лежал ключ»: спавн по таймеру, список видимых событий, атомарный «кто первый», статистика за неделю.
const C = require('./config');
const G = require('./game');
const { LYING: L } = require('./config/events');

const H = 3600e3;
// Кто на какой ферме и с какого момента (в памяти процесса; для ~50 игроков этого достаточно).
// Заполняется, когда игрок открывает свою ферму (/api/state) или чужую (/api/farm).
const presence = new Map();
function markPresence(pid, farmId) {
  const cur = presence.get(pid);
  if (!cur || cur.farm !== farmId) presence.set(pid, { farm: farmId, since: Date.now() });
}

function pickKey() {
  if (Math.random() < L.thatOneChance) return L.thatOne;
  const tot = L.rarity.reduce((s, [, w]) => s + w, 0); let x = Math.random() * tot, rar = 'common';
  for (const [r, w] of L.rarity) { if (x < w) { rar = r; break; } x -= w; }
  const pool = C.KEYS.filter(k => k.rarity === rar && k.fromSeeds !== false);
  return pool[Math.floor(Math.random() * pool.length)].id;
}

// Положить ключ на ферму случайного активного игрока. Возвращает событие или null.
async function spawn(q, { owner = null } = {}) {
  const now = Date.now();
  const act = Number((await q('SELECT COUNT(*) AS n FROM lying_events WHERE taken_by IS NULL AND expires > $1', [now])).rows[0].n);
  if (!owner && act >= L.maxActive) return null;
  let p;
  if (owner) p = await G.getPlayer(q, owner);
  else {
    const r = await q('SELECT id FROM players WHERE seen > $1 ORDER BY RANDOM() LIMIT 1', [now - L.activeHours * H]);
    if (!r.rows.length) return null;
    p = await G.getPlayer(q, r.rows[0].id);
  }
  if (!p) return null;
  let x, y; try { [x, y] = await G.freeLawnTile(q, p); } catch (e) { return null; }
  const key = pickKey();
  const r = await q(`INSERT INTO lying_events(owner,x,y,key,created,expires) VALUES($1,$2,$3,$4,$5,$6) RETURNING id`, [p.id, x, y, key, now, now + L.lifeMinutes * 60e3]);
  await q('INSERT INTO events(owner,actor,type,data,at) VALUES($1,NULL,$2,$3,$4)', [p.id, 'lying', JSON.stringify({ text: 'На твоей ферме лежал ключ! Беги, пока не утащили соседи.' }), now]);
  return { id: Number(r.rows[0].id), owner: p.id, x, y };
}

// Видимые игроку лежащие ключи: на своей ферме и на фермах соседей (друзей; если друзей нет — всех).
async function active(q, me, friendKids) {
  const now = Date.now();
  const r = await q(`SELECT e.id, e.owner, e.x, e.y, e.expires, p.name, p.kid FROM lying_events e JOIN players p ON p.id=e.owner
                     WHERE e.taken_by IS NULL AND e.expires > $1 ORDER BY e.id`, [now]);
  const set = friendKids && friendKids.length ? new Set(friendKids) : null;
  return r.rows.filter(e => Number(e.owner) === me.id || !set || set.has(e.kid))
    .map(e => ({ id: Number(e.id), owner: Number(e.owner), ownerName: e.name, x: Number(e.x), y: Number(e.y), expires: Number(e.expires), mine: Number(e.owner) === me.id }));
}

async function claim(q, me, id) {
  const now = Date.now();
  const ev = (await q('SELECT * FROM lying_events WHERE id=$1', [Number(id)])).rows[0];
  if (!ev) G.fail('Такого ключа нет');
  if (ev.taken_by !== null && ev.taken_by !== undefined) G.fail('Кто-то оказался быстрее!');
  if (Number(ev.expires) <= now) G.fail('Опоздал — ключ уже кто-то подобрал… или он просто исчез');
  // защита от скриптов: игрок должен быть на этой ферме хотя бы minOnFarmSec
  const pr = presence.get(me.id);
  if (!pr || pr.farm !== Number(ev.owner)) G.fail('Сначала дойди до этой фермы');
  if (now - pr.since < L.minOnFarmSec * 1000) G.fail('Ключник ещё не добежал');
  // атомарно: побеждает только первый UPDATE
  const won = await q(`UPDATE lying_events SET taken_by=$2, taken_at=$3 WHERE id=$1 AND taken_by IS NULL AND expires > $3 RETURNING key`, [ev.id, me.id, now]);
  if (!won.rows.length) G.fail('Кто-то оказался быстрее!');
  const key = won.rows[0].key, k = C.KEY_BY_ID[key];
  await G.invAdd(q, me.id, 'key:' + key, 1);
  const had = await q('SELECT 1 FROM collection WHERE player_id=$1 AND key=$2', [me.id, key]);
  await q(`INSERT INTO collection(player_id,key,first_at,count) VALUES($1,$2,$3,1) ON CONFLICT(player_id,key) DO UPDATE SET count = collection.count + 1`, [me.id, key, now]);
  const levelUp = G.addXp(me, 15);
  (me._brag = me._brag || []).push({ event: 'lying', data: { key } });
  await require('./mechanics').track(q, me, 'lying');
  if (Number(ev.owner) !== me.id)
    await q('INSERT INTO events(owner,actor,type,data,at) VALUES($1,$2,$3,$4,$5)', [ev.owner, me.id, 'lying', JSON.stringify({ text: `${me.name} нашёл ключ на твоей ферме: ${k.name}` }), now]);
  return { key, rarity: k.rarity, newKey: !had.rows.length, thatOne: key === L.thatOne, xp: 15, levelUp };
}

// Статистика за 7 дней — готовый текст для поста в Telegram-канал.
async function weekText(q, now = Date.now()) {
  const from = now - 7 * 24 * H;
  const r = await q(`SELECT p.name, COUNT(*) AS n, SUM(CASE WHEN e.key=$2 THEN 1 ELSE 0 END) AS legend,
                       STRING_AGG(e.key, ',') AS keys
                     FROM lying_events e JOIN players p ON p.id=e.taken_by WHERE e.taken_at >= $1 GROUP BY p.name ORDER BY n DESC, p.name`, [from, L.thatOne]);
  const tot = await q(`SELECT COUNT(*) AS n, SUM(CASE WHEN taken_by IS NULL THEN 1 ELSE 0 END) AS lost FROM lying_events WHERE created >= $1`, [from]);
  const d = t => new Date(t).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
  const lines = [`🗝 Лежал ключ — итоги недели (${d(from)}–${d(now)})`, ''];
  if (!r.rows.length) lines.push('На этой неделе ключи лежали, но никто их не подобрал. Внимательнее, ключники!');
  r.rows.forEach((x, i) => {
    const medal = ['🥇', '🥈', '🥉'][i] || `${i + 1}.`;
    const best = (x.keys || '').split(',').map(id => C.KEY_BY_ID[id]).filter(Boolean)
      .sort((a, b) => C.RARITY_ORDER.indexOf(b.rarity) - C.RARITY_ORDER.indexOf(a.rarity))[0];
    lines.push(`${medal} ${x.name} — ${x.n} ${plural(Number(x.n), 'ключ', 'ключа', 'ключей')}` +
      (Number(x.legend) ? ' (в том числе «Тот самый ключ, который лежал»!)' : best ? ` (лучший: ${best.name})` : ''));
  });
  const t = tot.rows[0];
  lines.push('', `Всего лежало: ${Number(t.n)}, никто не подобрал: ${Number(t.lost || 0)}.`, '#лежалключ #ключевойогород');
  return lines.join('\n');
}
function plural(n, a, b, c) { n = Math.abs(n) % 100; const n1 = n % 10; return n > 10 && n < 20 ? c : n1 > 1 && n1 < 5 ? b : n1 === 1 ? a : c; }

// Таймер: раз в tickSec с вероятностью perDay/(тиков в сутках) кладём ключ.
function startScheduler(db, locked) {
  const ticks = 86400 / L.tickSec;
  return setInterval(() => {
    if (Math.random() >= L.perDay / ticks) return;
    locked(() => db.tx(q => spawn(q))).then(e => { if (e) console.log(`Лежал ключ: ферма #${e.owner}, тайл ${e.x},${e.y}`); }).catch(e => console.error('lying spawn', e));
  }, L.tickSec * 1000);
}

module.exports = { markPresence, spawn, active, claim, weekText, startScheduler, presence };
