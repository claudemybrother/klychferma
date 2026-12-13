// Ключевой огород — сервер. Node.js 18+.
// Запуск: npm start (Postgres через DATABASE_URL) или npm run dev (локально, PGlite + тестовый вход и покупки).
const http = require('http'), fs = require('fs'), path = require('path');
const db = require('./src/db');
const C = require('./src/config');
const G = require('./src/game');
const auth = require('./src/auth');
const pay = require('./src/payments');
const ovk = require('./src/kaltent');
const routes = require('./src/routes');

const PORT = Number(process.env.PORT || 3000);
const PUBLIC = path.join(__dirname, 'public');
const ADMIN_KEY = process.env.ADMIN_KEY || '';

// ---------- ассеты: имя → файл (PNG важнее SVG, чтобы можно было подменить спрайт) ----------
function scan(dir, exts) {
  const out = {};
  let files = [];
  try { files = fs.readdirSync(dir); } catch (e) { return out; }
  for (const f of files) {
    const ext = path.extname(f).toLowerCase(), base = path.basename(f, path.extname(f));
    const rank = exts.indexOf(ext);
    if (rank < 0) continue;
    if (!(base in out) || rank < exts.indexOf(path.extname(out[base]).toLowerCase())) out[base] = f;
  }
  return out;
}
function publicConfig() {
  return {
    map: C.MAP.publicMap(), decor: C.DECOR, lying: require('./src/config/events').LYING, mech: require('./src/config/mechanics'), keys: C.KEYS, seeds: C.SEEDS, mods: C.MODS, fertilizer: C.FERTILIZER, rarityOrder: C.RARITY_ORDER, rarity: C.RARITY, donate: C.DONATE.map(({ effect, ...d }) => d),
    levelSteps: Array.from({ length: 40 }, (_, i) => C.levelStep(i + 1)),
    balance: { selfWaterCut: C.BALANCE.selfWaterCut, neighborWaterCut: C.BALANCE.neighborWaterCut, rustAfterHours: C.BALANCE.rustAfterHours,
      rustySellFactor: C.BALANCE.rustySellFactor, maxPaidPlots: C.BALANCE.maxPaidPlots,
      neighborWatersPerDay: C.BALANCE.neighborWatersPerDay, tossesPerDay: C.BALANCE.tossesPerDay },
    sprites: scan(path.join(PUBLIC, 'assets', 'sprites'), ['.png', '.webp', '.svg']),
    themes: C.THEMES, signMax: C.FARM_SIGN_MAX, gameLink: require('./src/social').gameLink(), social: require('./src/config/social'), mini: require('./src/config/minigames'), wx: require('./src/config/weather'), titles: require('./src/config/titles').TITLES, farmweek: require('./src/config/farmweek').FARMWEEK, ach: { tiers: require('./src/config/achievements').ACH_TIERS, max: require('./src/config/achievements').MEDALS_MAX, total: require('./src/config/achievements').ACHIEVEMENTS.length },
    themeAssets: Object.fromEntries(C.THEMES.map(t => [t.id, scan(path.join(PUBLIC, 'assets', 'themes', t.id), ['.png', '.webp', '.svg'])])),
    sfx: scan(path.join(PUBLIC, 'assets', 'sfx'), ['.ogg', '.mp3', '.wav']),
    devAuth: auth.DEV_AUTH, devPayments: pay.DEV, ovkUrl: ovk.OVK_URL,
  };
}

// ---------- статика ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.ico': 'image/x-icon' };
function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url === '/' ? '/index.html' : url);
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep)) return false;
  let st; try { st = fs.statSync(file); } catch (e) { return false; }
  if (!st.isFile()) return false;
  const ext = path.extname(file).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Length': st.size,
    'Cache-Control': ext === '.html' || process.env.DEV_AUTH === '1' ? 'no-cache' : 'public, max-age=300' });
  fs.createReadStream(file).pipe(res);
  return true;
}

// ---------- HTTP-обвязка ----------
function send(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization' });
  res.end(JSON.stringify(obj));
}
const readBody = req => new Promise((ok, no) => {
  let b = ''; req.on('data', d => { b += d; if (b.length > 16384) { no(Object.assign(new Error('big'), { status: 413 })); req.destroy(); } });
  req.on('end', () => { try { const j = b ? JSON.parse(b) : {}; ok(j && typeof j === 'object' ? j : {}); } catch (e) { no(Object.assign(new Error('bad json'), { status: 400 })); } });
});

// Один игровой запрос за раз: так балансы и грядки не гоняются друг с другом (для ~50 игроков этого хватает с запасом).
let chain = Promise.resolve();
const locked = fn => { const r = chain.then(fn); chain = r.catch(() => {}); return r; };

