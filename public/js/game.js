'use strict';
// =====================================================================
//  СОСТОЯНИЕ И МОСТ К ДВИЖКУ
// =====================================================================
const curPlots = () => G.mode === 'visit' ? G.visit.plots : G.plots;
const plotByIdx = idx => curPlots().find(p => p.idx === idx);
function eff(p) {        // состояние с учётом серверного времени; прогресс присылает сервер, между опросами — интерполяция
  if (!p || p.state === 'empty') return p;
  const t = now();
  let st = p.state;
  if (st === 'growing' && p.ripeAt && t >= p.ripeAt) st = 'ripe';
  if (st === 'ripe' && p.rustAt && t >= p.rustAt) st = 'rusty';
  let prog = 1;
  if (st === 'growing') {
    const t0 = p._t0 || t;
    prog = p.sleeping || !p.ripeAt ? p.prog : clamp(p.prog + (1 - p.prog) * (t - t0) / Math.max(1, p.ripeAt - t0), 0, 1);
  }
  return { ...p, state: st, prog, stage: st === 'growing' ? (prog < 0.35 ? 1 : prog < 0.7 ? 2 : 3) : 4 };
}
const Game = { eff };
const SEED = id => CFG.seeds.find(s => s.id === id);
const seedSpr = id => 'seed_' + id;
// «элемент грядки» для DOM-эффектов — якорь в слое поверх канваса
const plotEl = idx => { const p = plotByIdx(idx); return p ? Eng.anchor(p.x, p.y) : Eng.anchor(6, 6); };
function syncScene(keepHero = true) {
  // гости видят ферму в теме хозяина; на своей ферме — примеряемая или применённая тема
  const f = G.mode === 'visit'
    ? { plots: G.visit.plots, decor: G.visit.decor, parcels: G.visit.owner.parcels, zones: G.visit.owner.zones, lying: G.visit.lying, sign: G.visit.owner.sign, theme: G.visit.owner.theme }
    : { plots: G.plots, decor: G.decor, parcels: G.me.parcels, zones: G.me.zones, lying: G.lying, sign: G.me.sign, theme: G.tryTheme || G.me.theme };
  Eng.setTheme(f.theme || 'village');
  Eng.setFarm({ ...f, extra: Extra.list() }, { keepHero });
  updateMarks();
}
const renderPlots = () => syncScene();
const renderPlot = () => {};
const renderLying = () => syncScene();
const fitCamera = () => {};
function applyTod() {
  const q = new URLSearchParams(location.search).get('tod');
  const h = new Date().getHours() + new Date().getMinutes() / 60;
  Eng.setTod(q || (h >= 7 && h < 17.5 ? 'day' : (h >= 17.5 && h < 20.5) || (h >= 5 && h < 7) ? 'sunset' : 'night'));
}
setInterval(applyTod, 60e3);
// Дополнительные объекты на карте (сундуки, «лежал ключ» — этапы 4–5) регистрируются сюда.
const Extra = { sources: [], list() { return this.sources.flatMap(f => f() || []); }, add(f) { this.sources.push(f); } };

function stampPlots(list, t0) { (list || []).forEach(p => { if (p) p._t0 = t0 || now(); }); }
function applyState(st, opts = {}) {
  if (st.now) G.offset = st.now - Date.now();
  stampPlots(st.plots, st.now);
  G.me = st.me; G.plots = st.plots; G.inv = st.inventory; G.col = st.collection; G.lying = st.lying || []; G.decor = st.decor || [];
  G.lastStateAt = Date.now();
  if (st.extra) G.extra = st.extra;
  if ((st.weather || st.merchant) && typeof onWeatherState === 'function') onWeatherState(st);
  if (G.mode === 'home') syncScene();
  Eng.setCostume(G.me.costume);
  renderHud(opts);
  updateChip();
  updateToolBadges();
  if (Build.active) Build.renderBar();
  if (st.login || st.gnome) onStateExtras(st);
}
const seedsInInv = () => Object.entries(G.inv).filter(([k, n]) => k.startsWith('seed:') && n > 0).map(([k, n]) => ({ id: k.slice(5), n }));

// тикер: дозапрос, когда пора показать ауру
let refreshAsked = 0;
setInterval(() => {
  if (!CFG || !G.me) return;
  const need = curPlots().some(p => { const e = eff(p); return e && e.state !== 'empty' && !p.aura && e.prog >= CFG.mods.auraAt; });
  if (need && Date.now() - refreshAsked > 4000 && !G.busy) { refreshAsked = Date.now(); poll(true); }
}, 1000);

// =====================================================================
//  ОЧЕРЕДЬ ДЕЙСТВИЙ: тапы ставят задания, герой обходит их по порядку
// =====================================================================
const Q = { list: [], running: false };
function enqueue(task) {
  if (Q.list.some(t => t.key === task.key)) return toast('Уже в очереди', { ms: 1200 });
  if (Q.list.length >= 12) return toast('Очередь полна — подожди, ключник не железный', { err: true });
  Q.list.push(task); Sound.play('pop'); updateMarks(); runQueue();
}
function updateMarks() {
  Eng.marks = Q.list.map((t, i) => ({ tx: t.cells[0][0], ty: t.cells[0][1], n: i + 1, icon: t.icon }));
  const b = $('queueBtn');
  if (b) { b.style.display = Q.list.length > 1 ? 'flex' : 'none'; b.querySelector('span').textContent = Q.list.length; }
}
function cancelQueue() { Q.list = []; Eng.stop(); updateMarks(); }
async function runQueue() {
  if (Q.running) return; Q.running = true;
  while (Q.list.length) {
    const t = Q.list[0];
    const ok = await Eng.walkNear(t.cells, t.allowOn);
    if (Q.list[0] !== t) continue;                     // очередь отменили, пока шли
    if (!ok) { toast('Туда не пройти', { err: true, ms: 1500 }); Q.list.shift(); updateMarks(); continue; }
    await Eng.work(0.3);
    try { await t.run(); } catch (e) { oops(e); }
    if (Q.list[0] === t) Q.list.shift();
    updateMarks();
  }
  Q.running = false;
}
const plotTask = (p, kind, icon, run) => ({ key: kind + ':' + p.idx, cells: [[p.x, p.y]], allowOn: true, icon, run });

