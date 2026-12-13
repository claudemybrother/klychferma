'use strict';
// =====================================================================
//  МАГАЗИН
// =====================================================================
function rarTag(r) { const R = CFG.rarity[r]; return `<span class="rar" style="background:${R.color || '#9a8a74'}">${esc(R.name)}</span>`; }
function openShop(tab = 'seeds') {
  Sound.init(); closeSeedPop();
  const tabs = [['seeds', 'Семена'], ['decor', 'Декор'], ['themes', 'Темы'], ['plots', 'Земля'], ['votes', 'За голоса']];
  const m = modal('Магазин', { tabs, width: 620, onTab: (t, m) => renderShop(t, m) });
  if (tab !== 'seeds') m.win.querySelector(`.tab[data-t="${tab}"]`).click();
  tutorEvent('shop-open');
}
// Честные шансы по редкостям — та же формула, что на сервере (src/game.js → resolve).
function seedChances(sd, bonus) {
  const order = CFG.rarityOrder, w = {};
  for (const r of order) w[r] = (sd.weights[r] || 0) * (r === 'common' ? 1 : 1 + bonus);
  // редкость без ключей для этого семени «съезжает» на ближайшую ниже
  const has = r => CFG.keys.some(k => k.rarity === r && k.fromSeeds !== false && (k.seeds || []).includes(sd.id));
  for (let i = order.length - 1; i > 0; i--) if (!has(order[i]) && w[order[i]]) { w[order[i - 1]] += w[order[i]]; w[order[i]] = 0; }
  const tot = order.reduce((a, r) => a + w[r], 0) || 1;
  return order.map(r => [r, w[r] / tot]).filter(([, x]) => x > 0);
}
function chanceBar(ch, small) {
  const col = r => CFG.rarity[r].color || '#b9a98c';
  return `<div class="cbar${small ? ' sm' : ''}">${ch.map(([r, x]) => `<i style="width:${x * 100}%;background:${col(r)}"></i>`).join('')}</div>
    <div class="cleg${small ? ' sm' : ''}">${ch.map(([r, x]) => `<span><b style="background:${col(r)}"></b>${fmtPct(x)}</span>`).join('')}</div>`;
}
const fmtPct = x => (x >= 0.1 ? Math.round(x * 100) : x >= 0.01 ? (x * 100).toFixed(1) : (x * 100).toFixed(2)).toString().replace('.', ',') + '%';
async function buyItem(item, q, btn, m) {
  try {
    const r = await api('/api/buy-item', { item, qty: q });
    Sound.play('coins', { n: 2 });
    fly(el('div', '', img('fert', '', 'style="width:34px;height:34px"')), centerOf(btn), centerOf(toolEl('bag') || $('toolbar')), { dur: 650, arc: 110, s1: .6 });
    applyState(r.state); renderShop('seeds', m);
  } catch (e) { oops(e); }
}
function renderShop(t, m) {
  if (t === 'seeds') {
    const bon = CFG.mods.water + CFG.mods.fertilizer;
    const cards = CFG.seeds.map(sd => {
      const locked = G.me.level < sd.level, n = G.inv['seed:' + sd.id] || 0;
      const keys = CFG.keys.filter(k => k.fromSeeds !== false && (k.seeds || []).includes(sd.id));
      return `<div class="card seedcard${locked ? ' locked' : ''}">${n ? `<span class="cnt">в мешке: ${n}</span>` : ''}${locked ? img('lock', 'lockb') : ''}
        <div class="ic">${img(seedSpr(sd.id))}</div><div class="nm">${esc(sd.name)}</div>
        <div class="meta">⏱ ${fmtDur(sd.time)}${sd.night ? ' ночью' : ''} · ×${sd.yield} ${plural(sd.yield, 'ключ', 'ключа', 'ключей')}</div>
        ${chanceBar(seedChances(sd, 0))}<div class="chs">с поливом и удобрением:</div>${chanceBar(seedChances(sd, bon), true)}
        <div class="drops">${keys.map(k => img(keySpr(k.id), G.col[k.id] ? '' : 'unk', `title="${esc(G.col[k.id] ? k.name : '???')}"`)).join('')}</div>
        <div class="ds">${esc(sd.desc)}</div>
        ${locked ? `<div class="meta">Откроется на ${sd.level} уровне</div>` :
          `<div class="row"><button class="btn small" data-buy="${sd.id}" data-q="1"><span class="coinv">${img('coin')}${sd.price}</span></button><button class="btn small gold" data-buy="${sd.id}" data-q="5">×5</button></div>`}</div>`;
    }).join('');
    const F = CFG.fertilizer, fl = G.me.level < F.level;
    const fert = `<div class="card${fl ? ' locked' : ''}">${G.inv.fert ? `<span class="cnt">в мешке: ${G.inv.fert}</span>` : ''}${fl ? img('lock', 'lockb') : ''}<div class="ic">${img('fert')}</div><div class="nm">${esc(F.name)}</div>
      <div class="ds">${esc(F.desc)}</div>${fl ? `<div class="meta">Откроется на ${F.level} уровне</div>` : `<div class="row"><button class="btn small" data-item="fert" data-q="1"><span class="coinv">${img('coin')}${F.price}</span></button><button class="btn small gold" data-item="fert" data-q="5">×5</button></div>`}</div>`;
    const PK = CFG.mini.LOCKPICK.pick, pl = G.me.level < PK.level;
    const pick = `<div class="card${pl ? ' locked' : ''}">${G.inv.pick ? `<span class="cnt">в мешке: ${G.inv.pick}</span>` : ''}${pl ? img('lock', 'lockb') : ''}<div class="ic">${img('pick')}</div><div class="nm">Отмычка</div>
      <div class="ds">Взламывает сундук без нужного ключа. Может сломаться.</div>${pl ? `<div class="meta">Откроется на ${PK.level} уровне</div>` : `<div class="row"><button class="btn small" data-pick="1"><span class="coinv">${img('coin')}${PK.price}</span></button><button class="btn small gold" data-pick="3">×3</button></div>`}</div>`;
    const left = G.me.pityMax - G.me.pity;
    const bx = m.set(`<div class="note" style="margin:0 0 10px">Ключ выбирает сервер при посадке — шансы ниже честные. Гарантия: ${left <= 1 ? '<b>следующий сбор — точно редкий или лучше!</b>' : `редкий или лучше не позже чем через <b>${left}</b> ${plural(left, 'сбор', 'сбора', 'сборов')}`}.</div>
      <div class="grid">${cards}${fert}${pick}</div><div class="note">Полив: +${Math.round(CFG.mods.water * 100)}% к шансу необычных и редче · удобрение: +${Math.round(CFG.mods.fertilizer * 100)}% · созревший ключ-родник рядом: +${Math.round(CFG.mods.springNear * 100)}% и чаще «водяные» ключи.</div>`);
    bx.querySelectorAll('[data-buy]').forEach(btn => btn.onclick = () => buySeed(btn.dataset.buy, +btn.dataset.q, btn, m));
    bx.querySelectorAll('[data-item]').forEach(btn => btn.onclick = () => buyItem(btn.dataset.item, +btn.dataset.q, btn, m));
    bx.querySelectorAll('[data-pick]').forEach(btn => btn.onclick = () => buyPick(+btn.dataset.pick, m));
  }
  if (t === 'plots') {
    const g = CFG.map.garden, np = G.me.nextParcel;
    const zones = CFG.map.zones.filter(z => z.id !== 'garden').map(z => {
      const open = G.me.zones.includes(z.id), can = z.price && G.me.level >= (z.buyLevel || z.level);
      return `<div class="li">${img(open ? 'sign_buy' : 'sign_zone', '', 'style="width:44px;height:40px;flex:none"')}<div class="grow">${esc(z.name)}<small>${open ? 'открыта' : `сама откроется на ${z.level} ур.${z.price ? ` · за монеты с ${z.buyLevel} ур.` : ''}`}</small></div>
        ${open ? '' : `<button class="btn small gold${can ? '' : ' off'}" data-zone="${z.id}"><span class="coinv">${img('coin')}${fmtNum(z.price)}</span></button>`}</div>`;
    }).join('');
    const b = m.set(`<div class="card" style="max-width:420px;margin:0 auto 12px">
      <div class="ic">${img('plot', '', 'style="width:62px;height:48px"')}</div>
      <div class="nm">Грядок: ${G.me.plots} из ${G.me.plotLimit}</div><div class="ds">Лимит растёт с уровнем. Вскопать грядку — нажми на свой участок огорода.</div>
      <div class="nm">Участков: ${G.me.parcels.length} из ${g.cols * g.rows}</div>
      ${np ? `<div class="row"><button class="btn${G.me.level < np.level ? ' off' : ''}" data-parcel="${np.id}"><span class="coinv">${img('coin')}${fmtNum(np.price)}</span> Купить участок${G.me.level < np.level ? ' (' + np.level + ' ур.)' : ''}</button></div>` : '<div class="meta">Весь огород твой!</div>'}
      <div class="ds">Ещё до ${CFG.balance.maxPaidPlots} грядок сверх лимита — в разделе «За голоса» (куплено ${G.me.plotsPaid}).</div></div>
      <h3 style="text-align:center;margin:6px 0">Зоны карты</h3><div class="list">${zones}</div>`);
    b.querySelectorAll('[data-parcel]').forEach(x => x.onclick = () => { m.close(); openParcel(+x.dataset.parcel); });
    b.querySelectorAll('[data-zone]').forEach(x => x.onclick = () => { m.close(); openZone(CFG.map.zones.find(z => z.id === x.dataset.zone)); });
  }
  if (t === 'decor') {
    const b = m.set(`<div class="grid">${CFG.decor.filter(d => !d.donate && !d.special).map(d => {
      const locked = G.me.level < (d.level || 1), n = G.inv['decor:' + d.id] || 0;
      return `<div class="card${locked ? ' locked' : ''}">${n ? `<span class="cnt">на складе: ${n}</span>` : ''}${locked ? img('lock', 'lockb') : ''}<div class="ic">${img(d.sprites[0])}</div><div class="nm">${esc(d.name)}</div>
        <div class="meta">${d.w}×${d.h} ${d.light ? '· светится ночью' : ''}</div>${locked ? `<div class="meta">С ${d.level} уровня</div>` : `<div class="row"><button class="btn small" data-decor="${d.id}"><span class="coinv">${img('coin')}${d.price}</span></button></div>`}</div>`;
    }).join('')}</div><div class="note">Купленный декор лежит на складе. Поставить — кнопка «Стройка» внизу. Эксклюзивный декор — в разделе «За голоса».</div>`);
    b.querySelectorAll('[data-decor]').forEach(x => x.onclick = async () => {
      try { const r = await api('/api/decor/buy', { item: x.dataset.decor, qty: 1 }); Sound.play('coins', { n: 2 }); applyState(r.state); renderShop('decor', m); toast('Декор на складе — ставь через «Стройку»', { icon: 'tool_build' }); }
      catch (e) { oops(e); }
    });
  }
  if (t === 'themes') renderThemes(m);
  if (t === 'votes') renderDonate(m);
}
async function buySeed(id, q, btn, m) {
  try {
    const r = await api('/api/buy-seed', { seed: id, qty: q });
    Sound.play('coins', { n: 2 });
    const from = centerOf(btn);
    for (let i = 0; i < Math.min(q, 5); i++) fly(el('div', '', img(seedSpr(id), '', 'style="width:34px;height:34px"')), from, centerOf(toolEl('bag') || $('toolbar')), { dur: 650, arc: 110, delay: i * 90, s1: .6 });
    floatText('−' + r.cost, { x: from.x, y: from.y - 10 }, '#ffd0c4');
    applyState(r.state);
    renderShop('seeds', m);
    tutorEvent('seed-bought');
  } catch (e) { oops(e); }
}

