// Механики этапа 4: мастерская, гномы, металлоискатель, сундуки, задания + серия входов, обмен и подарки.
// Те же правила: всё на сервере, клиент присылает только «что сделать».
const crypto = require('crypto');
const C = require('./config');
const M = require('./config/mechanics');
const G = require('./game');

const { KEY_BY_ID, SEED_BY_ID, MAP, RARITY_ORDER } = C;
const fail = G.fail;
const H = 3600e3;
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
function weighted(list) { const tot = list.reduce((s, [, w]) => s + w, 0); let x = Math.random() * tot; for (const [v, w] of list) { if (x < w) return v; x -= w; } return list[list.length - 1][0]; }
// таблицы вида [[вес, что], …] (вес первым) → что
const pickW = list => weighted(list.map(([w, v]) => [v, w]));
const jsonList = G.jsonList;

// ---------- выдача награды/лута ----------
async function grant(q, p, r) {
  const out = {};
  if (r.coins !== undefined) { const c = Array.isArray(r.coins) ? rnd(r.coins[0], r.coins[1]) : r.coins; p.coins += c; out.coins = c; }
  if (r.xp) { out.levelUp = G.addXp(p, r.xp); out.xp = r.xp; }
  if (r.seeds) { out.seeds = {}; for (const [id, n] of Object.entries(r.seeds)) { await G.invAdd(q, p.id, 'seed:' + id, n); out.seeds[id] = n; } }
  if (r.seedPool) { const id = weighted(r.seedPool); await G.invAdd(q, p.id, 'seed:' + id, 1); out.seeds = { ...(out.seeds || {}), [id]: (out.seeds?.[id] || 0) + 1 }; }
  if (r.fert) { await G.invAdd(q, p.id, 'fert', r.fert); out.fert = r.fert; }
  if (r.keyRarity) {
    const rar = weighted(r.keyRarity), pool = C.KEYS.filter(k => k.rarity === rar && k.fromSeeds !== false);
    const k = pool[Math.floor(Math.random() * pool.length)];
    await G.invAdd(q, p.id, 'key:' + k.id + (r.rusty ? ':rusty' : ''), 1);
    out.key = k.id; out.rusty = !!r.rusty;
    const had = await q('SELECT 1 FROM collection WHERE player_id=$1 AND key=$2', [p.id, k.id]);
    await q(`INSERT INTO collection(player_id,key,first_at,count) VALUES($1,$2,$3,1) ON CONFLICT(player_id,key) DO UPDATE SET count = collection.count + 1`, [p.id, k.id, Date.now()]);
    if (!had.rows.length) out.newKey = true;
  }
  if (r.gnomeHours) { addGnome(p, r.gnomeHours); out.gnomeHours = r.gnomeHours; }
  if (r.label) out.label = r.label;
  return out;
}
// туман: сундуки еле видно, зато монет в них больше
function fogLoot(loot) {
  if (require('./weather').weatherAt() !== 'fog' || loot.coins === undefined) return loot;
  const k = require('./config/weather').WEATHER.fogChestCoinsMult, c = loot.coins;
  return { ...loot, coins: Array.isArray(c) ? [Math.round(c[0] * k), Math.round(c[1] * k)] : Math.round(c * k), label: loot.label || 'Туманный бонус: монет больше!' };
}
function requireZone(p, zone) { if (!G.openZones(p).includes(zone)) fail('Эта зона ещё закрыта'); }