// =====================================================================
//  ТАПЫ ПО СЦЕНЕ
// =====================================================================
Eng.onStep = type => Sound.play('step', { type });
const ObjectActions = {
  sign: () => openSign(),
  journal: () => openJournal(),
  quests: () => (window.openQuests ? openQuests() : toast('Дед Кузьмич пока занят — заходи позже', { icon: 'npc_oldman' })),
  workshop: () => (window.openWorkshop ? openWorkshop() : toast('Мастерская скоро откроется', { icon: 'anvil' })),
  dig: () => (window.openDig ? openDig() : toast('Тут что-то закопано…', { icon: 'detector_spot' })),
};
const TapHandlers = {};          // доп. типы объектов (этапы 4–5)
Eng.onTap = hit => {
  Sound.init(); closeSeedPop();
  if (cardIdx !== null) { closePlotCard(); return; }        // тап мимо карточки — просто закрыть её
  if (Build.active) return Build.tap(hit);
  if (TapHandlers[hit.type]) return TapHandlers[hit.type](hit);
  if (hit.type === 'plot') return onPlotTap(hit.plot);
  if (hit.type === 'lying') return G.mode === 'home' ? enqueue({ key: 'lying:' + hit.lying.id, cells: [[hit.lying.x, hit.lying.y]], allowOn: true, icon: 'tool_hand', run: () => pickupLying(hit.lying) }) : toast('Это сосед себе подбросил… или ты?');
  if (hit.type === 'zone') return openZone(hit.zone);
  if (hit.type === 'object') {
    const o = hit.obj;
    if (o.id === 'house') return G.mode === 'home' ? openCollection() : toast('Будка ключника соседа');
    if (o.action === 'sign') return openSign();
    if (o.action && G.mode === 'home') return enqueue({ key: 'obj:' + o.id, cells: Eng.footprint({ w: o.w, h: o.h }, o.x, o.y, 0), icon: o.sprite, run: () => ObjectActions[o.action]() });
    if (o.action) return toast('Это хозяйство соседа');
  }
  if (hit.type === 'decor') { const it = Eng.decorItem(hit.decor.item); return floatText(it ? it.name : 'Декор', { x: hit.sx, y: hit.sy }); }
  if (hit.type === 'soil' && G.mode === 'home') return onSoilTap(hit.tx, hit.ty);
  // просто земля — идём туда
  cancelQueue();
  if (!Eng.zoneOpen(hit.tx, hit.ty)) return toast('Эта зона ещё закрыта');
  Eng.walkToTile(hit.tx, hit.ty);
  tutorEvent('walked');
};
// Действия с грядкой (для карточки и быстрых режимов). На ферме соседа — полить/стащить.
function plotActions(p) {
  const acts = [], task = (kind, icon, run) => () => enqueue(plotTask(p, kind, icon, run));
  if (G.mode === 'visit') {
    const L = G.visit.limits;
    if (p.state === 'growing') {
      if (p.nbWatered) acts.push({ label: 'Уже полили', off: true });
      else if (!L.watersLeft) acts.push({ label: 'Вода кончилась', off: true });
      else acts.push({ label: 'Полить', icon: 'tool_water', kind: 'water', run: task('nwater', 'tool_water', () => doVisitWater(p.idx)) });
    }
    if (p.state === 'ripe' || p.state === 'rusty') {
      if (L.clanmate) acts.push({ label: 'Своих не обворовывают', off: true });
      else if (L.stealUsed) acts.push({ label: 'Сегодня уже таскал', off: true });
      else if (p.left < p.yield) acts.push({ label: 'Уже стащили', off: true });
      else acts.push({ label: 'Стащить', icon: 'thief', kind: 'steal', cls: 'red', run: task('steal', 'thief', () => doVisitSteal(p.idx)) });
    }
    return acts;
  }
  if (p.state === 'ripe' || p.state === 'rusty') acts.push({ label: 'Собрать', icon: 'tool_hand', kind: 'harvest', cls: 'gold', run: task('harvest', 'tool_hand', () => doHarvest(p.idx)) });
  if (p.state === 'empty') {
    const seed = G.plantKey && G.plantKey !== 'fert' && (G.inv['seed:' + G.plantKey] || 0) > Q.list.filter(t => t.seed === G.plantKey).length ? G.plantKey : null;
    if (seed) acts.push({ label: 'Посадить: ' + SEED(seed).name.toLowerCase(), icon: seedSpr(seed), kind: 'plant', run: () => enqueue({ ...plotTask(p, 'plant', seedSpr(seed), () => doPlant(p.idx, seed)), seed }) });
    acts.push({ label: seed ? 'Другое семя' : 'Посадить', icon: 'tool_bag', kind: seed ? 'pick' : 'plant', cls: seed ? 'wood' : '', run: () => openSeedPop(p.idx) });
  }
  if (p.state === 'growing') {
    if (!p.selfWatered) acts.push({ label: 'Полить', icon: 'tool_water', kind: 'water', run: task('water', 'tool_water', () => doWater(p.idx)) });
    if (!p.fert && (G.inv.fert || 0) > 0) acts.push({ label: 'Удобрить', icon: 'fert', kind: 'fert', cls: 'blue', run: task('fert', 'fert', () => doFertilize(p.idx)) });
  }
  return acts;
}
// Тап по грядке: в «быстром» режиме (выбрана лейка/рука/семя/удобрение) — сразу в очередь, иначе — карточка.
function onPlotTap(p0) {
  const p = eff(p0), acts = plotActions(p), by = k => acts.find(a => a.kind === k && a.run);
  let quick = null;
  if (G.tool === 'water') quick = by('water');
  if (G.tool === 'hand') quick = by('harvest') || by('steal');
  if (G.plantKey === 'fert') quick = by('fert');
  else if (G.plantKey && p.state === 'empty') quick = by('plant');
  if (quick) return quick.run();
  openPlotCard(p0.idx);
}
// ---------- карточка грядки ----------
let cardIdx = null, cardTimer = null;
function openPlotCard(idx) {
  Sound.play('click'); cardIdx = idx; Eng.selPlot = idx;
  renderPlotCard();
  clearInterval(cardTimer); cardTimer = setInterval(renderPlotCard, 500);
}
function closePlotCard() { if (cardIdx === null) return; cardIdx = null; Eng.selPlot = null; clearInterval(cardTimer); $('plotCard').classList.remove('show'); }
function renderPlotCard() {
  const c = $('plotCard'), p0 = cardIdx !== null && plotByIdx(cardIdx);
  if (!p0) return closePlotCard();
  const p = eff(p0), sd = p.seed && SEED(p.seed);
  const R = p.aura && CFG.rarity[p.aura];
  const status = p.state === 'empty' ? 'Пустая грядка — можно сажать'
    : p.state === 'growing' ? (p.sleeping ? 'Ночное семя спит до ' + String(CFG.mods.night.from).padStart(2, '0') + ':00' : 'Созреет через ' + (p.ripeAt ? fmtLeft(p.ripeAt - now()) : '…'))
    : p.state === 'ripe' ? 'Созрело! ×' + p.left : 'Заржавело — продаётся дешевле, ×' + p.left;
  const marks = p.state === 'empty' ? [] : [
    (p.selfWatered || p.nbWatered) ? '💧 полита' : 'не полита', p.fert ? '🌱 удобрена' : null, p.springNear ? '💦 рядом ключ-родник' : null, p.wx === 'storm' ? '⚡ посажена в грозу' : p.wx === 'snow' ? '❄ посажена в снегопад' : null].filter(Boolean);
  const bonus = (p.selfWatered || p.nbWatered ? CFG.mods.water : 0) + (p.fert ? CFG.mods.fertilizer : 0) + (p.springNear ? CFG.mods.springNear : 0);
  const acts = plotActions(p);
  c.innerHTML = `<div class="pc-head">${img(sd ? seedSpr(sd.id) : 'plot', '', 'style="width:36px;height:42px"')}<div><b>${esc(sd ? sd.name : 'Грядка')}</b><small>${esc(status)}</small></div></div>
    ${p.state === 'growing' ? `<div class="cbar sm" style="margin:6px 0"><i style="width:${Math.round(p.prog * 100)}%;background:${p.sleeping ? '#7f8fe6' : '#5fb83a'}"></i></div>` : ''}
    ${marks.length ? `<div class="pc-marks">${marks.map(m => `<span>${esc(m)}</span>`).join('')}</div>` : ''}
    ${R ? `<div class="pc-aura" style="color:${R.color || '#7a6a54'}">✨ Сияет: ${esc(R.name)}</div>` : ''}
    ${sd && !R ? `<div class="pc-ch">Шансы сейчас:</div>${chanceBar(seedChances(sd, bonus), true)}` : ''}
    <div class="pc-act">${acts.map((a, i) => `<button class="btn small ${a.cls || ''}${a.off ? ' off' : ''}" data-a="${i}">${a.icon ? img(a.icon) : ''}${esc(a.label)}</button>`).join('')}</div>`;
  c.querySelectorAll('[data-a]').forEach(b => b.onclick = e => { e.stopPropagation(); const a = acts[+b.dataset.a]; if (!a.run) return; Sound.play('click'); closePlotCard(); a.run(); });
  // рядом с грядкой, но в пределах экрана
  if (!c.classList.contains('show')) c.classList.add('show');
  const s = Eng.tileScreen(p0.x, p0.y), w = c.offsetWidth, h = c.offsetHeight;
  let x = s.x - w / 2, y = s.y - h - 60 * Eng.cam.z;
  if (y < 60) y = s.y + 40 * Eng.cam.z;
  c.style.left = clamp(x, 8, innerWidth - w - 8) + 'px'; c.style.top = clamp(y, 56, innerHeight - h - 8) + 'px';
}
async function onSoilTap(tx, ty) {
  const pid = Eng.parcelAt(tx, ty);
  if (!G.me.parcels.includes(pid)) return openParcel(pid);
  if (G.me.plots >= G.me.plotLimit) return toast(`Лимит грядок ${G.me.plotLimit} — он растёт с уровнем`, { err: true });
  enqueue({ key: 'dig:' + tx + ',' + ty, cells: [[tx, ty]], allowOn: true, icon: 'plot', run: () => digPlot(tx, ty) });
}
async function digPlot(tx, ty) {
  const r = await api('/api/plot/place', { x: tx, y: ty });
  Sound.play('plant'); applyState(r.state);
  const a = Eng.anchor(tx, ty); dust(a, 10); sparkleBurst(a, 6);
  floatText(`Грядка ${G.me.plots}/${G.me.plotLimit}`, Eng.tileScreen(tx, ty), '#fff3a0');
  tutorEvent('dug');
}

