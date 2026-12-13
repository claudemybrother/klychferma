// Погода и бродячий торговец. Всё детерминировано по времени: одинаково у всех, без планировщика.
const crypto = require('crypto');
const { WEATHER, MERCHANT } = require('./config/weather');

const H = 3600e3, D = 24 * H;
const SALT = process.env.WEATHER_SALT || 'klych-ferma';
// «случайное» число [0,1) из строки — одно и то же для всех серверов и запросов
const hrand = s => crypto.createHash('sha256').update(SALT + ':' + s).digest().readUInt32BE(0) / 2 ** 32;
const pickW = (entries, u) => { const tot = entries.reduce((a, [, w]) => a + w, 0); let x = u * tot; for (const [v, w] of entries) { if (x < w) return v; x -= w; } return entries[entries.length - 1][0]; };

const SLOT = WEATHER.slotHours * H;
const slotOf = t => Math.floor(t / SLOT);
const localMonth = t => new Date(t + WEATHER.tzHours * H).getUTCMonth() + 1;
const isWinter = t => WEATHER.winterMonths.includes(localMonth(t));
// Тесты могут подменить погоду (только при DEV_AUTH=1)
let forced = null;
function weatherOfSlot(slot) {
  if (forced) return forced;
  const t = slot * SLOT, w = WEATHER.weights[isWinter(t) ? 'winter' : 'summer'];
  return pickW(Object.entries(w), hrand('wx:' + slot));
}
const weatherAt = (t = Date.now()) => weatherOfSlot(slotOf(t));
function weatherView(now = Date.now()) {
  const s = slotOf(now), list = [];
  for (let i = 0; i <= WEATHER.forecast; i++) {
    const id = weatherOfSlot(s + i), T = WEATHER.types[id];
    list.push({ id, name: T.name, icon: T.icon, desc: T.desc, from: (s + i) * SLOT, to: (s + i + 1) * SLOT });
  }
  return { now: list[0], forecast: list.slice(1), winter: isWinter(now) };
}
// Отрезки дождя, пересекающие [a, b]
function rainSpans(a, b) {
  const out = [];
  for (let s = slotOf(a); s <= slotOf(b); s++) if (weatherOfSlot(s) === 'rain') out.push([Math.max(a, s * SLOT), Math.min(b, (s + 1) * SLOT)]);
  return out;
}

// ---------- бродячий торговец ----------
const localDay = t => Math.floor((t + WEATHER.tzHours * H) / D);
const dayStart = d => d * D - WEATHER.tzHours * H;     // полночь по Новосибирску, в UTC-мс
function visitsOfDay(d) {
  const [lo, hi] = MERCHANT.visitsPerDay, n = lo + Math.floor(hrand('mv:' + d) * (hi - lo + 1));
  const from = MERCHANT.windowFrom, to = MERCHANT.windowTo - MERCHANT.stayHours, part = (to - from) / n, out = [];
  for (let i = 0; i < n; i++) {
    // каждый визит — в своей части окна, поэтому визиты не пересекаются
    const hStart = from + part * i + hrand(`mh:${d}:${i}`) * Math.max(0, part - MERCHANT.stayHours);
    const start = dayStart(d) + Math.round(hStart * 4) / 4 * H;
    out.push({ id: d * 10 + i, start, end: start + MERCHANT.stayHours * H });
  }
  return out;
}
function offersOf(visitId) {
  const pool = MERCHANT.pool.map(([w, o], i) => [i, w]), out = [];
  for (let k = 0; k < MERCHANT.offers && pool.length; k++) {
    const i = pickW(pool, hrand(`mo:${visitId}:${k}`));
    pool.splice(pool.findIndex(([j]) => j === i), 1);
    out.push({ idx: out.length, pool: i, ...MERCHANT.pool[i][1] });
  }
  return out;
}
let forcedVisit = null;     // для тестов
function merchantNow(now = Date.now()) {
  if (forcedVisit && now < forcedVisit.end) return forcedVisit;
  const d = localDay(now);
  return [...visitsOfDay(d - 1), ...visitsOfDay(d)].find(v => now >= v.start && now < v.end) || null;
}
function merchantNext(now = Date.now()) {
  const d = localDay(now);
  return [...visitsOfDay(d), ...visitsOfDay(d + 1)].find(v => v.start > now) || null;
}
async function merchantView(q, p, now = Date.now()) {
  const v = merchantNow(now), next = merchantNext(now);
  if (!v) return { here: false, next: next && next.start };
  const bought = (await q('SELECT idx, n FROM merchant_buys WHERE player_id=$1 AND visit_id=$2', [p.id, v.id])).rows;
  const left = Object.fromEntries(bought.map(r => [Number(r.idx), Number(r.n)]));
  return { here: true, id: v.id, until: v.end, offers: offersOf(v.id).map(o => ({ idx: o.idx, label: o.label, price: o.price, give: o.give, left: MERCHANT.limitPerOffer - (left[o.idx] || 0) })) };
}
async function merchantBuy(q, p, idx) {
  const G = require('./game'), Mech = require('./mechanics'), Mini = require('./minigames');
  const v = merchantNow();
  if (!v) G.fail('Торговец уже ушёл');
  const o = offersOf(v.id)[Math.floor(Number(idx))];
  if (!o) G.fail('Такого товара нет');
  const r = (await q('SELECT n FROM merchant_buys WHERE player_id=$1 AND visit_id=$2 AND idx=$3', [p.id, v.id, o.idx])).rows[0];
  if (r && Number(r.n) >= MERCHANT.limitPerOffer) G.fail('Это ты уже купил — торговец больше не продаст');
  if (p.coins < o.price) G.fail('Не хватает монет');
  p.coins -= o.price;
  await q(`INSERT INTO merchant_buys(player_id,visit_id,idx,n) VALUES($1,$2,$3,1) ON CONFLICT(player_id,visit_id,idx) DO UPDATE SET n = merchant_buys.n + 1`, [p.id, v.id, o.idx]);
  const { pick, bait, ...rest } = o.give;
  const got = await Mech.grant(q, p, rest);
  if (pick) { await G.invAdd(q, p.id, 'pick', pick); got.pick = pick; }
  if (bait) { await Mini.addBait(q, p, bait); got.bait = bait; }
  await Mech.track(q, p, 'merchant');
  return { bought: o.label, price: o.price, ...got };
}

module.exports = { weatherAt, weatherView, rainSpans, merchantNow, merchantView, merchantBuy,
  _force: w => { forced = w || null; }, _forceVisit: on => { forcedVisit = on ? { id: -1 - Math.floor(Date.now() / 1e3 % 1e6), start: Date.now(), end: Date.now() + MERCHANT.stayHours * H } : null; } };
