// Скриншоты для проверки вида: node tools/shots.js [папка] (сервер в dev-режиме должен быть запущен).
// Готовит игрока с грядками на разных стадиях и снимает 360/800/1280 px днём и ночью + открытые окна.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:3000';
const OUT = path.resolve(process.argv[2] || 'shots');

async function api(token, p, body = {}) {
  const r = await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(body) });
  return r.json();
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  // игрок-фотограф с разнообразной фермой
  const { token } = await api('', '/api/login', { dev: 'Фотограф ' + Date.now().toString(36).slice(-3) });
  for (let i = 0; i < 6; i++) await api(token, '/api/dev/coins');
  await api(token, '/api/tutorial', { step: 99 });
  if (process.env.SETUP !== '0') {
    await api(token, '/api/buy-seed', { seed: 'plain', qty: 6 });
    await api(token, '/api/buy-seed', { seed: 'mystery', qty: 3 });
    await api(token, '/api/buy-seed', { seed: 'shiny', qty: 3 });
    for (const [i, s] of [[0, 'mystery'], [1, 'shiny'], [2, 'plain']]) await api(token, '/api/plant', { plot: i, seed: s });
    await api(token, '/api/dev/ripen');
    for (const [i, s] of [[3, 'plain'], [4, 'shiny'], [5, 'mystery']]) await api(token, '/api/plant', { plot: i, seed: s });
    await api(token, '/api/water', { plot: 3 });
  }
  const extra = process.env.EXTRA ? require(path.resolve(process.env.EXTRA)) : null;
  if (extra && extra.setup) await extra.setup(token, api);

  const browser = await chromium.launch();
  const sizes = [[360, 740], [800, 600], [1280, 800]];
  for (const [w, h] of sizes) for (const tod of ['day', 'night']) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: w < 500 });
    await ctx.addInitScript(t => { localStorage.setItem('kf_token', JSON.stringify(t)); localStorage.setItem('kf_news_v3', 'true'); }, token);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`${BASE}/?tod=${tod}`);
    await page.waitForFunction(() => typeof G !== 'undefined' && G.me && document.getElementById('loader').style.display === 'none', null, { timeout: 15000 });
    await page.waitForTimeout(500);
    if (extra && extra.focus) await page.evaluate(extra.focus);
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(OUT, `${w}-${tod}.png`) });
    if (tod === 'day') {
      for (const [name, js] of Object.entries(extra && extra.windows || { shop: 'openShop()', ring: 'openCollection()' })) {
        await page.evaluate(js);
        await page.waitForTimeout(900);
        await page.screenshot({ path: path.join(OUT, `${w}-${name}.png`) });
        await page.evaluate(() => modalStack.slice().forEach(m => m.close()));
        await page.waitForTimeout(300);
      }
    }
    if (errors.length) console.log(`[${w} ${tod}] ошибки:`, errors.filter(e => !/GameAPI|kaltent/.test(e)));
    await ctx.close();
  }
  await browser.close();
  console.log('Скриншоты: ' + OUT);
})().catch(e => { console.error(e); process.exit(1); });