// =====================================================================
//  ДЕЙСТВИЯ С ГРЯДКАМИ (вызываются из очереди, когда герой дошёл)
// =====================================================================
async function doPlant(idx, seed) {
  const pe = plotEl(idx);
  try {
    const [r] = await Promise.all([api('/api/plant', { plot: idx, seed }), plantAnim(pe)]);
    applyState(r.state);
    if (r.quick) toast('Дед подсобил: это семечко созреет за 20 секунд!', { icon: 'mascot' });
    tutorEvent('planted', idx);
    if ((G.inv['seed:' + seed] || 0) <= 0 && G.plantKey === seed) { G.plantKey = null; setTool('hand'); }
  } catch (e) { oops(e); }
}
async function doFertilize(idx) {
  const pe = plotEl(idx);
  try {
    const r = await api('/api/fertilize', { plot: idx });
    Sound.play('plant'); sparkleBurst(pe, 8); dust(pe, 5);
    applyState(r.state);
    floatText('Удобрено!', centerOf(pe), '#c8ff9a');
    if (!(G.inv.fert > 0)) { G.plantKey = null; setTool('hand'); }
  } catch (e) { oops(e); }
}
async function doWater(idx) {
  const pe = plotEl(idx);
  try {
    const [r] = await Promise.all([api('/api/water', { plot: idx }), waterAnim(pe)]);
    applyState(r.state, { holdXp: true });
    flyNumber('+' + r.xp, 'star', centerOf(pe), $('lvlPlate')).then(() => renderHud());
    if (r.levelUp) showLevelUp(r.levelUp);
    tutorEvent('watered', idx);
  } catch (e) { oops(e); }
}
async function doHarvest(idx) {
  try { const r = await api('/api/harvest', { plot: idx }); await animateHarvest(r.harvested, r.state); }
  catch (e) { oops(e); }
}
// «Рука» второй раз — собрать всё созревшее (герой обходит по очереди)
function harvestAll() {
  const ripe = G.plots.map(eff).filter(e => e && (e.state === 'ripe' || e.state === 'rusty'));
  if (!ripe.length) return toast('Пока нечего собирать — ключи ещё растут', { icon: 'sprout' });
  const [hx, hy] = [Eng.hero.x / Eng.T, Eng.hero.y / Eng.T];
  ripe.sort((a, b) => Math.hypot(a.x - hx, a.y - hy) - Math.hypot(b.x - hx, b.y - hy));
  for (const p of ripe) enqueue(plotTask(p, 'harvest', 'tool_hand', () => doHarvest(p.idx)));
}
async function animateHarvest(list, st) {
  const ring = toolEl('keyring') || $('toolbar');
  const starts = list.map(h => { const pe = plotEl(h.idx), c = centerOf(pe); return { h, pe, from: { x: c.x, y: c.y - 18 * Eng.cam.z }, size: clamp(52 * Eng.cam.z, 40, 70) }; });
  applyState(st, { holdCoins: true, holdXp: true });
  let lvl = null;
  const flights = starts.map(({ h, pe, from, size }, i) => sleep(i * 140).then(async () => {
    // бутон лопается — ключ показывается (вот тут интрига и раскрывается)
    Sound.play('pop'); sparkleBurst(pe, 10); dust(pe, 6);
    await revealKey(h, from, size);
    Sound.play('harvest');
    if (h.key === 'treble') Sound.play('note');
    if (h.pityHit) toast('Гарантия сработала: редкий ключ!', { icon: 'star', ms: 3500 });
    const k = el('div', '', img(keySpr(h.key), h.rusty ? 'rusty-img' : (h.rarity !== 'common' ? 'glow-' + h.rarity : ''), `style="width:${size}px;height:${size}px"`));
    const up = { x: from.x, y: from.y - 46 };
    fx.appendChild(k); k.classList.add('fly');
    k.style.transform = `translate(${up.x - size / 2}px, ${up.y - size / 2}px) scale(1.25)`;
    const p = fly(k, up, centerOf(ring), { dur: 700, arc: 120, s0: 1.25, s1: .45, rot: 360 }).then(() => { const t = toolEl('keyring'); if (t) { t.classList.remove('bounce'); void t.offsetWidth; t.classList.add('bounce'); } });
    floatText('×' + h.qty, { x: from.x + 26, y: from.y - 20 }, '#fff3a0');
    flyNumber('+' + h.xp, 'star', { x: from.x - 20, y: from.y }, $('lvlPlate'), 150);
    flyNumber('+' + h.coins, 'coin', { x: from.x + 20, y: from.y }, $('coinPlate'), 250).then(() => Sound.play('coins', { n: 1 }));
    if (h.levelUp) lvl = h.levelUp;
    if (h.newKey) showNewKey(h.key, h.hash ? `<div class="hash">${esc(h.hash)}</div>` : '');
    else if (h.hash) toast('Хэш ключа: ' + h.hash.slice(0, 16) + '…', { icon: 'key_crypto', ms: 3500 });
    return p;
  }));
  await Promise.all(flights);
  await sleep(250);
  renderHud();
  if (lvl) showLevelUp(lvl);
  tutorEvent('harvested');
}
// Раскрытие ключа над грядкой: лучи, ключ выпрыгивает с поворотом, подпись с редкостью.
async function revealKey(h, at, size) {
  const k = KEY[h.key], R = CFG.rarity[k.rarity], big = size * 1.25;
  const wrap = el('div', 'reveal');
  wrap.innerHTML = (k.rarity !== 'common' ? img('rays', 'rv-rays', `style="width:${big * 2.4}px;height:${big * 2.4}px;left:${-big * .7}px;top:${-big * .7}px"`) : '') +
    img(keySpr(k.id), 'rv-key ' + (h.rusty ? 'rusty-img' : k.rarity !== 'common' ? 'glow-' + k.rarity : ''), `style="width:${big}px;height:${big}px"`) +
    `<div class="rv-name ot" style="color:${R.color || '#fff'}">${esc(k.name)}</div>`;
  Object.assign(wrap.style, { left: at.x - big / 2 + 'px', top: at.y - big / 2 - 46 + 'px', width: big + 'px', height: big + 'px' });
  fx.appendChild(wrap);
  if (k.rarity === 'epic' || k.rarity === 'legendary') { Sound.play('unlock'); confetti(60); }
  await tween(260, t => { wrap.querySelector('.rv-key').style.transform = `scale(${ease.back(t)}) rotate(${(1 - t) * -360}deg)`; });
  await sleep(REDUCED ? 100 : 520);
  wrap.remove();
}
async function pickupLying(l) {
  const at = Eng.tileScreen(l.x, l.y);
  try {
    const r = await api('/api/pickup', { id: l.id });
    Sound.play('harvest');
    fly(el('div', '', img('key_soviet', 'rusty-img', 'style="width:40px;height:40px"')), at, centerOf(toolEl('keyring') || $('toolbar')), { dur: 700, s1: .5 });
    applyState(r.state, { holdXp: true });
    flyNumber('+1', 'star', at, $('lvlPlate')).then(() => renderHud());
    toast(`Подобрал ржавый ключ${l.from ? ' от ' + l.from : ''}. В хозяйстве пригодится!`, { icon: 'key_soviet' });
  } catch (e) { oops(e); }
}

