'use strict';
// =====================================================================
//  ЭТАП 5 (клиент): достижения, медали в профиле, титулы.
//  Что получено — решает сервер; клиент показывает и даёт выбрать до 3 медалей.
// =====================================================================
// медаль: лента + круг по уровню, в центре — иконка достижения
function medalHTML(a, size = 64) {
  const tier = a.got === false && !a.icon ? 'hidden' : a.tier;
  return `<div class="medal" style="width:${size}px;height:${size * 1.17}px">${img('medal_' + (a.got === false ? (a.hidden && !a.icon ? 'hidden' : tier) : tier))}${a.icon ? img(a.icon, 'mi') : '<b class="mq">?</b>'}</div>`;
}

// всплывающее окно — когда сервер выдал достижение (приходит с любым ответом)
function onAchievements(list) {
  if (!list || !list.length) return;
  queueReward(done => {
    Sound.play('levelup'); confetti(50);
    const one = list.length === 1, a = list[0];
    const m = modal(one ? 'Новое достижение!' : `Новые достижения: ${list.length}`, { width: 400, onClose: done });
    const b = m.set('');
    const box = el('div', 'reward');
    if (one) {
      box.innerHTML = `<div class="ach-pop">${medalHTML({ ...a, got: true }, 96)}</div><h2></h2><p class="d"></p><div class="list" style="text-align:left"></div>`;
      box.querySelector('h2').textContent = a.name; box.querySelector('.d').textContent = a.desc;
    } else box.innerHTML = `<div class="list" style="text-align:left"></div>`;
    const list2 = box.querySelector('.list');
    for (const x of list) {
      const items = rewardItems(x.reward);
      if (!one) { const li = el('div', 'li'); li.innerHTML = `${medalHTML({ ...x, got: true }, 40)}<div class="grow"><b class="n"></b><small class="d"></small></div>`; li.querySelector('.n').textContent = x.name; li.querySelector('.d').textContent = items.map(i => i[1]).join(', '); list2.appendChild(li); }
      else for (const [ic, t] of items) { const li = el('div', 'li'); li.innerHTML = `${img(ic, '', 'style="width:34px;height:34px;flex:none"')}<div class="grow"></div>`; li.querySelector('.grow').textContent = t; list2.appendChild(li); }
    }
    const row = el('div'); row.style.cssText = 'display:flex;gap:8px;justify-content:center;margin-top:10px';
    const ok = el('button', 'btn gold'); ok.textContent = 'Ура!'; ok.onclick = () => m.close();
    const go = el('button', 'btn wood'); go.textContent = 'Все медали'; go.onclick = () => { m.close(); openAchievements(); };
    row.append(go, ok); box.appendChild(row); b.appendChild(box);
  });
}
function rewardItems(r) {
  const out = [];
  if (!r) return out;
  if (r.coins) out.push(['coin', `+${fmtNum(r.coins)} монет`]);
  for (const [id, n] of Object.entries(r.seeds || {})) out.push([seedSpr(id), `${SEED(id).name} ×${n}`]);
  if (r.decor) { const d = CFG.decor.find(x => x.id === r.decor); out.push([d ? d.sprites[0] : 'chest', 'Декор: ' + (d ? d.name : r.decor)]); }
  if (r.title) out.push(['frame_ach', 'Титул: ' + ((CFG.titles || {})[r.title] || {}).name || r.title]);
  return out;
}

// ---------- экран «Достижения» ----------
async function openAchievements() {
  Sound.init(); Sound.play('click');
  const m = modal('Достижения', { width: 640, body: '<div class="empty">Считаем медали…</div>' });
  let A;
  const load = async () => { A = await api('/api/achievements'); };
  try { await load(); } catch (e) { return m.set(`<div class="empty">${esc(e.message)}</div>`); }
  const draw = () => {
    const got = A.list.filter(a => a.got).length;
    const b = m.set('');
    // профиль: выставленные медали и титул
    const prof = el('div', 'ach-prof');
    prof.innerHTML = `<div class="ach-slots">${Array.from({ length: A.medalsMax }, (_, i) => { const a = A.list.find(x => x.id === A.medals[i]); return `<div class="ach-slot" data-slot="${i}">${a ? medalHTML(a, 46) : '<i>пусто</i>'}</div>`; }).join('')}</div>
      <div class="grow"><b>В профиле — до ${A.medalsMax} медалей</b><small>Их видят соседи в подсказке у твоего аватара. Нажми на полученную медаль ниже, чтобы выставить или убрать.</small><div class="ach-title"></div></div>`;
    b.appendChild(prof);
    if (A.titles.length) {
      const sel = el('select', 'sign-inp'); sel.style.maxWidth = '260px';
      sel.appendChild(new Option('Без титула', ''));
      for (const t of A.titles) sel.appendChild(new Option(t.name, t.id, false, t.id === A.titleSel));
      sel.onchange = async () => { try { const r = await api('/api/title', { id: sel.value || null }); applyState(r.state); A.titleSel = sel.value || null; toast(sel.value ? 'Титул выбран — рамка у аватара обновилась' : 'Титул снят', { icon: 'frame_ach' }); } catch (e) { oops(e); } };
      const lab = el('span'); lab.textContent = 'Титул: '; prof.querySelector('.ach-title').append(lab, sel);
    }
    const note = el('div', 'note'); note.style.cssText = 'text-align:center;margin:8px 0'; note.textContent = `Уровень ${G.me.level} (до следующего ${fmtNum(Math.max(0, G.me.levelNext - G.me.xp))} опыта) · медалей получено ${got} из ${A.list.length}`; b.appendChild(note);
    for (const tier of ['gold', 'silver', 'bronze']) {
      const T = A.tiers[tier], items = A.list.filter(a => a.tier === tier);
      const h = el('div', 'csec-h'); h.innerHTML = `<span class="rar" style="background:${T.color}"></span><span></span>`;
      h.querySelector('.rar').textContent = T.name; h.querySelector('span:last-child').textContent = `${items.filter(a => a.got).length} из ${items.length}`;
      b.appendChild(h);
      const grid = el('div', 'ach-grid');
      for (const a of items) {
        const c = el('div', 'ach-card' + (a.got ? ' got' : '') + (A.medals.includes(a.id) ? ' on' : ''));
        c.innerHTML = `${medalHTML(a, 54)}<div class="nm"></div><div class="ds"></div>${a.goal ? `<div class="cbar sm"><i style="width:${Math.round(a.progress / a.goal * 100)}%;background:${T.color}"></i></div><small class="pg"></small>` : ''}`;
        c.querySelector('.nm').textContent = a.name;          // только текст
        c.querySelector('.ds').textContent = a.desc;
        if (a.goal) c.querySelector('.pg').textContent = a.got ? '✔ получено' : `${fmtNum(a.progress)} / ${fmtNum(a.goal)}`;
        if (a.got) c.onclick = () => toggleMedal(a.id);
        grid.appendChild(c);
      }
      b.appendChild(grid);
    }
  };
  const toggleMedal = async id => {
    let ids = A.medals.slice();
    if (ids.includes(id)) ids = ids.filter(x => x !== id);
    else if (ids.length >= A.medalsMax) return toast(`В профиле не больше ${A.medalsMax} медалей — сначала убери одну`, { err: true });
    else ids.push(id);
    try { const r = await api('/api/medals', { ids }); A.medals = r.medals; applyState(r.state); Sound.play('pop'); draw(); } catch (e) { oops(e); }
  };
  draw();
}
