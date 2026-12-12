'use strict';
// =====================================================================
//  ЭТАП 3 (клиент): взлом замка отмычкой и рыбалка на Пруду-роднике.
//  Клиент ничего не решает: высоты штифтов, поклёвку и улов знает только сервер.
// =====================================================================
const MINI = () => CFG.mini;
const JUNK = id => (CFG.mini.JUNK || {})[id];

// ---------- лут мини-игр в общем окне награды ----------
const _lootItems = lootItems;
lootItems = g => {
  const out = _lootItems(g);
  if (g && g.junk) out.push([JUNK(g.junk).icon, JUNK(g.junk).name]);
  return out;
};

// ---------- сундук: ключ или отмычка ----------
async function chestChoice(c) {
  const hasKey = ['', ':rusty', ':sharp'].some(v => (G.inv['key:' + c.lock + v] || 0) > 0), picks = G.inv.pick || 0;
  if (hasKey && !picks) return openChestWithKey(c);
  if (!hasKey && !picks) { Sound.play('error'); return toast(`Замок под «${KEY[c.lock].name}». Нет ключа — вырасти его или взломай отмычкой (магазин → Семена)`, { icon: keySpr(c.lock), ms: 4000 }); }
  if (!hasKey) return openLockpick(c);
  const m = modal('Сундук', { width: 380 });
  const b = m.set(`<div class="reward">${img('chest', '', 'style="width:80px;height:72px"')}<p></p>
    <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><button class="btn gold" data-k>${img(keySpr(c.lock), '', 'style="width:22px;height:22px;vertical-align:-5px"')} Открыть ключом</button><button class="btn purple" data-p>${img('pick', '', 'style="width:22px;height:22px;vertical-align:-5px"')} Взломать</button></div></div>`);
  b.querySelector('p').textContent = `Замок под «${KEY[c.lock].name}». Отмычек: ${picks}.`;
  b.querySelector('[data-k]').onclick = () => { m.close(); openChestWithKey(c); };
  b.querySelector('[data-p]').onclick = () => { m.close(); openLockpick(c); };
}
async function openChestWithKey(c) {
  const r = await api('/api/chest/open', { id: c.id });
  const a = Eng.anchor(c.x, c.y); sparkleBurst(a, 12); dust(a, 6);
  applyState(r.state);
  showLoot('Сундук открыт!', r);
}