async function handleApi(req, res, url) {
  const body = await readBody(req);
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  if (url === '/api/login') {
    const out = await locked(() => db.tx(q => auth.login(q, body, ip)));
    return send(res, 200, { ok: true, ...out });
  }
  const h = routes[url];
  if (!h) return send(res, 404, { error: 'Не найдено' });
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const ctx = {};
  if (url === '/api/neighbors' || url === '/api/lying/active') {               // сетевой запрос к Калтенту — вне блокировки
    const p0 = await db.tx(q => auth.playerByToken(q, token));
    if (p0) ctx.friendKids = await auth.friendKids(p0);
  }
  const [code, out] = await locked(() => db.tx(async q => {
    const p = await auth.playerByToken(q, token);
    if (!p) return [401, { error: 'Нужно войти заново' }];
    p.seen = Date.now();
    if (Number.isInteger(body.tz) && Math.abs(body.tz) <= 840) p.tz = body.tz;   // часовой пояс игрока (минуты к UTC) — для ночных семян
    const lvl0 = p.level;
    await require('./src/clans').warm(q);       // кэш названий связок для подписей у аватаров
    await require('./src/farmweek').finalize(q, p);   // итоги прошедших недель «Фермы недели» (лениво)
    const o = await h(q, p, body, ctx);
    // после любого действия: награда за приглашение (если дорос) и предложения «похвастаться» (создаёт сервер)
    const Social = require('./src/social');
    const inv = await Social.checkInviteReward(q, p);
    await require('./src/achievements').afterRequest(q, p);   // достижения за уровень, коллекцию, серию
    const brags = await Social.flushOffers(q, p, lvl0);
    brags.push(...await require('./src/farmweek').pendingBrags(q, p));
    if (o && !o.__status) { if (brags.length) o.brags = brags; if (inv) o.inviteReward = inv; if (p._ach && p._ach.length) o.achievements = p._ach; }
    await G.savePlayer(q, p);
    if (o && o.__status) { const { __status, ...rest } = o; return [__status, rest]; }
    return [200, o];
  }));
  send(res, code, { ok: code === 200, ...out });
}

async function adminPurchases(req, res, u) {
  if (!ADMIN_KEY || u.searchParams.get('key') !== ADMIN_KEY) return send(res, 403, { error: 'Нужен ADMIN_KEY' });
  const r = await db.query(`SELECT pu.id, pu.created, pu.status, pu.item, pu.price, pu.kid, p.name, pu.signature, pu.detail
                            FROM purchases pu LEFT JOIN players p ON p.id = pu.player_id ORDER BY pu.id DESC LIMIT 500`);
  send(res, 200, { purchases: r.rows.map(x => ({ ...x, created: new Date(Number(x.created)).toISOString() })) });
}

// Статистика «Лежал ключ» за неделю — простым текстом, чтобы скопировать в Telegram.
async function lyingWeek(req, res, u) {
  if (!ADMIN_KEY || u.searchParams.get('key') !== ADMIN_KEY) return send(res, 403, { error: 'Нужен ADMIN_KEY' });
  const text = await db.tx(q => require('./src/lyingkey').weekText(q));
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(text);
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), url = u.pathname;
  try {
    if (req.method === 'OPTIONS') return send(res, 204, {});
    if (req.method === 'GET' && url === '/api/config') return send(res, 200, publicConfig());
    if (req.method === 'GET' && url === '/api/admin/purchases') return await adminPurchases(req, res, u);
    if (req.method === 'GET' && url === '/api/lying/week') return await lyingWeek(req, res, u);
    if (req.method === 'POST' && url.startsWith('/api/')) return await handleApi(req, res, url);
    if (req.method === 'GET' && serveStatic(req, res, url)) return;
    send(res, 404, { error: 'Не найдено' });
  } catch (e) {
    if (e instanceof G.GameError || e.status) return send(res, e.status || 400, { ok: false, error: e.message });
    console.error(e);
    send(res, 500, { ok: false, error: 'Ошибка сервера' });
  }
});

async function start() {
  await db.open();
  if (process.env.LYING_EVENTS !== '0') require('./src/lyingkey').startScheduler(db, locked);
  return new Promise(r => server.listen(PORT, () => {
    console.log(`Ключевой огород: http://localhost:${PORT}  (БД: ${db.kind()})`);
    console.log(`  вход: ${ovk.configured() ? 'через Калтент (OVK_TOKEN задан)' : 'Калтент НЕ настроен (нет OVK_TOKEN)'}${auth.DEV_AUTH ? ' + тестовый (DEV_AUTH=1)' : ''}`);
    console.log(`  платежи: ${ovk.paymentsConfigured() ? 'pay.verifyOrder, app ' + process.env.OVK_APP_ID : 'НЕ настроены (нужны OVK_TOKEN и OVK_APP_ID)'}${pay.DEV ? ' + ТЕСТОВЫЕ (DEV_PAYMENTS=1)' : ''}`);
    r(server);
  }));
}
module.exports = { start, server };
if (require.main === module) start().catch(e => { console.error(e); process.exit(1); });
