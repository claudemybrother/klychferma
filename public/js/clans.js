'use strict';
// =====================================================================
//  ЭТАП 6 (клиент): связки (кланы). Решает сервер; тут — экран.
//  Название, описание и ники выводятся ТОЛЬКО через textContent.
// =====================================================================
const txt = (node, sel, t) => { const n = node.querySelector(sel); if (n) n.textContent = t; return n; };
const itemName = it => {
  if (it === 'coins') return 'монеты';
  const [k, id, v] = it.split(':');
  if (k === 'seed') return (SEED(id) || {}).name || id;
  if (k === 'key') return (v === 'rusty' ? 'ржавый ' : v === 'sharp' ? 'заточенный ' : '') + ((KEY[id] || {}).name || id);
  if (k === 'fert') return 'удобрение';
  if (k === 'pick') return 'отмычка';
  if (k === 'junk') return ((CFG.mini.JUNK || {})[id] || {}).name || id;
  return it;
};
const itemIcon = it => { const [k, id] = it.split(':'); return k === 'seed' ? seedSpr(id) : k === 'key' ? keySpr(id) : k === 'junk' ? ((CFG.mini.JUNK || {})[id] || {}).icon : k === 'coins' ? 'coin' : k; };
const LOG_TEXT = { join: 'вступил(а)', leave: 'вышел(ла)', kick: 'исключён(а)', create: 'создал(а) связку', edit: 'обновил(а) описание', transfer: 'передал(а) главенство', put: 'положил(а)', take: 'взял(а)' };