// ---------- взлом ----------
// Штифты двигаются вверх-вниз (стрелки, колесо мыши, перетаскивание пальцем). Каждый ход идёт на сервер,
// в ответ — дрожь (рядом с верной высотой) и иногда тихий щелчок (точно). «Зафиксировать» — проверка.
let LP = null;
async function openLockpick(c) {
  Sound.init();
  let r; try { r = await api('/api/lock/start', { chest: c.id }); } catch (e) { return oops(e); }
  const L = r.lock, H = L.heights;
  const m = modal('Взлом замка', { width: 520, onClose: () => { if (LP && !LP.done) api('/api/lock/quit', { id: L.id }).catch(() => {}); clearInterval(LP && LP.tick); LP = null; } });
  LP = { id: L.id, chest: c, pos: L.pos.slice(), set: L.set.slice(), busy: Promise.resolve(), picks: r.lock.picks, until: Date.now() + L.timeLeft * 1e3, moves: L.movesLeft, done: false, m };
  const b = m.set(`<div class="lp-top"><span class="lp-t">⏱ <b data-time></b></span><span>ходов: <b data-moves></b></span><span>${img('pick', '', 'style="width:22px;height:22px;vertical-align:-5px"')} <b data-picks></b></span></div>
    <div class="lp-lock"><div class="lp-pins">${L.pos.map((_, i) => `<div class="lp-col" data-i="${i}"><button class="lp-arr" data-up>▲</button><div class="lp-shaft">${Array.from({ length: H }, (_, k) => `<i style="bottom:${(k + 1) / (H + 1) * 100}%"></i>`).join('')}<div class="lp-pin"></div></div><button class="lp-arr" data-down>▼</button><button class="btn small lp-set" data-set>Фикс</button></div>`).join('')}</div></div>
    <div class="lp-msg" data-msg></div>`);
  const msg = t => { b.querySelector('[data-msg]').textContent = t; };
  const upd = () => {
    b.querySelector('[data-time]').textContent = Math.max(0, Math.ceil((LP.until - Date.now()) / 1e3)) + ' с';
    b.querySelector('[data-moves]').textContent = LP.moves;
    b.querySelector('[data-picks]').textContent = LP.picks;
    b.querySelectorAll('.lp-col').forEach(col => {
      const i = +col.dataset.i, pin = col.querySelector('.lp-pin');
      pin.style.bottom = `calc(${LP.pos[i] / (H + 1) * 100}% - 4px)`;
      col.classList.toggle('ok', !!LP.set[i]);
    });
  };
  LP.tick = setInterval(() => { if (!LP) return; upd(); if (Date.now() > LP.until + 500 && !LP.done) { LP.done = true; msg('Время вышло — замок заело. Сундук никуда не делся, попробуй ещё раз.'); Sound.play('error'); } }, 250);
  // ходы — строго по очереди
  const send = (path, body) => (LP.busy = LP.busy.then(() => api(path, { id: L.id, ...body })).catch(e => { if (LP) { LP.done = true; msg(e.message); } throw e; }));
  const move = (i, h) => {
    if (!LP || LP.done || LP.set[i]) return;
    h = clamp(h, 0, H); if (h === LP.pos[i]) return;
    LP.pos[i] = h; Sound.play('pin'); upd();
    send('/api/lock/move', { pin: i, h }).then(res => {
      if (!LP) return;
      if (res.over) { LP.done = true; msg(res.text); Sound.play('error'); return; }
      LP.moves = res.lock.movesLeft; LP.until = Date.now() + res.lock.timeLeft * 1e3;
      const col = b.querySelector(`.lp-col[data-i="${i}"]`);
      if (res.tremble) { col.classList.remove('shake'); void col.offsetWidth; col.classList.add('shake'); Sound.play('tremble'); }
      if (res.click) { Sound.play('pinclick'); const s = el('div', 'lp-click'); s.textContent = 'щёлк'; col.appendChild(s); setTimeout(() => s.remove(), 700); }
      upd();
    }).catch(() => {});
  };
  const fix = i => {
    if (!LP || LP.done || LP.set[i]) return;
    send('/api/lock/set', { pin: i }).then(res => {
      if (!LP) return;
      if (res.state) applyState(res.state);
      if (res.won) {
        LP.done = true; LP.set = LP.set.map(() => 1); upd(); Sound.play('unlock'); confetti(40);
        setTimeout(() => { m.close(); const a = Eng.anchor(c.x, c.y); sparkleBurst(a, 14); showLoot('Замок взломан!', res.loot); tutorEvent && tutorEvent('lockpick'); }, 500);
        return;
      }
      if (res.over && !res.broke) { LP.done = true; msg(res.text); Sound.play('error'); return; }
      if (res.ok) { LP.set[i] = 1; Sound.play('pinset'); msg('Есть! Штифт встал на место.'); }
      else {
        LP.pos[i] = 0; LP.picks = res.picks;
        if (res.broke) { Sound.play('snap'); msg(res.over ? 'Хрусь! Последняя отмычка сломалась.' : 'Хрусь! Отмычка сломалась — взял новую. Штифт упал вниз.'); }
        else { Sound.play('error'); msg('Мимо — штифт упал вниз.'); }
        if (res.over) LP.done = true;
      }
      if (res.lock) { LP.moves = res.lock.movesLeft; LP.until = Date.now() + res.lock.timeLeft * 1e3; }
      upd();
    }).catch(() => {});
  };
  b.querySelectorAll('.lp-col').forEach(col => {
    const i = +col.dataset.i, shaft = col.querySelector('.lp-shaft');
    col.querySelector('[data-up]').onclick = () => move(i, LP.pos[i] + 1);
    col.querySelector('[data-down]').onclick = () => move(i, LP.pos[i] - 1);
    col.querySelector('[data-set]').onclick = () => fix(i);
    shaft.addEventListener('wheel', e => { e.preventDefault(); move(i, LP.pos[i] + (e.deltaY < 0 ? 1 : -1)); }, { passive: false });
    // перетаскивание (мышь и палец): высота по положению указателя в шахте
    let drag = false;
    const at = e => { const rc = shaft.getBoundingClientRect(); return Math.round((1 - (e.clientY - rc.top) / rc.height) * (H + 1)); };
    shaft.addEventListener('pointerdown', e => { drag = true; shaft.setPointerCapture(e.pointerId); move(i, at(e)); });
    shaft.addEventListener('pointermove', e => { if (drag) move(i, at(e)); });
    shaft.addEventListener('pointerup', () => { drag = false; });
  });
  upd();
  // короткое обучение — один раз
  if (!store.get('kf_lp_help', false)) {
    store.set('kf_lp_help', true);
    msg('Двигай штифты ▲▼ (или тяни пальцем). Задрожал — ты рядом, щёлкнул — точно. Тогда жми «Фикс». Ошибёшься — штифт упадёт, а отмычка может сломаться.');
  } else msg('Найди высоту каждого штифта и зафиксируй.');
}

