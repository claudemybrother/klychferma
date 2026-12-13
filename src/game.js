// Игровая логика. Всё время — серверное (Date.now()); клиент только просит действия.
// Функции получают q(sql, params) внутри транзакции и объект игрока p (сохраняется роутером).
const crypto = require('crypto');
const C = require('./config');
const Weather = require('./weather');
const { WEATHER: WX } = require('./config/weather');
const hooks = require('./hooks');

const { BALANCE: B, KEY_BY_ID, SEED_BY_ID, MODS, RARITY_ORDER, MAP, DECOR_BY_ID } = C;
const H = 3600e3, D = 86400e3;

class GameError extends Error { constructor(msg, code = 400) { super(msg); this.status = code; } }
const fail = (m, c) => { throw new GameError(m, c); };

const dayNum = (now = Date.now()) => Math.floor((now + B.dayOffsetHours * H) / D);
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const roll = () => crypto.randomInt(0, 2 ** 31) / 2 ** 31;          // скрытый ролл исхода
const rank = r => RARITY_ORDER.indexOf(r);
const track = (...a) => require('./mechanics').track(...a);     // прогресс ежедневных заданий

// ---------- уровни ----------
function levelInfo(xp) {
  let level = 1, start = 0;
  while (xp >= start + C.levelStep(level)) { start += C.levelStep(level); level++; }
  return { level, start, next: start + C.levelStep(level) };
}
function addXp(p, n) {
  const before = p.level;
  p.xp += Math.max(0, Math.round(n));
  p.level = levelInfo(p.xp).level;
  if (p.level <= before) return null;
  const unlocked = C.SEEDS.filter(s => s.level > before && s.level <= p.level).map(s => s.id);
  return { level: p.level, unlocked };
}

// ---------- инвентарь ----------
async function invGet(q, pid, item) {
  const r = await q('SELECT qty FROM inventory WHERE player_id=$1 AND item=$2', [pid, item]);
  return r.rows.length ? Number(r.rows[0].qty) : 0;
}
async function invAdd(q, pid, item, n) {
  if (n === 0) return;
  await q(`INSERT INTO inventory(player_id,item,qty) VALUES($1,$2,$3)
           ON CONFLICT(player_id,item) DO UPDATE SET qty = inventory.qty + EXCLUDED.qty`, [pid, item, n]);
  await q('DELETE FROM inventory WHERE player_id=$1 AND item=$2 AND qty<=0', [pid, item]);
}
async function invAll(q, pid) {
  const r = await q('SELECT item, qty FROM inventory WHERE player_id=$1 AND qty>0 ORDER BY item', [pid]);
  return Object.fromEntries(r.rows.map(x => [x.item, Number(x.qty)]));
}

// ---------- рост: обычный и ночной ----------
// Ночное семя растёт только в ночные часы игрока (MODS.night), часовой пояс фиксируется при посадке.
function nightOverlap(a, b, tz) {
  if (b <= a) return 0;
  const off = tz * 60e3, la = a + off, lb = b + off, { from, to } = MODS.night;
  let total = 0;
  for (let d = Math.floor(la / D) - 1; d * D < lb; d++) {
    const s = d * D + from * H, e = (d + 1) * D + to * H;
    total += Math.max(0, Math.min(e, lb) - Math.max(s, la));
  }
  return total;
}
function nightTimeFor(a, need, tz) {          // момент, когда ночного роста наберётся need мс
  if (need <= 0) return a;
  const off = tz * 60e3, la = a + off, { from, to } = MODS.night;
  for (let d = Math.floor(la / D) - 1; d < Math.floor(la / D) + 800; d++) {
    const s = Math.max(d * D + from * H, la), e = (d + 1) * D + to * H;
    if (e <= s) continue;
    if (e - s >= need) return s + need - off;
    need -= e - s;
  }
  return Infinity;
}
function isNightAt(tz, t = Date.now()) {
  const h = ((t + tz * 60e3) % D + D) % D / H, { from, to } = MODS.night;
  return from > to ? (h >= from || h < to) : (h >= from && h < to);
}
const baseGrowth = (pl, t) => pl.night ? nightOverlap(pl.planted_at, t, pl.tz) : Math.max(0, t - pl.planted_at);
const growth = (pl, t) => baseGrowth(pl, t) + pl.boost_ms;
const ripeAt = pl => pl.night ? nightTimeFor(pl.planted_at, pl.grow_ms - pl.boost_ms, pl.tz) : pl.planted_at + pl.grow_ms - pl.boost_ms;
const rustAt = pl => ripeAt(pl) + B.rustAfterHours * H;
const remaining = (pl, t) => Math.max(0, pl.grow_ms - growth(pl, t));