// ---------- донат ----------
function renderDonate(m) {
  const tr = G.me.trinkets || [];
  const b = m.set(`<div class="grid">${CFG.donate.map(d => {
    const cos = d.id.startsWith('costume_') ? d.id.slice(8) : null;
    const owned = d.once && (cos ? (G.me.costumes || []).includes(cos) : tr.includes(d.id.replace('trinket_', '')));
    if (cos && owned) return `<div class="card"><div class="ic">${img(d.icon)}</div><div class="nm">${esc(d.title)}</div><div class="ds">${esc(d.desc)}</div><div class="row">${G.me.costume === cos ? '<button class="btn small off">Надет</button>' : `<button class="btn small gold" data-wear="${cos}">Надеть</button>`}</div></div>`;
    const off = owned || (d.id === 'plot' && G.me.plotsPaid >= CFG.balance.maxPaidPlots) || (d.id === 'grease' && G.me.greaseToday);
    return `<div class="card${owned ? ' locked' : ''}"><div class="ic">${img(d.icon)}</div><div class="nm">${esc(d.title)}</div><div class="ds">${esc(d.desc)}</div>
      <div class="row"><button class="btn purple small${off ? ' off' : ''}" data-d="${d.id}">${owned ? 'Уже есть' : `${img('vote')} ${d.price} ${plural(d.price, 'голос', 'голоса', 'голосов')}`}</button></div></div>`;
  }).join('')}</div>
  ${(G.me.costumes || []).length > 1 && G.me.costume !== 'default' ? '<div style="text-align:center;margin:10px 0 0"><button class="btn small wood" data-wear="default">Вернуть обычный костюм</button></div>' : ''}
  <div class="note">Голоса — валюта Калтента. Донат даёт удобство и красоту, но не силу: защиту от краж и лишние кражи купить нельзя.${CFG.devPayments && !inKaltent() ? '<br><b>Тестовый режим: покупки имитируются без списания голосов.</b>' : ''}</div>`);
  b.querySelectorAll('[data-d]').forEach(btn => btn.onclick = () => { if (!btn.classList.contains('off')) donate(btn.dataset.d, m); });
  b.querySelectorAll('[data-wear]').forEach(btn => btn.onclick = async () => { try { const r = await api('/api/costume', { id: btn.dataset.wear }); applyState(r.state); Sound.play('unlock'); renderDonate(m); } catch (e) { oops(e); } });
}
async function donate(id, m) {
  Sound.play('click');
  const d = CFG.donate.find(x => x.id === id);
  let prep;
  try { prep = await api('/api/donate/prepare', { item: id }); } catch (e) { return oops(e); }
  let signature;
  if (inKaltent()) {
    try { const r = await VKAPI.buy(prep.price, prep.title); signature = r.signature; }
    catch (e) {
      const msg = String(e && e.error || '');
      return toast(/cancel/i.test(msg) ? 'Покупка отменена' : /funds|41|money/i.test(msg) ? 'Не хватает голосов' : 'Оплата не прошла: ' + (msg || 'ошибка'), { err: !/cancel/i.test(msg) });
    }
    if (!signature) return toast('Калтент не вернул подпись платежа', { err: true });
  } else if (CFG.devPayments) {
    if (!await confirmBox('Тестовая покупка', `«${esc(d.title)}» за ${d.price} ${plural(d.price, 'голос', 'голоса', 'голосов')}.<br><small>Режим разработки: голоса не спишутся.</small>`, 'Купить', 'purple')) return;
    signature = 'dev,' + Date.now() + Math.random().toString(36).slice(2);
  } else return toast('Покупки работают только внутри Калтента', { err: true });
  store.set('kf_pending', { item: id, signature });
  await confirmDonate(id, signature, m);
}
async function confirmDonate(id, signature, m) {
  try {
    const r = await api('/api/donate/confirm', { item: id, signature });
    if (r.retry) return toast(r.error, { err: true, ms: 4000 });
    store.set('kf_pending', null);
    applyState(r.state);
    const g = r.granted || {};
    Sound.play('unlock'); confetti(90);
    const d = CFG.donate.find(x => x.id === id);
    let text = 'Спасибо! «' + d.title + '» получено.';
    if (g.replaced) text = `«${d.title}» стало недоступно (${g.replaced}) — вместо него ${g.coins} монет.`;
    else if (g.coins) { text = `+${g.coins} монет!`; flyNumber('+' + g.coins, 'coin', { x: innerWidth / 2, y: innerHeight / 2 }, $('coinPlate')); Sound.play('coins', { n: 5 }); }
    else if (g.seeds) text = 'В мешке: ' + g.seeds.map(id => SEED(id).name).join(', ');
    else if (g.ripened !== undefined) text = `Смазка! Дозрело грядок: ${g.ripened}`;
    else if (g.plots) text = `Теперь у тебя ${g.plots} ${plural(g.plots, 'грядка', 'грядки', 'грядок')}!`;
    else if (g.gnomeUntil) text = 'Гном-слесарь работает до ' + new Date(g.gnomeUntil).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    else if (g.fert) text = `Удобрений +${g.fert}`;
    else if (g.decor) text = 'Декор на складе — ставь через «Стройку»';
    else if (g.costume) text = 'Костюм надет — соседи увидят!';
    else if (g.frameUntil) text = 'Рамка «Ключник месяца» до ' + new Date(g.frameUntil).toLocaleDateString('ru-RU');
    toast(text, { icon: d.icon, ms: 4000 });
    if (m && !m.closed) renderDonate(m);
    renderStrip();
  } catch (e) {
    if (e.status === 409 || e.status === 402) store.set('kf_pending', null);
    oops(e);
  }
}
async function retryPending() {
  const p = store.get('kf_pending', null);
  if (p && p.item && p.signature) { toast('Проверяем прошлую покупку…'); await confirmDonate(p.item, p.signature); }
}

