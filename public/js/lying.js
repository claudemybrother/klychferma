'use strict';
// =====================================================================
//  ЭТАП 5 (клиент): «Лежал ключ». Опрос раз в 20 с, уведомление, ключ на карте, «кто первый».
// =====================================================================
const Lying = { events: [], seen: new Set() };
async function pollLying() {
  if (!G.me) return;
  try {
    const { events } = await api('/api/lying/active');
    Lying.events = events;
    for (const e of events) {
      if (Lying.seen.has(e.id)) continue;
      Lying.seen.add(e.id);
      notifyLying(e);
    }
    syncScene();
  } catch (e) {}
}
function notifyLying(e) {
  Sound.play('unlock');
  const box = el('div', 'lying-note', `${img('key_thatone')}<div><b>${e.mine ? 'На твоей ферме' : 'На ферме у ' + esc(e.ownerName)} лежал ключ!</b><br><small>Забирает тот, кто первым дойдёт</small></div><button class="btn gold small">Бежать!</button>`);
  $('app').appendChild(box);
  const close = () => { box.classList.add('out'); setTimeout(() => box.remove(), 300); };
  box.querySelector('button').onclick = async () => {
    Sound.play('click'); close();
    const here = (e.mine && G.mode === 'home') || (G.mode === 'visit' && G.visit.owner.id === e.owner);
    if (!here) { if (e.mine) await goHome(); else await visit(e.owner); }
    Eng.focus(e.x, e.y);
    TapHandlers.lyingkey({ ev: e });
  };
  setTimeout(close, 15000);
}
// ключ на карте текущей фермы
Extra.add(() => {
  const owner = G.mode === 'visit' ? G.visit && G.visit.owner.id : G.me && G.me.id;
  const T = Eng.T;
  return Lying.events.filter(e => e.owner === owner && e.expires > now()).map(e => ({
    ty: e.y, x: e.x * T, y: e.y * T - 40, w: T, h: T + 40, hit: { type: 'lyingkey', ev: e },
    extraDraw: (ctx, t, draw) => {
      const cx = e.x * T + 32, cy = e.y * T + 40;
      // столб света и искры — видно издалека
      const g = ctx.createLinearGradient(0, cy - 160, 0, cy);
      g.addColorStop(0, 'rgba(255,240,150,0)'); g.addColorStop(1, 'rgba(255,230,120,.55)');
      ctx.fillStyle = g; ctx.fillRect(cx - 14, cy - 160, 28, 160);
      ctx.save(); ctx.translate(cx, cy - 6 + Math.sin(t / 300) * 3); ctx.rotate(-0.9 + Math.sin(t / 700) * .1);
      ctx.shadowColor = 'rgba(255,215,80,.95)'; ctx.shadowBlur = 16;
      draw('key_thatone', -24, -24, 48, 48); ctx.restore();
      for (let i = 0; i < 3; i++) { const a = t / 400 + i * 2.1; draw('sparkle', cx + Math.cos(a) * 26 - 7, cy - 16 + Math.sin(a) * 14 - 7, 14, 14); }
    },
  }));
});
TapHandlers.lyingkey = hit => {
  const e = hit.ev;
  enqueue({ key: 'lyingkey:' + e.id, cells: [[e.x, e.y]], allowOn: true, icon: 'key_thatone', run: () => claimLying(e) });
};
async function claimLying(e) {
  try {
    const r = await api('/api/lying/claim', { id: e.id });
    G.me = r.me; renderHud();
    Lying.events = Lying.events.filter(x => x.id !== e.id); syncScene();
    const at = Eng.tileScreen(e.x, e.y);
    await revealKey({ key: r.key, rarity: r.rarity }, at, 56);
    if (r.thatOne) { confetti(200); toast('ТОТ САМЫЙ КЛЮЧ, КОТОРЫЙ ЛЕЖАЛ! Легенда!', { icon: 'key_thatone', ms: 6000 }); }
    else toast('Ключ твой: ' + KEY[r.key].name, { icon: keySpr(r.key), ms: 3500 });
    if (r.newKey) showNewKey(r.key);
    if (r.levelUp) showLevelUp(r.levelUp);
    poll(true);
  } catch (err) {
    oops(err);
    if (/быстрее|Опоздал|нет/.test(err.message)) { Lying.events = Lying.events.filter(x => x.id !== e.id); syncScene(); }
  }
}
setInterval(pollLying, 20000);