let CL = null;
async function openClan(tab) {
  Sound.init(); Sound.play('click');
  try { CL = await api('/api/clan'); } catch (e) { return oops(e); }
  const tabs = CL.clan ? [['home', 'Связка'], ['store', 'Склад'], ['quests', 'Задания'], ['rating', 'Рейтинг']] : [['find', 'Найти'], ['create', 'Создать'], ['rating', 'Рейтинг']];
  const m = modal(CL.clan ? 'Связка' : 'Связки', { width: 560, tabs, onTab: async (t, m) => { try { CL = await api('/api/clan'); } catch (e) {} renderClan(t, m); } });     // каждая вкладка — свежие данные
  if (tab && tabs.some(x => x[0] === tab)) m.win.querySelector(`.tab[data-t="${tab}"]`).click();
}
async function reloadClan(m, t) {
  CL = await api('/api/clan');
  const hadClan = !!m.win.querySelector('.tab[data-t="home"]');
  if (!!CL.clan !== hadClan) { m.close(); return openClan(t); }      // вступил/вышел — другой набор вкладок
  m.win.querySelector(`.tab[data-t="${t}"]`).click();
}
const rewardText = r => [r.coins ? `${r.coins} монет` : '', ...Object.entries(r.seeds || {}).map(([id, n]) => `${(SEED(id) || {}).name} ×${n}`), r.fert ? `удобрение ×${r.fert}` : '', r.pick ? `отмычки ×${r.pick}` : ''].filter(Boolean).join(', ');
const act = (m, t, path, body, okText) => async () => {
  try { const r = await api(path, body); if (r.state) applyState(r.state); if (okText) toast(okText, { icon: 'clan_key' }); Sound.play('pop'); await reloadClan(m, t); return r; }
  catch (e) { oops(e); }
};
function clanHead(c) {
  const h = el('div', 'cl-head');
  h.innerHTML = `${img(c.icon, '', 'style="width:56px;height:63px;flex:none"')}<div class="grow"><b class="cl-n"></b><small class="cl-d"></small></div>`;
  txt(h, '.cl-n', c.name); txt(h, '.cl-d', c.desc || '');
  return h;
}
function renderClan(t, m) {
  const b = m.set(''), C0 = CL.cfg;
  // ---------- без связки ----------
  if (t === 'find') {
    for (const inv of CL.invites || []) {
      const li = el('div', 'li cl-inv'); li.innerHTML = `${img(inv.icon, '', 'style="width:40px;height:45px;flex:none"')}<div class="grow">Приглашение в «<b class="n"></b>»<small></small></div><button class="btn small gold" data-y>Вступить</button><button class="btn small red" data-n>✕</button>`;
      txt(li, '.n', inv.name); txt(li, 'small', `участников: ${inv.members}/${C0.maxMembers}`);
      li.querySelector('[data-y]').onclick = act(m, 'home', '/api/clan/request', { id: inv.clan }, 'Ты в связке!');
      li.querySelector('[data-n]').onclick = act(m, 'find', '/api/clan/decline', { id: inv.clan });
      b.appendChild(li);
    }
    const row = el('div', 'cl-search'); const inp = el('input', 'sign-inp'); inp.placeholder = 'Название связки'; inp.maxLength = C0.nameMax; const go = el('button', 'btn small'); go.textContent = 'Искать';
    row.append(inp, go); b.appendChild(row);
    const list = el('div', 'list'); b.appendChild(list);
    const search = async () => {
      let r; try { r = await api('/api/clan/search', { q: inp.value }); } catch (e) { return oops(e); }
      list.textContent = '';
      if (!r.clans.length) { const e = el('div', 'empty'); e.textContent = 'Связок пока нет — создай первую!'; list.appendChild(e); }
      for (const c of r.clans) {
        const li = el('div', 'li'); const req = (CL.requested || []).includes(c.id);
        li.innerHTML = `${img(c.icon, '', 'style="width:40px;height:45px;flex:none"')}<div class="grow"><b class="n"></b><small class="d"></small></div><button class="btn small${c.full || req ? ' off' : ''}">${req ? 'Заявка подана' : c.full ? 'Мест нет' : 'Вступить'}</button>`;
        txt(li, '.n', c.name); txt(li, '.d', `${c.members}/${C0.maxMembers} · ${c.points} очков за неделю${c.desc ? ' · ' + c.desc : ''}`);
        if (!c.full && !req) li.querySelector('button').onclick = act(m, 'find', '/api/clan/request', { id: c.id }, 'Заявка отправлена главе');
        list.appendChild(li);
      }
    };
    go.onclick = search; inp.onkeydown = e => { if (e.key === 'Enter') search(); };
    search();
  }
  if (t === 'create') {
    const can = G.me.level >= C0.createLevel;
    const f = el('div', 'cl-form');
    f.innerHTML = `<div class="note">Связка — до ${C0.maxMembers} игроков: общий склад, задания недели и рейтинг. Своих не обворовывают, а поливать друг другу можно без лимита.</div>
      <label>Название (до ${C0.nameMax} символов)</label><input class="sign-inp" data-name maxlength="${C0.nameMax}">
      <label>Значок</label><div class="cl-icons">${C0.icons.map((ic, i) => `<button class="cl-ic${i ? '' : ' sel'}" data-ic="${ic}">${img(ic)}</button>`).join('')}</div>
      <label>Описание (до ${C0.descMax})</label><textarea class="post-text" data-desc maxlength="${C0.descMax}" style="min-height:60px"></textarea>
      <div style="text-align:center;margin-top:8px"><button class="btn gold${can ? '' : ' off'}" data-go>Создать за <span class="coinv">${img('coin')}${fmtNum(C0.createPrice)}</span></button></div>
      ${can ? '' : `<div class="note" style="text-align:center">Создавать связки можно с ${C0.createLevel} уровня</div>`}`;
    b.appendChild(f);
    let icon = C0.icons[0];
    f.querySelectorAll('[data-ic]').forEach(x => x.onclick = () => { icon = x.dataset.ic; f.querySelectorAll('.cl-ic').forEach(y => y.classList.toggle('sel', y === x)); });
    if (can) f.querySelector('[data-go]').onclick = act(m, 'home', '/api/clan/create', { get name() { return f.querySelector('[data-name]').value; }, get icon() { return icon; }, get desc() { return f.querySelector('[data-desc]').value; } }, 'Связка создана!');
  }
  if (t === 'rating') {
    const n = el('div', 'note'); n.style.textAlign = 'center';
    n.textContent = `Рейтинг недели (до ${new Date(CL.weekEnds).toLocaleString('ru-RU', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Novosibirsk' })} по Новосибирску). Очки — за урожай, полив соседям, сундуки, рыбалку.`;
    b.appendChild(n);
    const list = el('div', 'list'); b.appendChild(list);
    if (!CL.rating.length) { const e = el('div', 'empty'); e.textContent = 'На этой неделе ещё никто не набрал очков'; list.appendChild(e); }
    for (const c of CL.rating) {
      const li = el('div', 'li' + (CL.clan && CL.clan.id === c.id ? ' me' : '')); li.innerHTML = `<div class="pos">${['🥇', '🥈', '🥉'][c.place - 1] || c.place}</div>${img(c.icon, '', 'style="width:36px;height:40px;flex:none"')}<div class="grow"><b class="n"></b><small class="d"></small></div>`;
      txt(li, '.n', c.name); txt(li, '.d', `${c.points} очков · ${c.members} уч.`); list.appendChild(li);
    }
  }
  if (!CL.clan) return;
  const c = CL.clan, head = c.role === 'head';
  // ---------- своя связка ----------
  if (t === 'home') {
    b.appendChild(clanHead(c));
    const st = el('div', 'note'); st.style.textAlign = 'center'; st.textContent = `Очков за неделю: ${c.points} · участников ${c.members.length}/${C0.maxMembers}`; b.appendChild(st);
    if (head && c.requests.length) {
      const h = el('h3'); h.textContent = 'Заявки'; b.appendChild(h);
      for (const p of c.requests) {
        const li = el('div', 'li'); li.innerHTML = avaHTML(p) + `<div class="grow"><b class="n"></b><small></small></div><button class="btn small gold" data-y>Принять</button><button class="btn small red" data-n>✕</button>`;
        txt(li, '.n', p.name); txt(li, 'small', `${p.level} уровень`);
        li.querySelector('[data-y]').onclick = act(m, 'home', '/api/clan/answer', { player: p.id, accept: true }, 'Принят(а) в связку');
        li.querySelector('[data-n]').onclick = act(m, 'home', '/api/clan/answer', { player: p.id, accept: false });
        b.appendChild(li);
      }
    }
    const h = el('h3'); h.textContent = 'Участники'; b.appendChild(h);
    const list = el('div', 'list'); b.appendChild(list);
    for (const p of c.members) {
      const li = el('div', 'li' + (p.id === G.me.id ? ' me' : ''));
      li.innerHTML = avaHTML(p) + `<div class="grow"><b class="n"></b><small></small></div>` + (head && p.id !== G.me.id ? `<button class="btn small wood" data-tr title="Передать главенство">👑</button><button class="btn small red" data-k>Исключить</button>` : '') + (p.id !== G.me.id ? `<button class="btn small" data-v>В гости</button>` : '');
      txt(li, '.n', p.name); txt(li, 'small', (p.role === 'head' ? 'глава · ' : '') + `${p.level} уровень`);
      const v = li.querySelector('[data-v]'); if (v) v.onclick = () => { m.close(); visit(p.id); };
      const k = li.querySelector('[data-k]'); if (k) k.onclick = () => confirmBox(`Исключить ${p.name} из связки?`, act(m, 'home', '/api/clan/kick', { player: p.id }, 'Исключён(а)'));
      const tr = li.querySelector('[data-tr]'); if (tr) tr.onclick = () => confirmBox(`Передать главенство игроку ${p.name}? Ты станешь обычным участником.`, act(m, 'home', '/api/clan/transfer', { player: p.id }, 'Главенство передано'));
      list.appendChild(li);
    }
    const row = el('div'); row.style.cssText = 'display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:12px';
    if (head) {
      const inv = el('button', 'btn gold'); inv.textContent = '➕ Пригласить соседа'; inv.onclick = () => pickInvite(m); row.appendChild(inv);
      const ed = el('button', 'btn wood'); ed.textContent = '✏ Описание и значок'; ed.onclick = () => editClan(m); row.appendChild(ed);
    }
    const lv = el('button', 'btn red'); lv.textContent = head && c.members.length === 1 ? 'Распустить связку' : 'Выйти из связки';
    lv.onclick = () => confirmBox(head && c.members.length === 1 ? 'Ты последний — связка распадётся вместе со складом. Точно?' : 'Выйти из связки?', act(m, 'find', '/api/clan/leave', {}, 'Ты вышел из связки'));
    row.appendChild(lv); b.appendChild(row);
  }
  if (t === 'store') {
    const S = C0.storage;
    const n = el('div', 'note'); n.style.textAlign = 'center';
    n.textContent = head ? 'Ты глава — берёшь со склада без лимита.' : `Сегодня взято: ${c.took.items}/${S.memberTakePerDay} предметов, ${c.took.coins}/${S.coinsTakePerDay} монет.`;
    b.appendChild(n);
    const list = el('div', 'list'); b.appendChild(list);
    const row = (it, qty, mine) => {
      const li = el('div', 'li'); li.innerHTML = `${img(itemIcon(it), '', 'style="width:36px;height:36px;flex:none"')}<div class="grow"><span class="n"></span> ×${fmtNum(qty)}</div>`;
      txt(li, '.n', itemName(it));
      const step = it === 'coins' ? Math.min(qty, 100) : 1;
      const bt = el('button', 'btn small' + (mine ? ' blue' : '')); bt.textContent = mine ? `Положить ${step}` : `Взять ${step}`;
      bt.onclick = act(m, 'store', mine ? '/api/clan/put' : '/api/clan/take', { item: it, qty: step });
      li.appendChild(bt); return li;
    };
    if (c.coins > 0) list.appendChild(row('coins', c.coins, false));
    if (!c.coins && !c.storage.length) { const e = el('div', 'empty'); e.textContent = 'Склад пуст — положи что-нибудь для своих'; list.appendChild(e); }
    for (const s of c.storage) list.appendChild(row(s.item, s.qty, false));
    const h = el('h3'); h.textContent = 'Положить из своего'; b.appendChild(h);
    const mineList = el('div', 'list'); b.appendChild(mineList);
    if (G.me.coins >= 100) mineList.appendChild(row('coins', G.me.coins, true));
    for (const [it, qty] of Object.entries(G.inv).filter(([k, n]) => n > 0 && /^(seed:|key:|fert$|pick$|junk:)/.test(k))) mineList.appendChild(row(it, qty, true));
    const lh = el('h3'); lh.textContent = 'Журнал'; b.appendChild(lh);
    const lg = el('div', 'cl-log'); b.appendChild(lg);
    for (const l of c.log) { const d = el('div'); d.textContent = `${new Date(l.at).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} — ${l.who}: ${LOG_TEXT[l.action] || l.action}${l.item && !l.item.startsWith('player:') ? ` ${itemName(l.item)} ×${l.qty}` : ''}`; lg.appendChild(d); }
  }
  if (t === 'quests') {
    const n = el('div', 'note'); n.style.textAlign = 'center';
    n.textContent = `Задания недели — общие для всей связки. Награду забирает каждый сам (если в связке не меньше ${C0.claimMinHours} ч).`;
    b.appendChild(n);
    const list = el('div', 'list'); b.appendChild(list);
    for (const qd of c.quests) {
      const done = qd.progress >= qd.n, li = el('div', 'li');
      li.innerHTML = `<div class="grow"><b class="n"></b><div class="cbar sm" style="margin:4px 0"><i style="width:${Math.min(100, qd.progress / qd.n * 100)}%;background:#59d35b"></i></div><small class="d"></small></div>` +
        (qd.claimed ? '<span class="note">✔ забрано</span>' : `<button class="btn small gold${done ? '' : ' off'}">Забрать</button>`);
      txt(li, '.n', qd.text); txt(li, '.d', `${fmtNum(qd.progress)} / ${fmtNum(qd.n)} · награда: ${rewardText(qd.reward)}`);
      const bt = li.querySelector('button'); if (bt && done) bt.onclick = async () => { try { const r = await api('/api/clan/claim', { id: qd.id }); applyState(r.state); showLoot('Задание связки', r); await reloadClan(m, 'quests'); } catch (e) { oops(e); } };
      list.appendChild(li);
    }
  }
}
function confirmBox(text, yes) {
  const m = modal('Точно?', { width: 360 }); const b = m.set('');
  const p = el('p'); p.style.textAlign = 'center'; p.textContent = text; b.appendChild(p);
  const row = el('div'); row.style.cssText = 'display:flex;gap:8px;justify-content:center';
  const n = el('button', 'btn wood'); n.textContent = 'Нет'; n.onclick = () => m.close();
  const y = el('button', 'btn red'); y.textContent = 'Да'; y.onclick = () => { m.close(); yes(); };
  row.append(n, y); b.appendChild(row);
}
async function pickInvite(parent) {
  let r; try { r = await api('/api/neighbors'); } catch (e) { return oops(e); }
  const ids = new Set(CL.clan.members.map(p => p.id));
  const cands = [...(r.friends || []), ...(r.all || [])].filter((p, i, a) => !ids.has(p.id) && p.id !== G.me.id && !p.clan && a.findIndex(x => x.id === p.id) === i);
  const m = modal('Пригласить в связку', { width: 440 }); const b = m.set('');
  if (!cands.length) { const e = el('div', 'empty'); e.textContent = 'Свободных соседей нет — все уже в связках'; b.appendChild(e); return; }
  const list = el('div', 'list'); b.appendChild(list);
  for (const p of cands.slice(0, 40)) {
    const li = el('div', 'li'); li.innerHTML = avaHTML(p) + `<div class="grow"><b class="n"></b><small></small></div><button class="btn small gold">Пригласить</button>`;
    txt(li, '.n', p.name); txt(li, 'small', `${p.level} уровень`);
    li.querySelector('button').onclick = async () => { try { const x = await api('/api/clan/invite', { player: p.id }); Sound.play('pop'); toast(x.joined ? 'Принят(а) в связку' : 'Приглашение отправлено', { icon: 'clan_key' }); li.remove(); if (x.joined) reloadClan(parent, 'home'); } catch (e) { oops(e); } };
    list.appendChild(li);
  }
}
function editClan(parent) {
  const c = CL.clan, C0 = CL.cfg, m = modal('Описание и значок', { width: 440 }), b = m.set('');
  const f = el('div', 'cl-form');
  f.innerHTML = `<label>Значок</label><div class="cl-icons">${C0.icons.map(ic => `<button class="cl-ic${ic === c.icon ? ' sel' : ''}" data-ic="${ic}">${img(ic)}</button>`).join('')}</div>
    <label>Описание (до ${C0.descMax})</label><textarea class="post-text" maxlength="${C0.descMax}" style="min-height:60px"></textarea><div style="text-align:center;margin-top:8px"><button class="btn gold">Сохранить</button></div>`;
  f.querySelector('textarea').value = c.desc || '';
  let icon = c.icon;
  f.querySelectorAll('[data-ic]').forEach(x => x.onclick = () => { icon = x.dataset.ic; f.querySelectorAll('.cl-ic').forEach(y => y.classList.toggle('sel', y === x)); });
  f.querySelector('.btn.gold').onclick = async () => { try { await api('/api/clan/edit', { icon, desc: f.querySelector('textarea').value }); m.close(); toast('Сохранено', { icon }); await reloadClan(parent, 'home'); } catch (e) { oops(e); } };
  b.appendChild(f);
}
