// Мини-игры: взлом замка отмычкой и рыбалка. Всё решает сервер:
//  • взлом — высоты штифтов знает только сервер, клиент получает лишь «дрожь»/«щелчок» в ответ на ход;
//  • рыбалка — сервер назначает время поклёвки и окно подсечки, бросает лут.
const crypto = require('crypto');
const C = require('./config');
const G = require('./game');
const Mech = require('./mechanics');
const M2 = require('./config/mechanics');
const { LOCKPICK, FISHING, JUNK } = require('./config/minigames');

const fail = G.fail;
const MIN = 60e3;
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const rndf = (a, b) => a + Math.random() * (b - a);
const pickW = list => { const tot = list.reduce((s, [w]) => s + w, 0); let x = Math.random() * tot; for (const [w, v] of list) { if (x < w) return v; x -= w; } return list[list.length - 1][1]; };

// =====================================================================
//  Отмычки и взлом
// =====================================================================
async function buyPick(q, p, n = 1) {
  n = Math.max(1, Math.min(10, Math.floor(Number(n) || 1)));
  if (p.level < LOCKPICK.pick.level) fail(`Отмычки продают с ${LOCKPICK.pick.level} уровня`);
  const cost = LOCKPICK.pick.price * n;
  if (p.coins < cost) fail('Не хватает монет');
  p.coins -= cost;
  await G.invAdd(q, p.id, 'pick', n);
  return { picks: await G.invGet(q, p.id, 'pick'), cost };
}
// Мастерская: ржавые ключи или мусор из пруда → отмычка
async function craftPick(q, p) {
  if (!G.openZones(p).includes('workshop')) fail('Мастерская ещё закрыта');
  let need = LOCKPICK.recipe.rusty;
  const rows = (await q(`SELECT item, qty FROM inventory WHERE player_id=$1 AND qty>0 AND (item LIKE 'key:%:rusty' OR item LIKE 'junk:%') ORDER BY item LIKE 'junk:%' DESC, qty DESC`, [p.id])).rows;
  if (rows.reduce((s, r) => s + Number(r.qty), 0) < need) fail(`Нужно ${need} ржавых ключа или хлама из пруда`);
  for (const r of rows) { const take = Math.min(need, Number(r.qty)); await G.invAdd(q, p.id, r.item, -take); need -= take; if (!need) break; }
  await G.invAdd(q, p.id, 'pick', 1);
  await Mech.track(q, p, 'craft');
  return { picks: await G.invGet(q, p.id, 'pick') };
}

