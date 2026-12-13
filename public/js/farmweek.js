'use strict';
// =====================================================================
//  ЭТАП 7 (клиент): «Ферма недели» — лайки, рейтинг недели, Зал славы, кубок с номером недели.
//  Итоги подводит сервер. Ники — только через textContent.
// =====================================================================
const FWC = () => CFG.farmweek;
// номер недели для кубка «cup:<неделя>» — так же, как на сервере (ISO-неделя дня окончания, Новосибирск)
function fwLabel(wk) {
  const F = FWC(), H = 3600e3, D = 24 * H, W = 7 * D;
  const shift = ((F.end.weekday - 1) * 24 + F.end.hour - 7 * 24) * H, end = (wk + 1) * W - 3 * D - F.tzHours * H + shift;
  const d = new Date(end - 1 + F.tzHours * H), t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const y = t.getUTCFullYear();
  return { n: Math.ceil(((t - Date.UTC(y, 0, 1)) / D + 1) / 7), year: y };
}
// подпись декора с вариантом: «Кубок фермы недели №49 (2026)»
function decorName(item) {
  const it = Eng.decorItem(item); if (!it) return 'Декор';
  const [, v] = String(item).split(':');
  if (it.numbered && v) { const L = fwLabel(Number(v)); return `${it.name} №${L.n} (${L.year})`; }
  return it.name;
}

async function likeFarm(id, btn) {
  try {
    const r = await api('/api/farmweek/like', { id });
    Sound.play('pop'); if (btn) { const a = centerOf(btn); heartBurst && heartBurst(a); }
    toast(`❤ Лайк! У фермы ${r.likes}. Осталось лайков на неделю: ${r.left}`, { icon: 'decor_cup' });
    if (G.visit && G.visit.owner.id === id) { G.visit.fw = { ...G.visit.fw, likes: r.likes, liked: true, left: r.left }; renderVisitBar(); }
    return r;
  } catch (e) { oops(e); }
}
// сердечки из кнопки
function heartBurst(at) {
  for (let i = 0; i < 8; i++) {
    const h = el('div', 'fw-heart'); h.textContent = '❤';
    h.style.left = at.x + 'px'; h.style.top = at.y + 'px';
    h.style.setProperty('--dx', (Math.random() * 80 - 40) + 'px'); h.style.setProperty('--dy', (-40 - Math.random() * 60) + 'px');
    document.body.appendChild(h); setTimeout(() => h.remove(), 900);
  }
}

async function openFarmWeek(tab = 'week') {
  Sound.init(); Sound.play('click');
  const m = modal('Ферма недели', { width: 520, tabs: [['week', 'Эта неделя'], ['hall', 'Зал славы']], onTab: async (t, m) => {
    let V; try { V = await api('/api/farmweek'); } catch (e) { return m.set(`<div class="empty">${esc(e.message)}</div>`); }
    renderFarmWeek(t, m, V);
  } });
  if (tab !== 'week') m.win.querySelector(`.tab[data-t="${tab}"]`).click();
}
function renderFarmWeek(t, m, V) {
  const b = m.set('');
  if (t === 'week') {
    const info = el('div', 'fw-info');
    info.innerHTML = `${img('decor_cup', '', 'style="width:46px;height:80px;flex:none"')}<div class="grow"><b class="h"></b><small class="d"></small><small class="l"></small></div>`;
    const ends = new Date(V.ends).toLocaleString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Novosibirsk' }) + ' (Новосибирск)';
    info.querySelector('.h').textContent = `Неделя №${V.label.n}: итоги — ${ends}`;
    info.querySelector('.d').textContent = `Ферма с наибольшим числом лайков получает уникальный кубок с номером недели, ${V.reward.coins} монет, титул «Ферма недели» на ${V.titleDays} дней и место в Зале славы.`;
    info.querySelector('.l').textContent = G.me.level < V.minLevel ? `Лайкать фермы можно с ${V.minLevel} уровня.` : `Твои лайки: осталось ${V.left} из ${V.likesPerWeek}. Лайкай фермы в гостях (❤ в шапке) или прямо отсюда. У твоей фермы: ${V.myLikes} ❤`;
    b.appendChild(info);
    const list = el('div', 'list'); b.appendChild(list);
    if (!V.top.length) { const e = el('div', 'empty'); e.textContent = 'На этой неделе лайков ещё нет — зайди к соседям и отметь красивую ферму!'; list.appendChild(e); }
    V.top.forEach((p, i) => {
      const li = el('div', 'li' + (p.id === G.me.id ? ' me' : ''));
      const can = p.id !== G.me.id && !V.liked.includes(p.id) && V.left > 0 && G.me.level >= V.minLevel;
      li.innerHTML = `<div class="pos">${['🥇', '🥈', '🥉'][i] || i + 1}</div>${avaHTML(p)}<div class="grow"><b class="n"></b><small class="s"></small></div><b class="fw-likes">❤ ${p.likes}</b>` +
        (p.id !== G.me.id ? `<button class="btn small${can ? ' red' : ' off'}" data-l>${V.liked.includes(p.id) ? '✔' : '❤'}</button><button class="btn small" data-v>В гости</button>` : '');
      li.querySelector('.n').textContent = p.name;
      li.querySelector('.s').textContent = p.sign ? '«' + p.sign + '»' : `${p.level} уровень`;
      const lb = li.querySelector('[data-l]'); if (lb && can) lb.onclick = async () => { if (await likeFarm(p.id, lb)) m.win.querySelector('.tab[data-t="week"]').click(); };
      const vb = li.querySelector('[data-v]'); if (vb) vb.onclick = () => { m.close(); visit(p.id); };
      list.appendChild(li);
    });
  }
  if (t === 'hall') {
    const list = el('div', 'list'); b.appendChild(list);
    if (!V.hall.length) { const e = el('div', 'empty'); e.textContent = 'Зал славы пока пуст — первая «Ферма недели» появится в воскресенье вечером.'; list.appendChild(e); }
    for (const h of V.hall) {
      const li = el('div', 'li' + (h.player.id === G.me.id ? ' me' : ''));
      li.innerHTML = `${img('decor_cup', '', 'style="width:28px;height:48px;flex:none"')}${avaHTML(h.player)}<div class="grow"><b class="n"></b><small class="s"></small></div>` + (h.player.id !== G.me.id ? '<button class="btn small" data-v>В гости</button>' : '');
      li.querySelector('.n').textContent = h.player.name;
      const from = new Date(h.label.from).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', timeZone: 'Asia/Novosibirsk' }), to = new Date(h.label.to - 1).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Novosibirsk' });
      li.querySelector('.s').textContent = `Неделя №${h.label.n} (${from} – ${to}) · ❤ ${h.likes}`;
      const vb = li.querySelector('[data-v]'); if (vb) vb.onclick = () => { m.close(); visit(h.player.id); };
      list.appendChild(li);
    }
  }
}