// ---------- грядки ----------
// Лимит грядок: растёт с уровнем; купленные раньше за монеты/голоса сохраняются.
const plotLimit = p => Math.max(MAP.plotLimit(p.level), p.plots_free) + p.plots_paid;
const jsonList = s => { try { const v = JSON.parse(s || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
// Открытые зоны: по уровню или купленные; дороги (вне зон) общие.
const openZones = p => C.MAP.ZONES.filter(z => p.level >= z.level || jsonList(p.zones).includes(z.id)).map(z => z.id);
const inOpenZone = (p, x, y) => { const z = MAP.zoneAt(x, y); return z === null ? MAP.WALKABLE.has(MAP.tileAt(x, y)) : openZones(p).includes(z); };
function toPlot(r) {
  return {
    idx: Number(r.idx), x: Number(r.x), y: Number(r.y), seed: r.seed, planted_at: Number(r.planted_at), grow_ms: Number(r.grow_ms), boost_ms: Number(r.boost_ms),
    self_watered: Number(r.self_watered), nb_watered: Number(r.nb_watered), yield: Number(r.yield), taken: Number(r.taken), fx_done: Number(r.fx_done),
    roll_r: Number(r.roll_r), roll_k: Number(r.roll_k), fert: Number(r.fert), spring_near: Number(r.spring_near), night: Number(r.night), tz: Number(r.tz),
    out_key: r.out_key || null, wx: r.wx || null,
  };
}
async function loadPlots(q, pid) {
  const r = await q('SELECT * FROM plots WHERE player_id=$1', [pid]);
  return new Map(r.rows.map(x => [Number(x.idx), toPlot(x)]));
}
async function savePlot(q, pid, pl) {
  await q(`INSERT INTO plots(player_id,idx,key,seed,planted_at,grow_ms,boost_ms,self_watered,nb_watered,yield,taken,fx_done,roll_r,roll_k,fert,spring_near,night,tz,out_key,x,y,wx)
           VALUES($1,$2,NULL,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
           ON CONFLICT(player_id,idx) DO UPDATE SET key=NULL,seed=$3,planted_at=$4,grow_ms=$5,boost_ms=$6,self_watered=$7,nb_watered=$8,yield=$9,taken=$10,fx_done=$11,
             roll_r=$12,roll_k=$13,fert=$14,spring_near=$15,night=$16,tz=$17,out_key=$18,wx=$21`,
    [pid, pl.idx, pl.seed, pl.planted_at, pl.grow_ms, pl.boost_ms, pl.self_watered, pl.nb_watered, pl.yield, pl.taken, pl.fx_done,
      pl.roll_r, pl.roll_k, pl.fert, pl.spring_near, pl.night, pl.tz, pl.out_key, pl.x, pl.y, pl.wx || null]);
}
const clearPlot = (idx, pl) => ({ idx, x: pl ? pl.x : null, y: pl ? pl.y : null, seed: null, planted_at: null, grow_ms: null, boost_ms: 0, self_watered: 0, nb_watered: 0, yield: 0, taken: 0, fx_done: 0,
  roll_r: null, roll_k: null, fert: 0, spring_near: 0, night: 0, tz: 180, out_key: null, wx: null });

function plotState(pl, now) {
  if (!pl || !pl.seed) return 'empty';
  if (now < ripeAt(pl)) return 'growing';
  return now >= rustAt(pl) ? 'rusty' : 'ripe';
}
// соседние грядки — по тайлам (4 стороны)
const neighborsOf = (pl, plots) => [...plots.values()].filter(n => Math.abs(n.x - pl.x) + Math.abs(n.y - pl.y) === 1);

// ---------- исход: какой ключ вырастет ----------
// Ролл (roll_r, roll_k) сделан при посадке и хранится скрытно. Здесь он превращается в ключ
// с учётом модификаторов. Пересадка ничего не даёт: семя тратится, а результат не виден.
function rarityWeights(pl, { noSpring } = {}) {
  const s = SEED_BY_ID[pl.seed], w = {};
  const bonus = 1 + (pl.self_watered || pl.nb_watered ? MODS.water : 0) + (pl.fert ? MODS.fertilizer : 0) + (!noSpring && pl.spring_near ? MODS.springNear : 0);
  for (const r of RARITY_ORDER) w[r] = (s.weights[r] || 0) * (r === 'common' ? 1 : bonus);
  return w;
}
function pickWeighted(entries, u) {     // entries: [[value, weight]], u ∈ [0,1)
  const total = entries.reduce((a, [, w]) => a + w, 0);
  if (!(total > 0)) return null;
  let x = u * total;
  for (const [v, w] of entries) { if (x < w) return v; x -= w; }
  return entries[entries.length - 1][0];
}
const keyPool = (seedId, rarity) => C.KEYS.filter(k => k.rarity === rarity && k.fromSeeds !== false && (k.seeds || []).includes(seedId));
function resolve(pl, { forceRare = false, noSpring = false } = {}) {
  if (pl.out_key && KEY_BY_ID[pl.out_key]) return { key: KEY_BY_ID[pl.out_key], forced: false };
  const w = rarityWeights(pl, { noSpring });
  let entries = RARITY_ORDER.map(r => [r, w[r]]);
  let forced = false;
  if (forceRare) {
    const hi = entries.filter(([r, x]) => rank(r) >= rank('rare') && x > 0);
    const base = pickWeighted(entries, pl.roll_r);
    if (rank(base) < rank('rare')) { entries = hi.length ? hi : [['rare', 1]]; forced = true; }
  }
  let rarity = pickWeighted(entries, pl.roll_r);
  // у редкости нет ключей для этого семени — спускаемся ниже
  let pool = keyPool(pl.seed, rarity);
  // гарантия не «спускается» ниже редкого: если у семени нет таких ключей — берём из общего пула этой редкости
  if (!pool.length && forced) pool = C.KEYS.filter(k => k.rarity === rarity && k.fromSeeds !== false);
  for (let i = rank(rarity); !pool.length && i > 0; i--) { rarity = RARITY_ORDER[i - 1]; pool = keyPool(pl.seed, rarity); }
  if (!pool.length) pool = C.KEYS.filter(k => k.rarity === 'common' && k.fromSeeds !== false);
  const springy = !noSpring && pl.spring_near;
  const stormy = pl.wx === 'storm';      // посажено в грозу — «наэлектризованные» ключи (тег storm) чаще
  const key = pickWeighted(pool.map(k => [k, (k.weight || 1) * (springy && (k.tags || []).includes('water') ? MODS.springWaterMult : 1) * (stormy && (k.tags || []).includes('storm') ? WX.stormKeyMult : 1)]), pl.roll_k);
  return { key, forced };
}
const pityForce = owner => owner.pity + 1 >= MODS.pity;

// «Ленивые» события созревания: созревший ключ-родник ускоряет соседей и поднимает им шанс «водяных» ключей.
async function settleFarm(q, owner, now = Date.now()) {
  const plots = await loadPlots(q, owner.id);
  // дождь поливает все растущие грядки (погода детерминирована — смотрим, был ли дождь, пока грядка росла)
  for (const pl of plots.values()) {
    if (!pl.seed || pl.self_watered) continue;
    const end = Math.min(now, ripeAt(pl));
    const span = end > pl.planted_at ? Weather.rainSpans(pl.planted_at, end)[0] : null;
    if (!span) continue;
    pl.boost_ms += remaining(pl, span[0]) * B.selfWaterCut; pl.self_watered = 1; pl.rained = 1;
    await savePlot(q, owner.id, pl);
  }
  const cands = [...plots.values()].filter(pl => pl.seed && !pl.fx_done && ripeAt(pl) <= now).sort((a, b) => ripeAt(a) - ripeAt(b));
  for (const s of cands) {
    const out = resolve(s, { noSpring: true });
    s.fx_done = 1;
    if (out.key.effect === 'spring') {
      s.out_key = out.key.id;                               // родник зафиксирован
      const T = ripeAt(s);
      for (const n of neighborsOf(s, plots)) {
        if (!n.seed || n.planted_at > T) continue;
        n.spring_near = 1;
        const left = n.grow_ms - growth(n, T);
        if (left > 0) n.boost_ms += left * B.springCut;
        await savePlot(q, owner.id, n);
      }
      hooks.emit('ripen', { owner: owner.id, plot: s.idx, key: s.out_key });
    }
    await savePlot(q, owner.id, s);
  }
  return plots;
}

function plotView(pl, idx, now, owner) {
  const st = plotState(pl, now);
  if (st === 'empty') return { idx, x: pl.x, y: pl.y, state: 'empty' };
  const ra = ripeAt(pl), prog = st === 'growing' ? Math.min(1, growth(pl, now) / pl.grow_ms) : 1;
  const v = {
    idx, x: pl.x, y: pl.y, state: st, seed: pl.seed, plantedAt: pl.planted_at, ripeAt: Number.isFinite(ra) ? ra : null, rustAt: Number.isFinite(ra) ? rustAt(pl) : null,
    prog, night: !!pl.night, sleeping: !!pl.night && st === 'growing' && !isNightAt(pl.tz, now),
    wx: pl.wx || null, selfWatered: !!pl.self_watered, nbWatered: !!pl.nb_watered, fert: !!pl.fert, springNear: !!pl.spring_near,
    yield: pl.yield, left: pl.yield - pl.taken, aura: null,
  };
  // аура редкости — только в самом конце роста (интрига); сам ключ клиенту не отдаётся до сбора
  if (prog >= MODS.auraAt) v.aura = resolve(pl, { forceRare: owner ? pityForce(owner) : false }).key.rarity;
  return v;
}
async function farmView(q, owner, now = Date.now()) {
  const plots = await settleFarm(q, owner, now);
  return [...plots.values()].sort((a, b) => a.idx - b.idx).map(pl => plotView(pl, pl.idx, now, owner));
}

// ---------- представление игрока ----------
const trinketsOf = p => { try { return JSON.parse(p.trinkets || '[]'); } catch (e) { return []; } };
// Активный титул игрока (рамка + название для подсказки). Порядок важности — первый подходящий.
function titleOf(p, now = Date.now()) {
  const T = require('./config/titles').TITLES;
  if (p.frame_until > now) return { id: 'month', name: T.month.name, frame: T.month.frame };
  if (p.fw_until > now) return { id: 'farmweek', name: T.farmweek.name, frame: T.farmweek.frame };   // победитель «Фермы недели» — на неделю
  const sel = p.title_sel && T[p.title_sel];      // титул за достижения, выбранный игроком
  if (sel && jsonList(p.titles).includes(p.title_sel)) return { id: p.title_sel, name: sel.name, frame: sel.frame };
  return null;
}
function publicPlayer(p, now = Date.now()) {
  const title = titleOf(p, now);
  return { id: p.id, name: p.name, av: p.av, level: p.level, frame: !!title, title, trinkets: trinketsOf(p), sign: p.farm_sign || '', theme: p.theme || 'village', medals: require('./achievements').medalsOf(p), clan: require('./clans').publicClan(p.clan_id) };
}
function nextParcelInfo(p) {
  const owned = jsonList(p.parcels), g = MAP.GARDEN;
  for (let i = 0; i < g.cols * g.rows; i++) if (!owned.includes(i)) return { id: i, price: g.prices[i], level: g.levels[i] };
  return null;
}
async function meView(q, p, now = Date.now()) {
  const li = levelInfo(p.xp);
  const unread = await q(`SELECT COUNT(*) AS n FROM events WHERE owner=$1 AND seen=0 AND type IN ('water','steal','toss','raise','trade','trade_ok','trade_no','gift','lying','invite','clan','like','farmweek')`, [p.id]);
  return {
    ...publicPlayer(p, now), kid: p.kid, coins: p.coins, xp: p.xp, levelStart: li.start, levelNext: li.next,
    plots: Number((await q('SELECT COUNT(*) AS n FROM plots WHERE player_id=$1', [p.id])).rows[0].n), plotLimit: plotLimit(p), plotsPaid: p.plots_paid,
    parcels: jsonList(p.parcels), nextParcel: nextParcelInfo(p), zones: openZones(p), zonesBought: jsonList(p.zones), costume: p.costume || 'default', costumes: jsonList(p.costumes), themes: jsonList(p.themes),
    frameUntil: p.frame_until, tutorial: p.tutorial, greaseToday: p.grease_day === dayNum(now),
    unread: Number(unread.rows[0].n), rateRaise: p.rate_raise, pity: p.pity, pityMax: MODS.pity, nightNow: isNightAt(p.tz, now),
  };
}
async function collectionOf(q, pid) {
  const r = await q('SELECT key, count, first_at FROM collection WHERE player_id=$1', [pid]);
  return Object.fromEntries(r.rows.map(x => [x.key, { count: Number(x.count), first: Number(x.first_at) }]));
}
// декор с вариантом: «cup:57» — кубок фермы недели №57 (вид — по базовому id)
const decorDef = item => DECOR_BY_ID[String(item || '').split(':')[0]];
async function decorOf(q, pid) {
  const r = await q('SELECT id, item, x, y, rot FROM decor WHERE player_id=$1 ORDER BY id', [pid]);
  return r.rows.map(d => ({ id: Number(d.id), item: d.item, x: Number(d.x), y: Number(d.y), rot: Number(d.rot) }));
}
async function lyingOf(q, pid) {
  const r = await q('SELECT l.id, l.x, l.y, p.name FROM lying l LEFT JOIN players p ON p.id=l.actor WHERE l.owner=$1 ORDER BY l.id', [pid]);
  return r.rows.map(x => ({ id: Number(x.id), x: Number(x.x), y: Number(x.y), from: x.name }));
}
async function fullState(q, p) {
  const Mech = require('./mechanics');
  const gnome = await Mech.simulateGnome(q, p);       // гном работал, пока игрока не было
  const login = await Mech.dailyLogin(q, p);
  await Mech.spawnChests(q, p);
  const now = Date.now();
  return {
    gnome, login, extra: await Mech.extraState(q, p), weather: Weather.weatherView(now), merchant: await Weather.merchantView(q, p, now),
    now, me: await meView(q, p, now), plots: await farmView(q, p, now),
    inventory: await invAll(q, p.id), collection: await collectionOf(q, p.id), lying: await lyingOf(q, p.id), decor: await decorOf(q, p.id),
  };
}

// ---------- действия на своей ферме ----------
// грядка должна существовать и стоять в открытой зоне игрока (огород открыт всегда)
function checkPlot(p, plots, idx) {
  idx = Number(idx);
  const pl = Number.isInteger(idx) ? plots.get(idx) : null;
  if (!pl) fail('Нет такой грядки');
  if (!inOpenZone(p, pl.x, pl.y)) fail('Эта зона ещё закрыта');
  return pl;
}

async function plant(q, p, idx, seedId) {
  const s = SEED_BY_ID[seedId]; if (!s) fail('Нет такого семени');
  const plots = await settleFarm(q, p), cur = checkPlot(p, plots, idx); idx = cur.idx;
  if (cur.seed) fail('Грядка уже занята');
  if (await invGet(q, p.id, 'seed:' + s.id) < 1) fail('Нет такого семени — купи в магазине');
  await invAdd(q, p.id, 'seed:' + s.id, -1);
  const now = Date.now();
  const quick = p.plants === 0 && p.tutorial < 99 && !s.night;     // первая посадка в обучении
  const wx = Weather.weatherAt(now);
  const pl = { ...clearPlot(idx, cur), seed: s.id, planted_at: now, grow_ms: Math.round((quick ? B.tutorialGrowSec : s.time) * 1000 * (wx === 'snow' && !quick ? WX.snowGrowMult : 1)), yield: s.yield,
    roll_r: roll(), roll_k: roll(), night: s.night ? 1 : 0, tz: p.tz, wx };
  await savePlot(q, p.id, pl);
  p.plants++;
  await track(q, p, 'plant');
  return { plot: plotView(pl, idx, now, p), quick };
}

async function water(q, p, idx) {
  const plots = await settleFarm(q, p), now = Date.now();
  const pl = checkPlot(p, plots, idx); idx = pl.idx;
  if (plotState(pl, now) !== 'growing') fail('Поливать можно только растущую грядку');
  if (pl.self_watered) fail('Эта грядка уже полита (тобой или дождём)');
  pl.boost_ms += remaining(pl, now) * B.selfWaterCut;
  pl.self_watered = 1;
  await savePlot(q, p.id, pl);
  const lvl = addXp(p, B.selfWaterXp);
  await track(q, p, 'water');
  return { plot: plotView(pl, idx, now, p), xp: B.selfWaterXp, levelUp: lvl };
}

async function fertilize(q, p, idx) {
  const plots = await settleFarm(q, p), now = Date.now(), pl = checkPlot(p, plots, idx); idx = pl.idx;
  if (plotState(pl, now) !== 'growing') fail('Удобрять можно только растущую грядку');
  if (pl.fert) fail('Эта грядка уже удобрена');
  if (await invGet(q, p.id, 'fert') < 1) fail('Нет удобрения — купи в магазине');
  await invAdd(q, p.id, 'fert', -1);
  pl.fert = 1;
  await savePlot(q, p.id, pl);
  return { plot: plotView(pl, idx, now, p) };
}

async function harvestOne(q, p, plots, idx, now) {
  const pl = plots.get(idx), st = plotState(pl, now);
  if (st !== 'ripe' && st !== 'rusty') return null;
  const s = SEED_BY_ID[pl.seed], { key: k, forced } = resolve(pl, { forceRare: pityForce(p) });
  const rusty = st === 'rusty', qty = pl.yield - pl.taken;
  await invAdd(q, p.id, 'key:' + k.id + (rusty ? ':rusty' : ''), qty);
  const xp = Math.round(((s ? s.xp : 0) + (k.xp || 0)) * (rusty ? B.rustyXpFactor : 1));
  const levelUp = addXp(p, xp);
  p.coins += B.harvestCoins;
  p.harvests++;
  p.pity = rank(k.rarity) >= rank('rare') ? 0 : p.pity + 1;
  const had = await q('SELECT 1 FROM collection WHERE player_id=$1 AND key=$2', [p.id, k.id]);
  await q(`INSERT INTO collection(player_id,key,first_at,count) VALUES($1,$2,$3,$4)
           ON CONFLICT(player_id,key) DO UPDATE SET count = collection.count + $4`, [p.id, k.id, now, qty]);
  await q(`INSERT INTO events(owner,actor,type,data,at,seen) VALUES($1,$1,'harvest',$2,$3,1)`, [p.id, JSON.stringify({ key: k.id, seed: pl.seed, qty, rusty }), now]);
  await savePlot(q, p.id, clearPlot(idx, pl));
  const res = { idx, key: k.id, rarity: k.rarity, seed: pl.seed, qty, rusty, xp, coins: B.harvestCoins, levelUp, newKey: !had.rows.length, pityHit: forced };
  if (k.effect === 'hash') res.hash = crypto.randomBytes(16).toString('hex');
  if (k.rarity === 'epic' || k.rarity === 'legendary') (p._brag = p._brag || []).push({ event: k.rarity, data: { key: k.id } });   // повод похвастаться
  await track(q, p, 'harvest', qty);
  if (rank(k.rarity) >= 1) await track(q, p, 'harvest_rare');
  if (rusty) await track(q, p, 'harvest_rusty');
  hooks.emit('harvest', { player: p.id, ...res });
  return res;
}
async function harvest(q, p, idx) {
  const now = Date.now(), plots = await settleFarm(q, p, now);
  if (idx === 'all') {
    const out = [];
    for (const pl of [...plots.values()].sort((a, b) => a.idx - b.idx)) { const r = await harvestOne(q, p, plots, pl.idx, now); if (r) out.push(r); }
    if (!out.length) fail('Пока нечего собирать');
    return { harvested: out };
  }
  const r = await harvestOne(q, p, plots, checkPlot(p, plots, idx).idx, now);
  if (!r) fail('Ещё не созрело');
  return { harvested: [r] };
}

async function sell(q, p, item, qty) {
  const m = /^key:([a-z0-9_]+)(:rusty|:sharp)?$/.exec(String(item || ''));
  const k = m && KEY_BY_ID[m[1]]; if (!k) fail('Это нельзя продать');
  const have = await invGet(q, p.id, item);
  qty = qty === 'all' ? have : Math.floor(Number(qty));
  if (!(qty >= 1)) fail('Сколько продать?');
  if (qty > have) fail('Столько ключей нет');
  const base = k.effect === 'rate' ? Math.round(k.sell * (1 + p.rate_raise)) : k.sell;   // ключевая ставка, повышенная соседями
  const each = m[2] === ':rusty' ? Math.max(1, Math.floor(base * B.rustySellFactor)) : m[2] === ':sharp' ? Math.round(base * (1 + require('./config/mechanics').WORKSHOP.sharpen.bonus)) : base;
  if (k.effect === 'rate') p.rate_raise = 0;
  await invAdd(q, p.id, item, -qty);
  let coins = each * qty, levelUp = null;
  const bonuses = [];
  if (k.effect === 'bonus') {
    for (let i = 0; i < qty; i++) {
      const r = Math.random(), mb = B.moneyBonus;
      if (r < 0.5) { const c = rnd(mb.coinsMin, mb.coinsMax); coins += c; bonuses.push({ type: 'coins', n: c }); }
      else if (r < 0.75) { const s = pick(['shiny', 'night', 'mystery']); await invAdd(q, p.id, 'seed:' + s, 1); bonuses.push({ type: 'seed', seed: s }); }
      else { const x = rnd(mb.xpMin, mb.xpMax); levelUp = addXp(p, x) || levelUp; bonuses.push({ type: 'xp', n: x }); }
    }
  }
  p.coins += coins;
  await track(q, p, 'sell', qty);
  await track(q, p, 'sell:' + k.id, qty);
  hooks.emit('sell', { player: p.id, key: k.id, qty, coins });
  return { coins, bonuses, levelUp };
}

async function buySeed(q, p, seedId, qty) {
  const s = SEED_BY_ID[seedId]; if (!s) fail('Нет такого семени');
  qty = Math.floor(Number(qty) || 1);
  if (qty < 1 || qty > 50) fail('Можно купить от 1 до 50 штук');
  if (p.level < s.level) fail(`Откроется на ${s.level} уровне`);
  const cost = s.price * qty;
  if (p.coins < cost) fail('Не хватает монет');
  p.coins -= cost;
  await invAdd(q, p.id, 'seed:' + s.id, qty);
  return { cost, seed: s.id, qty };
}
async function buyItem(q, p, item, qty) {
  if (item !== 'fert') fail('Нет такого товара');
  const F = C.FERTILIZER;
  qty = Math.floor(Number(qty) || 1);
  if (qty < 1 || qty > 20) fail('Можно купить от 1 до 20 штук');
  if (p.level < F.level) fail(`Откроется на ${F.level} уровне`);
  const cost = F.price * qty;
  if (p.coins < cost) fail('Не хватает монет');
  p.coins -= cost;
  await invAdd(q, p.id, 'fert', qty);
  return { cost, item, qty };
}

// ---------- земля, зоны, декор (этап 3) ----------
const int = v => { const n = Number(v); return Number.isInteger(n) ? n : NaN; };
async function occupancy(q, pid, { exceptPlot = null, exceptDecor = null } = {}) {
  const busy = new Map();
  const pr = await q('SELECT idx, x, y FROM plots WHERE player_id=$1', [pid]);
  for (const r of pr.rows) if (Number(r.idx) !== exceptPlot) busy.set(r.x + ',' + r.y, 'plot');
  const dr = await q('SELECT id, item, x, y, rot FROM decor WHERE player_id=$1', [pid]);
  for (const d of dr.rows) {
    if (Number(d.id) === exceptDecor) continue;
    const it = decorDef(d.item); if (!it) continue;
    const [w, h] = Number(d.rot) % 2 ? [it.h, it.w] : [it.w, it.h];
    for (let y = Number(d.y); y < Number(d.y) + h; y++) for (let x = Number(d.x); x < Number(d.x) + w; x++) busy.set(x + ',' + y, 'decor');
  }
  const lr = await q('SELECT x, y FROM lying WHERE owner=$1', [pid]);
  for (const l of lr.rows) busy.set(Math.round(l.x) + ',' + Math.round(l.y), 'lying');
  const er = await q('SELECT x, y FROM lying_events WHERE owner=$1 AND taken_by IS NULL AND expires > $2', [pid, Date.now()]);
  for (const e of er.rows) busy.set(e.x + ',' + e.y, 'lyingkey');
  const cr = await q('SELECT x, y FROM chests WHERE player_id=$1 AND opened=0', [pid]);
  for (const c of cr.rows) busy.set(c.x + ',' + c.y, 'chest');
  return busy;
}
async function placePlot(q, p, x, y, moveIdx = null) {
  x = int(x); y = int(y);
  if (MAP.tileAt(x, y) !== 'p') fail('Грядку можно вскопать только на участке огорода');
  if (!jsonList(p.parcels).includes(MAP.parcelAt(x, y))) fail('Этот участок ещё не куплен');
  const busy = await occupancy(q, p.id, { exceptPlot: moveIdx });
  if (busy.has(x + ',' + y)) fail('Здесь уже что-то стоит');
  if (moveIdx === null) {
    const n = Number((await q('SELECT COUNT(*) AS n FROM plots WHERE player_id=$1', [p.id])).rows[0].n);
    if (n >= plotLimit(p)) fail(`Лимит грядок: ${plotLimit(p)}. Растёт с уровнем`);
    const mx = await q('SELECT COALESCE(MAX(idx), -1) AS m FROM plots WHERE player_id=$1', [p.id]);
    const idx = Number(mx.rows[0].m) + 1;
    await q('INSERT INTO plots(player_id, idx, x, y) VALUES($1,$2,$3,$4)', [p.id, idx, x, y]);
    return { idx };
  }
  const r = await q('UPDATE plots SET x=$3, y=$4 WHERE player_id=$1 AND idx=$2 RETURNING idx', [p.id, int(moveIdx), x, y]);
  if (!r.rows.length) fail('Нет такой грядки');
  return { idx: int(moveIdx) };
}
async function buyParcel(q, p, id) {
  id = int(id); const g = MAP.GARDEN, owned = jsonList(p.parcels);
  if (!(id >= 0 && id < g.cols * g.rows)) fail('Нет такого участка');
  if (owned.includes(id)) fail('Участок уже твой');
  if (p.level < g.levels[id]) fail(`Участок откроется на ${g.levels[id]} уровне`);
  if (p.coins < g.prices[id]) fail('Не хватает монет');
  p.coins -= g.prices[id]; owned.push(id); p.parcels = JSON.stringify(owned.sort((a, b) => a - b));
  return { id, cost: g.prices[id] };
}
async function unlockZone(q, p, id) {
  const z = MAP.ZONES.find(x => x.id === id); if (!z) fail('Нет такой зоны');
  if (openZones(p).includes(z.id)) fail('Зона уже открыта');
  if (!z.price || p.level < (z.buyLevel || z.level)) fail(`Зона откроется на ${z.level} уровне`);
  if (p.coins < z.price) fail('Не хватает монет');
  p.coins -= z.price; const zs = jsonList(p.zones); zs.push(z.id); p.zones = JSON.stringify(zs);
  return { zone: z.id, cost: z.price };
}
function footprint(it, x, y, rot) { const [w, h] = rot % 2 ? [it.h, it.w] : [it.w, it.h]; const out = []; for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) out.push([i, j]); return out; }
async function checkDecorSpot(q, p, it, x, y, rot, exceptDecor) {
  const busy = await occupancy(q, p.id, { exceptDecor });
  for (const [i, j] of footprint(it, x, y, rot)) {
    const t = MAP.tileAt(i, j);
    if (t !== '.' && t !== '=') fail('Сюда не поставить: нужна свободная трава или дорожка');
    if (!inOpenZone(p, i, j)) fail('Эта зона ещё закрыта');
    if (busy.has(i + ',' + j)) fail('Место занято');
  }
}
async function buyDecor(q, p, item, qty) {
  const it = DECOR_BY_ID[item]; if (!it || it.donate || it.special) fail('Это не купить за монеты');
  qty = Math.floor(Number(qty) || 1); if (qty < 1 || qty > 20) fail('От 1 до 20 штук');
  if (p.level < (it.level || 1)) fail(`Откроется на ${it.level} уровне`);
  if (p.coins < it.price * qty) fail('Не хватает монет');
  p.coins -= it.price * qty;
  await invAdd(q, p.id, 'decor:' + it.id, qty);
  return { item: it.id, qty, cost: it.price * qty };
}
async function placeDecor(q, p, item, x, y, rot) {
  item = String(item || '');
  const it = decorDef(item); if (!it || !/^[a-z_]+(:\d+)?$/.test(item)) fail('Нет такого декора');
  x = int(x); y = int(y); rot = ((int(rot) || 0) % 4 + 4) % 4;
  if (await invGet(q, p.id, 'decor:' + item) < 1) fail('Этого декора нет на складе');
  await checkDecorSpot(q, p, it, x, y, rot, null);
  await invAdd(q, p.id, 'decor:' + item, -1);
  const r = await q('INSERT INTO decor(player_id,item,x,y,rot,created) VALUES($1,$2,$3,$4,$5,$6) RETURNING id', [p.id, item, x, y, rot, Date.now()]);
  return { id: Number(r.rows[0].id) };
}
async function moveDecor(q, p, id, x, y, rot) {
  const r = await q('SELECT * FROM decor WHERE id=$1 AND player_id=$2', [int(id), p.id]);
  if (!r.rows.length) fail('Нет такого декора');
  const it = decorDef(r.rows[0].item);
  x = int(x); y = int(y); rot = ((int(rot) || 0) % 4 + 4) % 4;
  await checkDecorSpot(q, p, it, x, y, rot, int(id));
  await q('UPDATE decor SET x=$2, y=$3, rot=$4 WHERE id=$1', [int(id), x, y, rot]);
  return { id: int(id) };
}
// ---------- темы и табличка (этап 1) ----------
async function buyTheme(q, p, id) {
  const t = C.THEME_BY_ID[id]; if (!t) fail('Нет такой темы');
  if (jsonList(p.themes).includes(t.id)) fail('Эта тема уже твоя');
  if (!t.price || t.donate) fail('Эта тема продаётся за голоса');
  if (p.coins < t.price.coins) fail('Не хватает монет');
  p.coins -= t.price.coins;
  const th = jsonList(p.themes); th.push(t.id); p.themes = JSON.stringify(th);
  return { theme: t.id, cost: t.price.coins };
}
async function applyTheme(q, p, id) {
  if (!C.THEME_BY_ID[id]) fail('Нет такой темы');
  if (!jsonList(p.themes).includes(id) && id !== 'village') fail('Сначала купи тему');
  p.theme = id;
  return { theme: id };
}
// Табличка: хранится как есть (без фильтра), только убираем управляющие символы и режем по длине.
// Выводится везде только как текст (textContent / fillText), поэтому HTML в ней не исполнится.
async function setSign(q, p, text) {
  const clean = Array.from(String(text ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').trim()).slice(0, C.FARM_SIGN_MAX).join('');
  p.farm_sign = clean;
  return { sign: clean };
}
async function setCostume(q, p, id) {
  if (!jsonList(p.costumes).includes(String(id))) fail('Этого костюма у тебя нет');
  p.costume = String(id);
  return { costume: p.costume };
}
async function storeDecor(q, p, id) {
  const r = await q('DELETE FROM decor WHERE id=$1 AND player_id=$2 RETURNING item', [int(id), p.id]);
  if (!r.rows.length) fail('Нет такого декора');
  await invAdd(q, p.id, 'decor:' + r.rows[0].item, 1);
  return { item: r.rows[0].item };
}

async function pickup(q, p, id) {
  const r = await q('DELETE FROM lying WHERE id=$1 AND owner=$2 RETURNING id', [Number(id), p.id]);
  if (!r.rows.length) fail('Ключа тут уже нет');
  await invAdd(q, p.id, 'key:soviet:rusty', 1);
  const levelUp = addXp(p, 1);
  return { item: 'key:soviet:rusty', xp: 1, levelUp };
}

// ---------- соседи ----------
async function usedToday(q, actor, type, target) {
  const r = await q(`SELECT COUNT(*) AS n FROM actions WHERE actor=$1 AND day=$2 AND type=$3` + (target ? ' AND target=$4' : ''),
    target ? [actor, dayNum(), type, target] : [actor, dayNum(), type]);
  return Number(r.rows[0].n);
}
const logAction = (q, actor, target, type) => q('INSERT INTO actions(actor,target,type,day,at) VALUES($1,$2,$3,$4,$5)', [actor, target, type, dayNum(), Date.now()]);
const logEvent = (q, owner, actor, type, data) => q('INSERT INTO events(owner,actor,type,data,at) VALUES($1,$2,$3,$4,$5)', [owner, actor, type, JSON.stringify(data || {}), Date.now()]);

const toPlayer = r => r && ({
  ...r, id: Number(r.id), coins: Number(r.coins), xp: Number(r.xp), level: Number(r.level), plots_free: Number(r.plots_free), plots_paid: Number(r.plots_paid),
  tutorial: Number(r.tutorial), plants: Number(r.plants), harvests: Number(r.harvests), frame_until: Number(r.frame_until), grease_day: Number(r.grease_day),
  created: Number(r.created), seen: Number(r.seen), pity: Number(r.pity || 0), tz: Number(r.tz ?? 180), rate_raise: Number(r.rate_raise || 0), theme: r.theme || 'village', themes: r.themes || '["village"]', farm_sign: r.farm_sign || '',
  invite_code: r.invite_code || null, invited_by: r.invited_by ? Number(r.invited_by) : null, invite_rewarded: Number(r.invite_rewarded || 0), brag_day: Number(r.brag_day || 0), brag_count: Number(r.brag_count || 0), medals: r.medals || '[]', titles: r.titles || '[]', title_sel: r.title_sel || null, clan_id: r.clan_id ? Number(r.clan_id) : null, fw_until: Number(r.fw_until || 0), parcels: r.parcels || '[0,1]', zones: r.zones || '[]', costume: r.costume || 'default',
  gnome_until: Number(r.gnome_until || 0), gnome_last: Number(r.gnome_last || 0), dig_at: Number(r.dig_at || 0), chest_at: Number(r.chest_at || 0), login_day: Number(r.login_day || 0), streak: Number(r.streak || 0), costumes: r.costumes || '["default"]',
});
async function getPlayer(q, id) {
  const r = await q('SELECT * FROM players WHERE id=$1', [Number(id)]);
  return toPlayer(r.rows[0]);
}
async function savePlayer(q, p) {
  await q(`UPDATE players SET name=$2, av=$3, coins=$4, xp=$5, level=$6, plots_free=$7, plots_paid=$8, tutorial=$9, plants=$10, harvests=$11,
           frame_until=$12, trinkets=$13, grease_day=$14, seen=$15, pity=$16, tz=$17, rate_raise=$18, parcels=$19, zones=$20, costume=$21, gnome_until=$22, gnome_last=$23, dig_at=$24, chest_at=$25, login_day=$26, streak=$27, costumes=$28, theme=$29, themes=$30, farm_sign=$31, invited_by=$32, invite_rewarded=$33, brag_day=$34, brag_count=$35, medals=$36, titles=$37, title_sel=$38 WHERE id=$1`,
    [p.id, p.name, p.av, p.coins, p.xp, p.level, p.plots_free, p.plots_paid, p.tutorial, p.plants, p.harvests, p.frame_until, p.trinkets, p.grease_day, p.seen, p.pity, p.tz, p.rate_raise, p.parcels, p.zones, p.costume, p.gnome_until, p.gnome_last, p.dig_at, p.chest_at, p.login_day, p.streak, p.costumes, p.theme, p.themes, p.farm_sign, p.invited_by, p.invite_rewarded, p.brag_day, p.brag_count, p.medals, p.titles, p.title_sel]);
}

async function visitLimits(q, me, targetId) {
  const clanmate = await require('./clans').sameClan(q, me.id, targetId);   // своя связка: полив без лимита, красть нельзя
  return {
    clanmate,
    watersLeft: clanmate ? 99 : Math.max(0, B.neighborWatersPerDay - await usedToday(q, me.id, 'water')),
    stealUsed: clanmate || await usedToday(q, me.id, 'steal', targetId) >= B.stealsPerNeighborPerDay,
    tossesLeft: Math.max(0, B.tossesPerDay - await usedToday(q, me.id, 'toss')),
    tossedHere: await usedToday(q, me.id, 'toss', targetId) >= B.tossesPerNeighborPerDay,
    raisedHere: await usedToday(q, me.id, 'raise', targetId) >= 1,
  };
}
async function getNeighbor(q, me, id) {
  const t = await getPlayer(q, id);
  if (!t) fail('Сосед не найден', 404);
  if (t.id === me.id) fail('Это твоя ферма');
  return t;
}
async function farmOf(q, me, id) {
  const t = await getNeighbor(q, me, id), now = Date.now();
  const plots = await farmView(q, t, now);
  const col = await collectionOf(q, t.id);
  const hasRate = (await invGet(q, t.id, 'key:rate')) + (await invGet(q, t.id, 'key:rate:rusty')) > 0;
  return { now, owner: { ...publicPlayer(t, now), plots: plots.length, collection: Object.keys(col).length, rate: hasRate ? { raise: t.rate_raise } : null,
      parcels: jsonList(t.parcels), zones: openZones(t), costume: t.costume || 'default' },
    plots, lying: await lyingOf(q, t.id), decor: await decorOf(q, t.id), limits: await visitLimits(q, me, t.id) };
}

async function visitWater(q, me, id, idx) {
  const t = await getNeighbor(q, me, id);
  const clanmate = await require('./clans').sameClan(q, me.id, t.id);
  if (!clanmate && await usedToday(q, me.id, 'water') >= B.neighborWatersPerDay) fail('На сегодня вода у тебя кончилась — приходи завтра');
  const now = Date.now(), plots = await settleFarm(q, t, now), pl = checkPlot(t, plots, idx); idx = pl.idx;
  if (plotState(pl, now) !== 'growing') fail('Поливать можно только растущую грядку');
  if (pl.nb_watered) fail('Эту грядку уже полил кто-то из соседей');
  pl.boost_ms += remaining(pl, now) * B.neighborWaterCut; pl.nb_watered = 1;
  await savePlot(q, t.id, pl);
  await logAction(q, me.id, t.id, 'water');
  await logEvent(q, t.id, me.id, 'water', { seed: pl.seed });
  const levelUp = addXp(me, B.neighborWaterXp);
  await track(q, me, 'water'); await track(q, me, 'nwater');
  hooks.emit('visit', { actor: me.id, target: t.id, type: 'water' });
  return { plot: plotView(pl, idx, now, t), xp: B.neighborWaterXp, levelUp, limits: await visitLimits(q, me, t.id) };
}

async function visitSteal(q, me, id, idx) {
  const t = await getNeighbor(q, me, id);
  if (await require('./clans').sameClan(q, me.id, t.id)) fail('У своих по связке не таскают!');
  if (await usedToday(q, me.id, 'steal', t.id) >= B.stealsPerNeighborPerDay) fail('У этого соседа ты сегодня уже таскал — совесть надо иметь');
  const now = Date.now(), plots = await settleFarm(q, t, now), pl = checkPlot(t, plots, idx), st = plotState(pl, now); idx = pl.idx;
  if (st !== 'ripe' && st !== 'rusty') fail('Тут нечего тащить — ещё не созрело');
  if (pl.taken > 0) fail('С этой грядки уже стащили');
  if (pl.yield - pl.taken - 1 < Math.ceil(pl.yield / 2)) fail('Хозяину надо оставить хотя бы половину');
  // исход фиксируется: хозяин потом соберёт тот же ключ
  const { key: k } = resolve(pl, { forceRare: pityForce(t) });
  pl.out_key = k.id; pl.taken++;
  await savePlot(q, t.id, pl);
  const item = 'key:' + k.id + (st === 'rusty' ? ':rusty' : '');
  await invAdd(q, me.id, item, 1);
  await logAction(q, me.id, t.id, 'steal');
  await logEvent(q, t.id, me.id, 'steal', { key: k.id });
  await track(q, me, 'steal');
  hooks.emit('visit', { actor: me.id, target: t.id, type: 'steal' });
  return { item, key: k.id, rarity: k.rarity, plot: plotView(pl, idx, now, t), limits: await visitLimits(q, me, t.id) };
}

// «Ключевая ставка»: сосед раз в сутки повышает её цену у хозяина.
async function visitRaise(q, me, id) {
  const t = await getNeighbor(q, me, id), R = C.RATE;
  if ((await invGet(q, t.id, 'key:rate')) + (await invGet(q, t.id, 'key:rate:rusty')) < 1) fail('У соседа нет ключевой ставки');
  if (await usedToday(q, me.id, 'raise', t.id) >= 1) fail('Ставку этому соседу ты сегодня уже повышал');
  if (t.rate_raise >= R.max) fail('Выше уже некуда — регулятор не позволит');
  t.rate_raise = Math.min(R.max, Math.round((t.rate_raise + R.step) * 100) / 100);
  await savePlayer(q, t);
  await logAction(q, me.id, t.id, 'raise');
  await logEvent(q, t.id, me.id, 'raise', { raise: t.rate_raise });
  const levelUp = addXp(me, 1);
  return { raise: t.rate_raise, xp: 1, levelUp, limits: await visitLimits(q, me, t.id) };
}

async function visitToss(q, me, id) {
  const t = await getNeighbor(q, me, id);
  if (await usedToday(q, me.id, 'toss') >= B.tossesPerDay) fail('Ржавые ключи на сегодня кончились');
  if (await usedToday(q, me.id, 'toss', t.id) >= B.tossesPerNeighborPerDay) fail('Этому соседу ты сегодня уже подбрасывал');
  const n = await q('SELECT COUNT(*) AS n FROM lying WHERE owner=$1', [t.id]);
  if (Number(n.rows[0].n) >= B.maxLyingKeys) fail('У соседа и так весь газон в ржавых ключах');
  const [x, y] = await freeLawnTile(q, t, 'garden');
  const r = await q('INSERT INTO lying(owner,actor,at,x,y) VALUES($1,$2,$3,$4,$5) RETURNING id', [t.id, me.id, Date.now(), x, y]);
  await logAction(q, me.id, t.id, 'toss');
  await logEvent(q, t.id, me.id, 'toss', {});
  return { id: Number(r.rows[0].id), lying: await lyingOf(q, t.id), limits: await visitLimits(q, me, t.id) };
}

// случайный свободный тайл травы в открытой зоне хозяина (для подброшенных ключей, сундуков, «лежал ключ»)
async function freeLawnTile(q, owner, zoneId = null) {
  const busy = await occupancy(q, owner.id), open = openZones(owner), cand = [];
  for (let y = 1; y < MAP.H - 1; y++) for (let x = 1; x < MAP.W - 1; x++) {
    const z = MAP.zoneAt(x, y);
    if (MAP.tileAt(x, y) !== '.' || !z || !open.includes(z) || (zoneId && z !== zoneId) || busy.has(x + ',' + y)) continue;
    cand.push([x, y]);
  }
  if (!cand.length) fail('Нет свободного места');
  return pick(cand);
}

async function journal(q, p) {
  const r = await q(`SELECT e.id, e.type, e.data, e.at, e.seen, a.id AS aid, a.name, a.av FROM events e LEFT JOIN players a ON a.id=e.actor
                     WHERE e.owner=$1 AND e.type IN ('water','steal','toss','raise','trade','trade_ok','trade_no','gift','lying','invite','clan','like','farmweek') ORDER BY e.id DESC LIMIT 50`, [p.id]);
  await q(`UPDATE events SET seen=1 WHERE owner=$1 AND seen=0`, [p.id]);
  return r.rows.map(x => ({ id: Number(x.id), type: x.type, data: JSON.parse(x.data || '{}'), at: Number(x.at), unread: !Number(x.seen),
    actor: x.aid ? { id: Number(x.aid), name: x.name, av: x.av } : null }));
}

async function top(q, by) {
  const sql = by === 'collection'
    ? `SELECT p.*, (SELECT COUNT(*) FROM collection c WHERE c.player_id=p.id) AS col FROM players p ORDER BY col DESC, p.xp DESC LIMIT 50`
    : `SELECT p.*, (SELECT COUNT(*) FROM collection c WHERE c.player_id=p.id) AS col FROM players p ORDER BY p.xp DESC LIMIT 50`;
  const r = await q(sql, []);
  const now = Date.now();
  return r.rows.map(x => { const p = toPlayer(x); return { ...publicPlayer(p, now), xp: p.xp, collection: Number(x.col) }; });
}

async function neighbors(q, me, friendKids) {
  const now = Date.now();
  const r = await q(`SELECT p.*, (SELECT COUNT(*) FROM plots pl WHERE pl.player_id=p.id AND pl.seed IS NOT NULL AND pl.night=0
                       AND pl.planted_at + pl.grow_ms - pl.boost_ms <= $2 AND pl.taken = 0) AS ripe
                     FROM players p WHERE p.id<>$1 ORDER BY p.seen DESC LIMIT 200`, [me.id, now]);
  const all = r.rows.map(x => { const p = toPlayer(x); return { ...publicPlayer(p, now), kid: p.kid, ripe: Number(x.ripe) > 0 }; });
  const set = friendKids ? new Set(friendKids) : null;
  const friends = set ? all.filter(x => set.has(x.kid)) : [];
  all.forEach(x => delete x.kid); friends.forEach(x => delete x.kid);
  return { friends, all };
}

async function setTutorial(q, p, step) {
  step = Math.floor(Number(step));
  if (!(step >= 0 && step <= 99)) fail('Неверный шаг');
  if (step > p.tutorial) p.tutorial = step;
  return { tutorial: p.tutorial };
}

// Мгновенное дозревание (донат «Смазка» и dev-перемотка): добиваем рост до 100%.
async function ripenAll(q, p, shiftMs = 0) {
  const now = Date.now(), plots = await loadPlots(q, p.id);
  let n = 0;
  for (const pl of plots.values()) {
    if (!pl.seed) continue;
    if (shiftMs) { pl.night = 0; pl.boost_ms = pl.grow_ms - (now - shiftMs - pl.planted_at); }
    else if (ripeAt(pl) > now) { pl.boost_ms = pl.grow_ms - baseGrowth(pl, now); n++; }
    else continue;
    await savePlot(q, p.id, pl);
  }
  return n;
}

module.exports = {
  GameError, fail, dayNum, levelInfo, addXp, invAdd, invGet, plotLimit, openZones, inOpenZone, jsonList, freeLawnTile, occupancy, decorOf,
  placePlot, buyParcel, unlockZone, buyDecor, placeDecor, moveDecor, storeDecor, setCostume, buyTheme, applyTheme, setSign, settleFarm, farmView, fullState, meView, publicPlayer,
  plant, water, fertilize, harvest, sell, buySeed, buyItem, pickup, farmOf, visitWater, visitSteal, visitToss, visitRaise, journal, top, neighbors, setTutorial,
  getPlayer, savePlayer, toPlayer, loadPlots, savePlot, ripeAt, plotState, ripenAll, resolve, rarityWeights, isNightAt, remaining, harvestAt: (...a) => harvestOne(...a),
};