// ---------- рыбалка ----------
ObjectActions.fish = () => openFishing();
async function openFishing() {
  Sound.init(); Sound.play('click');
  if (!(G.me.zones || []).includes(MINI().FISHING.zone)) return toast('Сначала открой Пруд-родник', { icon: 'fish_spot' });
  let f; try { f = await api('/api/fish/state'); } catch (e) { return oops(e); }
  const m = modal('Рыбалка на Пруду-роднике', { width: 460, onClose: () => { clearTimeout(F.t1); clearTimeout(F.t2); clearInterval(F.ti); } });
  const F = { cast: null, phase: 'idle', t1: 0, t2: 0 };
  const b = m.set(`<div class="fs-top"><span>наживка: <b data-bait></b></span><span data-next></span><span>улов: <b data-caught></b></span></div>
    <div class="fs-scene" data-scene><div class="fs-water"></div><div class="fs-bob" data-bob>${img('bobber')}</div><div class="fs-big" data-big></div></div>
    <div style="text-align:center;margin-top:10px"><button class="btn gold big" data-act>Забросить</button></div>
    <div class="note" data-msg style="text-align:center"></div>`);
  const act = b.querySelector('[data-act]'), scene = b.querySelector('[data-scene]'), bob = b.querySelector('[data-bob]'), big = b.querySelector('[data-big]');
  const msg = t => { b.querySelector('[data-msg]').textContent = t; };
  const showF = () => {
    b.querySelector('[data-bait]').textContent = `${f.bait}/${f.baitMax}`;
    b.querySelector('[data-caught]').textContent = f.caught;
    b.querySelector('[data-next]').textContent = f.nextBait ? `+1 через ${fmtLeft(f.nextBait - Date.now())}` : '';
  };
  F.ti = setInterval(showF, 1000);
  const setPhase = ph => {
    F.phase = ph; scene.className = 'fs-scene ' + ph;
    act.textContent = ph === 'idle' ? 'Забросить' : ph === 'wait' ? 'Ждём…' : ph === 'bite' ? 'Подсечь!' : '…';
    act.classList.toggle('off', ph === 'wait' || ph === 'busy');
    big.textContent = ph === 'bite' ? 'КЛЮЁТ!' : '';
  };
  const cast = async () => {
    try {
      setPhase('busy');
      const r = await api('/api/fish/cast');
      f = r.fish; F.cast = r.cast; showF(); Sound.play('cast'); setPhase('wait'); msg('Тихо… ждём поклёвку. Подсекай, когда поплавок нырнёт!');
      F.t1 = setTimeout(() => { if (F.phase !== 'wait') return; setPhase('bite'); Sound.play('bite'); if (navigator.vibrate) navigator.vibrate(80);
        F.t2 = setTimeout(() => { if (F.phase === 'bite') hook(); }, MINI().FISHING.hookMs[1] + MINI().FISHING.lagMs); }, r.cast.biteIn);
    } catch (e) { setPhase('idle'); oops(e); }
  };
  const hook = async () => {
    if (!F.cast) return;
    const id = F.cast.id; F.cast = null; clearTimeout(F.t1); clearTimeout(F.t2); setPhase('busy');
    try {
      const r = await api('/api/fish/hook', { id });
      f = r.fish; showF(); applyState(r.state);
      if (r.caught) {
        Sound.play('splash'); setPhase('idle');
        const L = r.loot, name = L.key ? KEY[L.key].name : L.junk ? JUNK(L.junk).name : null;
        msg(L.junk ? `Вытащил: ${name}. Ну хоть не пустой крючок.` : L.key ? `Ого! ${name}!` : 'Есть улов!');
        if (L.key || L.junk || L.coins || L.seeds) showLoot(L.key ? 'Водяной ключ!' : 'Улов', L, { sound: L.key ? 'unlock' : 'pop' });
      } else { Sound.play('error'); setPhase('idle'); msg(r.text); }
    } catch (e) { setPhase('idle'); oops(e); }
  };
  act.onclick = () => { if (F.phase === 'idle') cast(); else if (F.phase === 'bite') hook(); };
  // подсекать можно и тапом по воде; тап до поклёвки — рано (решит сервер)
  scene.addEventListener('pointerdown', () => { if (F.phase === 'bite' || F.phase === 'wait') hook(); });
  setPhase('idle'); showF();
  msg('Забрось удочку. В пруду водятся особые «водяные» ключи — из семян они не растут.');
}

