'use strict';
// =====================================================================
//  ЭТАП 2 (клиент): «Похвастаться на стене?» и приглашения друзей по коду.
//  Пост публикуется ТОЛЬКО по нажатию игрока (VKAPI.makePost), текст выдаёт сервер.
// =====================================================================
const BRAG_TITLE = { legendary: 'Легендарный ключ!', epic: 'Эпический ключ!', level: 'Новый уровень!', lying: 'Ты нашёл лежавший ключ!', medal: 'Новая медаль!', farmweek: 'Ферма недели!' };
const bragSeen = new Set();
// за один раз предлагаем похвастаться только самым ярким событием — без череды окон
const BRAG_RANK = { legendary: 6, farmweek: 5, epic: 4, medal: 3, lying: 2, level: 1 };
function onBrags(list) {
  const best = (list || []).filter(o => !bragSeen.has(o.id)).sort((a, b) => (BRAG_RANK[b.event] || 0) - (BRAG_RANK[a.event] || 0)).slice(0, 1);
  for (const o of list || []) bragSeen.add(o.id);
  for (const o of best) {
    queueReward(done => {
      const icon = o.data && o.data.key && KEY[o.data.key] ? keySpr(o.data.key) : o.event === 'level' ? 'star' : o.event === 'farmweek' ? 'decor_cup' : o.event === 'medal' ? 'medal_gold' : 'app_icon';
      const m = modal(BRAG_TITLE[o.event] || 'Есть чем похвастаться', { width: 380, onClose: done, body: `<div class="reward">${img(icon, '', 'style="width:90px;height:90px"')}
        ${o.event === 'farmweek' ? `<p><b>Твоя ферма победила в неделе №${(o.data && o.data.n) || ''}!</b><br>Кубок с номером недели — на складе декора («Стройка»), титул «Ферма недели» — на ${CFG.farmweek.titleDays} дней, +${CFG.farmweek.reward.coins} монет.</p>` : ''}
        <p>Похвастаться на стене? Друзья увидят пост со ссылкой на игру.</p>
        <div style="display:flex;gap:8px;justify-content:center"><button class="btn wood" data-no>Не сейчас</button><button class="btn gold" data-yes>📣 Похвастаться</button></div></div>` });
      m.body.querySelector('[data-no]').onclick = () => { Sound.play('click'); m.close(); };
      m.body.querySelector('[data-yes]').onclick = async () => {
        Sound.play('click');
        try { const r = await api('/api/brag/use', { id: o.id }); m.close(); await postToWall(r.text); }
        catch (e) { oops(e); m.close(); }
      };
    });
  }
}
// Публикация: в Калтенте — через VKAPI.makePost (Калтент сам спросит подтверждение); вне — показать текст для копирования.
async function postToWall(text) {
  if (inKaltent()) {
    try { await VKAPI.makePost(text); toast('Пост на стене! Друзья увидят 🎉', { icon: 'app_icon' }); Sound.play('unlock'); }
    catch (e) { toast('Пост не опубликован', { err: true }); }
    return;
  }
  const m = modal('Текст поста', { width: 420 });
  const b = m.set('');
  const t = el('textarea', 'post-text'); t.value = text; t.readOnly = true; b.appendChild(t);
  const n = el('div', 'note'); n.textContent = 'Вне Калтента пост на стену не отправить — скопируй текст.'; b.appendChild(n);
  const row = el('div'); row.style.cssText = 'text-align:center;margin-top:8px'; const c = el('button', 'btn gold'); c.textContent = 'Скопировать'; row.appendChild(c); b.appendChild(row);
  c.onclick = () => copyText(text, t);
}
async function copyText(text, input) {
  try { await navigator.clipboard.writeText(text); toast('Скопировано!', { icon: 'tool_keyring' }); }
  catch (e) { if (input) { input.focus(); input.select(); document.execCommand && document.execCommand('copy'); toast('Выделено — нажми «Копировать»'); } }
}

