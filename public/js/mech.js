'use strict';
// =====================================================================
//  ЭТАП 4 (клиент): мастерская, гномы, металлоискатель, сундуки, задания, вход, обмен, подарки
// =====================================================================
const MECH = () => CFG.mech;
const H = 3600e3;

// ---------- показ награды/лута ----------
function lootItems(g) {
  const out = [];
  if (!g) return out;
  if (g.coins) out.push(['coin', `+${fmtNum(g.coins)} монет`]);
  if (g.xp) out.push(['star', `+${g.xp} опыта`]);
  for (const [id, n] of Object.entries(g.seeds || {})) out.push([seedSpr(id), `${SEED(id).name} ×${n}`]);
  if (g.fert) out.push(['fert', `Удобрение ×${g.fert}`]);
  if (g.key) out.push([keySpr(g.key), (g.rusty ? 'Ржавый: ' : '') + KEY[g.key].name]);
  if (g.gnomeHours) out.push(['gnome', `Гном-слесарь на ${g.gnomeHours} ч`]);
  return out;
}
function showLoot(title, g, { sound = 'unlock' } = {}) {
  const items = lootItems(g);
  queueReward(done => {
    Sound.play(sound); if (g && (g.label || g.key)) confetti(60);
    const m = modal(title, { width: 380, onClose: done, body: `<div class="reward"><div class="hero" style="height:120px;width:120px">${img('rays', 'rays', 'style="inset:-50px;width:220px;height:220px"')}${img(items[0] ? items[0][0] : 'chest_open', 'main', 'style="left:20px;top:20px;width:80px;height:80px"')}</div>
      ${g && g.label ? `<h2>${esc(g.label)}</h2>` : ''}<div class="list" style="text-align:left">${items.map(([ic, t]) => `<div class="li">${img(ic, '', 'style="width:34px;height:34px;flex:none"')}<div class="grow">${esc(t)}</div></div>`).join('')}</div>
      <p></p><button class="btn gold big" data-ok>Забрать</button></div>` });
    m.body.querySelector('[data-ok]').onclick = () => m.close();
  });
  if (g && g.newKey) showNewKey(g.key);
  if (g && g.levelUp) showLevelUp(g.levelUp);
}

// ---------- сундуки и гном на карте ----------
Extra.add(() => {
  if (G.mode !== 'home' || !G.extra) return [];
  const T = Eng.T, list = [];
  for (const c of G.extra.chests || []) {
    list.push({ ty: c.y, x: c.x * T, y: c.y * T - 30, w: T, h: T + 30, hit: { type: 'chest', chest: c },
      extraDraw: (ctx, t, draw) => {
        const bob = Math.sin(t / 500 + c.id) * 2;
        const foggy = Eng.weather() === 'fog'; if (foggy) ctx.globalAlpha = .3;     // в тумане сундуки еле видно
        draw('chest', c.x * T + 4, c.y * T + 10, 56, 50);
        // над сундуком — какой ключ нужен
        ctx.fillStyle = '#fff'; ctx.strokeStyle = '#3b2314'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(c.x * T + 32, c.y * T - 10 + bob, 17, 0, 7); ctx.fill(); ctx.stroke();
        draw(keySpr(c.lock), c.x * T + 18, c.y * T - 24 + bob, 28, 28);
        ctx.globalAlpha = 1;
      } });
  }
  if (G.extra.gnomeUntil > now() && G.plots.length) {
    // гном неторопливо ходит между грядками
    const ph = (Date.now() / 1000) / 3, i = Math.floor(ph) % G.plots.length, j = (i + 1) % G.plots.length, f = ph % 1;
    const a = G.plots[i], b = G.plots[j], gx = (a.x + (b.x - a.x) * f) * T + 32, gy = (a.y + (b.y - a.y) * f) * T + 44;
    list.push({ ty: gy / T, z: gy, x: gx - 22, y: gy - 50, w: 44, h: 50, hit: { type: 'gnome' },
      extraDraw: (ctx, t, draw) => { const hop = Math.abs(Math.sin(t / 160)) * 3; draw('gnome', gx - 21, gy - 48 - hop, 42, 50, b.x < a.x); } });
  }
  return list;
});
// В гостях у домика стоит ключник хозяина — в его костюме (так соседи видят костюмы)
Extra.add(() => {
  if (G.mode !== 'visit' || !G.visit) return [];
  const o = G.visit.owner, T = Eng.T, cos = o.costume || 'default', x = 6 * T + 4, y = 4 * T + 10;
  return [{ ty: 4.9, z: 5 * T - 1, x, y: y - 10, w: 56, h: 80, hit: { type: 'owner' },
    extraDraw: (ctx, t, draw) => {
      draw('hero_' + cos + '_d0', x, y + Math.sin(t / 600) * 1.5, 56, 70);
      ctx.font = 'bold 12px "Comic Sans MS", "Comic Sans", "Chalkboard SE", "Comic Neue", Nunito, cursive'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#3b2314';
      ctx.strokeText(o.name.split(' ')[0], x + 28, y - 4); ctx.fillStyle = '#fff3a0'; ctx.fillText(o.name.split(' ')[0], x + 28, y - 4);
    } }];
});
TapHandlers.owner = () => { Sound.play('click'); toast(`Это ${G.visit.owner.name} — хозяин фермы`, { icon: 'hero_' + (G.visit.owner.costume || 'default') + '_d0' }); };
TapHandlers.chest = hit => {
  const c = hit.chest;
  enqueue({ key: 'chest:' + c.id, cells: [[c.x, c.y]], icon: 'chest', run: () => chestChoice(c) });
};
TapHandlers.gnome = () => { Sound.play('click'); toast(`Гном-слесарь работает до ${new Date(G.extra.gnomeUntil).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`, { icon: 'gnome' }); };
async function openChest(c) {
  const has = ['', ':rusty', ':sharp'].some(v => (G.inv['key:' + c.lock + v] || 0) > 0);
  if (!has) { Sound.play('error'); return toast(`Замок под «${KEY[c.lock].name}». Такого ключа нет — вырасти или выменяй!`, { icon: keySpr(c.lock), ms: 3500 }); }
  const r = await api('/api/chest/open', { id: c.id });
  const a = Eng.anchor(c.x, c.y); sparkleBurst(a, 12); dust(a, 6);
  applyState(r.state);
  showLoot('Сундук открыт!', r);
}

