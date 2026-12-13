// Прогон основного сценария через API: npm run smoke (сервер должен быть запущен через npm run dev).
const BASE = process.env.BASE || 'http://localhost:3000';
let failures = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✔ ' : '  ✘ ') + msg); if (!cond) failures++; };
const section = t => console.log('\n' + t);

async function api(token, path, body = {}) {
  const r = await fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(body) });
  const j = await r.json(); j._status = r.status; return j;
}
async function login(name) { const j = await api('', '/api/login', { dev: name }); if (!j.token) throw new Error(JSON.stringify(j)); return j.token; }
const RANK = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

(async () => {
  const tag = Date.now().toString(36).slice(-4);
  const A = await login('Вася ' + tag), Bt = await login('Петя ' + tag);
  await api(A, '/api/dev/weather', { id: 'clear' });   // остальные проверки — при ясной погоде (снег/дождь меняют время роста)
  section('Старт и магазин семян');
  let s = await api(A, '/api/state', { tz: 180 });
  ok(s.me.coins === 90 && s.login && s.plots.length === 6 && s.inventory['seed:plain'] === 3, 'старт: 60 монет + 30 за первый вход, 6 грядок, 3 обычных семени');
  let r = await api(A, '/api/buy-seed', { seed: 'plain', qty: 3, coins: 999999, price: 0 });
  ok(r.ok && r.state.me.coins === 60, 'купил 3 семени за 30 монет (цену взял сервер): ' + r.state.me.coins);
  r = await api(A, '/api/buy-seed', { seed: 'mystery', qty: 1 });
  ok(!r.ok && /уровне/.test(r.error), 'загадочное семя закрыто по уровню: ' + r.error);

  section('Посадка, скрытый исход, полив, удобрение');
  r = await api(A, '/api/plant', { plot: 0, seed: 'plain' });
  ok(r.ok && r.quick && r.plot.ripeAt - r.plot.plantedAt === 20000, 'первая посадка (обучение) — 20 сек');
  ok(!('key' in r.plot) && !('out_key' in r.plot) && !('roll_r' in r.plot), 'исход посадки клиенту не отдаётся');
  r = await api(A, '/api/plant', { plot: 1, seed: 'plain' });
  ok(r.ok && r.plot.ripeAt - r.plot.plantedAt === 180000 && r.plot.aura === null, 'вторая посадка — 3 минуты, ауры пока нет');
  r = await api(A, '/api/water', { plot: 1 });
  const cut = 180000 - (r.plot.ripeAt - r.plot.plantedAt);
  ok(r.ok && cut > 35000 && cut <= 36000, 'полив сократил остаток на ~20%: −' + Math.round(cut) + ' мс');
  r = await api(A, '/api/fertilize', { plot: 1 });
  ok(!r.ok && /удобрени/i.test(r.error), 'без удобрения не удобрить: ' + r.error);
  await api(A, '/api/dev/coins');
  r = await api(A, '/api/buy-item', { item: 'fert', qty: 1 });
  ok(r.ok && r.state.inventory.fert === 1, 'купил удобрение');
  r = await api(A, '/api/fertilize', { plot: 1 });
  ok(r.ok && r.plot.fert, 'грядка удобрена');
  r = await api(A, '/api/fertilize', { plot: 1 });
  ok(!r.ok, 'второй раз ту же грядку не удобрить: ' + r.error);

  section('Сбор: случайный ключ');
  await api(A, '/api/dev/ripen');
  s = await api(A, '/api/state');
  ok(s.plots[0].state === 'ripe' && s.plots[0].aura && !('key' in s.plots[0]), 'созревшая грядка: видна только аура редкости (' + s.plots[0].aura + ')');
  r = await api(A, '/api/harvest', { plot: 'all' });
  ok(r.ok && r.harvested.length === 2 && r.harvested.every(h => h.key && h.qty === 2), 'собрал 2 грядки: ' + r.harvested.map(h => h.key + '(' + h.rarity + ')').join(', '));
  ok(r.harvested[0].rarity === s.plots[0].aura, 'редкость ключа совпала с аурой');
  const k0 = r.harvested[0];
  ok(r.state.collection[k0.key] && r.state.inventory['key:' + k0.key] >= 2, 'ключ в коллекции и на складе');
  r = await api(A, '/api/sell', { item: 'key:' + k0.key, qty: 1, price: 1e6 });
  ok(r.ok && r.coins < 1000, 'продажа по цене сервера: ' + r.coins);

  section('Гарантия редкого (pity)');
  for (let i = 0; i < 5; i++) await api(A, '/api/dev/coins');
  let pityHit = null, n = 0, lastRank = 0;
  s = await api(A, '/api/state');
  const start = s.me.pity;
  for (let round = 0; round < 8 && !pityHit; round++) {
    await api(A, '/api/buy-seed', { seed: 'rusty', qty: 6 });
    for (let i = 0; i < 6; i++) await api(A, '/api/plant', { plot: i, seed: 'rusty' });
    await api(A, '/api/dev/ripen');
    for (let i = 0; i < 6 && !pityHit; i++) {
      r = await api(A, '/api/harvest', { plot: i }); n++;
      const h = r.harvested[0]; lastRank = RANK.indexOf(h.rarity);
      if (h.pityHit) pityHit = { n, h, pity: r.state.me.pity };
    }
  }
  ok(pityHit && start + pityHit.n === 30 && RANK.indexOf(pityHit.h.rarity) >= 2 && pityHit.pity === 0,
    `на ${pityHit ? start + pityHit.n : '?'}-м сборе без редкого — гарантированный ${pityHit && pityHit.h.key} (${pityHit && pityHit.h.rarity}), счётчик сброшен`);
  await api(A, '/api/harvest', { plot: 'all' }).catch(() => {});

  section('Ночное семя');
  r = await api(A, '/api/buy-seed', { seed: 'night', qty: 1 });
  ok(r.ok, 'ночное семя куплено (уровень ' + r.state?.me.level + ')');
  const hourNow = new Date().getUTCHours();
  const dayTz = ((12 - hourNow + 24) % 24) * 60;           // часовой пояс, где сейчас полдень
  await api(A, '/api/state', { tz: dayTz > 720 ? dayTz - 1440 : dayTz });
  r = await api(A, '/api/plant', { plot: 0, seed: 'night' });
  ok(r.ok && r.plot.sleeping && r.plot.ripeAt - Date.now() > 8 * 3600e3, 'днём ночное семя спит, созреет не раньше ночи');
  await api(A, '/api/state', { tz: 180 });

  section('Соседи: полив, кража (исход фиксируется), подброс');
  s = await api(Bt, '/api/state');
  const pid = s.me.id;
  await api(Bt, '/api/plant', { plot: 0, seed: 'plain' });
  await api(Bt, '/api/plant', { plot: 1, seed: 'plain' });
  const nb = await api(A, '/api/neighbors');
  ok(nb.ok && nb.all.some(x => x.id === pid), 'Петя есть в списке соседей');
  r = await api(A, '/api/visit/water', { id: pid, plot: 1 });
  ok(r.ok && r.xp === 2, 'полил грядку соседа, +2 опыта');
  r = await api(A, '/api/visit/water', { id: pid, plot: 1 });
  ok(!r.ok, 'повторно ту же грядку соседу не полить: ' + r.error);
  r = await api(A, '/api/visit/steal', { id: pid, plot: 1 });
  ok(!r.ok, 'незрелое не украсть: ' + r.error);
  await api(Bt, '/api/dev/ripen');
  r = await api(A, '/api/visit/steal', { id: pid, plot: 1 });
  ok(r.ok && r.key, 'украл: ' + r.key);
  const stolen = r.key;
  r = await api(A, '/api/visit/steal', { id: pid, plot: 0 });
  ok(!r.ok, 'вторая кража у того же соседа за сутки запрещена');
  r = await api(Bt, '/api/harvest', { plot: 1 });
  ok(r.ok && r.harvested[0].key === stolen && r.harvested[0].qty === 1, 'хозяин собрал тот же ключ, что украли, и оставшуюся половину');
  r = await api(A, '/api/visit/toss', { id: pid });
  ok(r.ok && r.lying.length === 1, 'подбросил ржавый ключ');
  s = await api(Bt, '/api/state');
  ok(s.me.unread === 3, 'у Пети 3 непрочитанных события: ' + s.me.unread);

  section('Ключевая ставка');
  await api(Bt, '/api/dev/give', { item: 'key:rate', qty: 2 });
  r = await api(A, '/api/farm', { id: pid });
  ok(r.ok && r.owner.rate && r.owner.rate.raise === 0, 'у Пети видна ключевая ставка');
  r = await api(A, '/api/visit/raise', { id: pid });
  ok(r.ok && r.raise === 0.1, 'Вася повысил ставку Пети до +10%');
  r = await api(A, '/api/visit/raise', { id: pid });
  ok(!r.ok, 'второй раз за сутки — нельзя: ' + r.error);
  r = await api(Bt, '/api/sell', { item: 'key:rate', qty: 1 });
  ok(r.ok && r.coins === 220, 'Петя продал ставку за 220 вместо 200');
  r = await api(Bt, '/api/sell', { item: 'key:rate', qty: 1 });
  ok(r.ok && r.coins === 200, 'после продажи ставка обнулилась: ' + r.coins);
  r = await api(Bt, '/api/sell', { item: 'key:thatone', qty: 1 });
  ok(!r.ok, '«Тот самый ключ» из воздуха не продать');

  section('Карта: участки, зоны, декор (сервер проверяет всё)');
  const C2 = await login('Строитель ' + tag);
  s = await api(C2, '/api/state');
  ok(s.plots.every(p => Number.isInteger(p.x) && Number.isInteger(p.y)), 'у грядок есть координаты тайлов');
  r = await api(C2, '/api/plot/place', { x: 15, y: 3 });
  ok(!r.ok && /не куплен/.test(r.error), 'грядку на чужом участке не вскопать: ' + r.error);
  r = await api(C2, '/api/plot/place', { x: 3, y: 9 });
  ok(!r.ok && /участке/.test(r.error), 'грядку на траве не вскопать: ' + r.error);
  r = await api(C2, '/api/plot/place', { x: s.plots[0].x, y: s.plots[0].y });
  ok(!r.ok, 'на занятый тайл не вскопать: ' + r.error);
  r = await api(C2, '/api/plot/place', { x: 8, y: 3 });
  ok(!r.ok && /Лимит/.test(r.error), 'на 1 уровне больше 6 грядок не вскопать: ' + r.error);
  await api(C2, '/api/dev/coins');
  r = await api(C2, '/api/plot/place', { x: 8, y: 3 });
  ok(r.ok && r.state.me.plots === 7, 'после роста уровня вскопал 7-ю грядку (лимит ' + r.state.me.plotLimit + ')');
  r = await api(C2, '/api/parcel/buy', { id: 2 });
  ok(r.ok && r.state.me.parcels.includes(2), 'купил участок №2 за ' + r.cost);
  r = await api(C2, '/api/decor/buy', { item: 'gold_statue' });
  ok(!r.ok, 'эксклюзивный декор за монеты не купить');
  r = await api(C2, '/api/decor/buy', { item: 'bench', qty: 1 });
  ok(r.ok && r.state.inventory['decor:bench'] === 1, 'купил скамейку');
  r = await api(C2, '/api/decor/place', { item: 'bench', x: 8, y: 3, rot: 0 });
  ok(!r.ok, 'декор на участок огорода не поставить: ' + r.error);
  r = await api(C2, '/api/decor/place', { item: 'bench', x: 30, y: 25, rot: 0 });
  ok(!r.ok && /закрыта/.test(r.error), 'декор в закрытую зону не поставить: ' + r.error);
  // на газоне мог появиться случайный сундук — пробуем пару мест
  for (const [x, y] of [[2, 8], [2, 10], [12, 18 - 1]]) { r = await api(C2, '/api/decor/place', { item: 'bench', x, y, rot: 0 }); if (r.ok) break; }
  ok(r.ok && r.state.decor.length === 1, 'скамейка поставлена' + (r.ok ? '' : ': ' + r.error));
  r = await api(C2, '/api/plant', { plot: 999, seed: 'plain' });
  ok(!r.ok, 'несуществующая грядка: ' + r.error);
  s = await api(C2, '/api/state');
  ok(s.me.level >= 4 && s.me.zones.includes('workshop'), 'на 4 уровне мастерская открылась сама');
  r = await api(C2, '/api/zone/unlock', { id: 'forest' });
  ok(!r.ok && /уровне/.test(r.error), 'лес на низком уровне за монеты не открыть: ' + r.error);

  section('Этап 4: задания, вход, мастерская, гном, раскопки, сундуки, обмен');
  const D = await login('Мастер ' + tag);
  s = await api(D, '/api/state');
  ok(s.login && s.login.streak === 1 && s.login.granted.coins === 30, 'награда за вход: день 1, +30 монет');
  s = await api(D, '/api/state');
  ok(!s.login, 'второй раз за день награды нет');
  ok(s.extra.quests.length === 3, 'три задания на сегодня: ' + s.extra.quests.map(x => x.id).join(', '));
  for (let i = 0; i < 6; i++) await api(D, '/api/dev/coins');
  s = await api(D, '/api/state');
  ok(s.me.zones.includes('workshop') && s.me.zones.includes('dump'), 'мастерская и свалка открыты (уровень ' + s.me.level + ')');
  await api(D, '/api/dev/give', { item: 'key:domofon:rusty', qty: 3 });
  r = await api(D, '/api/workshop/smelt');
  ok(r.ok && r.seed && !r.state.inventory['key:domofon:rusty'], 'переплавка 3 ржавых → семя ' + r.seed);
  r = await api(D, '/api/workshop/smelt');
  ok(!r.ok, 'без ржавых не переплавить');
  await api(D, '/api/dev/give', { item: 'key:wrench', qty: 2 });
  r = await api(D, '/api/workshop/disassemble', { item: 'key:wrench' });
  ok(r.ok && r.seeds && r.seeds.plain === 2, 'разборка гаечного ключа → 2 обычных семени');
  r = await api(D, '/api/workshop/sharpen', { key: 'wrench' });
  ok(r.ok && r.state.inventory['key:wrench:sharp'] === 1, 'заточка за ' + r.cost + ' монет');
  r = await api(D, '/api/sell', { item: 'key:wrench:sharp', qty: 1 });
  ok(r.ok && r.coins === Math.round(65 * 1.25), 'заточенный продаётся дороже: ' + r.coins);
  r = await api(D, '/api/workshop/sharpen', { key: 'wrench' });
  ok(!r.ok, 'нечего точить — ключей не осталось');
  // гном
  await api(D, '/api/buy-seed', { seed: 'plain', qty: 4 });
  for (let i = 0; i < 4; i++) await api(D, '/api/plant', { plot: i, seed: 'plain' });
  r = await api(D, '/api/gnome/hire');
  ok(r.ok && r.state.extra.gnomeUntil > Date.now(), 'гном нанят за монеты');
  r = await api(D, '/api/dev/time', { ms: 3600e3 });
  ok(r.state.gnome && r.state.gnome.harvested.length === 4, 'гном сам собрал 4 созревшие грядки «пока игрока не было»: ' + (r.state.gnome && r.state.gnome.harvested.map(h => h.key).join(', ')));
  // металлоискатель
  r = await api(D, '/api/dig');
  ok(r.ok && (r.coins || r.seeds || r.fert || r.key), 'раскопка: ' + JSON.stringify({ coins: r.coins, seeds: r.seeds, fert: r.fert, key: r.key }));
  r = await api(D, '/api/dig');
  ok(!r.ok && /перезаряж/.test(r.error), 'второй раз сразу — перезарядка');
  // сундуки
  r = await api(D, '/api/dev/time', { ms: 4 * 3600e3 });
  const ch = r.state.extra.chests[0];
  ok(ch && ch.lock, 'появился сундук с замком под ключ: ' + (ch && ch.lock));
  for (const v of ['', ':rusty', ':sharp']) await api(D, '/api/dev/give', { item: 'key:' + ch.lock + v, qty: -99 });
  r = await api(D, '/api/chest/open', { id: ch.id });
  ok(!r.ok && /Нужен ключ/.test(r.error), 'без нужного ключа не открыть: ' + r.error);
  await api(D, '/api/dev/give', { item: 'key:' + ch.lock, qty: 1 });
  r = await api(D, '/api/chest/open', { id: ch.id });
  ok(r.ok && r.coins > 0 && !r.state.inventory['key:' + ch.lock], 'открыл ключом (ключ израсходован): +' + r.coins + ' монет');
  // задания
  await api(D, '/api/dev/quest');
  const qs = (await api(D, '/api/quests')).quests;
  const done = qs.filter(x => x.progress >= x.n);
  ok(done.length >= 1, 'выполнено заданий: ' + done.map(x => x.text).join('; '));
  if (done[0]) { r = await api(D, '/api/quests/claim', { slot: done[0].slot }); ok(r.ok, 'награда за задание: ' + JSON.stringify(r.granted)); r = await api(D, '/api/quests/claim', { slot: done[0].slot }); ok(!r.ok, 'второй раз награду не взять'); }
  // обмен и подарок
  const did = (await api(D, '/api/state')).me.id;
  await api(A, '/api/dev/give', { item: 'key:garage', qty: 1 });
  await api(D, '/api/dev/give', { item: 'key:barn', qty: 1 });
  const g0 = (await api(A, '/api/state')).inventory['key:garage'] || 0, b0 = (await api(A, '/api/state')).inventory['key:barn'] || 0;
  r = await api(A, '/api/trade/offer', { to: did, give: 'key:garage', want: 'barn' });
  ok(r.ok && (r.state.inventory['key:garage'] || 0) === g0 - 1, 'Вася предложил гаражный за сарайный (свой ключ заморожен) ' + (r.error || ''));
  const tr = (await api(D, '/api/trades')).trades.find(t => t.incoming);
  r = await api(D, '/api/trade/respond', { id: tr.id, accept: true });
  ok(r.ok && r.accepted, 'Мастер принял обмен');
  s = await api(A, '/api/state');
  ok((s.inventory['key:barn'] || 0) === b0 + 1, 'Вася получил сарайный ключ');
  await api(A, '/api/buy-seed', { seed: 'plain', qty: 2 });
  r = await api(A, '/api/gift', { to: did, seed: 'plain' });
  ok(r.ok, 'подарил семя');
  r = await api(A, '/api/gift', { to: did, seed: 'plain' });
  ok(!r.ok, 'второй подарок за сутки — нельзя');

  section('Этап 5: «Лежал ключ»');
  const pidB = (await api(Bt, '/api/state')).me.id;
  r = await api(A, '/api/dev/lying', { owner: pidB });
  const ev = r.event;
  ok(ev && ev.owner === pidB, 'на ферме Пети лежал ключ: тайл ' + (ev && ev.x) + ',' + (ev && ev.y));
  let act = await api(Bt, '/api/lying/active');
  ok(act.events.some(e => e.id === ev.id && e.mine), 'Петя видит ключ у себя');
  act = await api(A, '/api/lying/active');
  ok(act.events.some(e => e.id === ev.id && !e.mine), 'Вася (сосед) видит уведомление');
  await api(A, '/api/state');
  r = await api(A, '/api/lying/claim', { id: ev.id });
  ok(!r.ok && /дойди/.test(r.error), 'не придя на ферму — не забрать: ' + r.error);
  await api(A, '/api/farm', { id: pidB });
  r = await api(A, '/api/lying/claim', { id: ev.id });
  ok(!r.ok && /не добежал/.test(r.error), 'мгновенно после входа — не забрать (защита от скриптов): ' + r.error);
  await api(Bt, '/api/state');
  await new Promise(res => setTimeout(res, 4300));
  const [ra, rb] = await Promise.all([api(A, '/api/lying/claim', { id: ev.id }), api(Bt, '/api/lying/claim', { id: ev.id })]);
  ok([ra, rb].filter(x => x.ok).length === 1, 'двое одновременно — забрал ровно один: ' + (ra.ok ? 'Вася' : 'Петя') + ' → ' + (ra.key || rb.key));
  ok(/быстрее/.test((ra.ok ? rb : ra).error || ''), 'второму: ' + (ra.ok ? rb : ra).error);
  const wk = await fetch(BASE + '/api/lying/week?key=' + (process.env.ADMIN_KEY || 'test')).then(x => x.text());
  ok(/итоги недели/.test(wk), 'статистика за неделю для Telegram:'); console.log(wk.split(String.fromCharCode(10)).map(x => '      ' + x).join(String.fromCharCode(10)));

  section('Этап 1: темы и табличка');
  const E = await login('Дизайнер ' + tag);
  r = await api(E, '/api/theme/buy', { id: 'autumn' });
  ok(!r.ok && /монет/.test(r.error), 'без денег осенний сад не купить: ' + r.error);
  for (let i = 0; i < 3; i++) await api(E, '/api/dev/coins');
  r = await api(E, '/api/theme/apply', { id: 'autumn' });
  ok(!r.ok, 'некупленную тему не применить');
  r = await api(E, '/api/theme/buy', { id: 'autumn' });
  ok(r.ok && r.state.me.themes.includes('autumn') && r.cost === 2500, 'осенний сад куплен за 2500');
  r = await api(E, '/api/theme/apply', { id: 'autumn' });
  ok(r.ok && r.state.me.theme === 'autumn', 'тема применена');
  r = await api(E, '/api/theme/buy', { id: 'keyhole' });
  ok(!r.ok && /голос/.test(r.error), 'тема за голоса за монеты не продаётся');
  r = await api(E, '/api/donate/confirm', { item: 'theme_keyhole', signature: 'dev,' + Math.random() });
  ok(r.ok && r.state.me.theme === 'keyhole', 'тема «Внутри замочной скважины» за 13 голосов (тестовый платёж) куплена и применена');
  const evil = '<img src=x onerror=alert(1)>Ферма "Ключи" & Co — очень длинное название';
  r = await api(E, '/api/sign', { text: evil });
  ok(r.ok && r.sign === Array.from(evil).slice(0, 32).join(''), 'табличка хранится как есть, обрезана до 32 символов: ' + r.sign);
  const eid = r.state.me.id;
  r = await api(A, '/api/farm', { id: eid });
  ok(r.owner.theme === 'keyhole' && r.owner.sign.startsWith('<img'), 'гость видит тему и табличку хозяина (текст отдаётся как данные)');
  const cfg = await fetch(BASE + '/api/config').then(x => x.json());
  ok(cfg.donate.every(d => d.price >= 1 && d.price <= 13), 'все цены доната в пределах 1–13 голосов');

section('Этап 7: «Ферма недели»');
  const Fa = await login('Красавица ' + tag), Fb = await login('Середнячок ' + tag), Fl = [];
  for (let i = 0; i < 4; i++) { const t = await login('Лайкер' + i + ' ' + tag); await api(t, '/api/dev/coins'); Fl.push(t); }
  const faId = (await api(Fa, '/api/state')).me.id, fbId = (await api(Fb, '/api/state')).me.id;
  r = await api(Fb, '/api/farmweek/like', { id: faId });
  ok(!r.ok && /уровня/.test(r.error), 'новичок (1 ур.) лайкать не может: ' + r.error);
  r = await api(Fl[0], '/api/farmweek/like', { id: (await api(Fl[0], '/api/state')).me.id });
  ok(!r.ok, 'свою ферму не лайкнуть');
  for (const t of Fl) await api(t, '/api/farmweek/like', { id: faId });
  r = await api(Fl[0], '/api/farmweek/like', { id: faId });
  ok(!r.ok && /уже/.test(r.error), 'дважды одну ферму за неделю — нельзя');
  r = await api(Fl[0], '/api/farmweek/like', { id: fbId });
  ok(r.ok && r.left === 1, 'второй лайк — другой ферме, осталось ' + r.left);
  const extra = [await login('Ещё1 ' + tag), await login('Ещё2 ' + tag)];
  for (const t of extra) { await api(t, '/api/dev/coins'); await api(Fl[0], '/api/farmweek/like', { id: (await api(t, '/api/state')).me.id }); }
  const extra3 = await login('Ещё3 ' + tag);
  r = await api(Fl[0], '/api/farmweek/like', { id: (await api(extra3, '/api/state')).me.id });
  ok(!r.ok && /кончились/.test(r.error), 'больше 3 лайков в неделю нельзя: ' + r.error);
  let fwv = await api(Fl[1], '/api/farm', { id: faId });
  ok(fwv.fw && fwv.fw.likes === 4 && fwv.fw.liked, 'в гостях видно лайки фермы (4) и что ты уже лайкнул');
  fwv = await api(Fa, '/api/farmweek');
  ok(fwv.top[0].id === faId && fwv.top[0].likes === 4 && fwv.myLikes === 4, 'Красавица лидирует в текущей неделе: ' + fwv.top.map(x => x.name.split(' ')[0] + ' ' + x.likes).join(', '));
  // неделя закончилась (перематываем лайки на прошлую неделю) — итоги подводит первый же запрос
  await api(Fa, '/api/dev/fwshift');
  r = await api(Fa, '/api/state');
  const fwk = fwv.week - 1;
  ok(r.inventory['decor:cup:' + fwk] === 1, 'победитель получил кубок с номером недели: decor:cup:' + fwk);
  ok(r.brags && r.brags.some(b => b.event === 'farmweek'), 'победителю предложено похвастаться');
  r = await api(Fa, '/api/state');
  ok(!r.brags || !r.brags.some(b => b.event === 'farmweek'), 'предложение показывается один раз');
  fwv = await api(Fb, '/api/farm', { id: faId });
  ok(fwv.owner.title && fwv.owner.title.id === 'farmweek' && fwv.owner.title.frame === 'frame_farmweek', 'у победителя титул «Ферма недели» на неделю');
  fwv = await api(Fb, '/api/farmweek');
  ok(fwv.hall[0] && fwv.hall[0].player.id === faId && fwv.hall[0].likes === 4 && fwv.hall[0].label.n > 0, 'Зал славы: неделя ' + fwv.hall[0].label.n + ' — ' + fwv.hall[0].player.name);
  r = await api(Fa, '/api/decor/place', { item: 'cup:' + fwk, x: 2, y: 10, rot: 0 });
  if (!r.ok) r = await api(Fa, '/api/decor/place', { item: 'cup:' + fwk, x: 4, y: 12, rot: 0 });
  ok(r.ok && r.state.decor.some(d => d.item === 'cup:' + fwk), 'кубок поставлен на ферму');
  r = await api(Fa, '/api/decor/place', { item: 'cup:' + (fwk + 5), x: 2, y: 11, rot: 0 });
  ok(!r.ok, 'чужой/несуществующий кубок не поставить');
  r = await api(Fb, '/api/state');
  ok(!r.inventory['decor:cup:' + fwk], 'второе место кубка не получило');

  section('Этап 6: связки');
  const K1 = await login('Глава ' + tag), K2 = await login('Боец ' + tag), K3 = await login('Новобранец ' + tag);
  for (let i = 0; i < 3; i++) { await api(K1, '/api/dev/coins'); await api(K2, '/api/dev/coins'); await api(K3, '/api/dev/coins'); }
  const k2id = (await api(K2, '/api/state')).me.id, k3id = (await api(K3, '/api/state')).me.id, k1id = (await api(K1, '/api/state')).me.id;
  const cevil = '<img src=x onerror=alert(1)>Связка мечты и ещё длиннее';
  r = await api(K1, '/api/clan/create', { name: cevil, icon: 'clan_crown', desc: 'Мы <b>лучшие</b>' });
  let cv = await api(K1, '/api/clan');
  ok(r.ok && cv.clan && cv.clan.role === 'head' && Array.from(cv.clan.name).length === 24 && cv.clan.name.startsWith('<img'), 'связка создана, название хранится как есть и обрезано до 24: ' + cv.clan.name);
  const cid = cv.clan.id;
  r = await api(K2, '/api/clan/create', { name: cevil.slice(0, 24) });
  ok(!r.ok && /уже есть/.test(r.error), 'второе такое же название нельзя');
  r = await api(K2, '/api/clan/request', { id: cid });
  ok(r.ok && r.requested, 'Боец подал заявку');
  cv = await api(K1, '/api/clan');
  ok(cv.clan.requests.some(x => x.id === k2id), 'глава видит заявку');
  r = await api(K1, '/api/clan/answer', { player: k2id, accept: true });
  ok(r.ok && r.joined, 'глава принял Бойца');
  r = await api(K1, '/api/clan/invite', { player: k3id });
  ok(r.ok && r.invited, 'глава пригласил Новобранца');
  cv = await api(K3, '/api/clan');
  ok(cv.invites.some(x => x.clan === cid), 'Новобранец видит приглашение');
  r = await api(K3, '/api/clan/request', { id: cid });
  ok(r.ok && r.joined, 'Новобранец принял приглашение');
  r = await api(K2, '/api/clan/kick', { player: k3id });
  ok(!r.ok, 'участник не может выгонять');
  // склад
  await api(K2, '/api/dev/give', { item: 'seed:night', qty: 10 });
  r = await api(K2, '/api/clan/put', { item: 'seed:night', qty: 10 });
  ok(r.ok && !r.state.inventory['seed:night'], 'Боец положил 10 ночных семян на склад');
  r = await api(K2, '/api/clan/put', { item: 'decor:fountain', qty: 1 });
  ok(!r.ok, 'декор на склад не положить');
  r = await api(K3, '/api/clan/take', { item: 'seed:night', qty: 6 });
  ok(!r.ok && /не больше 5/.test(r.error), 'участник берёт не больше 5 предметов в сутки: ' + r.error);
  r = await api(K3, '/api/clan/take', { item: 'seed:night', qty: 5 });
  ok(r.ok && r.state.inventory['seed:night'] === 5, 'Новобранец взял 5');
  r = await api(K1, '/api/clan/take', { item: 'seed:night', qty: 5 });
  ok(r.ok, 'глава берёт без лимита');
  r = await api(K1, '/api/clan/put', { item: 'coins', qty: 500 });
  cv = await api(K1, '/api/clan');
  ok(cv.clan.coins === 500 && cv.clan.log.filter(l => l.action === 'put' || l.action === 'take').length === 4, 'казна 500, журнал склада: ' + cv.clan.log.slice(0, 5).map(l => l.who.split(' ')[0] + ' ' + l.action + ' ' + l.item + '×' + l.qty).join('; '));
  // свои по связке: полив без лимита, красть нельзя
  await api(K2, '/api/buy-seed', { seed: 'plain', qty: 4 });
  for (let i = 0; i < 4; i++) await api(K2, '/api/plant', { plot: i, seed: 'plain' });
  let fv = await api(K1, '/api/farm', { id: k2id });
  ok(fv.limits.clanmate && fv.limits.stealUsed && fv.owner.clan && fv.owner.clan.id === cid, 'на ферме соплеменника: «своя связка», подпись связки у хозяина');
  await api(K2, '/api/dev/ripen');
  r = await api(K1, '/api/visit/steal', { id: k2id, plot: 0 });
  ok(!r.ok && /своих/.test(r.error), 'у своих красть нельзя: ' + r.error);
  // задания и очки недели
  cv = await api(K1, '/api/clan');
  ok(cv.clan.quests.length === 3, 'задания недели: ' + cv.clan.quests.map(x => x.text).join('; '));
  await api(K2, '/api/harvest', { plot: 0 });
  cv = await api(K1, '/api/clan');
  ok(cv.clan.points > 0 && cv.rating.some(x => x.id === cid), 'очки недели за действия участников: ' + cv.clan.points + ', связка в рейтинге');
  const q0 = cv.clan.quests[0];
  r = await api(K1, '/api/clan/claim', { id: q0.id });
  ok(!r.ok, 'невыполненное задание не забрать');
  await api(K1, '/api/dev/clanquest', { id: q0.id });
  r = await api(K1, '/api/clan/claim', { id: q0.id });
  ok(!r.ok && /хотя бы 24/.test(r.error), 'только вступившим награду не дают: ' + r.error);
  await api(K1, '/api/dev/clanjoined', { ms: 25 * 3600e3 });
  r = await api(K1, '/api/clan/claim', { id: q0.id });
  ok(r.ok && r.coins > 0, 'задание недели выполнено — глава забрал награду: +' + r.coins);
  r = await api(K1, '/api/clan/claim', { id: q0.id });
  ok(!r.ok, 'второй раз не забрать');
  // полив соплеменнику без дневного лимита
  await api(K1, '/api/dev/usewater', { n: 20 });             // дневной лимит полива чужих грядок исчерпан
  await api(K2, '/api/harvest', { plot: 1 });
  await api(K2, '/api/buy-seed', { seed: 'plain', qty: 1 });
  await api(K2, '/api/plant', { plot: 1, seed: 'plain' });
  r = await api(K1, '/api/visit/water', { id: k2id, plot: 1 });
  ok(r.ok, 'лимит полива исчерпан, но соплеменнику полить можно' + (r.ok ? '' : ': ' + r.error));
  r = await api(K1, '/api/visit/water', { id: (await api(A, '/api/state')).me.id, plot: 0 });
  ok(!r.ok && /кончилась/.test(r.error), 'чужому (не из связки) — уже нельзя: ' + r.error);
  // выход и передача
  r = await api(K1, '/api/clan/leave');
  ok(!r.ok && /передай/.test(r.error), 'глава не уходит, пока есть участники');
  r = await api(K1, '/api/clan/transfer', { player: k2id });
  ok(r.ok, 'главенство передано Бойцу');
  r = await api(K2, '/api/clan/kick', { player: k3id });
  ok(r.ok, 'новый глава выгнал Новобранца');
  r = await api(K1, '/api/clan/leave');
  ok(r.ok && r.left, 'бывший глава вышел');
  r = await api(K2, '/api/clan/leave');
  ok(r.ok && r.disbanded, 'последний вышел — связка распалась');
  const srch = await api(K3, '/api/clan/search', { q: '' });
  ok(!srch.clans.some(c => c.id === cid), 'распавшейся связки нет в поиске');

  section('Этап 5: достижения и медали');
  const Ac = await login('Медалист ' + tag), Ob = await login('Зритель ' + tag);
  await api(Ac, '/api/dev/coins');
  await api(Ac, '/api/buy-seed', { seed: 'plain', qty: 1 });
  await api(Ac, '/api/plant', { plot: 0, seed: 'plain' });
  await api(Ac, '/api/dev/ripen');
  r = await api(Ac, '/api/harvest', { plot: 0 });
  ok(r.ok && r.achievements && r.achievements.some(a => a.id === 'harvest1'), 'первый урожай — сервер выдал достижение: ' + (r.achievements || []).map(a => a.name).join(', '));
  let al = await api(Ac, '/api/achievements');
  ok(al.list.length >= 30, 'достижений в игре: ' + al.list.length + ' (скрытых ' + al.list.filter(a => a.hidden).length + ')');
  const hid = al.list.find(a => a.id === 'wrongdoor');
  ok(hid.name === '???' && hid.goal === null && !hid.icon, 'скрытое достижение не раскрыто: ' + hid.name);
  ok(al.medals.includes('harvest1'), 'первая медаль сама встала в профиль');
  await api(Ac, '/api/dev/give', { item: 'key:domofon', qty: 100 });
  r = await api(Ac, '/api/sell', { item: 'key:domofon', qty: 'all' });
  const wd = (r.achievements || []).find(a => a.id === 'wrongdoor');
  ok(wd && wd.reward.title === 'wrongdoor', 'скрытое «Ключ не от той двери» за 100 проданных домофонных + титул');
  r = await api(Ac, '/api/brag/use', { id: ((r.brags || []).find(b => b.event === 'medal' && b.data.name === 'Ключ не от той двери') || {}).id });
  ok(r.ok && /Ключ не от той двери/.test(r.text), 'медалью можно похвастаться: ' + r.text);
  al = await api(Ac, '/api/achievements');
  const got = al.list.filter(a => a.got).map(a => a.id);
  r = await api(Ac, '/api/medals', { ids: got.slice(0, 4) });
  ok(got.length < 4 || !r.ok, 'больше трёх медалей не выставить (заработано ' + got.length + ')');
  r = await api(Ac, '/api/medals', { ids: ['golden'] });
  ok(!r.ok, 'незаработанную медаль не выставить');
  r = await api(Ac, '/api/medals', { ids: ['wrongdoor', 'harvest1'] });
  ok(r.ok, 'выставил 2 медали');
  r = await api(Ac, '/api/title', { id: 'elder' });
  ok(!r.ok, 'чужой титул не взять');
  r = await api(Ac, '/api/title', { id: 'wrongdoor' });
  ok(r.ok, 'титул «Ключ не от той двери» выбран');
  const acId = (await api(Ac, '/api/state')).me.id;
  const vf = await api(Ob, '/api/farm', { id: acId });
  ok(vf.owner.medals.map(m => m.id).join() === 'wrongdoor,harvest1' && vf.owner.title.name === 'Ключ не от той двери' && vf.owner.title.frame === 'frame_ach', 'гость видит медали и титул хозяина');
  r = await api(Ob, '/api/medals', { ids: ['wrongdoor'] });
  ok(!r.ok, 'чужие медали себе не выставить');

  section('Этап 4: погода и бродячий торговец');
  const Wp = await login('Метеоролог ' + tag);
  await api(Wp, '/api/dev/coins'); await api(Wp, '/api/dev/coins');
  r = await api(Wp, '/api/weather');
  ok(r.ok && r.weather.now.id && r.weather.forecast.length === 4, 'погода сейчас: ' + r.weather.now.name + ', прогноз: ' + r.weather.forecast.map(f => f.name).join(' → '));
  await api(Wp, '/api/buy-seed', { seed: 'plain', qty: 4 });
  await api(Wp, '/api/plant', { plot: 3, seed: 'plain' });     // первая посадка в обучении — ускоренная, её пропускаем
  await api(Wp, '/api/dev/weather', { id: 'rain' });
  await api(Wp, '/api/plant', { plot: 0, seed: 'plain' });
  r = await api(Wp, '/api/dev/time', { ms: 60e3 });
  ok(r.state.plots[0].selfWatered, 'дождь сам полил растущую грядку');
  r = await api(Wp, '/api/water', { plot: 0 });
  ok(!r.ok && /уже/.test(r.error), 'после дождя поливать уже не нужно: ' + r.error);
  await api(Wp, '/api/dev/weather', { id: 'storm' });
  r = await api(Wp, '/api/plant', { plot: 1, seed: 'plain' });
  ok(r.ok && r.plot.wx === 'storm', 'посадка в грозу помечена — «наэлектризованные» ключи станут вероятнее');
  await api(Wp, '/api/dev/weather', { id: 'snow' });
  r = await api(Wp, '/api/plant', { plot: 2, seed: 'plain' });
  const plainMs = require('../src/config').SEED_BY_ID.plain.time * 1000, snowMs = r.plot.ripeAt - r.plot.plantedAt;
  ok(r.ok && r.plot.wx === 'snow' && Math.abs(snowMs - plainMs * require('../src/config/weather').WEATHER.snowGrowMult) < 2000, `в снег растёт дольше: ${Math.round(snowMs / 1e3)} с вместо ${plainMs / 1e3} с`);
  await api(Wp, '/api/dev/weather', { id: 'clear' });
  // торговец
  r = await api(Wp, '/api/dev/merchant', { on: true });
  ok(r.merchant.here && r.merchant.offers.length === 3 && r.merchant.until > Date.now(), 'пришёл торговец: ' + r.merchant.offers.map(o => o.label + ' за ' + o.price).join('; '));
  const coins0 = (await api(Wp, '/api/state')).me.coins, off = r.merchant.offers[0];
  r = await api(Wp, '/api/merchant/buy', { idx: 0 });
  ok(r.ok && r.price === off.price && r.state.me.coins <= coins0 - off.price + 50 && r.state.merchant.offers[0].left === 0,   // +50: гном мог сразу собрать урожай
     'купил у торговца «' + off.label + '»');
  r = await api(Wp, '/api/merchant/buy', { idx: 0 });
  ok(!r.ok, 'второй раз то же предложение не купить');
  r = await api(Wp, '/api/merchant/buy', { idx: 7 });
  ok(!r.ok, 'несуществующий товар не купить');
  await api(Wp, '/api/dev/merchant', { on: false });

  section('Этап 3: взлом замков и рыбалка');
  const L = await login('Взломщик ' + tag);
  for (let i = 0; i < 8; i++) await api(L, '/api/dev/coins');        // 8000 монет, 9+ уровень
  r = await api(L, '/api/dev/time', { ms: 4 * 3600e3 });
  const lch = r.state.extra.chests[0];
  ok(lch, 'сундук для взлома: ' + (lch && lch.tier));
  r = await api(L, '/api/lock/start', { chest: lch.id });
  ok(!r.ok && /отмычк/.test(r.error), 'без отмычки не взломать');
  r = await api(L, '/api/pick/buy', { n: 3 });
  ok(r.ok && r.picks === 3, 'купил 3 отмычки за ' + r.cost + ' монет');
  r = await api(L, '/api/lock/start', { chest: lch.id });
  ok(r.ok && r.lock.pins >= 3 && r.lock.pins <= 6 && !('pins_h' in r.lock) && JSON.stringify(r).match(/"pos":\[0(,0)*\]/), 'взлом начат: штифтов ' + r.lock.pins + ', высоты штифтов клиенту не отданы');
  const lid = r.lock.id, pins = (await api(L, '/api/dev/lockpins')).pins;
  r = await api(L, '/api/lock/move', { id: lid, pin: 0, h: pins[0] });
  ok(r.ok && r.tremble === true, 'на верной высоте штифт дрожит' + (r.click ? ' и щёлкает' : ''));
  const far = pins[0] <= 3 ? 6 : 1;
  r = await api(L, '/api/lock/move', { id: lid, pin: 0, h: far });
  ok(r.ok && r.tremble === false && r.click === false, 'далеко от верной — тишина');
  let brokeSeen = false, sets = 0;
  for (let i = 0; i < 6 && !brokeSeen; i++) { r = await api(L, '/api/lock/set', { id: lid, pin: 0 }); if (r.broke) brokeSeen = true; await api(L, '/api/lock/move', { id: lid, pin: 0, h: far }); sets++; }
  ok(r.ok === false || brokeSeen, 'неверная фиксация сбрасывает штифт' + (brokeSeen ? ' (и отмычка сломалась)' : ''));
  r = await api(L, '/api/state'); const picksLeft = r.inventory.pick || 0;
  if (picksLeft < 1) { await api(L, '/api/pick/buy', { n: 1 }); }
  const lid2 = (await api(L, '/api/lock/start', { chest: lch.id })).lock.id, pins2 = (await api(L, '/api/dev/lockpins')).pins;
  for (let i = 0; i < pins2.length; i++) { await api(L, '/api/lock/move', { id: lid2, pin: i, h: pins2[i] }); r = await api(L, '/api/lock/set', { id: lid2, pin: i }); }
  ok(r.ok && r.won && r.loot && r.loot.coins > 0 && !r.state.extra.chests.some(c => c.id === lch.id), 'все штифты на месте — сундук открыт: +' + (r.loot && r.loot.coins) + ' монет');
  r = await api(L, '/api/lock/move', { id: lid2, pin: 0, h: 1 });
  ok(!r.ok, 'законченный взлом не продолжить');
  const L0 = await login('Новичок-рыбак ' + tag);
  r = await api(L0, '/api/pick/craft');
  ok(!r.ok && /Мастерская/.test(r.error), 'отмычку в мастерской — только когда мастерская открыта');
  r = await api(L0, '/api/fish/cast');
  ok(!r.ok && /Пруд/.test(r.error), 'без Пруда-родника не порыбачить');
  // у Взломщика 9+ уровень — мастерская и пруд открыты
  await api(L, '/api/dev/give', { item: 'key:domofon:rusty', qty: 2 });
  r = await api(L, '/api/pick/craft');
  ok(r.ok && r.state.inventory.pick >= 1 && !r.state.inventory['key:domofon:rusty'], 'отмычка из 2 ржавых ключей');
  r = await api(L, '/api/fish/cast');
  ok(r.ok && r.cast.biteIn >= 2000 && r.fish.bait === 4, 'заброс: поклёвка через ' + r.cast.biteIn + ' мс, наживки ' + r.fish.bait);
  let cast = r.cast;
  r = await api(L, '/api/fish/hook', { id: cast.id });
  ok(r.ok && !r.caught && r.why === 'early', 'подсёк раньше поклёвки — рыба испугалась');
  cast = (await api(L, '/api/fish/cast')).cast;
  await api(L, '/api/dev/fishbite', { ago: 5000 });
  r = await api(L, '/api/fish/hook', { id: cast.id });
  ok(r.ok && !r.caught && r.why === 'late', 'опоздал — сорвалась');
  const caught = [];
  for (let i = 0; i < 3; i++) { cast = (await api(L, '/api/fish/cast')).cast; await api(L, '/api/dev/fishbite', { ago: 100 }); r = await api(L, '/api/fish/hook', { id: cast.id }); if (r.caught) caught.push(JSON.stringify(r.loot)); }
  ok(caught.length === 3, 'вовремя подсёк — улов: ' + caught.join(' | '));
  r = await api(L, '/api/fish/cast');
  ok(!r.ok && /Наживка/.test(r.error), 'наживка кончилась: ' + r.error);
  r = await api(L, '/api/fish/hook', { id: 'fake' });
  ok(!r.ok, 'без заброса подсечь нельзя');
  await api(L, '/api/dev/give', { item: 'junk:boot', qty: 3 });
  const boots = (await api(L, '/api/state')).inventory['junk:boot'];
  r = await api(L, '/api/junk/sell', { id: 'boot' });
  ok(r.ok && r.coins === 2 * boots && !r.state.inventory['junk:boot'], `сапоги проданы: ${boots} шт → +${r.coins}`);

  section('Этап 2: посты и приглашения');
  const F = await login('Пригласивший ' + tag), N1 = await login('Новичок ' + tag);
  let inf = await api(F, '/api/invite/info');
  ok(/^КЛЮЧ-[A-Z0-9]{5}$/.test(inf.code) && inf.invited.length === 0, 'у игрока есть код приглашения: ' + inf.code);
  r = await api(F, '/api/invite/redeem', { code: inf.code });
  ok(!r.ok && /Себя/.test(r.error), 'себя пригласить нельзя');
  r = await api(A, '/api/invite/redeem', { code: inf.code });
  ok(!r.ok && /новички/.test(r.error), 'уже игравшего (Вася, высокий уровень) пригласить нельзя: ' + r.error);
  r = await api(N1, '/api/invite/redeem', { code: inf.code.toLowerCase().replace('-', ' ') });
  ok(r.ok && /Пригласивший/.test(r.inviter), 'новичок ввёл код (в любом регистре)');
  r = await api(N1, '/api/invite/redeem', { code: inf.code });
  ok(!r.ok, 'второй раз код не ввести');
  inf = await api(F, '/api/invite/info');
  ok(inf.invited.length === 1 && !inf.invited[0].rewarded, 'пригласивший видит новичка в списке');
  let invR = null; for (let i = 0; i < 2; i++) { const x = await api(N1, '/api/dev/coins'); invR = invR || x.inviteReward; }   // 400 опыта → 5+ уровень
  s = await api(N1, '/api/state'); s.inviteReward = invR;
  ok(s.inviteReward && s.inventory['decor:friendship'] === 1 && s.inventory['seed:mystery'] >= 1, 'новичок дорос до 5 уровня — подарки: ' + JSON.stringify(s.inviteReward && s.inviteReward.reward));
  s = await api(F, '/api/state');
  ok(s.inventory['decor:friendship'] === 1, 'пригласивший тоже получил «Ключ дружбы»');
  r = await api(F, '/api/decor/buy', { item: 'friendship' });
  ok(!r.ok, '«Ключ дружбы» в магазине не продаётся');
  // посты
  r = await api(F, '/api/brag/use', { id: 999999 });
  ok(!r.ok, 'нельзя похвастаться тем, чего не было (сервер не выдал предложение)');
  let allBr = []; for (let i = 0; i < 5; i++) { const x = await api(F, '/api/dev/coins'); allBr = allBr.concat(x.brags || []); }
  s = { brags: allBr };
  ok(s.brags.some(b => b.event === 'level'), 'на уровне, кратном 5, сервер сам предложил похвастаться');
  const offer = s.brags.find(b => b.event === 'level');
  r = await api(F, '/api/brag/use', { id: offer.id });
  ok(r.ok && /уров/.test(r.text) && r.text.includes('kaltent') , 'текст поста от сервера со ссылкой: ' + r.text);
  r = await api(F, '/api/brag/use', { id: offer.id });
  ok(!r.ok, 'одним событием дважды не похвастаться');
  await api(F, '/api/invite/post'); await api(F, '/api/invite/post');
  r = await api(F, '/api/invite/post');
  ok(!r.ok && /не чаще/.test(r.error), 'лимит постов в сутки: ' + r.error);

  section('Донат (DEV_PAYMENTS=1)');
  await api(A, '/api/dev/weather', { id: null });
  r = await api(A, '/api/donate/prepare', { item: 'plot' });
  ok(r.ok && r.price === 5, 'подготовка покупки грядки: цена 5 с сервера');
  const sig = 'dev,' + Math.random().toString(36).slice(2);
  r = await api(A, '/api/donate/confirm', { item: 'plot', signature: sig, price: 0 });
  ok(r.ok && r.state.me.plotLimit === r.state.me.plotsPaid + Math.max(6 + 2 * (r.state.me.level - 1) > 24 ? 24 : 6 + 2 * (r.state.me.level - 1), 6), 'тестовая покупка грядки: лимит вырос до ' + r.state.me.plotLimit);
  r = await api(A, '/api/donate/confirm', { item: 'plot', signature: sig });
  ok(!r.ok && r._status === 409, 'повтор того же платежа отклонён');
  r = await api(A, '/api/donate/confirm', { item: 'rareset', signature: 'dev,' + Math.random() });
  ok(r.ok && r.granted.seeds.length === 3, 'набор хороших семян: ' + r.granted.seeds.join(', '));
  const dsig = () => 'dev,' + Math.random().toString(36).slice(2);
  r = await api(A, '/api/costume', { id: 'royal' });
  ok(!r.ok, 'чужой костюм не надеть: ' + r.error);
  r = await api(A, '/api/donate/confirm', { item: 'costume_royal', signature: dsig() });
  ok(r.ok && r.state.me.costume === 'royal', 'костюм «Королевский ключник» куплен и надет');
  r = await api(A, '/api/donate/prepare', { item: 'costume_royal' });
  ok(!r.ok, 'второй раз тот же костюм не купить');
  r = await api(A, '/api/costume', { id: 'default' });
  ok(r.ok && r.state.me.costume === 'default', 'обычный костюм вернулся');
  r = await api(A, '/api/donate/confirm', { item: 'gnome24', signature: dsig() });
  ok(r.ok && r.state.extra.gnomeUntil > Date.now() + 23 * 3600e3, 'гном на сутки');
  r = await api(A, '/api/donate/confirm', { item: 'decor_fountain', signature: dsig() });
  ok(r.ok && r.state.inventory['decor:fountain'] === 1, 'эксклюзивный фонтан на складе');
  r = await api(A, '/api/donate/confirm', { item: 'fertpack', signature: dsig() });
  ok(r.ok && r.granted.fert === 5, 'пачка удобрений +5');
  ok(!require ? true : !(await fetch(BASE + '/api/config').then(x => x.json())).donate.some(d => /legend|steal|protect/i.test(JSON.stringify(d))), 'в донате нет легендарных ключей и защиты от краж');
  r = await api(A, '/api/donate/confirm', { item: 'coins', signature: '1765400000,' + 'ab'.repeat(64) });
  ok(!r.ok, 'поддельная подпись не проходит');
  r = await api('bad', '/api/state');
  ok(r._status === 401, 'без токена — 401');

  console.log(failures ? `\nОШИБОК: ${failures}` : '\nВсё прошло.');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
