// Прогон через настоящий интерфейс (Playwright): герой ходит, очередь, сбор, посадка, стройка, визит.
// node tools/play.js  (сервер в dev-режиме должен быть запущен; BASE — адрес)
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3000';
let fails = 0;
const ok = (c, m) => { console.log((c ? '  ✔ ' : '  ✘ ') + m); if (!c) fails++; };
async function api(token, p, body = {}) {
  const r = await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(body) });
  return r.json();
}

(async () => {
  const tag = Date.now().toString(36).slice(-3);
  const { token } = await api('', '/api/login', { dev: 'Игрок ' + tag });
  const nb = (await api('', '/api/login', { dev: 'Сосед ' + tag })).token;
  for (const t of [token, nb]) { for (let i = 0; i < 3; i++) await api(t, '/api/dev/coins'); await api(t, '/api/tutorial', { step: 99 }); }
  await api(token, '/api/buy-seed', { seed: 'plain', qty: 6 });
  await api(token, '/api/plant', { plot: 0, seed: 'plain' }); await api(token, '/api/plant', { plot: 1, seed: 'plain' });
  await api(token, '/api/dev/ripen');
  await api(nb, '/api/buy-seed', { seed: 'plain', qty: 2 }); await api(nb, '/api/plant', { plot: 0, seed: 'plain' }); await api(nb, '/api/plant', { plot: 1, seed: 'plain' }); await api(nb, '/api/dev/ripen');

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 800, height: 600 } });
  await ctx.addInitScript(t => { localStorage.setItem('kf_token', JSON.stringify(t)); localStorage.setItem('kf_news_v3', 'true'); }, token);
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (/^TAP|^EXC|^EV/.test(m.text())) console.log('   ', m.text()); });
  await page.goto(BASE + '/?tod=day');
  await page.waitForFunction(() => typeof G !== 'undefined' && G.me && document.getElementById('loader').style.display === 'none', null, { timeout: 15000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => { const o = Eng.onTap; Eng.onTap = h => { console.log('TAP ' + h.type + ' ' + h.tx + ',' + h.ty); try { o(h); } catch (e) { console.log('EXC ' + e.stack); } }; });
  const tapTile = async (x, y, focus = true) => { const s = await page.evaluate(([x, y, f]) => { if (f) Eng.focus(x, y); return Eng.tileScreen(x, y); }, [x, y, focus]); await page.waitForTimeout(60); await page.mouse.click(s.x, s.y); };
  const waitFor = async (fn, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await page.evaluate(fn)) return true; await page.waitForTimeout(250); } return false; };
  const closeModals = () => page.evaluate(() => { rewardQueue.length = 0; modalStack.slice().forEach(m => m.close()); });
  const st = () => page.evaluate(() => ({ inv: G.inv, plots: G.plots.map(p => ({ idx: p.idx, x: p.x, y: p.y, state: p.state })), hero: [Eng.hero.x, Eng.hero.y], q: Q.list.length, decor: G.decor.length, me: G.me }));

  console.log('\nХодьба');
  let s0 = await st();
  await tapTile(4, 8); await page.waitForTimeout(2500);
  let s1 = await st();
  ok(Math.hypot(s1.hero[0] - (4 * 64 + 32), s1.hero[1] - (8 * 64 + 42)) < 20, `герой дошёл до тайла (4,8): ${s1.hero.map(Math.round)}`);

  console.log('\nОчередь: собрать две грядки');
  const ripe = s1.plots.filter(p => p.state === 'ripe');
  // карточка грядки по тапу (без выбранного инструмента)
  await tapTile(ripe[0].x, ripe[0].y); await page.waitForTimeout(300);
  const card = await page.evaluate(() => $('plotCard').classList.contains('show') && $('plotCard').textContent);
  ok(card && /Созрело/.test(card) && /Собрать/.test(card), 'тап по грядке — карточка: ' + (card || '').replace(/\s+/g, ' ').slice(0, 70));
  await page.mouse.click(20, 300); await page.waitForTimeout(200);
  ok(await page.evaluate(() => !$('plotCard').classList.contains('show')), 'тап мимо закрывает карточку');
  await page.click('#tool-hand'); await page.waitForTimeout(200);       // быстрый режим «Рука»
  const sa = await page.evaluate(([a, b]) => { Eng.focus((a.x + b.x) / 2, (a.y + b.y) / 2); return [Eng.tileScreen(a.x, a.y), Eng.tileScreen(b.x, b.y)]; }, [ripe[0], ripe[1]]);
  await page.mouse.click(sa[0].x, sa[0].y); await page.mouse.click(sa[1].x, sa[1].y);
  await page.waitForTimeout(300);
  const qn = await page.evaluate(() => Eng.marks.length);
  ok(qn >= 1, 'над целями появились номера очереди: ' + qn);
  await waitFor(() => !Q.list.length && !Q.running);
  await page.waitForTimeout(1200);
  s1 = await st();
  const keys = Object.entries(s1.inv).filter(([k]) => k.startsWith('key:')).reduce((a, [, n]) => a + n, 0);
  ok(keys === 4 && s1.q === 0, `герой обошёл обе грядки и собрал 4 ключа (очередь пуста: ${s1.q === 0})`);

  console.log('\nПосадка через мешок');
  await closeModals(); await page.waitForTimeout(300);
  const empty = s1.plots.find(p => p.state === 'empty');
  await page.click('#tool-hand'); await page.click('#tool-hand').catch(() => {});
  await page.evaluate(() => { setTool(null); Q.list.length = 0; });
  await tapTile(empty.x, empty.y); await page.waitForTimeout(400);
  await page.click('#plotCard [data-a]'); await page.waitForTimeout(300);
  await page.click('#seedPop .seed'); await page.waitForTimeout(4500);
  s1 = await st();
  ok(s1.plots.find(p => p.idx === empty.idx).state === 'growing', 'выбрал семя — герой дошёл и посадил');

  console.log('\nВскопать новую грядку на участке');
  const before = s1.me.plots;
  const free = await page.evaluate(() => { for (let y = 3; y < 11; y++) for (let x = 7; x < 15; x++) if (Eng.tile(x, y) === 'p' && G.me.parcels.includes(Eng.parcelAt(x, y)) && !G.plots.some(p => p.x === x && p.y === y)) return [x, y]; });
  await tapTile(free[0], free[1]); await page.waitForTimeout(4000);
  s1 = await st();
  ok(s1.me.plots === before + 1, `вскопана грядка на (${free}): ${before} → ${s1.me.plots}`);

  console.log('\nЗакрытая зона');
  await closeModals();
  await tapTile(40, 26); await page.waitForTimeout(600);
  const title = await page.evaluate(() => (document.querySelector('.win-head') || {}).textContent);
  ok(title === 'Лес с тайниками', 'тап по туману открывает окно зоны: ' + title);
  await page.evaluate(() => modalStack.slice().forEach(m => m.close()));

  console.log('\nСтройка');
  await api(token, '/api/decor/buy', { item: 'bench', qty: 1 });
  await page.evaluate(() => poll(true)); await page.waitForTimeout(800);
  await page.click('#tool-build'); await page.waitForTimeout(300);
  await page.click('#buildBar [data-d="bench"]'); await page.waitForTimeout(200);
  await tapTile(2, 9); await page.waitForTimeout(200);
  const ghostOk = await page.evaluate(() => Eng.ghost && Eng.ghost.ok);
  ok(ghostOk, 'призрак скамейки зелёный на свободной траве');
  await page.click('#buildBar [data-ok]'); await page.waitForTimeout(800);
  s1 = await st();
  ok(s1.decor === 1, 'скамейка поставлена (декор на сервере: ' + s1.decor + ')');
  await tapTile(2, 9); await page.waitForTimeout(200);
  await page.click('#buildBar [data-rot2]'); await page.waitForTimeout(700);
  const rot = await page.evaluate(() => G.decor[0].rot);
  ok(rot === 1, 'скамейка повёрнута: rot=' + rot);
  await page.click('#buildBar [data-store]'); await page.waitForTimeout(700);
  s1 = await st();
  ok(s1.decor === 0 && s1.inv['decor:bench'] === 1, 'убрана обратно на склад');
  await page.click('#buildBar [data-done]');

  console.log('\nВ гостях: дойти и стащить');
  const nid = (await api(nb, '/api/state')).me.id;
  await page.evaluate(id => visit(id), nid); await page.waitForTimeout(1800);
  const vp = await page.evaluate(() => G.visit.plots.filter(p => p.state === 'ripe').map(p => [p.x, p.y]));
  await closeModals(); await tapTile(vp[0][0], vp[0][1]); await page.waitForTimeout(300);
  await page.click('#plotCard .btn.red'); await page.waitForTimeout(6000);
  const stolen = await page.evaluate(() => G.visit.limits.stealUsed);
  ok(stolen, 'герой дошёл до грядки соседа и стащил ключ');

  await page.evaluate(() => goHome()); await page.waitForTimeout(1800);

  console.log('\nЭтап 4: мастерская, сундук, раскопки, задания');
  for (let i = 0; i < 3; i++) await api(token, '/api/dev/coins');
  await api(token, '/api/dev/give', { item: 'key:domofon:rusty', qty: 3 });
  await page.evaluate(() => poll(true)); await page.waitForTimeout(800);
  await closeModals();
  await tapTile(29, 8); await waitFor(() => !!document.querySelector('.win-head'));          // наковальня в мастерской — герой идёт через полкарты
  let wt = await page.evaluate(() => (document.querySelector('.win-head') || {}).textContent);
  ok(wt === 'Мастерская ключника', 'дошёл до наковальни — открылась мастерская: ' + wt);
  await page.click('[data-smelt]'); await page.waitForTimeout(900);
  wt = await page.evaluate(() => [...document.querySelectorAll('.win-head')].map(x => x.textContent).join('|'));
  ok(/Переплавка/.test(wt), 'переплавка показала награду');
  await closeModals();
  await page.evaluate(() => api('/api/dev/time', { ms: 4 * 3600e3 }).then(r => applyState(r.state)));
  await page.waitForTimeout(500); await closeModals();
  const ch = await page.evaluate(() => G.extra.chests[0]);
  ok(!!ch, 'на карте появился сундук: замок под ' + (ch && ch.lock));
  await api(token, '/api/dev/give', { item: 'key:' + ch.lock, qty: 1 });
  await page.evaluate(() => poll(true)); await page.waitForTimeout(600); await closeModals();
  // сундук мог появиться у края карты — под лентой соседей/панелью; тогда «нажимаем» на него напрямую
  const under = await page.evaluate(([x, y]) => { Eng.focus(x, y); const p = Eng.tileScreen(x, y); const e = document.elementFromPoint(p.x, p.y); return !e || e.tagName !== 'CANVAS'; }, [ch.x, ch.y]);
  if (under) await page.evaluate(c => TapHandlers.chest({ chest: G.extra.chests.find(x => x.id === c) }), ch.id); else await tapTile(ch.x, ch.y);
  await waitFor(() => [...document.querySelectorAll('.win-head')].some(x => /Сундук/.test(x.textContent)));
  wt = await page.evaluate(() => [...document.querySelectorAll('.win-head')].map(x => x.textContent).join('|'));
  ok(/Сундук открыт/.test(wt), 'герой дошёл до сундука и открыл его ключом: ' + wt);
  await closeModals(); await page.waitForTimeout(400);
  await tapTile(3, 6); await waitFor(() => [...document.querySelectorAll('.win-head')].some(x => /Задания/.test(x.textContent)));
  await page.waitForTimeout(800);
  wt = await page.evaluate(() => (document.querySelector('.win-head') || {}).textContent);
  ok(wt === 'Задания деда Кузьмича', 'дед Кузьмич выдал задания');
  await page.screenshot({ path: 'shots/play-quests.png' });
  await closeModals();

  console.log('\nЭтап 5: «Лежал ключ»');
  await api(token, '/api/dev/lying', {});
  await page.evaluate(() => pollLying());
  const noted = await waitFor(() => !!document.querySelector('.lying-note'), 5000);
  ok(noted, 'появилось уведомление «на твоей ферме лежал ключ»');
  await page.screenshot({ path: 'shots/play-lying.png' });
  await page.waitForTimeout(4200);                                  // защита от скриптов: 4 с на ферме
  await page.click('.lying-note button');
  const got = await waitFor(() => [...document.querySelectorAll('.toast')].some(t => /Ключ твой|ТОТ САМЫЙ/.test(t.textContent)), 25000);
  ok(got, 'герой добежал и подобрал лежавший ключ');
  await page.screenshot({ path: 'shots/play-visit.png' });
  ok(!errs.length, 'ошибок JS на странице нет' + (errs.length ? ': ' + errs.join('; ') : ''));
  await browser.close();
  console.log(fails ? `\nОШИБОК: ${fails}` : '\nВсё прошло.');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