// =====================================================================
//  СВЯЗКА КЛЮЧЕЙ (коллекция + склад)
// =====================================================================
function openCollection(tab = 'ring') {
  Sound.init(); closeSeedPop();
  const m = modal('Связка ключей', { tabs: [['ring', 'Коллекция'], ['store', 'Склад'], ['ach', 'Медали']], width: 620, onTab: (t, m) => t === 'ach' ? (m.close(), openAchievements()) : renderCollection(t, m) });
  if (tab !== 'ring') m.win.querySelector(`.tab[data-t="${tab}"]`).click();
  tutorEvent('keyring-open');
}
function renderCollection(t, m) {
  if (t === 'ring') {
    const have = CFG.keys.filter(k => G.col[k.id]);
    const hang = have.slice(0, 9).map(k => k.id), tr = G.me.trinkets || [];
    const items = [...hang.map(id => keySpr(id)), ...tr.map(x => 'trinket_' + x)];
    const span = Math.min(360, 40 * items.length);
    const ring = `<div class="ring"><div class="rg"></div>${items.map((s, i) => { const x = items.length > 1 ? -span / 2 + span * i / (items.length - 1) : 0; return `<div class="hang" style="left:calc(50% + ${x}px - 24px);animation-delay:${-i * .37}s;transform:rotate(${x / 10}deg)">${img(s)}</div>`; }).join('')}</div>`;
    const card = k => {
      const c = G.col[k.id];
      if (!c) return `<div class="card sil"><div class="ic">${img(keySpr(k.id))}</div><div class="nm">???</div><div class="meta">${k.fromSeeds === false ? 'Не растёт из семян' : 'Растёт из: ' + (k.seeds || []).map(id => SEED(id) ? SEED(id).name.split(' ')[0].toLowerCase() : id).join(', ')}</div></div>`;
      return `<div class="card r-${k.rarity}"><span class="cnt">×${c.count}</span><div class="ic">${img(keySpr(k.id))}</div><div class="nm">${esc(k.name)}</div><div class="ds">${esc(k.desc)}</div></div>`;
    };
    // разделы по редкости с прогрессом «собрано X из Y»
    const sections = CFG.rarityOrder.map(r => {
      const ks = CFG.keys.filter(k => k.rarity === r), got = ks.filter(k => G.col[k.id]).length, R = CFG.rarity[r];
      return `<div class="csec"><div class="csec-h"><span class="rar" style="background:${R.color || '#9a8a74'}">${esc(R.name)}</span><span>собрано ${got} из ${ks.length}</span><i><b style="width:${got / ks.length * 100}%;background:${R.color || '#b9a98c'}"></b></i></div><div class="grid">${ks.map(card).join('')}</div></div>`;
    }).join('');
    m.set(`${ring}<div class="note" style="margin:0 0 10px">Открыто ${have.length} из ${CFG.keys.length} ключей</div>${sections}`);
  }
  if (t === 'store') {
    const keys = Object.entries(G.inv).filter(([k, n]) => k.startsWith('key:') && n > 0);
    const seeds = seedsInInv();
    const b = m.set(`<div class="list">${keys.length ? keys.map(([item, n]) => {
      const [, id, vv] = item.split(':'), rusty = vv === 'rusty', sharp = vv === 'sharp', k = KEY[id], base = k.effect === 'rate' ? Math.round(k.sell * (1 + (G.me.rateRaise || 0))) : k.sell, each = rusty ? Math.max(1, Math.floor(base * CFG.balance.rustySellFactor)) : sharp ? Math.round(base * (1 + CFG.mech.WORKSHOP.sharpen.bonus)) : base;
      return `<div class="li">${img(keySpr(id), rusty ? 'rusty-img' : (k.rarity !== 'common' ? 'glow-' + k.rarity : ''), 'style="width:46px;height:46px;flex:none"')}
        <div class="grow">${rusty ? 'Ржавый: ' + esc(k.name) : sharp ? 'Заточенный: ' + esc(k.name) : esc(k.name)} ×${n}<small>по <span class="coinv">${img('coin')}${each}</span>${k.effect === 'bonus' ? ' + сюрприз' : ''}${k.effect === 'rate' && G.me.rateRaise ? ` · ставка повышена на ${Math.round(G.me.rateRaise * 100)}%` : ''}</small></div>
        <button class="btn small" data-sell="${item}" data-q="1">Продать</button>${n > 1 ? `<button class="btn small gold" data-sell="${item}" data-q="all">Все</button>` : ''}</div>`;
    }).join('') : `<div class="empty">${img('tool_keyring')}Склад пуст — собери урожай!</div>`}</div>
    ${seeds.length ? `<h3 style="margin:16px 0 8px;text-align:center">Семена в мешке</h3><div class="list">${seeds.map(s => { const sd = SEED(s.id); return `<div class="li">${img(seedSpr(s.id), '', 'style="width:40px;height:48px;flex:none"')}<div class="grow">${esc(sd.name)} ×${s.n}<small>растёт ${fmtDur(sd.time)}${sd.night ? ' (ночью)' : ''}</small></div><button class="btn small blue" data-plant="${s.id}">Сажать</button></div>`; }).join('')}</div>` : ''}
    ${G.inv.fert ? `<div class="list" style="margin-top:8px"><div class="li">${img('fert', '', 'style="width:40px;height:48px;flex:none"')}<div class="grow">Удобрение ×${G.inv.fert}<small>на растущую грядку</small></div><button class="btn small blue" data-plant="fert">Удобрять</button></div></div>` : ''}${junkListHTML()}`);
    b.querySelectorAll('[data-junk]').forEach(btn => btn.onclick = () => sellJunk(btn.dataset.junk, m));
    b.querySelectorAll('[data-sell]').forEach(btn => btn.onclick = () => sell(btn.dataset.sell, btn.dataset.q, btn, m));
    b.querySelectorAll('[data-plant]').forEach(btn => btn.onclick = () => { Sound.play('click'); G.plantKey = btn.dataset.plant; m.close(); setTool('bag'); toast(G.plantKey === 'fert' ? 'Нажимай на растущие грядки' : 'Нажимай на пустые грядки', { icon: G.plantKey === 'fert' ? 'fert' : seedSpr(G.plantKey) }); });
  }
}
async function sell(item, q, btn, m) {
  try {
    const r = await api('/api/sell', { item, qty: q });
    const from = centerOf(btn), n = clamp(Math.ceil(r.coins / 10), 1, 8);
    applyState(r.state, { holdCoins: true, holdXp: true });
    Sound.play('coins', { n: Math.min(n, 5) });
    for (let i = 0; i < n; i++) fly(el('div', '', img('coin', '', 'style="width:30px;height:30px"')), { x: from.x + (Math.random() - .5) * 30, y: from.y }, centerOf($('coinPlate')), { dur: 700, arc: 80 + Math.random() * 80, delay: i * 70, s1: .7 });
    flyNumber('+' + r.coins, 'coin', from, $('coinPlate'), 100).then(() => renderHud());
    for (const bo of r.bonuses || []) {
      if (bo.type === 'coins') toast(`Квартира открылась: там лежало ${bo.n} монет!`, { icon: 'key_money', ms: 4000 });
      if (bo.type === 'seed') toast(`В квартире нашлось семя: ${SEED(bo.seed).name}`, { icon: seedSpr(bo.seed), ms: 4000 });
      if (bo.type === 'xp') toast(`Мудрость квартиры: +${bo.n} опыта`, { icon: 'star', ms: 4000 });
    }
    if (r.levelUp) showLevelUp(r.levelUp);
    renderCollection('store', m);
    tutorEvent('sold');
  } catch (e) { oops(e); }
}