// ---------- зоны и участки ----------
function openZone(z) {
  Sound.play('click');
  const can = z.price && G.me.level >= (z.buyLevel || z.level);
  const m = modal(z.name, { width: 380, body: `<div style="text-align:center;font-weight:700">
    <p>Зона откроется сама на <b>${z.level} уровне</b>${G.mode === 'visit' ? ' (у соседа)' : ` — у тебя ${G.me.level}`}.</p>
    ${G.mode === 'home' && z.price ? `<p>Или открыть раньше за <span class="coinv">${img('coin')}${fmtNum(z.price)}</span> — с ${z.buyLevel} уровня.</p>
      <button class="btn gold big${can ? '' : ' off'}" data-buy>Открыть зону</button>` : ''}</div>` });
  const b = m.body.querySelector('[data-buy]');
  if (b && can) b.onclick = async () => {
    try { const r = await api('/api/zone/unlock', { id: z.id }); m.close(); applyState(r.state); Sound.play('unlock'); confetti(90); toast(`Открыта зона «${z.name}»!`, { icon: 'sign_zone' }); }
    catch (e) { oops(e); }
  };
}
function openParcel(pid) {
  Sound.play('click');
  const g = CFG.map.garden, price = g.prices[pid], lvl = g.levels[pid], can = G.me.level >= lvl;
  const m = modal('Участок земли', { width: 380, body: `<div style="text-align:center;font-weight:700">
    <p>Участок 4×4 тайла под грядки. Нужен ${lvl} уровень.</p>
    <button class="btn gold big${can ? '' : ' off'}" data-buy>Купить за <span class="coinv">${img('coin')}${fmtNum(price)}</span></button>
    <p class="note">Грядок можно вскопать: ${G.me.plots} из ${G.me.plotLimit} (лимит растёт с уровнем).</p></div>` });
  const b = m.body.querySelector('[data-buy]');
  if (b && can) b.onclick = async () => {
    try { const r = await api('/api/parcel/buy', { id: pid }); m.close(); applyState(r.state); Eng.redrawGround(); Sound.play('plant'); toast('Участок твой — вскапывай грядки!', { icon: 'plot' }); }
    catch (e) { oops(e); }
  };
}