// ---------- задания ----------
const dayOf = t => G.dayNum(t);
function questsFor(pid, day) {
  // детерминированно: перемешиваем пул по хэшу (игрок, день)
  const h = crypto.createHash('sha256').update(pid + ':' + day).digest();
  return [...M.QUESTS].map((qq, i) => [h[i % h.length] ^ (i * 37), qq]).sort((a, b) => a[0] - b[0]).map(x => x[1]).slice(0, M.QUESTS_PER_DAY);
}
async function ensureQuests(q, p) {
  const day = dayOf();
  const have = await q('SELECT slot FROM quests WHERE player_id=$1 AND day=$2', [p.id, day]);
  if (have.rows.length) return;
  const list = questsFor(p.id, day);
  for (let i = 0; i < list.length; i++) await q('INSERT INTO quests(player_id,day,slot,qid,progress,claimed) VALUES($1,$2,$3,$4,0,0)', [p.id, day, i, list[i].id]);
}
async function track(q, p, type, n = 1) {
  if (!p || !n) return;
  await require('./achievements').bump(q, p, type, n);      // счётчики достижений
  if (type.includes(':')) return;                             // детальные счётчики (sell:domofon …) — только для достижений
  await require('./clans').onTrack(q, p, type, n);           // очки и задания недели связки
  await ensureQuests(q, p);
  const rows = await q('SELECT slot, qid, progress FROM quests WHERE player_id=$1 AND day=$2 AND claimed=0', [p.id, dayOf()]);
  for (const r of rows.rows) {
    const def = M.QUESTS.find(x => x.id === r.qid);
    if (def && def.type === type && Number(r.progress) < def.n) await q('UPDATE quests SET progress=LEAST(progress+$4,$5) WHERE player_id=$1 AND day=$2 AND slot=$3', [p.id, dayOf(), r.slot, n, def.n]);
  }
}
async function questList(q, p) {
  await ensureQuests(q, p);
  const rows = await q('SELECT slot, qid, progress, claimed FROM quests WHERE player_id=$1 AND day=$2 ORDER BY slot', [p.id, dayOf()]);
  return rows.rows.map(r => { const d = M.QUESTS.find(x => x.id === r.qid) || {}; return { slot: Number(r.slot), id: r.qid, text: d.text, n: d.n, progress: Number(r.progress), claimed: !!Number(r.claimed), reward: d.reward }; });
}
async function claimQuest(q, p, slot) {
  const r = await q('SELECT qid, progress, claimed FROM quests WHERE player_id=$1 AND day=$2 AND slot=$3', [p.id, dayOf(), Number(slot)]);
  if (!r.rows.length) fail('Нет такого задания');
  const def = M.QUESTS.find(x => x.id === r.rows[0].qid);
  if (Number(r.rows[0].claimed)) fail('Награда уже получена');
  if (Number(r.rows[0].progress) < def.n) fail('Задание ещё не выполнено');
  await q('UPDATE quests SET claimed=1 WHERE player_id=$1 AND day=$2 AND slot=$3', [p.id, dayOf(), Number(slot)]);
  return { granted: await grant(q, p, def.reward) };
}
// серия ежедневных входов (вызывается при загрузке состояния)
async function dailyLogin(q, p) {
  const day = dayOf();
  if (p.login_day === day) return null;
  p.streak = p.login_day === day - 1 ? p.streak + 1 : 1;
  p.login_day = day;
  const r = M.STREAK[Math.min(p.streak, M.STREAK.length) - 1];
  return { streak: p.streak, granted: await grant(q, p, r) };
}

// ---------- мастерская ----------
async function smelt(q, p) {
  requireZone(p, 'workshop');
  const W = M.WORKSHOP.smelt;
  const rusty = (await q(`SELECT item, qty FROM inventory WHERE player_id=$1 AND item LIKE 'key:%:rusty' AND qty>0 ORDER BY qty DESC`, [p.id])).rows;
  const total = rusty.reduce((s, r) => s + Number(r.qty), 0);
  if (total < W.count) fail(`Нужно ${W.count} ржавых ключа`);
  let need = W.count;
  for (const r of rusty) { const take = Math.min(need, Number(r.qty)); await G.invAdd(q, p.id, r.item, -take); need -= take; if (!need) break; }
  const seed = weighted(W.seedPool);
  await G.invAdd(q, p.id, 'seed:' + seed, 1);
  await track(q, p, 'craft');
  return { seed };
}
async function disassemble(q, p, item) {
  requireZone(p, 'workshop');
  const m = /^key:([a-z0-9_]+)(:rusty|:sharp)?$/.exec(String(item || ''));
  const k = m && KEY_BY_ID[m[1]]; if (!k) fail('Это не разобрать');
  if (k.fromSeeds === false) fail('Этот ключ разбирать жалко — он единственный в своём роде');
  if (await G.invGet(q, p.id, item) < 1) fail('Такого ключа нет');
  await G.invAdd(q, p.id, item, -1);
  const got = await grant(q, p, M.WORKSHOP.disassemble[k.rarity]);
  await track(q, p, 'craft');
  return { key: k.id, ...got };
}
async function sharpen(q, p, keyId) {
  requireZone(p, 'workshop');
  const k = KEY_BY_ID[keyId]; if (!k) fail('Нет такого ключа');
  if (await G.invGet(q, p.id, 'key:' + k.id) < 1) fail('Нужен целый (не ржавый и не заточенный) ключ');
  const cost = Math.max(1, Math.round(k.sell * M.WORKSHOP.sharpen.costFactor));
  if (p.coins < cost) fail('Не хватает монет');
  p.coins -= cost;
  await G.invAdd(q, p.id, 'key:' + k.id, -1);
  await G.invAdd(q, p.id, 'key:' + k.id + ':sharp', 1);
  await track(q, p, 'craft');
  return { key: k.id, cost };
}