const pub = (s, extra = {}) => {
  const pos = JSON.parse(s.pos), set = JSON.parse(s.done);
  return { id: Number(s.id), chest: Number(s.chest_id), pins: pos.length, heights: LOCKPICK.heights, pos, set,
    timeLeft: Math.max(0, Math.round((Number(s.started) + LOCKPICK.timeSec * 1e3 - Date.now()) / 1e3)), movesLeft: Math.max(0, LOCKPICK.maxMoves - Number(s.moves)), ...extra };
};
async function session(q, p, id) {
  const r = await q(`SELECT * FROM lockpicks WHERE id=$1 AND player_id=$2 AND state='active'`, [Number(id), p.id]);
  const s = r.rows[0]; if (!s) fail('Взлом уже закончен');
  if (Date.now() > Number(s.started) + LOCKPICK.timeSec * 1e3 || Number(s.moves) >= LOCKPICK.maxMoves) {
    // не бросаем ошибку: иначе откатится транзакция и взлом останется «активным»
    await q(`UPDATE lockpicks SET state='lost' WHERE id=$1`, [s.id]);
    return { over: true, text: Number(s.moves) >= LOCKPICK.maxMoves ? 'Ходы кончились — замок заело' : 'Время вышло — замок заело' };
  }
  return s;
}
async function lockStart(q, p, chestId) {
  const r = await q('SELECT * FROM chests WHERE id=$1 AND player_id=$2 AND opened=0', [Number(chestId), p.id]);
  const c = r.rows[0]; if (!c) fail('Сундука уже нет');
  if (!G.inOpenZone(p, Number(c.x), Number(c.y))) fail('Эта зона ещё закрыта');
  if (await G.invGet(q, p.id, 'pick') < 1) fail('Нужна отмычка — купи в магазине или сделай в мастерской');
  await q(`UPDATE lockpicks SET state='quit' WHERE player_id=$1 AND state='active'`, [p.id]);
  const n = LOCKPICK.pinsByTier[c.tier] || 4;
  const pins = Array.from({ length: n }, () => crypto.randomInt(1, LOCKPICK.heights + 1));
  const ins = await q(`INSERT INTO lockpicks(player_id,chest_id,pins,pos,done,started,moves,state) VALUES($1,$2,$3,$4,$5,$6,0,'active') RETURNING *`,
    [p.id, c.id, JSON.stringify(pins), JSON.stringify(pins.map(() => 0)), JSON.stringify(pins.map(() => 0)), Date.now()]);
  return { lock: pub(ins.rows[0], { picks: await G.invGet(q, p.id, 'pick'), timeSec: LOCKPICK.timeSec }) };
}
// Ход: поставить штифт i на высоту h. Ответ — только ощущения: дрожь (рядом) и иногда щелчок (точно).
async function lockMove(q, p, id, pin, h) {
  const s = await session(q, p, id);
  if (s.over) return s;
  const pins = JSON.parse(s.pins), pos = JSON.parse(s.pos), done = JSON.parse(s.done);
  pin = Math.floor(Number(pin)); h = Math.floor(Number(h));
  if (!(pin >= 0 && pin < pins.length)) fail('Нет такого штифта');
  if (!(h >= 0 && h <= LOCKPICK.heights)) fail('Так высоко штифт не поднять');
  if (done[pin]) fail('Этот штифт уже встал на место');
  pos[pin] = h;
  await q('UPDATE lockpicks SET pos=$2, moves=moves+1 WHERE id=$1', [s.id, JSON.stringify(pos)]);
  const d = Math.abs(h - pins[pin]);
  const tremble = h > 0 && d <= 1;
  const click = h > 0 && d === 0 && Math.random() < LOCKPICK.clickChance;
  return { pin, tremble, click, lock: pub({ ...s, pos: JSON.stringify(pos), moves: Number(s.moves) + 1 }) };
}
// Зафиксировать штифт: верно — встаёт; неверно — падает вниз, отмычка может сломаться.
async function lockSet(q, p, id, pin) {
  const s = await session(q, p, id);
  if (s.over) return { ok: false, ...s };
  const pins = JSON.parse(s.pins), pos = JSON.parse(s.pos), done = JSON.parse(s.done);
  pin = Math.floor(Number(pin));
  if (!(pin >= 0 && pin < pins.length) || done[pin]) fail('Этот штифт не зафиксировать');
  const moves = Number(s.moves) + 1;
  if (pos[pin] === pins[pin]) {
    done[pin] = 1;
    if (done.every(Boolean)) {
      await q(`UPDATE lockpicks SET done=$2, moves=$3, state='won' WHERE id=$1`, [s.id, JSON.stringify(done), moves]);
      const c = (await q('SELECT * FROM chests WHERE id=$1 AND player_id=$2 AND opened=0', [s.chest_id, p.id])).rows[0];
      if (!c) fail('Сундука уже нет');
      await q('UPDATE chests SET opened=1 WHERE id=$1', [c.id]);
      const tier = M2.CHESTS.tiers.find(t => t[1] === c.tier);
      const got = await Mech.grant(q, p, Mech.fogLoot(tier[2]));
      await Mech.track(q, p, 'chest');
      await Mech.track(q, p, 'lockpick');
      return { ok: true, won: true, chest: Number(c.id), loot: got };
    }
    await q('UPDATE lockpicks SET done=$2, moves=$3 WHERE id=$1', [s.id, JSON.stringify(done), moves]);
    return { ok: true, pin, lock: pub({ ...s, done: JSON.stringify(done), moves }) };
  }
  pos[pin] = 0;
  const broke = Math.random() < LOCKPICK.breakChance;
  let picks = await G.invGet(q, p.id, 'pick');
  if (broke) { await G.invAdd(q, p.id, 'pick', -1); picks--; await Mech.track(q, p, 'pickbreak'); }
  const over = picks < 1;
  await q(`UPDATE lockpicks SET pos=$2, moves=$3, state=$4 WHERE id=$1`, [s.id, JSON.stringify(pos), moves, over ? 'lost' : 'active']);
  return { ok: false, pin, broke, picks, over, lock: pub({ ...s, pos: JSON.stringify(pos), moves }) };
}
async function lockQuit(q, p, id) {
  await q(`UPDATE lockpicks SET state='quit' WHERE id=$1 AND player_id=$2 AND state='active'`, [Number(id), p.id]);
  return {};
}