// ---------- приглашения ----------
async function openInvite() {
  Sound.init(); Sound.play('click');
  const m = modal('Пригласить друзей', { width: 460, body: '<div class="empty">Ищем твой код…</div>' });
  try {
    const info = await api('/api/invite/info');
    const b = m.set('');
    const intro = el('p'); intro.style.cssText = 'text-align:center;font-weight:700;margin:0 0 8px';
    intro.textContent = `Друг вводит твой код при первом входе. Когда он дорастёт до ${info.rewardLevel} уровня — вы оба получите загадочное семя и уникальный декор «Ключ дружбы».`;
    b.appendChild(intro);
    const codeBox = el('div', 'inv-code'); codeBox.textContent = info.code; b.appendChild(codeBox);
    const row = el('div', 'inv-row');
    const bc = el('button', 'btn gold'); bc.textContent = 'Скопировать код'; bc.onclick = () => copyText(info.code);
    const bl = el('button', 'btn wood'); bl.textContent = 'Скопировать ссылку'; bl.onclick = () => copyText(`${info.link}  (код: ${info.code})`);
    const bp = el('button', 'btn purple'); bp.textContent = '📣 Пост с приглашением';
    bp.onclick = async () => { try { const r = await api('/api/invite/post'); await postToWall(r.text); } catch (e) { oops(e); } };
    row.append(bc, bl, bp); b.appendChild(row);
    const h = el('h3'); h.style.cssText = 'text-align:center;margin:14px 0 6px'; h.textContent = info.invited.length ? 'Приглашённые' : 'Пока никого — позови первого!'; b.appendChild(h);
    const list = el('div', 'list'); b.appendChild(list);
    for (const p of info.invited) {
      const li = el('div', 'li');
      li.innerHTML = avaHTML(p) + `<div class="grow"><div class="iv-n"></div><small></small><div class="cbar sm" style="margin:4px 0 0"><i style="width:${Math.min(100, p.level / info.rewardLevel * 100)}%;background:#59d35b"></i></div></div>`;
      li.querySelector('.iv-n').textContent = p.name;                       // имя — только как текст
      li.querySelector('small').textContent = p.rewarded ? '✔ награда получена' : `уровень ${p.level} из ${info.rewardLevel}`;
      list.appendChild(li);
    }
    if (info.canRedeem) b.appendChild(redeemBox(() => m.close()));
  } catch (e) { m.set(`<div class="empty">${esc(e.message)}</div>`); }
}
function redeemBox(onDone) {
  const box = el('div', 'inv-redeem');
  const t = el('div'); t.textContent = 'Тебя пригласил друг? Введи его код:'; box.appendChild(t);
  const inp = el('input', 'sign-inp'); inp.placeholder = 'КЛЮЧ-XXXXX'; inp.maxLength = 16; box.appendChild(inp);
  const go = el('button', 'btn'); go.textContent = 'Ввести код'; box.appendChild(go);
  go.onclick = async () => {
    try { const r = await api('/api/invite/redeem', { code: inp.value }); applyState(r.state); Sound.play('unlock'); toast(`Отлично! Тебя пригласил(а) ${r.inviter}. Дорасти до ${r.rewardLevel} уровня — и вы оба получите подарки`, { icon: 'decor_friendship', ms: 5000 }); store.set('kf_invite_asked', true); onDone && onDone(); }
    catch (e) { oops(e); }
  };
  return box;
}
// Новичку — один раз спросить про код друга (до обучения)
async function askInviteCode() {
  if (store.get('kf_invite_asked', false) || G.me.level >= CFG.social.INVITE.newbieMaxLevel) return false;
  let info; try { info = await api('/api/invite/info'); } catch (e) { return false; }
  if (!info.canRedeem) { store.set('kf_invite_asked', true); return false; }
  return new Promise(res => {
    const m = modal('Добро пожаловать!', { width: 400, onClose: () => { store.set('kf_invite_asked', true); res(true); } });
    const b = m.set('');
    const p = el('p'); p.style.cssText = 'text-align:center;font-weight:700'; p.textContent = 'Тебя позвал в игру друг? Введи его код — вы оба получите подарки. Нет кода — просто начинай играть!';
    b.appendChild(p); b.appendChild(redeemBox(() => m.close()));
    const skip = el('button', 'btn wood small'); skip.textContent = 'Нет кода — играть'; skip.style.cssText = 'display:block;margin:10px auto 0'; skip.onclick = () => m.close(); b.appendChild(skip);
  });
}