// ---------- мастерская ----------
function openWorkshop(tab = 'smelt') {
  const m = modal('Мастерская ключника', { width: 560, tabs: [['smelt', 'Переплавка'], ['dis', 'Разборка'], ['sharp', 'Заточка'], ['gnome', 'Гномы']], onTab: (t, m) => renderWorkshop(t, m) });
  if (tab !== 'smelt') m.win.querySelector(`.tab[data-t="${tab}"]`).click();
}
function keyStacks(filter) {
  return Object.entries(G.inv).filter(([k, n]) => k.startsWith('key:') && n > 0 && filter(k)).map(([item, n]) => { const [, id, v] = item.split(':'); return { item, id, v: v || '', n, k: KEY[id] }; }).filter(x => x.k);
}
const varName = s => s.v === 'rusty' ? 'Ржавый: ' + s.k.name : s.v === 'sharp' ? 'Заточенный: ' + s.k.name : s.k.name;
function renderWorkshop(t, m) {
  const W = MECH().WORKSHOP;
  if (t === 'smelt') {
    const rusty = keyStacks(k => k.endsWith(':rusty')), total = rusty.reduce((s, x) => s + x.n, 0);
    const b = m.set(`<div class="card" style="max-width:420px;margin:0 auto">${img('anvil', '', 'style="width:80px;height:72px"')}
      <div class="nm">${W.smelt.count} ржавых ключа → 1 семя получше</div>
      <div class="ds">Может выпасть: ${W.smelt.seedPool.map(([id, w]) => `${SEED(id).name.toLowerCase()} (${w}%)`).join(', ')}</div>
      <div class="meta">Ржавых ключей на складе: <b>${total}</b></div>
      <div class="row"><button class="btn gold${total >= W.smelt.count ? '' : ' off'}" data-smelt>🔥 Переплавить</button></div></div>`);
    const x = b.querySelector('[data-smelt]');
    const R = CFG.mini.LOCKPICK.recipe.rusty, junkN = Object.entries(G.inv).filter(([k]) => k.startsWith('junk:')).reduce((s, [, n]) => s + n, 0), can = total + junkN >= R;
    const pc = el('div', 'card'); pc.style.cssText = 'max-width:420px;margin:10px auto 0';
    pc.innerHTML = `${img('pick', '', 'style="width:64px;height:64px"')}<div class="nm">${R} ржавых ключа или хлама из пруда → отмычка</div><div class="meta">Есть: ржавых ${total}, хлама ${junkN}</div><div class="row"><button class="btn${can ? '' : ' off'}">🔧 Сделать отмычку</button></div>`;
    if (can) pc.querySelector('button').onclick = () => craftPick(m);
    b.appendChild(pc);
    if (total >= W.smelt.count) x.onclick = async () => { try { const r = await api('/api/workshop/smelt'); Sound.play('plant'); applyState(r.state); showLoot('Переплавка', { seeds: { [r.seed]: 1 } }); renderWorkshop('smelt', m); tutorEvent('craft'); } catch (e) { oops(e); } };
  }
  if (t === 'dis') {
    const list = keyStacks(() => true).filter(s => s.k.fromSeeds !== false);
    const b = m.set(list.length ? `<div class="note" style="margin:0 0 8px">Разобранный ключ превращается в семена (по редкости).</div><div class="list">${list.map(s => {
      const out = W.disassemble[s.k.rarity].seeds;
      return `<div class="li">${img(keySpr(s.id), s.v === 'rusty' ? 'rusty-img' : '', 'style="width:40px;height:40px;flex:none"')}<div class="grow">${esc(varName(s))} ×${s.n}<small>→ ${Object.entries(out).map(([id, n]) => SEED(id).name.toLowerCase() + ' ×' + n).join(', ')}</small></div><button class="btn small" data-dis="${s.item}">Разобрать</button></div>`;
    }).join('')}</div>` : `<div class="empty">${img('tool_keyring')}Ключей нет — нечего разбирать</div>`);
    b.querySelectorAll('[data-dis]').forEach(x => x.onclick = async () => { try { const r = await api('/api/workshop/disassemble', { item: x.dataset.dis }); Sound.play('pop'); applyState(r.state); showLoot('Разборка', r, { sound: 'pop' }); renderWorkshop('dis', m); } catch (e) { oops(e); } });
  }
  if (t === 'sharp') {
    const list = keyStacks(k => !k.endsWith(':rusty') && !k.endsWith(':sharp'));
    const b = m.set(list.length ? `<div class="note" style="margin:0 0 8px">Заточка: +${Math.round(W.sharpen.bonus * 100)}% к цене продажи, один раз на ключ.</div><div class="list">${list.map(s => {
      const cost = Math.max(1, Math.round(s.k.sell * W.sharpen.costFactor));
      return `<div class="li">${img(keySpr(s.id), '', 'style="width:40px;height:40px;flex:none"')}<div class="grow">${esc(s.k.name)} ×${s.n}<small>${s.k.sell} → ${Math.round(s.k.sell * (1 + W.sharpen.bonus))} монет</small></div><button class="btn small blue" data-sh="${s.id}"><span class="coinv">${img('coin')}${cost}</span></button></div>`;
    }).join('')}</div>` : `<div class="empty">${img('tool_keyring')}Нет целых ключей для заточки</div>`);
    b.querySelectorAll('[data-sh]').forEach(x => x.onclick = async () => { try { const r = await api('/api/workshop/sharpen', { key: x.dataset.sh }); Sound.play('note', { m: 84 }); applyState(r.state); floatText('Вжик-вжик!', centerOf(x), '#fff3a0'); renderWorkshop('sharp', m); } catch (e) { oops(e); } });
  }
  if (t === 'gnome') {
    const g = MECH().GNOMES, until = G.extra.gnomeUntil, active = until > now();
    const b = m.set(`<div class="card" style="max-width:440px;margin:0 auto">${img('gnome', '', 'style="width:70px;height:84px"')}
      <div class="nm">Гном-слесарь</div><div class="ds">Пока ты не в игре, гном сам поливает растущие грядки и собирает созревшее (до того, как заржавеет). Сажать — твоя работа.</div>
      <div class="meta">${active ? `Работает до <b>${new Date(until).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</b>` : 'Сейчас гномов нет'}</div>
      <div class="row"><button class="btn${G.me.level < g.coin.level ? ' off' : ''}" data-hire><span class="coinv">${img('coin')}${fmtNum(g.coin.price)}</span> на ${g.coin.hours} ч</button>
      <button class="btn purple small" data-don>${img('vote')} на ${g.donateHours} ч</button></div>
      <div class="ds">Бесплатный гном на ${g.questHours} ч — наградой за некоторые задания деда Кузьмича.</div></div>`);
    b.querySelector('[data-hire]').onclick = async () => { try { const r = await api('/api/gnome/hire'); Sound.play('unlock'); applyState(r.state); renderWorkshop('gnome', m); toast('Гном нанят!', { icon: 'gnome' }); } catch (e) { oops(e); } };
    b.querySelector('[data-don]').onclick = () => { m.close(); openShop('votes'); };
  }
}

// ---------- металлоискатель ----------
function openDig() {
  const next = G.extra.digNext, ready = next <= now();
  const m = modal('Металлоискатель', { width: 380, body: `<div class="reward">${img('detector_spot', '', 'style="width:110px;height:110px"')}
    <p>${ready ? 'Пищит! Где-то тут что-то закопано…' : 'Перезаряжается. Снова можно копать в ' + new Date(next).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</p>
    <button class="btn gold big${ready ? '' : ' off'}" data-dig>⛏ Копать!</button></div>` });
  const b = m.body.querySelector('[data-dig]');
  if (ready) b.onclick = async () => {
    try {
      m.close(); await Eng.work(0.9); Sound.play('plant');
      const r = await api('/api/dig', {}); applyState(r.state);
      const o = CFG.map.objects.find(x => x.id === 'detector'); const a = Eng.anchor(o.x, o.y + 1); dust(a, 14);
      showLoot(r.label || 'Находка!', r); tutorEvent('dig');
    } catch (e) { oops(e); }
  };
}

// ---------- задания деда Кузьмича ----------
async function openQuests() {
  const m = modal('Задания деда Кузьмича', { width: 460, body: '<div class="empty">Дед вспоминает, что хотел…</div>' });
  const render = async () => {
    const { quests } = await api('/api/quests');
    const streak = G.extra.streak || 1;
    const b = m.set(`<div style="display:flex;gap:10px;align-items:center;margin-bottom:10px">${img('npc_oldman', '', 'style="width:60px;height:78px;flex:none"')}
      <div style="font-weight:700">«Помоги старику — не обижу!» Новые задания — каждый день.<br><small>Серия входов: <b>${streak}</b> ${plural(streak, 'день', 'дня', 'дней')} подряд</small></div></div>
      <div class="list">${quests.map(qq => { const items = lootItems(qq.reward), done = qq.progress >= qq.n;
        return `<div class="li${qq.claimed ? '' : done ? ' me' : ''}"><div class="grow">${esc(qq.text)}<small>${Math.min(qq.progress, qq.n)} / ${qq.n} · награда: ${items.map(([, t]) => t).join(', ')}</small>
          <div class="cbar sm" style="margin:4px 0 0"><i style="width:${Math.min(1, qq.progress / qq.n) * 100}%;background:#59d35b"></i></div></div>
          ${qq.claimed ? '<b style="color:#2f8a2a">✔</b>' : `<button class="btn small gold${done ? '' : ' off'}" data-claim="${qq.slot}">Забрать</button>`}</div>`; }).join('')}</div>`);
    b.querySelectorAll('[data-claim]').forEach(x => x.onclick = async () => {
      if (x.classList.contains('off')) return toast('Сначала выполни задание', { err: true });
      try { const r = await api('/api/quests/claim', { slot: +x.dataset.claim }); applyState(r.state); showLoot('Награда от деда', r.granted); render(); } catch (e) { oops(e); }
    });
  };
  try { await render(); } catch (e) { m.set(`<div class="empty">${esc(e.message)}</div>`); }
}

// ---------- вход по дням и отчёт гнома (приходят вместе с состоянием) ----------
function onStateExtras(st) {
  if (st.login) showLoot(`Вход ${st.login.streak}-й день подряд!`, st.login.granted, { sound: 'coins' });
  if (st.gnome) {
    const h = st.gnome.harvested;
    toast(`Гном-слесарь поработал: полил ${st.gnome.watered}, собрал ${h.length} ${plural(h.length, 'грядку', 'грядки', 'грядок')}${h.length ? ' — ' + h.map(x => KEY[x.key].name).join(', ') : ''}`, { icon: 'gnome', ms: 6000 });
    for (const x of h) if (x.newKey) showNewKey(x.key);
    for (const x of h) if (x.levelUp) showLevelUp(x.levelUp);
  }
}

// ---------- обмен и подарки (из гостей) ----------
function openTrade() {
  const o = G.visit.owner, mine = keyStacks(() => true);
  if (!mine.length) return toast('Тебе нечего предложить — сначала вырасти ключ', { err: true });
  const wantList = CFG.keys.filter(k => k.fromSeeds !== false);
  const m = modal('Обмен с ' + o.name, { width: 480, body: `<p style="font-weight:700;text-align:center;margin:0 0 6px">Отдаю:</p>
    <div class="seeds tr-give">${mine.map((s, i) => `<div class="seed${i ? '' : ' sel'}" data-g="${s.item}">${img(keySpr(s.id), s.v === 'rusty' ? 'rusty-img' : '')}<div class="n">${esc(varName(s))}</div><span class="cnt ot">${s.n}</span></div>`).join('')}</div>
    <p style="font-weight:700;text-align:center;margin:10px 0 6px">Хочу взамен:</p>
    <div class="seeds tr-want">${wantList.map((k, i) => `<div class="seed${i ? '' : ' sel'}" data-w="${k.id}">${img(keySpr(k.id), G.col[k.id] ? '' : 'unk')}<div class="n">${esc(k.name)}</div></div>`).join('')}</div>
    <div class="note">Твой ключ «заморозится», пока сосед не ответит (до ${MECH().TRADE.lifeHours} ч).</div>
    <div style="text-align:center;margin-top:10px"><button class="btn gold big" data-send>Предложить обмен</button></div>` });
  let give = mine[0].item, want = wantList[0].id;
  m.body.querySelectorAll('[data-g]').forEach(x => x.onclick = () => { give = x.dataset.g; m.body.querySelectorAll('[data-g]').forEach(y => y.classList.toggle('sel', y === x)); });
  m.body.querySelectorAll('[data-w]').forEach(x => x.onclick = () => { want = x.dataset.w; m.body.querySelectorAll('[data-w]').forEach(y => y.classList.toggle('sel', y === x)); });
  m.body.querySelector('[data-send]').onclick = async () => {
    try { const r = await api('/api/trade/offer', { to: o.id, give, want }); G.inv = r.state.inventory; m.close(); Sound.play('whoosh'); toast('Предложение отправлено — ждём ответа', { icon: 'tool_keyring' }); }
    catch (e) { oops(e); }
  };
}
function openGift() {
  const o = G.visit.owner, seeds = seedsInInv();
  if (!seeds.length) return toast('Нечего подарить — купи семена', { err: true });
  const m = modal('Подарок для ' + o.name, { width: 420, body: `<p style="font-weight:700;text-align:center">Одно семя в день — от души.</p>
    <div class="seeds">${seeds.map(s => `<div class="seed" data-s="${s.id}">${img(seedSpr(s.id))}<div class="n">${esc(SEED(s.id).name)}</div><span class="cnt ot">${s.n}</span></div>`).join('')}</div>` });
  m.body.querySelectorAll('[data-s]').forEach(x => x.onclick = async () => {
    try { const r = await api('/api/gift', { to: o.id, seed: x.dataset.s }); G.inv = r.state.inventory; m.close(); Sound.play('unlock'); confetti(40); toast('Подарок отправлен!', { icon: seedSpr(x.dataset.s) }); }
    catch (e) { oops(e); }
  });
}
async function renderTrades(box) {
  const { trades } = await api('/api/trades');
  const item = it => { const [, id, v] = it.split(':'); return (v === 'rusty' ? 'ржавый ' : v === 'sharp' ? 'заточенный ' : '') + KEY[id].name; };
  box.innerHTML = trades.length ? `<div class="list">${trades.map(t => `<div class="li${t.incoming ? ' me' : ''}">${img(keySpr(t.give.split(':')[1]), '', 'style="width:36px;height:36px;flex:none"')}
    <div class="grow">${t.incoming ? `<b>${esc(t.from.name)}</b> отдаёт «${esc(item(t.give))}» за твой «${esc(KEY[t.want].name)}»` : `Ты предложил <b>${esc(t.to.name)}</b> «${esc(item(t.give))}» за «${esc(KEY[t.want].name)}»`}<small>${ago(t.created)}</small></div>
    ${t.incoming ? `<button class="btn small" data-acc="${t.id}">Да</button><button class="btn small red" data-dec="${t.id}">Нет</button>` : `<button class="btn small wood" data-can="${t.id}">Отозвать</button>`}</div>`).join('')}</div>`
    : `<div class="empty">${img('tool_keyring')}Предложений обмена нет. Предложить обмен можно в гостях у соседа.</div>`;
  const act = (sel, path, body, msg) => box.querySelectorAll(sel).forEach(x => x.onclick = async () => { try { const r = await api(path, body(x)); applyState(r.state); Sound.play('unlock'); toast(msg(r)); renderTrades(box); } catch (e) { oops(e); } });
  act('[data-acc]', '/api/trade/respond', x => ({ id: +x.dataset.acc, accept: true }), r => 'Обмен состоялся: получен «' + item(r.got) + '»');
  act('[data-dec]', '/api/trade/respond', x => ({ id: +x.dataset.dec, accept: false }), () => 'Отказано');
  act('[data-can]', '/api/trade/cancel', x => ({ id: +x.dataset.can }), () => 'Предложение отозвано, ключ вернулся');
}