// ---------- гномы ----------
function addGnome(p, hours) {
  const now = Date.now();
  const from = Math.max(now, p.gnome_until);
  p.gnome_until = Math.min(now + M.GNOMES.maxHours * H, from + hours * H);
  if (p.gnome_last < now - 60e3 || p.gnome_last > now) p.gnome_last = now;
}
async function hireGnome(q, p) {
  const c = M.GNOMES.coin;
  if (p.level < c.level) fail(`Гномы работают с ${c.level} уровня`);
  if (p.coins < c.price) fail('Не хватает монет');
  p.coins -= c.price; addGnome(p, c.hours);
  return { until: p.gnome_until };
}
// «Проигрываем» работу гнома с прошлого раза до сейчас (или до конца найма).
async function simulateGnome(q, p, now = Date.now()) {
  if (!(p.gnome_until > p.gnome_last)) return null;
  const from = p.gnome_last, to = Math.min(now, p.gnome_until);
  if (to <= from) return null;
  const plots = await G.settleFarm(q, p, to);
  const rep = { watered: 0, harvested: [] };
  for (const pl of [...plots.values()].sort((a, b) => a.idx - b.idx)) {
    if (!pl.seed) continue;
    // полив: в момент, когда гном «прошёл» мимо растущей грядки
    const t0 = Math.max(from, pl.planted_at);
    if (!pl.self_watered && t0 <= to && G.ripeAt(pl) > t0) {
      pl.boost_ms += G.remaining(pl, t0) * C.BALANCE.selfWaterCut;
      pl.self_watered = 1;
      await G.savePlot(q, p.id, pl);
      rep.watered++;
    }
    // сбор: как только созрело и пока не заржавело
    const ra = G.ripeAt(pl);
    if (ra <= to && G.plotState(pl, Math.max(ra, from)) === 'ripe') {
      const h = await G.harvestAt(q, p, plots, pl.idx, Math.max(ra, from));
      if (h) rep.harvested.push(h);
    }
  }
  p.gnome_last = to;
  return rep.watered || rep.harvested.length ? rep : null;
}

// ---------- металлоискатель ----------
async function dig(q, p) {
  requireZone(p, 'dump');
  const next = p.dig_at + M.DIG.cooldownHours * H;
  if (Date.now() < next) fail('Металлоискатель перезаряжается');
  p.dig_at = Date.now();
  const got = await grant(q, p, pickW(M.DIG.loot));
  await track(q, p, 'dig');
  return { ...got, next: p.dig_at + M.DIG.cooldownHours * H };
}

