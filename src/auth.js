// Вход. В Калтенте клиент берёт marketing_id из VKAPI.getUser() и отдаёт серверу,
// сервер проверяет его через pay.getIdByMarketingId — подделать id из браузера нельзя.
// Вне Калтента (DEV_AUTH=1) — вход по имени, только для разработки.
const crypto = require('crypto');
const ovk = require('./kaltent');
const C = require('./config');
const G = require('./game');

const DEV_AUTH = process.env.DEV_AUTH === '1';
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const MID_RE = /^[0-9a-f]{1,12}_[A-Za-z0-9+/=]{20,80}$/;
const cleanName = s => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40);
const okAvatar = s => {
  s = String(s || '');
  try { const u = new URL(s); return u.protocol === 'https:' && u.host === new URL(ovk.OVK_URL).host && s.length < 400 ? s : null; } catch (e) { return null; }
};

const hits = new Map();
function rateOk(ip) {
  const now = Date.now(), a = (hits.get(ip) || []).filter(t => t > now - 600e3);
  if (a.length >= 40) return false;
  a.push(now); hits.set(ip, a); return true;
}

async function newSession(q, pid) {
  const token = crypto.randomBytes(24).toString('hex');
  await q('INSERT INTO sessions(th,player_id,created) VALUES($1,$2,$3)', [sha(token), pid, Date.now()]);
  return token;
}

async function upsertPlayer(q, kid, name, av, midHash) {
  const r = await q('SELECT * FROM players WHERE kid=$1', [kid]);
  const now = Date.now();
  if (r.rows.length) {
    const p = G.toPlayer(r.rows[0]);
    if (name) p.name = name;
    if (av) p.av = av;
    p.seen = now;
    await G.savePlayer(q, p);
    if (midHash) await q('UPDATE players SET mid_hash=$2 WHERE id=$1', [p.id, midHash]);
    return { p, created: false };
  }
  const B = C.BALANCE;
  const ins = await q(`INSERT INTO players(kid,mid_hash,name,av,coins,plots_free,created,seen) VALUES($1,$2,$3,$4,$5,$6,$7,$7) RETURNING *`,
    [kid, midHash, name || 'Ключник', av, B.startCoins, B.startPlots, now]);
  const p = G.toPlayer(ins.rows[0]);
  for (const [k, n] of Object.entries(B.startSeeds)) await G.invAdd(q, p.id, 'seed:' + k, n);
  // стартовые грядки на первых участках огорода
  const spots = C.MAP.defaultPlotSpots();
  for (let i = 0; i < B.startPlots; i++) await q('INSERT INTO plots(player_id, idx, x, y) VALUES($1,$2,$3,$4)', [p.id, i, spots[i][0], spots[i][1]]);
  return { p, created: true };
}

// body: { mid, name?, av? }  или  { dev: 'Имя' }
async function login(q, body, ip) {
  if (!rateOk(ip)) G.fail('Слишком часто, подожди пару минут', 429);
  if (body.dev !== undefined) {
    if (!DEV_AUTH) G.fail('Вход без Калтента выключен', 403);
    const name = cleanName(body.dev);
    if (name.length < 2) G.fail('Имя — от 2 символов');
    const { p, created } = await upsertPlayer(q, 'dev-' + sha(name.toLowerCase()).slice(0, 10), name, null, null);
    return { token: await newSession(q, p.id), created };
  }
  const mid = String(body.mid || '');
  if (!MID_RE.test(mid)) G.fail('Нет данных пользователя Калтента');
  const midHash = sha(mid);
  // уже проверяли этот marketing_id — повторно в Калтент не ходим
  const known = await q('SELECT * FROM players WHERE mid_hash=$1', [midHash]);
  let kid, name = cleanName(body.name), av = okAvatar(body.av);
  if (known.rows.length) { kid = known.rows[0].kid; name = null; av = null; }   // имя/аватар — как проверили при первом входе
  else {
    if (!ovk.configured()) G.fail('Сервер игры не настроен: нет OVK_TOKEN', 503);
    let id;
    try { id = await ovk.idByMarketingId(mid); }
    catch (e) { G.fail(e.network ? 'Калтент не отвечает, попробуй позже' : 'Калтент не подтвердил пользователя', e.network ? 503 : 401); }
    kid = String(id);
    try { const u = await ovk.userInfo(id); if (u) { name = cleanName(u.name) || name; av = okAvatar(u.av) || av; } } catch (e) { /* имя из клиента */ }
  }
  const { p, created } = await upsertPlayer(q, kid, name, av, midHash);
  return { token: await newSession(q, p.id), created };
}

async function playerByToken(q, token) {
  if (!token) return null;
  const r = await q('SELECT p.* FROM sessions s JOIN players p ON p.id=s.player_id WHERE s.th=$1', [sha(token)]);
  return G.toPlayer(r.rows[0]);
}

async function friendKids(p) {
  if (p.kid.startsWith('dev-')) return null;            // dev-игрокам соседи — все
  if (!ovk.configured()) return null;
  try { return await ovk.friendIds(p.kid); } catch (e) { return null; }
}

module.exports = { DEV_AUTH, login, playerByToken, friendKids };
