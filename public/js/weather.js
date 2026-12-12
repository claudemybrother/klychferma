'use strict';
// =====================================================================
//  ЭТАП 4 (клиент): погода (индикатор, прогноз, эффекты на карте) и бродячий торговец.
//  Погоду и товары выдаёт сервер — здесь только показ.
// =====================================================================
const WXC = () => CFG.wx;
const hhmm2 = ms => new Date(ms).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

// вызывается из applyState
let wxShown = null, merchantSeen = null;
function onWeatherState(st) {
  if (st.weather) {
    G.weather = st.weather;
    Eng.setWeather(st.weather.now.id);
    if (wxShown && wxShown !== st.weather.now.id) toast(`Погода: ${st.weather.now.name}. ${st.weather.now.desc}`, { icon: 'wx_' + st.weather.now.id, ms: 4000 });
    wxShown = st.weather.now.id;
  }
  if (st.merchant) {
    G.merchant = st.merchant;
    if (st.merchant.here && merchantSeen !== st.merchant.id) {
      if (merchantSeen !== null) toast(`Пришёл бродячий торговец! Он у домика до ${hhmm2(st.merchant.until)}`, { icon: 'merchant', ms: 4500 });
      merchantSeen = st.merchant.id;
    }
  }
  renderWxBtn();
}
function renderWxBtn() {
  let b = $('wxBtn');
  if (!b) {
    b = el('div'); b.id = 'wxBtn';
    $('hud').after(b);
    b.onclick = e => { const m = e.target.closest('[data-m]'); Sound.init(); if (m) openMerchant(); else openForecast(); };
  }
  const w = G.weather && G.weather.now;
  if (!w) { b.style.display = 'none'; return; }
  b.style.display = '';
  const mr = G.merchant && G.merchant.here;
  b.innerHTML = `<span class="wx-pill" title="Прогноз погоды">${img('wx_' + w.id)}<span class="wx-n"></span></span>${mr ? `<span class="wx-pill" data-m title="Бродячий торговец">${img('merchant')}<span class="wx-n"></span></span>` : ''}`;
  b.querySelector('.wx-n').textContent = w.name;
  if (mr) b.querySelector('[data-m] .wx-n').textContent = 'до ' + hhmm2(G.merchant.until);
}
function openForecast() {
  Sound.play('click');
  const W = G.weather; if (!W) return;
  const m = modal('Погода над огородами', { width: 420 });
  const b = m.set('');
  const row = (w, now) => {
    const li = el('div', 'li');
    li.innerHTML = `${img('wx_' + w.id, '', 'style="width:46px;height:46px;flex:none"')}<div class="grow"><b class="n"></b><small class="d"></small></div>`;
    li.querySelector('.n').textContent = now ? `Сейчас: ${w.name}` : `${hhmm2(w.from)}–${hhmm2(w.to)}: ${w.name}`;
    li.querySelector('.d').textContent = w.desc;
    if (now) li.style.background = '#fff2b8';
    return li;
  };
  const list = el('div', 'list'); list.appendChild(row(W.now, true));
  for (const f of W.forecast) list.appendChild(row(f, false));
  b.appendChild(list);
  const n = el('div', 'note'); n.style.textAlign = 'center';
  n.textContent = 'Погода одна на все фермы и меняется каждые ' + WXC().WEATHER.slotHours + ' ч. ' + (W.winter ? 'Сейчас зима — бывает снег.' : '');
  b.appendChild(n);
}

// ---------- бродячий торговец ----------
function giveText(g) {
  const out = [];
  for (const [id, n] of Object.entries(g.seeds || {})) out.push(`${SEED(id).name} ×${n}`);
  if (g.fert) out.push(`удобрение ×${g.fert}`);
  if (g.pick) out.push(`отмычки ×${g.pick}`);
  if (g.bait) out.push(`наживка ×${g.bait}`);
  if (g.gnomeHours) out.push(`гном на ${g.gnomeHours} ч`);
  if (g.keyRarity) out.push('случайный ' + CFG.rarity[g.keyRarity[0][0]].name.toLowerCase() + ' ключ');
  return out.join(', ');
}
const giveIcon = g => g.seeds ? seedSpr(Object.keys(g.seeds)[0]) : g.fert ? 'fert' : g.pick ? 'pick' : g.bait ? 'bobber' : g.gnomeHours ? 'gnome' : 'chest';
async function openMerchant() {
  Sound.play('click');
  let r; try { r = await api('/api/merchant'); } catch (e) { return oops(e); }
  G.merchant = r.merchant; renderWxBtn();
  const m = modal('Бродячий торговец', { width: 460 });
  const draw = () => {
    const M = G.merchant;
    if (!M.here) return m.set(`<div class="empty">${img('merchant')}Торговец ушёл. ${M.next ? 'Следующий раз — около ' + hhmm2(M.next) : ''}</div>`);
    const b = m.set(`<div class="reward" style="margin-bottom:6px">${img('merchant', '', 'style="width:70px;height:90px"')}</div><div class="note" style="text-align:center;margin:0 0 8px" data-h></div><div class="list" data-l></div>`);
    b.querySelector('[data-h]').textContent = `«Проездом, ненадолго! Только до ${hhmm2(M.until)}. Таких цен больше нигде нет — да и меня тоже.»`;
    const list = b.querySelector('[data-l]');
    for (const o of M.offers) {
      const li = el('div', 'li');
      li.innerHTML = `${img(giveIcon(o.give), '', 'style="width:44px;height:44px;flex:none"')}<div class="grow"><b class="n"></b><small class="d"></small></div>` +
        (o.left > 0 ? `<button class="btn small gold"><span class="coinv">${img('coin')}${o.price}</span></button>` : `<span class="note">куплено</span>`);
      li.querySelector('.n').textContent = o.label; li.querySelector('.d').textContent = giveText(o.give);
      const btn = li.querySelector('button');
      if (btn) btn.onclick = async () => {
        try { const x = await api('/api/merchant/buy', { idx: o.idx }); Sound.play('coins', { n: 2 }); applyState(x.state); showLoot('Покупка у торговца', { ...x, label: x.bought }); draw(); }
        catch (e) { oops(e); }
      };
      list.appendChild(li);
    }
  };
  draw();
}
// торговец стоит у тропинки рядом с домиком, пока он «здесь»
Extra.add(() => {
  if (G.mode !== 'home' || !G.merchant || !G.merchant.here) return [];
  const T = Eng.T, x = 4 * T + 2, y = 9 * T - 30;      // слева от тропинки, под табличкой
  return [{ ty: 9.9, z: 10 * T - 2, x, y, w: 60, h: 90, hit: { type: 'merchant' },
    extraDraw: (ctx, t, draw) => { draw('merchant', x, y + Math.sin(t / 500) * 1.5, 60, 78); } }];
});
TapHandlers.merchant = () => enqueue({ key: 'merchant', cells: [[4, 9]], icon: 'merchant', run: () => openMerchant() });
Eng.onThunder = () => Sound.play('thunder');