// ---------- сундуки ----------
async function spawnChests(q, p) {
  const now = Date.now(), C2 = M.CHESTS;
  await q('DELETE FROM chests WHERE player_id=$1 AND (opened=1 OR created < $2)', [p.id, now - C2.lifeHours * H]);
  const n = Number((await q('SELECT COUNT(*) AS n FROM chests WHERE player_id=$1', [p.id])).rows[0].n);
  if (n >= C2.max || now - p.chest_at < C2.everyHours * H) return;
  p.chest_at = now;
  let x, y; try { [x, y] = await G.freeLawnTile(q, p); } catch (e) { return; }
  const tier = pickW(C2.tiers.map(([w, rar, loot]) => [w, { rar, loot }]));
  const col = Object.keys(await collectionMap(q, p.id)).map(id => KEY_BY_ID[id]).filter(k => k && k.rarity === tier.rar && k.fromSeeds !== false);
  const pool = col.length && Math.random() < C2.ownKeyChance ? col : C.KEYS.filter(k => k.rarity === tier.rar && k.fromSeeds !== false);
  const key = pool[Math.floor(Math.random() * pool.length)];
  await q('INSERT INTO chests(player_id,x,y,lock_key,tier,created,opened) VALUES($1,$2,$3,$4,$5,$6,0)', [p.id, x, y, key.id, tier.rar, now]);
}
async function collectionMap(q, pid) { const r = await q('SELECT key FROM collection WHERE player_id=$1', [pid]); return Object.fromEntries(r.rows.map(x => [x.key, 1])); }
async function chestsOf(q, pid) {
  const r = await q('SELECT id, x, y, lock_key, tier, created FROM chests WHERE player_id=$1 AND opened=0 ORDER BY id', [pid]);
  return r.rows.map(c => ({ id: Number(c.id), x: Number(c.x), y: Number(c.y), lock: c.lock_key, tier: c.tier, until: Number(c.created) + M.CHESTS.lifeHours * H }));
}
async function openChest(q, p, id) {
  const r = await q('SELECT * FROM chests WHERE id=$1 AND player_id=$2 AND opened=0', [Number(id), p.id]);
  if (!r.rows.length) fail('Сундука уже нет');
  const c = r.rows[0];
  if (!G.inOpenZone(p, Number(c.x), Number(c.y))) fail('Эта зона ещё закрыта');
  // подходит ключ этого вида в любом состоянии: сначала ржавый, потом обычный, потом заточенный
  let item = null;
  for (const v of [':rusty', '', ':sharp']) if (await G.invGet(q, p.id, 'key:' + c.lock_key + v) > 0) { item = 'key:' + c.lock_key + v; break; }
  if (!item) fail('Нужен ключ: ' + KEY_BY_ID[c.lock_key].name);
  await G.invAdd(q, p.id, item, -1);
  await q('UPDATE chests SET opened=1 WHERE id=$1', [c.id]);
  const tier = M.CHESTS.tiers.find(t => t[1] === c.tier);
  const got = await grant(q, p, fogLoot(tier[2]));
  await track(q, p, 'chest');
  return { id: Number(c.id), used: item, ...got };
}