// =====================================================================
//  СОСЕДИ, РЕЙТИНГ, ЖУРНАЛ
// =====================================================================
function openNeighbors() {
  Sound.init();
  const nm = modal('Соседи', { tabs: [['friends', 'Друзья'], ['all', 'Все игроки'], ['level', 'Топ: уровень'], ['collection', 'Топ: связка']], width: 520, onTab: (t, m) => renderNeighbors(t, m) });
  const ib = el('button', 'btn small gold'); ib.textContent = '🎁 Пригласить друзей'; ib.style.cssText = 'display:block;margin:0 auto 8px'; ib.onclick = () => { nm.close(); openInvite(); }; nm.win.querySelector('.tabs').after(ib);
  const fb = el('button', 'btn small red'); fb.textContent = '🏆 Ферма недели'; fb.onclick = () => { nm.close(); openFarmWeek(); };
  const cb = el('button', 'btn small purple'); cb.textContent = '🛡 Связка'; cb.style.cssText = 'display:block;margin:0 auto 8px'; cb.onclick = () => { nm.close(); openClan(); };
  const row = el('div'); row.style.cssText = 'display:flex;gap:8px;justify-content:center'; ib.replaceWith(row); ib.style.margin = '0 0 8px'; cb.style.margin = '0 0 8px'; fb.style.margin = '0 0 8px'; row.style.flexWrap = 'wrap'; row.append(ib, cb, fb);
}
async function renderNeighbors(t, m) {
  if (t === 'friends' || t === 'all') {
    await loadNeighbors();
    const list = G.neighbors[t];
    const b = m.set(list.length ? `<div class="list">${list.map(p => `<div class="li">${avaHTML(p)}<div class="grow">${esc(p.name)}<small>${p.level} уровень${p.ripe ? ' · есть спелые ключи' : ''}</small><small class="sg" data-sg="${p.id}"></small></div>${(p.trinkets || []).map(x => img('trinket_' + x, '', 'style="width:24px;height:24px"')).join('')}<button class="btn small" data-v="${p.id}">В гости</button></div>`).join('')}</div>`
      : `<div class="empty">${img('tool_neighbors')}${t === 'friends' ? 'Друзей из Калтента в игре пока нет. Позови их!' : 'Пока ты тут один. Скоро подтянутся!'}${t === 'friends' ? `<br><br><button class="btn" data-inv>Позвать друзей</button>` : ''}</div>`);
    // название фермы — только через textContent
    b.querySelectorAll('[data-sg]').forEach(x => { const p = list.find(q => q.id === +x.dataset.sg); if (p && p.sign) x.textContent = '«' + p.sign + '»'; });
    b.querySelectorAll('[data-v]').forEach(x => x.onclick = () => { m.close(); visit(+x.dataset.v); });
    const inv = b.querySelector('[data-inv]'); if (inv) inv.onclick = invite;
  } else {
    m.set('<div class="empty">Считаем…</div>');
    try {
      const { top } = await api('/api/top', { by: t });
      if (m.tab !== t) return;
      const medal = i => ['🥇', '🥈', '🥉'][i] || i + 1;
      const b = m.set(`<div class="list">${top.map((p, i) => `<div class="li${p.id === G.me.id ? ' me' : ''}"><div class="pos">${medal(i)}</div>${avaHTML(p)}<div class="grow">${esc(p.name)}<small>${t === 'level' ? `${p.level} уровень · ${fmtNum(p.xp)} опыта` : `${p.collection} из ${CFG.keys.length} ключей`}</small></div>${p.id !== G.me.id ? `<button class="btn small" data-v="${p.id}">В гости</button>` : ''}</div>`).join('')}</div>`);
      b.querySelectorAll('[data-v]').forEach(x => x.onclick = () => { m.close(); visit(+x.dataset.v); });
    } catch (e) { m.set(`<div class="empty">${esc(e.message)}</div>`); }
  }
}
function ago(t) { const s = (now() - t) / 1000; if (s < 60) return 'только что'; if (s < 3600) return Math.floor(s / 60) + ' мин назад'; if (s < 86400) return Math.floor(s / 3600) + ' ч назад'; return new Date(t).toLocaleDateString('ru-RU'); }
function openJournal(tab = 'mail') {
  const m = modal('Почтовый ящик', { width: 500, tabs: [['mail', 'Письма'], ['trades', 'Обмены' + (G.extra && G.extra.trades ? ' (' + G.extra.trades + ')' : '')]], onTab: (t, m) => renderJournal(t, m) });
  if (tab !== 'mail') m.win.querySelector('.tab[data-t="trades"]').click();
}
async function renderJournal(t, m) {
  if (t === 'trades') { m.set('<div class="empty">Смотрим предложения…</div>'); try { await renderTrades(m.body); } catch (e) { m.set(`<div class="empty">${esc(e.message)}</div>`); } return; }
  m.set('<div class="empty">Достаём письма…</div>');
  try {
    const { events } = await api('/api/journal');
    G.me.unread = 0; renderHud();
    const kn = it => { if (!it) return 'ключ'; const [, id, v] = String(it).split(':'); return KEY[id] ? (v === 'rusty' ? 'ржавый ' : '') + KEY[id].name.toLowerCase() : 'ключ'; };
    const txt = e => { const n = `<b>${esc(e.actor ? e.actor.name : 'Кто-то')}</b>`, k = e.data.key && KEY[e.data.key] ? KEY[e.data.key].name.toLowerCase() : e.data.seed && SEED(e.data.seed) ? SEED(e.data.seed).name.toLowerCase() : 'ключ';
      switch (e.type) {
        case 'water': return `${n} полил твою грядку (${esc(k)})`;
        case 'steal': return `${n} стащил ${esc(k)}!`;
        case 'raise': return `${n} повысил твою ключевую ставку — теперь +${Math.round((e.data.raise || 0) * 100)}%`;
        case 'trade': return `${n} предлагает обмен: ${esc(kn(e.data.give))} за твой ${esc(KEY[e.data.want] ? KEY[e.data.want].name.toLowerCase() : 'ключ')}`;
        case 'trade_ok': return `${n} принял обмен — у тебя ${esc(kn(e.data.got))}`;
        case 'trade_no': return `${n} отказался от обмена, ключ вернулся`;
        case 'gift': return `${n} подарил тебе ${esc(k)}`;
        case 'lying': return e.data.text ? esc(e.data.text) : 'На ферме лежал ключ!';
        case 'clan': return e.data.stage === 'request' ? `${n} просится в твою связку «${esc(e.data.clan)}»` : e.data.stage === 'invite' ? `${n} зовёт тебя в связку «${esc(e.data.clan)}»` : `${n} исключил(а) тебя из связки`;
        case 'like': return `${n} лайкнул(а) твою ферму для «Фермы недели» ❤`;
        case 'farmweek': return `Твоя ферма — «Ферма недели» №${e.data.n}! Кубок ждёт на складе декора, титул — на неделю 🏆`;
        case 'invite': return e.data.stage === 'rewarded' ? `${n} дорос до ${CFG.social.INVITE.rewardLevel} уровня — подарки за дружбу у вас обоих!` : `${n} пришёл в игру по твоему приглашению!`;
        default: return `${n} подбросил тебе ржавый ключ`;
      } };
    const ic = e => ({ water: 'tool_water', steal: 'thief', raise: 'key_rate', trade: 'tool_keyring', trade_ok: 'tool_keyring', trade_no: 'tool_keyring', gift: e.data.seed ? seedSpr(e.data.seed) : 'seed_plain', lying: 'key_thatone', invite: 'decor_friendship', clan: 'clan_key', like: 'decor_cup', farmweek: 'decor_cup' })[e.type] || 'tool_toss';
    const b = m.set(events.length ? `<div class="list">${events.map(e => `<div class="li${e.unread ? ' me' : ''}">${img(ic(e), '', 'style="width:40px;height:40px;flex:none"')}<div class="grow">${txt(e)}<small>${ago(e.at)}</small></div>${e.type === 'trade' ? '<button class="btn small" data-tr>Ответить</button>' : e.actor ? `<button class="btn small wood" data-v="${e.actor.id}">В гости</button>` : ''}</div>`).join('')}</div>`
      : `<div class="empty">${img('mailbox')}Писем нет. Соседи пока ведут себя прилично.</div>`);
    b.querySelectorAll('[data-v]').forEach(x => x.onclick = () => { m.close(); visit(+x.dataset.v); });
    b.querySelectorAll('[data-tr]').forEach(x => x.onclick = () => m.win.querySelector('.tab[data-t="trades"]').click());
  } catch (e) { m.set(`<div class="empty">${esc(e.message)}</div>`); }
}

