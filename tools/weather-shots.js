// Скриншоты погоды: каждая погода в нескольких темах + окна прогноза и торговца.
// Сервер с DEV_AUTH=1:  BASE=http://localhost:3077 node tools/weather-shots.js [папка]
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:3000';
const OUT = path.resolve(process.argv[2] || 'shots/weather');
const api = async (t, p, b = {}) => (await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: JSON.stringify(b) })).json();
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const t = (await api('', '/api/login', { dev: 'Синоптик' + Date.now() % 1000 })).token;
  for (let i = 0; i < 5; i++) await api(t, '/api/dev/coins');
  await api(t, '/api/dev/time', { ms: 4 * 3600e3 });            // появится сундук (виден хуже в тумане)
  const b = await chromium.launch();
  const errs = [];
  const shot = async (w, h, tod, theme, wx, name, js) => {
    await api(t, '/api/dev/weather', { id: wx });
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addInitScript(t => { localStorage.setItem('kf_token', JSON.stringify(t)); localStorage.setItem('kf_news_v4', 'true'); localStorage.setItem('kf_invite_asked', 'true'); localStorage.setItem('kf_lp_help', 'true'); }, t);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    for (let i = 0; i < 3; i++) { try { await p.goto(`${BASE}/?tod=${tod}`, { waitUntil: 'domcontentloaded' }); break; } catch (e) { if (i === 2) throw e; } }
    await p.waitForFunction(() => typeof G !== 'undefined' && G.me && document.getElementById('loader').style.display === 'none');
    await p.waitForTimeout(800);
    await p.evaluate(th => { finishTutor && finishTutor(); rewardQueue.length = 0; modalStack.slice().forEach(m => m.close()); if (th) { G.tryTheme = th; syncScene(); } }, theme);
    if (js) { await p.evaluate(js); }
    await p.waitForTimeout(wx === 'storm' ? 2600 : 1500);
    await p.screenshot({ path: path.join(OUT, name + '.png') });
    await ctx.close();
  };
  for (const wx of ['clear', 'rain', 'storm', 'fog', 'snow', 'wind'])
    for (const th of ['village', 'autumn', 'garage', 'retro', 'dungeon', 'keyhole']) await shot(800, 600, 'day', th, wx, `${wx}-${th}`);
  for (const wx of ['rain', 'snow']) await shot(800, 600, 'night', 'village', wx, `${wx}-village-night`);
  await api(t, '/api/dev/merchant', { on: true });
  for (const [w, h] of [[360, 740], [800, 600], [1280, 800]]) {
    await shot(w, h, 'day', null, 'rain', `hud-${w}`);
    await shot(w, h, 'day', null, 'rain', `forecast-${w}`, () => openForecast());
    await shot(w, h, 'day', null, 'rain', `merchant-${w}`, () => openMerchant());
  }
  await api(t, '/api/dev/merchant', { on: false });
  await api(t, '/api/dev/weather', { id: null });
  console.log('Скриншоты: ' + OUT, errs.length ? '\nОшибки JS: ' + errs.join(' | ') : '');
  await b.close();
})();