// =====================================================================
//  РЕЖИМ «СТРОИТЕЛЬСТВО»: поставить / повернуть / перенести / убрать
// =====================================================================
const Build = {
  active: false, sel: null, moving: null, movingPlot: null, rot: 0, at: null,
  open() {
    if (G.mode !== 'home') return;
    cancelQueue(); this.active = true; Eng.buildMode = true; this.reset();
    $('buildBar').classList.add('show'); $('bottom').style.display = 'none'; this.renderBar();
    toast('Строительство: выбери декор снизу или нажми на поставленный', { icon: 'tool_build' });
  },
  close() { this.active = false; Eng.buildMode = false; Eng.ghost = null; Eng.selDecor = null; $('buildBar').classList.remove('show'); $('bottom').style.display = ''; },
  reset() { this.sel = this.moving = this.movingPlot = null; this.rot = 0; this.at = null; Eng.ghost = null; Eng.selDecor = null; },
  decorInv() { return Object.entries(G.inv).filter(([k, n]) => k.startsWith('decor:') && n > 0).map(([k, n]) => ({ id: k.slice(6), n })); },
  renderBar() {
    const b = $('buildBar'), inv = this.decorInv();
    const placing = this.sel || this.moving || this.movingPlot !== null;
    const selD = Eng.selDecor && G.decor.find(d => d.id === Eng.selDecor);
    b.innerHTML = `<div class="bb-items">${inv.map(d => { const it = Eng.decorItem(d.id); return it ? `<div class="seed${this.sel === d.id ? ' sel' : ''}" data-d="${d.id}">${img(it.sprites[0])}<div class="n">${esc(it.name)}</div><span class="cnt ot">${d.n}</span></div>` : ''; }).join('') ||
      '<div class="empty" style="padding:6px">Склад декора пуст — загляни в магазин</div>'}</div>
      <div class="bb-act">${placing ? `<button class="btn small blue" data-rot>⟳ Повернуть</button><button class="btn small${this.at && Eng.ghost && Eng.ghost.ok ? '' : ' off'}" data-ok>✔ Поставить</button><button class="btn small red" data-cancel>✕</button>` :
        selD ? `<button class="btn small blue" data-rot2>⟳</button><button class="btn small gold" data-move>Перенести</button><button class="btn small wood" data-store>В склад</button>` :
        `<button class="btn small purple" data-shop>${img('shop')} Декор</button>`}
      <button class="btn small" data-done>Готово</button></div>`;
    b.querySelectorAll('[data-d]').forEach(x => x.onclick = () => { Sound.play('click'); this.reset(); this.sel = x.dataset.d; this.renderBar(); toast('Нажми на место для декора', { ms: 1500 }); });
    const on = (s, f) => { const x = b.querySelector(s); if (x) x.onclick = () => { Sound.play('click'); f(); }; };
    on('[data-rot]', () => { this.rot = (this.rot + 1) % 4; this.ghost(); this.renderBar(); });
    on('[data-ok]', () => this.commit());
    on('[data-cancel]', () => { this.reset(); this.renderBar(); });
    on('[data-done]', () => this.close());
    on('[data-shop]', () => openShop('decor'));
    on('[data-move]', () => { const d = selD; this.reset(); this.moving = d; this.rot = d.rot; this.at = [d.x, d.y]; this.ghost(); this.renderBar(); });
    on('[data-store]', async () => { try { const r = await api('/api/decor/store', { id: selD.id }); this.reset(); applyState(r.state); Sound.play('pop'); } catch (e) { oops(e); } });
    on('[data-rot2]', async () => { try { const r = await api('/api/decor/move', { id: selD.id, x: selD.x, y: selD.y, rot: (selD.rot + 1) % 4 }); applyState(r.state); Sound.play('click'); } catch (e) { oops(e); } });
  },
  ghost() {
    if (!this.at) { Eng.ghost = null; return; }
    const [tx, ty] = this.at, T = Eng.T;
    if (this.movingPlot !== null) {
      const ok = Eng.tile(tx, ty) === 'p' && G.me.parcels.includes(Eng.parcelAt(tx, ty)) && !G.plots.some(p => p.x === tx && p.y === ty && p.idx !== this.movingPlot) && !G.decor.some(d => Eng.footprint(Eng.decorItem(d.item), d.x, d.y, d.rot).some(([x, y]) => x === tx && y === ty));
      Eng.ghost = { cells: [[tx, ty]], ok, sprite: 'plot', x: tx * T + 2, y: ty * T + 10, w: T - 4, h: (T - 4) * 92 / 120 };
      return;
    }
    const item = Eng.decorItem(this.sel || this.moving.item); if (!item) return;
    const rot = this.rot, cells = Eng.footprint(item, tx, ty, rot), [fw, fh] = rot % 2 ? [item.h, item.w] : [item.w, item.h];
    const self = this.moving ? this.moving.id : null;
    const busy = new Set();
    for (const p of G.plots) busy.add(p.x + ',' + p.y);
    for (const d of G.decor) if (d.id !== self) for (const [x, y] of Eng.footprint(Eng.decorItem(d.item), d.x, d.y, d.rot)) busy.add(x + ',' + y);
    for (const l of G.lying) busy.add(l.x + ',' + l.y);
    const ok = cells.every(([x, y]) => '.='.includes(Eng.tile(x, y)) && Eng.zoneOpen(x, y) && !busy.has(x + ',' + y));
    const sname = rot % 2 && item.sprites[1] ? item.sprites[1] : item.sprites[0], w = fw * T, h = w * (Eng.aspect ? Eng.aspect(sname) : 1);
    Eng.ghost = { cells, ok, sprite: sname, x: tx * T, y: (ty + fh) * T - h, w, h, flip: rot >= 2 || (rot % 2 === 1 && !item.sprites[1]) };
  },
  tap(hit) {
    if (this.sel || this.moving || this.movingPlot !== null) {
      const same = this.at && this.at[0] === hit.tx && this.at[1] === hit.ty;
      this.at = [hit.tx, hit.ty]; this.ghost(); this.renderBar();
      if (same && Eng.ghost && Eng.ghost.ok) this.commit();       // повторный тап по тому же месту — поставить
      return;
    }
    if (hit.type === 'decor') { Eng.selDecor = hit.decor.id; Sound.play('click'); this.renderBar(); return; }
    if (hit.type === 'plot') {
      const p = hit.plot; Eng.selDecor = null;
      if (p.state !== 'empty') return toast('Переносить можно только пустую грядку', { err: true });
      this.reset(); this.movingPlot = p.idx; this.at = [p.x, p.y]; this.ghost(); this.renderBar();
      return toast('Выбери новое место для грядки на своём участке', { ms: 1800 });
    }
    Eng.selDecor = null; this.renderBar();
  },
  async commit() {
    if (!this.at || !Eng.ghost || !Eng.ghost.ok) return toast('Сюда нельзя', { err: true });
    const [x, y] = this.at;
    try {
      let r;
      if (this.movingPlot !== null) r = await api('/api/plot/move', { idx: this.movingPlot, x, y });
      else if (this.moving) r = await api('/api/decor/move', { id: this.moving.id, x, y, rot: this.rot });
      else r = await api('/api/decor/place', { item: this.sel, x, y, rot: this.rot });
      const keepSel = this.sel && (G.inv['decor:' + this.sel] || 0) > 1 ? this.sel : null, rot = this.rot;
      this.reset(); if (keepSel) { this.sel = keepSel; this.rot = rot; }
      applyState(r.state); Sound.play('plant');
      const a = Eng.anchor(x, y); dust(a, 8); sparkleBurst(a, 5);
      tutorEvent('built');
    } catch (e) { oops(e); }
  },
};
// подсветка места под курсором на ПК
setInterval(() => {
  if (!Build.active || !Eng.hover || !(Build.sel || Build.moving || Build.movingPlot !== null) || Build.pinned) return;
  if (matchMedia('(hover: none)').matches) return;
  const at = [Math.floor(Eng.hover.x / Eng.T), Math.floor(Eng.hover.y / Eng.T)];
  if (!Build.at || Build.at[0] !== at[0] || Build.at[1] !== at[1]) { Build.at = at; Build.ghost(); }
}, 60);