// =====================================================================
//  В ГОСТЯХ
// =====================================================================
const trans = $('trans');
trans.querySelectorAll('.cl').forEach((c, i) => { c.innerHTML = [0, 1, 2].map(j => `<img src="" data-cloud style="top:${10 + j * 28}%;${i ? 'left' : 'right'}:${-10 + j * 12}%">`).join(''); });
async function transClose() { trans.querySelectorAll('[data-cloud]').forEach(i => i.src = spr('cloud')); Sound.play('whoosh'); trans.classList.add('close'); await sleep(REDUCED ? 30 : 560); }
async function transOpen() { trans.classList.remove('close'); await sleep(REDUCED ? 30 : 400); }
async function visit(id) {
  if (G.busy) return; closeSeedPop();
  if (tutorActive()) return toast('Сначала закончим обучение — потом в гости!');
  G.busy = true;
  await transClose();
  try {
    const f = await api('/api/farm', { id });
    G.offset = f.now - Date.now(); stampPlots(f.plots, f.now); G.visit = f; G.mode = 'visit';
    cancelQueue(); if (Build.active) Build.close(); G.tryTheme = null; $('tryBar').classList.remove('show');
    renderVisitBar(); buildToolbar(); syncScene(false); renderHud(); renderStrip(); updateChip();
  } catch (e) { oops(e); }
  await transOpen(); G.busy = false;
  if (G.mode === 'visit') toast(G.visit.limits.clanmate ? `Ферма соплеменника: ${G.visit.owner.name}. Поливай сколько хочешь — своих не обворовывают!` : `Ферма соседа: ${G.visit.owner.name}. Полей грядки — или стащи спелый ключ!`, { icon: G.visit.limits.clanmate ? 'clan_key' : 'tool_neighbors', ms: 3200 });
}
async function goHome() {
  if (G.mode === 'home') return;
  G.busy = true;
  await transClose();
  try { const st = await api('/api/state'); cancelQueue(); G.mode = 'home'; G.visit = null; $('visitBar').style.display = 'none'; applyState(st, { force: true }); syncScene(false); buildToolbar(); renderStrip(); }
  catch (e) { oops(e); }
  await transOpen(); G.busy = false;
}
function renderVisitBar() {
  const o = G.visit.owner, vb = $('visitBar');
  const canRaise = o.rate && !G.visit.limits.raisedHere;
  vb.innerHTML = `${avaHTML(o)}<div class="vt ot">${esc(o.name)}<small>${o.level} уровень · ключей ${o.collection}/${CFG.keys.length}</small><small class="vclan"></small></div><div class="trk">${(o.trinkets || []).map(t => img('trinket_' + t)).join('')}</div>` +
    (o.rate ? `<button class="btn small gold${canRaise ? '' : ' off'}" data-raise title="Ключевая ставка соседа: +${Math.round(o.rate.raise * 100)}%">${img('key_rate')} ${canRaise ? 'Повысить' : '+' + Math.round(o.rate.raise * 100) + '%'}</button>` : '') +
    (G.visit.fw ? `<button class="btn small ${G.visit.fw.liked ? 'wood off' : G.visit.fw.canLike && G.visit.fw.left > 0 ? 'red' : 'wood off'}" data-like title="Лайк для «Фермы недели» (осталось ${G.visit.fw.left})">${G.visit.fw.liked ? '✔' : '❤'} ${G.visit.fw.likes}</button>` : '') +
    `<button class="btn small blue" data-trade title="Обмен ключами">${img('tool_keyring')}</button><button class="btn small purple" data-gift title="Подарить семя">${img('seed_plain')}</button><button class="btn small wood" data-home>${img('home')} Домой</button>`;
  const vc = vb.querySelector('.vclan');           // связка хозяина — только текстом
  if (o.clan) vc.textContent = (G.visit.limits.clanmate ? '🛡 твоя связка «' : '🛡 связка «') + o.clan.name + '»'; else vc.remove();
  vb.style.display = 'flex';
  vb.querySelector('[data-home]').onclick = () => { Sound.play('click'); goHome(); };
  const lk = vb.querySelector('[data-like]');
  if (lk) lk.onclick = () => { Sound.init(); const F = G.visit.fw; if (F.liked) return toast('Эту ферму ты уже лайкнул на этой неделе'); if (!F.canLike) return toast(`Лайкать можно с ${CFG.farmweek.minLevel} уровня`, { err: true }); if (F.left <= 0) return toast('Лайки на эту неделю кончились', { err: true }); likeFarm(G.visit.owner.id, lk); };
  vb.querySelector('[data-trade]').onclick = () => { Sound.play('click'); openTrade(); };
  vb.querySelector('[data-gift]').onclick = () => { Sound.play('click'); openGift(); };
  const rb = vb.querySelector('[data-raise]'); if (rb && canRaise) rb.onclick = () => raiseRate(rb);
}
async function raiseRate(btn) {
  try {
    const r = await api('/api/visit/raise', { id: G.visit.owner.id });
    Sound.play('unlock'); G.me = r.me; G.visit.limits = r.limits; G.visit.owner.rate = { raise: r.raise };
    floatText(`Ставка +${Math.round(r.raise * 100)}%!`, centerOf(btn), '#ffe680');
    flyNumber('+' + r.xp, 'star', centerOf(btn), $('lvlPlate')).then(() => renderHud());
    renderVisitBar();
    if (r.levelUp) showLevelUp(r.levelUp);
  } catch (e) { oops(e); }
}
// На ферме соседа: чтобы полить или стащить, ключник должен дойти до грядки.
// На ферме соседа тап по грядке работает через onPlotTap/plotActions (game.js): полить или стащить, дойдя до грядки.
function onVisitPlot(idx) { const p = plotByIdx(idx); if (p) onPlotTap(p); }
const replacePlot = pl => { stampPlots([pl]); const i = G.visit.plots.findIndex(x => x.idx === pl.idx); if (i >= 0) G.visit.plots[i] = pl; syncScene(); };
async function doVisitWater(idx) {
  const pe = plotEl(idx);
  const [r] = await Promise.all([api('/api/visit/water', { id: G.visit.owner.id, plot: idx }), waterAnim(pe)]);
  replacePlot(r.plot); G.visit.limits = r.limits; G.me = r.me; renderHud({ holdXp: true }); updateToolBadges();
  flyNumber('+' + r.xp, 'star', centerOf(pe), $('lvlPlate')).then(() => renderHud());
  if (r.levelUp) showLevelUp(r.levelUp);
}
async function doVisitSteal(idx) {
  const pe = plotEl(idx);
  const anim = tiptoeThief(pe);
  const r = await api('/api/visit/steal', { id: G.visit.owner.id, plot: idx });
  await sleep(REDUCED ? 0 : 950);
  const c = centerOf(pe), from = { x: c.x, y: c.y - 18 * Eng.cam.z };
  await revealKey({ key: r.key, rusty: r.item.endsWith(':rusty') }, from, 48);
  replacePlot(r.plot); G.visit.limits = r.limits; G.me = r.me; updateToolBadges();
  fly(el('div', '', img(keySpr(r.key), r.item.endsWith(':rusty') ? 'rusty-img' : '', 'style="width:52px;height:52px"')), from, centerOf($('toolbar')), { dur: 800, arc: 140, rot: -360, s1: .5 });
  floatText('Шмыг!', { x: from.x, y: from.y - 30 }, '#fff3a0');
  await anim;
  toast(`Стащил: ${KEY[r.key].name}. Тссс!`, { icon: 'thief' });
}
async function doToss() {
  const L = G.visit.limits;
  if (L.tossedHere) return toast('Этому соседу ты сегодня уже подбрасывал', { err: true });
  if (!L.tossesLeft) return toast('Ржавые ключи на сегодня кончились', { err: true });
  try {
    const r = await api('/api/visit/toss', { id: G.visit.owner.id });
    const spot = r.lying.find(x => x.id === r.id) || r.lying[r.lying.length - 1];
    const to = Eng.tileScreen(spot.x, spot.y);
    Sound.play('whoosh');
    await fly(el('div', '', img('key_soviet', 'rusty-img', 'style="width:46px;height:46px"')), Eng.heroScreen(), to, { dur: 800, arc: 200, rot: 720, s0: .8, s1: 1 });
    Sound.play('plant');
    G.visit.lying = r.lying; G.visit.limits = r.limits; syncScene(); updateToolBadges();
    toast('Подбросил ржавый ключ. Пусть гадает, откуда!', { icon: 'tool_toss' });
  } catch (e) { oops(e); }
}