// ---------- обмен и подарки ----------
async function tradeOffer(q, p, to, give, want) {
  const t = await G.getPlayer(q, to); if (!t || t.id === p.id) fail('Некому предлагать');
  const mg = /^key:([a-z0-9_]+)(:rusty|:sharp)?$/.exec(String(give || ''));
  if (!mg || !KEY_BY_ID[mg[1]]) fail('Отдавать можно только ключи');
  const wk = KEY_BY_ID[String(want || '')]; if (!wk) fail('Выбери, какой ключ хочешь получить');
  const pend = Number((await q(`SELECT COUNT(*) AS n FROM trades WHERE from_id=$1 AND status='pending'`, [p.id])).rows[0].n);
  if (pend >= M.TRADE.maxPending) fail(`Не больше ${M.TRADE.maxPending} предложений сразу`);
  if (await G.invGet(q, p.id, give) < 1) fail('Такого ключа нет');
  await G.invAdd(q, p.id, give, -1);                         // ключ «замораживается» до ответа
  const r = await q(`INSERT INTO trades(from_id,to_id,give_item,want_key,status,created) VALUES($1,$2,$3,$4,'pending',$5) RETURNING id`, [p.id, t.id, give, wk.id, Date.now()]);
  await q('INSERT INTO events(owner,actor,type,data,at) VALUES($1,$2,$3,$4,$5)', [t.id, p.id, 'trade', JSON.stringify({ give, want: wk.id }), Date.now()]);
  return { id: Number(r.rows[0].id) };
}
async function tradesOf(q, p) {
  await expireTrades(q);
  const r = await q(`SELECT t.*, a.name AS from_name, b.name AS to_name FROM trades t LEFT JOIN players a ON a.id=t.from_id LEFT JOIN players b ON b.id=t.to_id
                     WHERE (t.from_id=$1 OR t.to_id=$1) AND t.status='pending' ORDER BY t.id DESC`, [p.id]);
  return r.rows.map(t => ({ id: Number(t.id), incoming: Number(t.to_id) === p.id, from: { id: Number(t.from_id), name: t.from_name }, to: { id: Number(t.to_id), name: t.to_name }, give: t.give_item, want: t.want_key, created: Number(t.created) }));
}
async function expireTrades(q) {
  const old = await q(`SELECT * FROM trades WHERE status='pending' AND created < $1`, [Date.now() - M.TRADE.lifeHours * H]);
  for (const t of old.rows) { await G.invAdd(q, Number(t.from_id), t.give_item, 1); await q(`UPDATE trades SET status='expired' WHERE id=$1`, [t.id]); }
}
async function tradeRespond(q, p, id, accept) {
  const r = await q(`SELECT * FROM trades WHERE id=$1 AND to_id=$2 AND status='pending'`, [Number(id), p.id]);
  if (!r.rows.length) fail('Предложение уже неактуально');
  const t = r.rows[0];
  if (!accept) {
    await G.invAdd(q, Number(t.from_id), t.give_item, 1);
    await q(`UPDATE trades SET status='declined' WHERE id=$1`, [t.id]);
    await q('INSERT INTO events(owner,actor,type,data,at) VALUES($1,$2,$3,$4,$5)', [t.from_id, p.id, 'trade_no', JSON.stringify({ give: t.give_item }), Date.now()]);
    return { declined: true };
  }
  // отдаём хозяину запроса ключ нужного вида (сначала обычный, потом ржавый/заточенный)
  let mine = null;
  for (const v of ['', ':rusty', ':sharp']) if (await G.invGet(q, p.id, 'key:' + t.want_key + v) > 0) { mine = 'key:' + t.want_key + v; break; }
  if (!mine) fail('У тебя нет ключа, который просят');
  await G.invAdd(q, p.id, mine, -1);
  await G.invAdd(q, Number(t.from_id), mine, 1);
  await G.invAdd(q, p.id, t.give_item, 1);
  await q(`UPDATE trades SET status='done' WHERE id=$1`, [t.id]);
  await q('INSERT INTO events(owner,actor,type,data,at) VALUES($1,$2,$3,$4,$5)', [t.from_id, p.id, 'trade_ok', JSON.stringify({ give: t.give_item, got: mine }), Date.now()]);
  await track(q, p, 'trade');
  return { accepted: true, got: t.give_item, gave: mine };
}
async function tradeCancel(q, p, id) {
  const r = await q(`SELECT * FROM trades WHERE id=$1 AND from_id=$2 AND status='pending'`, [Number(id), p.id]);
  if (!r.rows.length) fail('Предложение уже неактуально');
  await G.invAdd(q, p.id, r.rows[0].give_item, 1);
  await q(`UPDATE trades SET status='cancelled' WHERE id=$1`, [Number(id)]);
  return { cancelled: true };
}
async function gift(q, p, to, seed) {
  const t = await G.getPlayer(q, to); if (!t || t.id === p.id) fail('Некому дарить');
  if (!SEED_BY_ID[seed]) fail('Подарить можно семя');
  const used = Number((await q(`SELECT COUNT(*) AS n FROM actions WHERE actor=$1 AND day=$2 AND type='gift'`, [p.id, G.dayNum()])).rows[0].n);
  if (used >= M.GIFT.perDay) fail('Подарок на сегодня уже отправлен');
  if (await G.invGet(q, p.id, 'seed:' + seed) < 1) fail('Такого семени нет');
  await G.invAdd(q, p.id, 'seed:' + seed, -1);
  await G.invAdd(q, t.id, 'seed:' + seed, 1);
  await q('INSERT INTO actions(actor,target,type,day,at) VALUES($1,$2,$3,$4,$5)', [p.id, t.id, 'gift', G.dayNum(), Date.now()]);
  await q('INSERT INTO events(owner,actor,type,data,at) VALUES($1,$2,$3,$4,$5)', [t.id, p.id, 'gift', JSON.stringify({ seed }), Date.now()]);
  await track(q, p, 'gift');
  return { seed };
}

// ---------- сводка для состояния ----------
async function extraState(q, p) {
  return {
    gnomeUntil: p.gnome_until, digNext: p.dig_at + M.DIG.cooldownHours * H, streak: p.streak,
    chests: await chestsOf(q, p.id), quests: await questList(q, p),
    trades: (await tradesOf(q, p)).length,
  };
}

module.exports = { track, grant, questList, claimQuest, dailyLogin, smelt, disassemble, sharpen, hireGnome, addGnome, simulateGnome, dig, spawnChests, chestsOf, openChest,
  tradeOffer, tradesOf, tradeRespond, tradeCancel, gift, extraState, fogLoot };