// ---------- мешок с семенами ----------
let seedTarget = null;
function openSeedPop(targetIdx = null) {
  Sound.play('click'); closeSeedPop();
  seedTarget = targetIdx;
  const pop = $('seedPop'), seeds = seedsInInv();
  const fert = G.inv.fert || 0;
  pop.innerHTML = `<h3>Мешок с семенами</h3>` + (seeds.length || fert
    ? `<div class="seeds">${seeds.map(s => { const sd = SEED(s.id); return `<div class="seed${G.plantKey === s.id ? ' sel' : ''}" data-k="${s.id}">${img(seedSpr(s.id))}<div class="n">${esc(sd ? sd.name : s.id)}</div><span class="cnt ot">${s.n}</span></div>`; }).join('')}${fert ? `<div class="seed${G.plantKey === 'fert' ? ' sel' : ''}" data-k="fert">${img('fert')}<div class="n">Удобрение</div><span class="cnt ot">${fert}</span></div>` : ''}</div>`
    : `<div class="empty">${img('tool_bag')}Мешок пуст. Купи семена в магазине!</div>`) +
    `<div style="text-align:center;margin-top:4px"><button class="btn purple small" data-shop>${img('shop')} В магазин</button> <button class="btn wood small" data-x>Закрыть</button></div>`;
  pop.classList.add('show');
  pop.querySelectorAll('.seed').forEach(s => s.onclick = () => {
    Sound.play('click'); G.plantKey = s.dataset.k; setTool('bag'); closeSeedPop();
    if (G.plantKey === 'fert') { seedTarget = null; return toast('Нажимай на растущие грядки — удобрим (+50% к шансу редкого)', { icon: 'fert' }); }
    tutorEvent('seed-picked');
    if (seedTarget !== null) { const t = seedTarget, seed = G.plantKey, p = plotByIdx(t); seedTarget = null; if (p) enqueue({ ...plotTask(p, 'plant', seedSpr(seed), () => doPlant(t, seed)), seed }); }
    else toast('Теперь нажимай на пустые грядки', { icon: seedSpr(G.plantKey) });
  });
  pop.querySelector('[data-shop]').onclick = () => { closeSeedPop(); openShop('seeds'); };
  pop.querySelector('[data-x]').onclick = () => { Sound.play('click'); closeSeedPop(); };
  tutorEvent('seed-open');
}
function closeSeedPop() { $('seedPop').classList.remove('show'); }
function updateChip() {
  const c = $('chip');
  if (G.mode !== 'home' || !G.plantKey) { c.classList.remove('show'); return; }
  const isF = G.plantKey === 'fert', n = isF ? (G.inv.fert || 0) : (G.inv['seed:' + G.plantKey] || 0), sd = SEED(G.plantKey);
  c.innerHTML = `${img(isF ? 'fert' : seedSpr(G.plantKey))}<span>${isF ? 'Удобряем' : 'Сажаем: ' + esc(sd ? sd.name : '')} ×${n}</span><button class="btn red small" style="padding:3px 8px 5px">✕</button>`;
  if (!c.classList.contains('show')) c.classList.add('show');
  c.querySelector('button').onclick = () => { Sound.play('click'); G.plantKey = null; setTool('hand'); };
}