// ---------- склад: отмычки и хлам ----------
function junkListHTML() {
  const junk = Object.entries(G.inv).filter(([k, n]) => k.startsWith('junk:') && n > 0);
  const picks = G.inv.pick || 0;
  if (!junk.length && !picks) return '';
  return `<h3 style="margin:16px 0 8px;text-align:center">Всякое</h3><div class="list">${picks ? `<div class="li">${img('pick', '', 'style="width:40px;height:40px;flex:none"')}<div class="grow">Отмычка ×${picks}<small>взламывает сундуки без ключа</small></div></div>` : ''}${junk.map(([k, n]) => {
    const j = JUNK(k.slice(5)); return `<div class="li">${img(j.icon, '', 'style="width:40px;height:40px;flex:none"')}<div class="grow">${esc(j.name)} ×${n}<small>по <span class="coinv">${img('coin')}${j.sell}</span> · или в мастерскую на отмычки</small></div><button class="btn small" data-junk="${k.slice(5)}">Продать все</button></div>`;
  }).join('')}</div>`;
}
async function sellJunk(id, m) {
  try { const r = await api('/api/junk/sell', { id }); Sound.play('coins', { n: 1 }); applyState(r.state); toast(`+${r.coins} монет за хлам`, { icon: 'coin' }); if (m) renderCollection('store', m); } catch (e) { oops(e); }
}
async function buyPick(n, m) {
  try { const r = await api('/api/pick/buy', { n }); Sound.play('coins', { n: 2 }); applyState(r.state); toast(`Отмычек: ${r.picks}`, { icon: 'pick' }); if (m) renderShop('seeds', m); } catch (e) { oops(e); }
}
async function craftPick(m) {
  try { const r = await api('/api/pick/craft'); Sound.play('plant'); applyState(r.state); toast(`Готова отмычка! Всего: ${r.picks}`, { icon: 'pick' }); if (m) renderWorkshop('smelt', m); } catch (e) { oops(e); }
}
