'use strict';
// =====================================================================
//  ТЕМЫ ФЕРМ (клиент): экран «Темы» — примерить (только у себя, без сохранения) → купить → применить.
//  Табличка с названием фермы. Текст таблички выводится ТОЛЬКО через textContent / fillText.
// =====================================================================
G.tryTheme = null;
function openThemes() {
  Sound.init(); closeSeedPop();
  const m = modal('Темы фермы', { width: 640, onClose: () => {} });
  renderThemes(m);
  return m;
}
function themeOwned(id) { return id === 'village' || (G.me.themes || []).includes(id); }
function renderThemes(m) {
  const box = m.set('');
  const note = el('div', 'note'); note.style.margin = '0 0 10px';
  note.textContent = 'Тема меняет весь облик фермы: землю, грядки, дом, свет, частицы, музыку и шаги. Гости видят ферму в твоей теме. Это только красота — бонусов нет.';
  box.appendChild(note);
  const grid = el('div', 'grid'); box.appendChild(grid);
  for (const t of CFG.themes) {
    const owned = themeOwned(t.id), applied = G.me.theme === t.id, trying = G.tryTheme === t.id;
    const don = t.donate && CFG.donate.find(d => d.id === t.donate);
    const card = el('div', 'card' + (applied ? ' r-legendary' : ''));
    card.innerHTML = `<div class="th-prev">${img('theme_' + t.id)}</div><div class="nm"></div><div class="ds"></div><div class="meta"></div><div class="row"></div>`;
    card.querySelector('.nm').textContent = t.name;
    card.querySelector('.ds').textContent = t.desc;
    card.querySelector('.meta').innerHTML = applied ? '✔ применена' : owned ? 'куплена' : don ? `${img('vote', '', 'style="width:16px;height:16px;vertical-align:-3px"')} ${don.price} ${plural(don.price, 'голос', 'голоса', 'голосов')}` : t.price.coins ? `<span class="coinv">${img('coin')}${fmtNum(t.price.coins)}</span>` : 'бесплатно';
    const row = card.querySelector('.row');
    const btn = (label, cls, fn) => { const b = el('button', 'btn small ' + cls); b.textContent = label; b.onclick = () => { Sound.play('click'); fn(); }; row.appendChild(b); };
    if (!applied && G.mode === 'home') btn(trying ? 'Снять примерку' : 'Примерить', 'wood', () => { tryTheme(trying ? null : t.id); renderThemes(m); });
    if (!owned) btn('Купить', don ? 'purple' : 'gold', () => buyTheme(t, m));
    else if (!applied) btn('Применить', '', () => applyTheme(t.id, m));
    grid.appendChild(card);
  }
}
function tryTheme(id) {
  G.tryTheme = id; syncScene();
  const bar = $('tryBar');
  if (!id) { bar.classList.remove('show'); return; }
  const t = CFG.themes.find(x => x.id === id);
  bar.textContent = '';
  const s = el('span'); s.textContent = 'Примерка: «' + t.name + '»'; bar.appendChild(s);
  const b1 = el('button', 'btn small gold'); b1.textContent = themeOwned(id) ? 'Применить' : 'Купить'; bar.appendChild(b1);
  const b2 = el('button', 'btn small wood'); b2.textContent = 'Снять'; bar.appendChild(b2);
  b1.onclick = () => themeOwned(id) ? applyTheme(id) : buyTheme(t);
  b2.onclick = () => { Sound.play('click'); tryTheme(null); };
  bar.classList.add('show');
  toast('Примерка — только у тебя, ничего не сохраняется', { icon: 'theme_' + id });
}
async function buyTheme(t, m) {
  if (t.donate) {
    await donate(t.donate, null);                     // тот же проверенный путь платежей, что и весь донат
  } else {
    if (G.me.coins < t.price.coins) return toast('Не хватает монет', { err: true, icon: 'coin' });
    if (!await confirmBox('Тема «' + esc(t.name) + '»', `Купить за <span class="coinv">${img('coin')}${fmtNum(t.price.coins)}</span>? Тема останется навсегда.`, 'Купить', 'gold')) return;
    try { const r = await api('/api/theme/buy', { id: t.id }); applyState(r.state); Sound.play('coins', { n: 4 }); }
    catch (e) { return oops(e); }
  }
  if (themeOwned(t.id)) { await applyTheme(t.id, m); confetti(80); }
  if (m && !m.closed) renderThemes(m);
}
async function applyTheme(id, m) {
  try {
    const r = await api('/api/theme/apply', { id });
    G.tryTheme = null; $('tryBar').classList.remove('show');
    applyState(r.state); Sound.play('unlock');
    toast('Тема применена — гости увидят её у тебя', { icon: 'theme_' + id });
    if (m && !m.closed) renderThemes(m);
  } catch (e) { oops(e); }
}

// ---------- табличка с названием фермы ----------
function openSign() {
  Sound.play('click');
  const own = G.mode === 'home', text = own ? (G.me.sign || '') : (G.visit.owner.sign || '');
  const m = modal(own ? 'Табличка фермы' : 'Ферма соседа', { width: 400 });
  const b = m.set('');
  const prev = el('div', 'sign-prev'); prev.textContent = text || (own ? 'Без названия' : 'Сосед ещё не придумал название'); b.appendChild(prev);
  if (!own) return;
  const inp = el('input'); inp.maxLength = CFG.signMax; inp.value = text; inp.placeholder = 'Название фермы (до ' + CFG.signMax + ' символов)';
  inp.className = 'sign-inp'; b.appendChild(inp);
  const cnt = el('div', 'note'); b.appendChild(cnt);
  const upd = () => { prev.textContent = inp.value || 'Без названия'; cnt.textContent = Array.from(inp.value).length + ' / ' + CFG.signMax + ' — гости и соседи увидят надпись на табличке у въезда'; };
  inp.oninput = upd; upd();
  const row = el('div'); row.style.cssText = 'text-align:center;margin-top:10px';
  const save = el('button', 'btn gold'); save.textContent = 'Сохранить'; row.appendChild(save); b.appendChild(row);
  save.onclick = async () => {
    try { const r = await api('/api/sign', { text: inp.value }); applyState(r.state); Sound.play('plant'); m.close(); toast('Табличка обновлена', { icon: 'sign_farm' }); tutorEvent('sign'); }
    catch (e) { oops(e); }
  };
  setTimeout(() => inp.focus(), 100);
}