// =====================================================================
//  ПАНЕЛЬ ИНСТРУМЕНТОВ И СОСЕДИ
// =====================================================================
const TOOLS_HOME = [['water', 'tool_water', 'Лейка'], ['hand', 'tool_hand', 'Рука'], ['bag', 'tool_bag', 'Мешок'], ['keyring', 'tool_keyring', 'Связка'], ['build', 'tool_build', 'Стройка'], ['neighbors', 'tool_neighbors', 'Соседи']];
const TOOLS_VISIT = [['water', 'tool_water', 'Полить'], ['hand', 'tool_hand', 'Стащить'], ['toss', 'tool_toss', 'Подкинуть'], ['home', 'home', 'Домой']];
const toolEl = id => document.querySelector(`.tool[data-tool="${id}"]`);
function buildToolbar() {
  const tb = $('toolbar'), list = G.mode === 'visit' ? TOOLS_VISIT : TOOLS_HOME;
  tb.innerHTML = list.map(([id, s, t]) => `<button class="tool" data-tool="${id}" id="tool-${id}">${img(s)}<span>${t}</span></button>`).join('');
  tb.querySelectorAll('.tool').forEach(b => b.onclick = () => onTool(b.dataset.tool));
  setTool(G.mode === 'home' && G.plantKey ? 'bag' : null);
  updateToolBadges();
}
function setTool(t) {
  G.tool = t;
  document.querySelectorAll('.tool').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
  updateChip();
}
function updateToolBadges() {
  const setB = (id, n) => { const t = toolEl(id); if (!t) return; let b = t.querySelector('.badge'); if (!n) { b && b.remove(); return; } if (!b) { b = el('div', 'badge ot'); t.appendChild(b); } b.textContent = n; };
  if (G.mode === 'home' && G.me) {
    setB('bag', seedsInInv().reduce((s, x) => s + x.n, 0));
    setB('keyring', Object.entries(G.inv).filter(([k]) => k.startsWith('key:')).reduce((s, [, n]) => s + n, 0));
  } else if (G.mode === 'visit' && G.visit) {
    setB('water', G.visit.limits.clanmate ? '∞' : G.visit.limits.watersLeft); setB('toss', G.visit.limits.tossedHere ? 0 : G.visit.limits.tossesLeft);
  }
}
function onTool(t) {
  Sound.init(); Sound.play('click'); closeSeedPop();
  if (G.mode === 'visit') {
    if (t === 'home') return goHome();
    if (t === 'toss') return doToss();
    setTool(t);
    return toast(t === 'water' ? 'Нажми на растущую грядку соседа — ключник подойдёт и польёт' : 'Нажми на спелый бутон — ключник подкрадётся и стащит (1 раз в сутки)', { icon: t === 'water' ? 'tool_water' : 'thief' });
  }
  if (t === 'water') { if (G.tool === 'water') return setTool(null); setTool('water'); G.plantKey = null; updateChip(); return toast('Лейка: нажимай на растущие грядки — ключник обойдёт и польёт. Ещё раз на лейку — выключить', { icon: 'tool_water' }); }
  if (t === 'hand') { if (G.tool === 'hand') return harvestAll(); G.plantKey = null; setTool('hand'); return toast('Рука: нажимай на спелые грядки — соберёт. Ещё раз на руку — собрать всё спелое', { icon: 'tool_hand' }); }
  if (t === 'bag') return openSeedPop();
  if (t === 'keyring') return openCollection();
  if (t === 'build') return Build.open();
  if (t === 'neighbors') return openNeighbors();
}
// Аватар с рамкой титула. Рамка — часть аватара (корона/лента сверху), ник выводится отдельно и всегда виден.
// data-pid — для подсказки (ник, уровень, титул, связка) по наведению или долгому нажатию.
G.people = {};
function avaHTML(p, extra = '') {
  G.people[p.id] = { ...(G.people[p.id] || {}), ...p };
  const fr = p.title && p.title.frame ? p.title.frame : p.frame ? 'frame_month' : null;
  return `<div class="ava" data-pid="${Number(p.id) || 0}"><img class="a" src="${esc(p.av || spr('avatar'))}" onerror="this.src='${spr('avatar')}'" alt="">${fr ? img(fr, 'fr') : ''}${extra}</div>`;
}
// ---------- подсказка у аватара ----------
(() => {
  const tip = el('div'); tip.id = 'tip'; document.body.appendChild(tip);
  let lp = null, suppress = false;
  const show = (node, x, y) => {
    const p = G.people[node.dataset.pid]; if (!p) return;
    tip.textContent = '';
    const line = (t, cls) => { const d = el('div', cls); d.textContent = t; tip.appendChild(d); };   // только текст — никакого HTML
    line(p.name || 'Игрок', 'tp-name');
    line('Уровень ' + (p.level || 1), 'tp-sub');
    if (p.title && p.title.name) line('🏅 ' + p.title.name, 'tp-title');
    if (p.medals && p.medals.length) {             // медали: значок по уровню + название (текстом)
      const row = el('div', 'tp-medals');
      for (const md of p.medals) { const s = el('span'); const im = new Image(); im.src = spr('medal_' + md.tier); im.alt = ''; const t = el('i'); t.textContent = md.name; s.append(im, t); row.appendChild(s); }
      tip.appendChild(row);
    }
    if (p.clan && p.clan.name) line('Связка: ' + p.clan.name, 'tp-sub');
    if (p.sign) line('«' + p.sign + '»', 'tp-sub');
    tip.classList.add('show');
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = clamp(x - w / 2, 6, innerWidth - w - 6) + 'px';
    tip.style.top = (y - h - 14 < 6 ? y + 18 : y - h - 14) + 'px';
  };
  const hide = () => tip.classList.remove('show');
  document.addEventListener('mouseover', e => { const a = e.target.closest && e.target.closest('[data-pid]'); if (a && matchMedia('(hover: hover)').matches) { const r = a.getBoundingClientRect(); show(a, r.left + r.width / 2, r.top); } else if (!a) hide(); });
  document.addEventListener('pointerdown', e => {
    hide(); const a = e.target.closest && e.target.closest('[data-pid]');
    if (!a || e.pointerType === 'mouse') return;
    lp = setTimeout(() => { const r = a.getBoundingClientRect(); show(a, r.left + r.width / 2, r.top); suppress = true; }, 450);
  }, true);
  const cancel = () => clearTimeout(lp);
  document.addEventListener('pointerup', cancel, true); document.addEventListener('pointercancel', cancel, true);
  document.addEventListener('click', e => { if (suppress) { suppress = false; e.stopPropagation(); e.preventDefault(); setTimeout(hide, 1800); } }, true);
})();
function renderStrip() {
  const s = $('strip'); if (!G.me) return;
  const list = (G.neighbors.friends.length ? G.neighbors.friends : G.neighbors.all).slice(0, 60);
  const cur = G.mode === 'visit' ? G.visit.owner.id : G.me.id;
  const item = (p, label, isMe) => `<div class="nb${p.id === cur ? ' cur' : ''}" data-id="${p.id}" title="${esc(p.name)}">${avaHTML(p,
    `<div class="lv">${img('star')}<span class="ot">${p.level}</span></div>${!isMe && p.ripe ? img('tool_hand', 'rp') : ''}`)}<div class="nm">${esc(label)}</div></div>`;
  s.innerHTML = item(G.me, 'Моя ферма', true) + list.map(p => item(p, p.name.split(' ')[0])).join('') +
    (list.length ? '' : `<div class="nb" data-invite><div class="ava">${img('tool_neighbors', 'a', 'style="padding:4px"')}</div><div class="nm">Позвать</div></div>`);
  s.querySelectorAll('.nb[data-id]').forEach(n => n.onclick = () => { Sound.init(); Sound.play('click'); const id = +n.dataset.id; id === G.me.id ? goHome() : visit(id); });
  const inv = s.querySelector('[data-invite]'); if (inv) inv.onclick = invite;
}
async function loadNeighbors() {
  try { G.neighbors = await api('/api/neighbors'); renderStrip(); } catch (e) {}
}
function invite() { openInvite(); }   // экран «Пригласить друзей» (public/js/social.js)
