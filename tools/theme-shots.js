// Скриншоты всех тем: node tools/theme-shots.js [папка] (сервер в dev-режиме). Для каждой ширины — обзорный лист.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:3000', OUT = path.resolve(process.argv[2] || 'shots/themes');
const api = async (t, p, b = {}) => (await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: JSON.stringify(b) })).json();
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { token } = await api('', '/api/login', { dev: 'Темы ' + Date.now().toString(36).slice(-3) });
  for (let i = 0; i < 4; i++) await api(token, '/api/dev/coins');
  await api(token, '/api/tutorial', { step: 99 });
  await api(token, '/api/sign', { text: '<b>Ферма</b> "Ключик" <script>x</script>' });   // проверка: должно показаться как текст
  await api(token, '/api/buy-seed', { seed: 'plain', qty: 6 });
  for (let i = 0; i < 6; i++) await api(token, '/api/plant', { plot: i, seed: 'plain' });
  await api(token, '/api/dev/ripen');
  for (let i = 0; i < 3; i++) await api(token, '/api/plant', { plot: i, seed: 'plain' });
  for (const [it, x, y] of [['bench', 1, 15], ['lamp', 6, 2], ['flowerbed', 3, 14]]) { await api(token, '/api/decor/buy', { item: it }); await api(token, '/api/decor/place', { item: it, x, y, rot: 0 }); }
  const themes = (await fetch(BASE + '/api/config').then(r => r.json())).themes.map(t => t.id);
  const b = await chromium.launch();
  for (const [w, h] of [[360, 740], [800, 600], [1280, 800]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addInitScript(t => { localStorage.setItem('kf_token', JSON.stringify(t)); localStorage.setItem('kf_news_v3', 'true'); localStorage.setItem('kf_music', 'false'); }, token);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '/?tod=day');
    await p.waitForFunction(() => typeof G !== 'undefined' && G.me && document.getElementById('loader').style.display === 'none');
    await p.waitForTimeout(800); await p.evaluate(() => { rewardQueue.length = 0; modalStack.slice().forEach(m => m.close()); });
    const files = [];
    for (const th of themes) for (const tod of ['day', 'night']) {
      await p.evaluate(([th, tod]) => { G.tryTheme = th; syncScene(); Eng.setTod(tod); Eng.focus(7, 6); }, [th, tod]);
      await p.waitForTimeout(1300);
      const f = path.join(OUT, `${w}-${th}-${tod}.png`); await p.screenshot({ path: f }); files.push([th + ' / ' + tod, f]);
    }
    if (errs.length) console.log(w, 'ошибки:', errs);
    // обзорный лист
    const sheet = await b.newPage({ viewport: { width: 1400, height: 400 } });
    const sc = w > 800 ? 0.32 : w > 400 ? 0.42 : 0.5;
    await sheet.setContent(`<body style="margin:4px;background:#222;font:12px sans-serif;color:#fff;display:flex;flex-wrap:wrap;gap:4px">` +
      files.map(([t, f]) => `<div><div>${t}</div><img src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}" style="width:${Math.round(w * sc)}px"></div>`).join('') + `</body>`);
    await sheet.waitForTimeout(300); await sheet.screenshot({ path: path.join(OUT, `sheet-${w}.png`), fullPage: true }); await sheet.close();
    await ctx.close();
  }
  await b.close(); console.log('Скриншоты тем: ' + OUT);
})().catch(e => { console.error(e); process.exit(1); });
