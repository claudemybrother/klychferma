'use strict';
// =====================================================================
//  ЗАПУСК
// =====================================================================
function setBar(k, text) { $('lbar').querySelector('b').style.width = Math.round(k * 100) + '%'; if (text) $('ltext').textContent = text; }
async function boot() {
  applyTod();
  setBar(0.05, 'Точим заготовки…');
  // конфиг: сервер мог только проснуться — ждём до ~70 с
  for (let i = 0; !CFG; i++) {
    try { const r = await fetch('/api/config'); if (r.ok) CFG = await r.json(); } catch (e) {}
    if (CFG) break;
    if (i >= 12) { $('ltext').textContent = 'Сервер не отвечает. Обнови страницу через минуту.'; return; }
    setBar(0.05, 'Сервер просыпается, подожди немного…'); await sleep(Math.min(8000, 1500 * (i + 1)));
  }
  onServerWait = on => { const l = $('loader'); if (l && l.style.display !== 'none') { if (on) $('ltext').textContent = 'Сервер просыпается, подожди немного…'; } else if (on && !onServerWait.t) { onServerWait.t = 1; toast('Связь с сервером прервалась — переподключаемся…', { ms: 3000 }); setTimeout(() => { onServerWait.t = 0; }, 8000); } };
  KEY = Object.fromEntries(CFG.keys.map(k => [k.id, k]));
  document.documentElement.style.setProperty('--cursor', `url(${spr('cursor_hand')}) 9 3, pointer`);
  const logoFile = CFG.sprites.logo || 'logo.svg';
  if (logoFile.endsWith('.svg')) fetch('assets/sprites/' + logoFile).then(r => r.text()).then(t => { $('logo').innerHTML = t; }).catch(() => {});
  else $('logo').innerHTML = `<img src="assets/sprites/${logoFile}" style="width:100%">`;
  const names = Object.keys(CFG.sprites), tips = ['Точим заготовки…', 'Поливаем грядки…', 'Будим деда Кузьмича…', 'Ищем, где лежал ключ…'];
  let done = 0;
  await Promise.all([
    ...names.map(n => new Promise(res => { const i = new Image(); i.onload = i.onerror = () => { done++; setBar(0.1 + 0.8 * done / names.length, tips[Math.floor(done / names.length * 3.99)]); res(); }; i.src = spr(n); })),
    document.fonts ? document.fonts.load('bold 20px "Comic Sans MS"').catch(() => {}) : null,
  ]);
  document.querySelectorAll('[data-spr]').forEach(i => i.src = spr(i.dataset.spr));
  Eng.init(CFG.map); applyTod(); updateSoundBtns();
  setBar(0.95, 'Открываем калитку…');
  await auth();
}
async function auth() {
  let ku = null;
  if (inKaltent()) { try { const r = await withTimeout(VKAPI.getUser(), 4000); ku = r.user || r; } catch (e) {} }
  if (TOKEN) {
    try { const st = await api('/api/state'); if (!ku || String(ku.id) === String(st.me.kid)) return enter(st); }
    catch (e) { if (e.net) { $('ltext').textContent = 'Нет связи с сервером, пробуем ещё…'; return setTimeout(auth, 3000); } }
  }
  if (ku && ku.marketing_id) {
    try {
      const r = await api('/api/login', { mid: ku.marketing_id, name: ku.name && ku.name.full, av: ku.ava });
      TOKEN = r.token; store.set('kf_token', TOKEN);
      return enter(await api('/api/state'));
    } catch (e) { if (e.net) { $('ltext').textContent = 'Сервер просыпается, пробуем ещё…'; return setTimeout(auth, 4000); } return showLogin(e.message, false); }
  }
  if (CFG.devAuth) return showLogin('Режим разработки: войди под любым именем.', true);
  showLogin('Открой «Ключевой огород» в приложениях Калтента — там вход происходит сам.', false);
}
function showLogin(msg, dev) {
  setBar(1, ''); $('lbar').style.display = 'none'; $('ltext').style.display = 'none';
  $('login').classList.add('show'); $('loginMsg').textContent = msg;
  $('devName').style.display = $('devGo').style.display = dev ? '' : 'none';
  const go = async () => {
    try { const r = await api('/api/login', { dev: $('devName').value }); TOKEN = r.token; store.set('kf_token', TOKEN); Sound.init(); enter(await api('/api/state')); }
    catch (e) { $('loginMsg').textContent = e.message; }
  };
  $('devGo').onclick = go; $('devName').onkeydown = e => { if (e.key === 'Enter') go(); };
  if (dev) setTimeout(() => $('devName').focus(), 100);
}
function enter(st) {
  G.mode = 'home';
  applyState(st, { force: true });
  buildToolbar(); renderStrip(); loadNeighbors();
  syncScene(false);
  $('loader').classList.add('hide'); setTimeout(() => $('loader').style.display = 'none', 600);
  if (G.me.tutorial < 99) setTimeout(async () => { if (G.me.tutorial === 0) await askInviteCode(); startTutorial(G.me.tutorial); }, 700);
  else if (!store.get('kf_news_v4', false)) setTimeout(showNews, 900);
  retryPending();
  setTimeout(pollLying, 1500);
  setInterval(poll, 15000);
  setInterval(loadNeighbors, 60000);
}
// Один раз для тех, кто уже играл: что изменилось
function showNews() {
  store.set('kf_news_v4', true);
  const row = (icon, st, html) => `<div style="display:flex;gap:10px;align-items:center;margin:4px 0">${img(icon, '', `style="width:44px;height:${st}px;flex:none"`)}<p style="margin:4px 0">${html}</p></div>`;
  const md = modal('Что нового в огороде', { width: 460, body: `<div class="reward" style="text-align:left;font-weight:700;font-size:14px">
    ${row('theme_autumn', 44, '<b>Темы фермы</b> (Магазин → Темы) и <b>табличка</b> с названием фермы — нажми на неё у домика.')}
    ${row('wx_storm', 44, '<b>Погода</b> одна на всех: дождь поливает сам, в грозу растут наэлектризованные ключи, в тумане сундуки богаче. Прогноз — плашка под монетами.')}
    ${row('bobber', 50, '<b>Рыбалка</b> на Пруду-роднике (мостки у воды) и <b>взлом сундуков</b> отмычкой.')}
    ${row('merchant', 56, '<b>Бродячий торговец</b> заглядывает раз-два в день — ищи его у домика.')}
    ${row('medal_gold', 52, '<b>Достижения и медали</b> — нажми на плашку уровня. Выставь 3 лучшие медали в профиль.')}
    ${row('clan_crown', 50, '<b>Связки</b> — кланы до 10 игроков: общий склад, задания и рейтинг недели (Соседи → 🛡 Связка).')}
    ${row('decor_cup', 76, '<b>Ферма недели</b>: лайкай чужие фермы (❤ в гостях). Победитель получает кубок с номером недели и титул.')}
    ${row('decor_friendship', 66, '<b>Приглашай друзей</b> по коду — когда друг дорастёт до 5 уровня, подарки получите оба.')}
    <div style="text-align:center"><button class="btn gold big" data-ok>Поехали!</button></div></div>` });
  md.body.querySelector('[data-ok]').onclick = () => md.close();
}
async function poll(force) {
  if (G.busy || (document.hidden && !force)) return;
  try {
    if (G.mode === 'home') {
      const before = G.me.unread, st = await api('/api/state');
      if (G.mode !== 'home' || G.busy) return;
      applyState(st);
      if (st.me.unread > before) { toast('На ферме что-то случилось — загляни в почтовый ящик!', { icon: 'mailbox_new' }); Sound.play('pop'); }
    } else if (G.visit) {
      const f = await api('/api/farm', { id: G.visit.owner.id });
      if (G.mode === 'visit' && !G.busy) { stampPlots(f.plots, f.now); G.visit = f; syncScene(); updateToolBadges(); }
    }
  } catch (e) {}
}

addEventListener('keydown', e => { if (e.key === 'Escape') { const m = modalStack[modalStack.length - 1]; if (m && m.win.querySelector('.win-x')) m.close(); else { closeSeedPop(); closePlotCard(); } } });
$('mailBtn').onclick = () => { Sound.init(); Sound.play('click'); openJournal(); };
$('queueBtn').onclick = () => { Sound.play('click'); cancelQueue(); };
$('shopBtn').onclick = () => { Sound.init(); Sound.play('click'); openShop(); };
$('sndBtn').onclick = () => { Sound.init(); Sound.setSfx(!Sound.sfxOn); Sound.play('click'); };
$('musBtn').onclick = () => { Sound.init(); Sound.play('click'); Sound.setMusic(!Sound.musicOn); };
$('coinPlate').onclick = () => { Sound.init(); Sound.play('coins', { n: 1 }); openShop('votes'); };
$('lvlPlate').onclick = () => { Sound.init(); openAchievements(); };   // уровень → достижения и медали
$('lvlPlate').style.cursor = 'pointer';
boot();