// =====================================================================
//  ОБУЧЕНИЕ — дед Кузьмич, ключник
// =====================================================================
const firstEmpty = () => { const p = G.plots.find(p => p.state === 'empty'); return p ? plotEl(p.idx) : null; };
const heroAnchor = () => { const [x, y] = [Math.floor(Eng.hero.x / Eng.T), Math.floor(Eng.hero.y / Eng.T)]; return Eng.anchor(x, y + 1); };
let tutorPlot = 0;
const TUTOR = [
  { text: 'Здорово, сосед! Я <b>дед Кузьмич</b>, ключник. У нас тут ключи растут прямо из земли: сажаешь семечко, а какой ключ вырастет — сюрприз. Покажу?', btn: 'Давай!' },
  { text: 'Это ты — <b>ключник</b>. Нажми на землю — пойдёшь туда. На компьютере можно ходить <b>WASD</b> или стрелками, карту — двигать пальцем или мышкой.', target: heroAnchor, on: 'walked' },
  { text: 'Вот <b>мешок с семенами</b>. Жми на него!', target: () => toolEl('bag'), on: 'seed-open' },
  { text: 'Бери <b>обычное семя</b> — для начала самое то.', target: () => document.querySelector('#seedPop .seed'), on: 'seed-picked' },
  { text: 'Теперь ткни в <b>пустую грядку</b> — ключник дойдёт и посадит. Можно натыкать несколько — он обойдёт все по очереди!', target: firstEmpty, on: 'planted' },
  { text: 'Полей грядку — созреет на <b>20% быстрее</b>, и шанс на редкий ключ чуть выше. Нажми на неё ещё раз — ключник польёт.', target: () => plotEl(tutorPlot), on: 'watered' },
  { text: 'Дед подсобил — созреет за секунды. Под конец над бутоном видно <b>свечение редкости</b>. Созреет — жми, посмотрим, какой ключ!', target: () => plotEl(tutorPlot), on: 'harvested' },
  { text: 'Ключи попадают в <b>связку</b>. Загляни туда — там коллекция и склад, где ключи продают за монеты.', target: () => toolEl('keyring'), on: 'keyring-open' },
  { text: 'На монеты покупай семена в <b>магазине</b> — там честно написаны шансы. Ставь декор кнопкой <b>«Стройка»</b>, открывай новые зоны карты и заходи к соседям: поливай им грядки… или тащи спелое, хе-хе. Ну, бывай!', btn: 'Понял!', final: true },
];
let tutorStep = -1, tutorTimer = null;
const tutorActive = () => tutorStep >= 0 && tutorStep < TUTOR.length;
function startTutorial(step) { tutorStep = clamp(step, 0, TUTOR.length - 1); showTutor(); }
function showTutor() {
  const t = TUTOR[tutorStep], box = $('tutor'), say = box.querySelector('.say');
  box.classList.add('show');
  say.innerHTML = `<span class="skip">пропустить</span>${t.text}${t.btn ? `<div><button class="btn gold">${t.btn}</button></div>` : ''}`;
  say.style.animation = 'none'; void say.offsetWidth; say.style.animation = '';
  say.querySelector('.skip').onclick = () => finishTutor();
  if (t.btn) say.querySelector('.btn').onclick = () => { Sound.init(); Sound.play('click'); t.final ? finishTutor() : advanceTutor(); };
  clearInterval(tutorTimer); tutorTimer = setInterval(placeArrow, 250); placeArrow();
}
function placeArrow() {
  const a = $('tutor').querySelector('.arrow'), t = TUTOR[tutorStep];
  const target = t && t.target && t.target();
  if (!target || !target.offsetParent && target.style.display !== '') { a.style.display = 'none'; return; }
  const r = (target.querySelector('.soil') || target).getBoundingClientRect();
  if (!r.width) { a.style.display = 'none'; return; }
  a.style.display = 'block'; a.style.left = r.left + r.width / 2 + 'px'; a.style.top = Math.max(0, r.top - 60) + 'px';
}
function advanceTutor() {
  tutorStep++;
  api('/api/tutorial', { step: tutorStep }).catch(() => {});
  if (tutorStep >= TUTOR.length) return finishTutor();
  // если нужный шаг уже невозможен (например, мешок пуст) — перескакиваем
  if (tutorStep === 3 && !seedsInInv().length) { tutorStep = TUTOR.length - 1; }
  showTutor();
}
function finishTutor() {
  tutorStep = TUTOR.length; clearInterval(tutorTimer); store.set('kf_news_v4', true);
  $('tutor').classList.remove('show');
  api('/api/tutorial', { step: 99 }).catch(() => {});
}
function tutorEvent(name, idx) {
  if (!tutorActive()) return;
  if (name === 'planted' && idx !== undefined) tutorPlot = idx;
  if (TUTOR[tutorStep].on === name) { Sound.play('pop'); setTimeout(advanceTutor, name === 'harvested' ? 900 : 300); }
}