// =====================================================================
//  Рыбалка
// =====================================================================
async function fishRow(q, p) {
  let r = (await q('SELECT * FROM fishing WHERE player_id=$1', [p.id])).rows[0];
  if (!r) { await q('INSERT INTO fishing(player_id,bait,bait_at,cast_data,caught) VALUES($1,$2,$3,NULL,0)', [p.id, FISHING.baitMax, Date.now()]); r = { player_id: p.id, bait: FISHING.baitMax, bait_at: Date.now(), cast_data: null, caught: 0 }; }
  const f = { bait: Number(r.bait), baitAt: Number(r.bait_at), cast: r.cast_data ? JSON.parse(r.cast_data) : null, caught: Number(r.caught) };
  // ленивое восстановление наживки
  const step = FISHING.baitRegenMin * MIN, now = Date.now();
  if (f.bait >= FISHING.baitMax) f.baitAt = now;
  else { const k = Math.floor((now - f.baitAt) / step); if (k > 0) { f.bait = Math.min(FISHING.baitMax, f.bait + k); f.baitAt = f.bait >= FISHING.baitMax ? now : f.baitAt + k * step; } }
  return f;
}
const saveFish = (q, p, f) => q('UPDATE fishing SET bait=$2, bait_at=$3, cast_data=$4, caught=$5 WHERE player_id=$1', [p.id, f.bait, f.baitAt, f.cast ? JSON.stringify(f.cast) : null, f.caught]);
const fishPub = f => ({ bait: f.bait, baitMax: FISHING.baitMax, nextBait: f.bait >= FISHING.baitMax ? null : f.baitAt + FISHING.baitRegenMin * MIN, caught: f.caught });
async function fishState(q, p) { return fishPub(await fishRow(q, p)); }

async function fishCast(q, p) {
  if (!G.openZones(p).includes(FISHING.zone)) fail('Сначала открой Пруд-родник');
  const f = await fishRow(q, p);
  if (f.bait < 1) fail('Наживка кончилась — червяки подползут через ' + Math.ceil((f.baitAt + FISHING.baitRegenMin * MIN - Date.now()) / MIN) + ' мин');
  f.bait--;
  const now = Date.now();
  const wait = Math.round(rndf(FISHING.waitSec[0], FISHING.waitSec[1]) * 1e3);
  f.cast = { id: crypto.randomBytes(6).toString('hex'), bite: now + wait, win: rnd(FISHING.hookMs[0], FISHING.hookMs[1]) };
  await saveFish(q, p, f);
  return { cast: { id: f.cast.id, biteIn: wait }, fish: fishPub(f) };
}
async function fishHook(q, p, id) {
  const f = await fishRow(q, p);
  if (!f.cast || f.cast.id !== String(id || '')) fail('Удочка не заброшена');
  const c = f.cast, now = Date.now();
  f.cast = null;
  let res;
  if (now < c.bite) res = { caught: false, why: 'early', text: 'Рано! Поплавок даже не дёрнулся — рыба испугалась' };
  else if (now > c.bite + c.win + FISHING.lagMs) res = { caught: false, why: 'late', text: 'Сорвалась! Надо подсекать быстрее' };
  else {
    const loot = pickW(FISHING.loot);
    const out = {};
    if (loot.junk) { await G.invAdd(q, p.id, 'junk:' + loot.junk, 1); out.junk = loot.junk; await Mech.track(q, p, 'junk:' + loot.junk); }
    else if (loot.fishKey) {
      const k = C.KEY_BY_ID[loot.fishKey];
      await G.invAdd(q, p.id, 'key:' + k.id, 1);
      const had = await q('SELECT 1 FROM collection WHERE player_id=$1 AND key=$2', [p.id, k.id]);
      await q(`INSERT INTO collection(player_id,key,first_at,count) VALUES($1,$2,$3,1) ON CONFLICT(player_id,key) DO UPDATE SET count = collection.count + 1`, [p.id, k.id, Date.now()]);
      out.key = k.id; if (!had.rows.length) out.newKey = true;
      if (k.rarity === 'epic' || k.rarity === 'legendary') (p._brag = p._brag || []).push({ event: k.rarity, data: { key: k.id } });
    } else Object.assign(out, await Mech.grant(q, p, loot));
    const lv = G.addXp(p, FISHING.xp); if (lv) out.levelUp = lv;
    f.caught++;
    await Mech.track(q, p, 'fish');
    res = { caught: true, loot: out };
  }
  await saveFish(q, p, f);
  return { ...res, fish: fishPub(f) };
}
// Продажа мусора из пруда
async function sellJunk(q, p, id) {
  const j = JUNK[id]; if (!j) fail('Это не продать');
  const n = await G.invGet(q, p.id, 'junk:' + id);
  if (n < 1) fail('Такого хлама нет');
  await G.invAdd(q, p.id, 'junk:' + id, -n);
  p.coins += j.sell * n;
  return { coins: j.sell * n };
}

async function addBait(q, p, n) { const f = await fishRow(q, p); f.bait += n; await saveFish(q, p, f); }

module.exports = { addBait, buyPick, craftPick, lockStart, lockMove, lockSet, lockQuit, fishState, fishCast, fishHook, sellJunk };
