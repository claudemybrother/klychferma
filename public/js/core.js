'use strict';
// =====================================================================
//  Ключевой огород — клиент. Только отображение и отправка действий:
//  вся логика, таймеры и деньги — на сервере.
// =====================================================================
const $ = id => document.getElementById(id);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
                set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };

let CFG = null, KEY = {};
const G = {
  me: null, plots: [], inv: {}, col: {}, lying: [], offset: 0,
  mode: 'home', visit: null, tool: 'hand', plantKey: null, neighbors: { friends: [], all: [] },
  busy: false, lastStateAt: 0,
};
const now = () => Date.now() + G.offset;
function centerOf(e) { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }

// ---------- ассеты ----------
const spr = n => 'assets/sprites/' + ((CFG && CFG.sprites[n]) || n + '.svg');
const img = (n, cls = '', extra = '') => `<img class="${cls}" src="${spr(n)}" alt="" draggable="false" ${extra}>`;
const keySpr = id => 'key_' + id;
const fmtNum = n => Math.round(n).toLocaleString('ru-RU');
function fmtDur(sec) {
  sec = Math.max(0, Math.round(sec));
  if (sec < 60) return sec + ' сек';
  const m = Math.round(sec / 60);
  if (m < 60) return m + ' мин';
  const h = Math.floor(m / 60), mm = m % 60;
  return h + ' ч' + (mm ? ' ' + mm + ' мин' : '');
}
function fmtLeft(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}` : `${m}:${String(ss).padStart(2, '0')}`;
}
const plural = (n, a, b, c) => { n = Math.abs(n) % 100; const n1 = n % 10; return n > 10 && n < 20 ? c : n1 > 1 && n1 < 5 ? b : n1 === 1 ? a : c; };

// ---------- сеть ----------
let TOKEN = store.get('kf_token', '');
const TZ = -new Date().getTimezoneOffset();
// Render отвечает 502/503/504, пока сервер просыпается или перезапускается после обновления —
// запрос до игры при этом не дошёл, поэтому его можно спокойно повторить (до ~70 с).
// Обрыв сети повторяем только для запросов, которые ничего не меняют (вход и состояние).
const RETRY_SAFE = new Set(['/api/state', '/api/login', '/api/weather', '/api/fish/state', '/api/merchant', '/api/invite/info']);
let onServerWait = null;          // показать «сервер просыпается…» (ставит загрузчик и игра)
async function api(path, body = {}) {
  let r, waited = 0;
  for (let i = 0; ; i++) {
    let netErr = false;
    try {
      r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + TOKEN }, body: JSON.stringify({ ...body, tz: TZ }) });
    } catch (e) { netErr = true; }
    const gateway = r && [502, 503, 504].includes(r.status) && !netErr;
    if (!(gateway || (netErr && RETRY_SAFE.has(path))) || waited > 70e3) break;
    const d = Math.min(8000, 1500 * (i + 1));
    if (onServerWait) onServerWait(true);
    await sleep(d); waited += d; r = null;
  }
  if (onServerWait) onServerWait(false);
  if (!r) throw Object.assign(new Error('Нет связи с сервером'), { net: true });
  if ([502, 503, 504].includes(r.status)) throw Object.assign(new Error('Сервер игры просыпается или обновляется — попробуй через минуту'), { status: r.status, net: true });
  let j = {}; try { j = await r.json(); } catch (e) {}
  if (r.status === 401 && path !== '/api/login') { TOKEN = ''; store.set('kf_token', ''); if (G.me) setTimeout(() => location.reload(), 1500); }
  if (!r.ok || j.ok === false) throw Object.assign(new Error(j.error || 'Ошибка ' + r.status), { status: r.status, data: j });
  // поводы похвастаться и награда за приглашение приходят с любым ответом
  if (j.brags && typeof onBrags === 'function') setTimeout(() => onBrags(j.brags), 1200);
  if (j.achievements && typeof onAchievements === 'function') setTimeout(() => onAchievements(j.achievements), 700);
  if (j.inviteReward) setTimeout(() => showLoot('Подарок за дружбу!', { seeds: j.inviteReward.reward.seeds, label: 'Приглашённый друг вырос — подарки обоим' }), 800);
  return j;
}

// ---------- Калтент (GameAPI.js) ----------
const inKaltent = () => typeof VKAPI !== 'undefined' && window.parent !== window && !!document.referrer;
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

// =====================================================================
//  ЗВУК: WebAudio-синтез; файл из /assets/sfx/<имя>.(ogg|mp3|wav) важнее
// =====================================================================
const Sound = {
  ctx: null, master: null, sfxGain: null, musGain: null, buffers: {},
  sfxOn: store.get('kf_sfx', true), musicOn: store.get('kf_music', true), musicTimer: null, musicNode: null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.9; this.master.connect(this.ctx.destination);
    this.sfxGain = this.ctx.createGain(); this.sfxGain.gain.value = 0.55; this.sfxGain.connect(this.master);
    this.musGain = this.ctx.createGain(); this.musGain.gain.value = 0; this.musGain.connect(this.master);
    for (const [name, file] of Object.entries(CFG.sfx || {})) {
      fetch('assets/sfx/' + file).then(r => r.arrayBuffer()).then(b => this.ctx.decodeAudioData(b)).then(buf => { this.buffers[name] = buf; if (name === 'music') this.startMusic(); }).catch(() => {});
    }
    this.startMusic();
  },
  play(name, opt = {}) {
    if (!this.sfxOn || !this.ctx) return;
    if (this.buffers[name]) { const s = this.ctx.createBufferSource(); s.buffer = this.buffers[name]; s.connect(this.sfxGain); s.start(); return; }
    try { (SYN[name] || SYN.click)(this.ctx, this.sfxGain, opt); } catch (e) {}
  },
  setSfx(on) { this.sfxOn = on; store.set('kf_sfx', on); updateSoundBtns(); },
  setMusic(on) { this.musicOn = on; store.set('kf_music', on); updateSoundBtns(); this.startMusic(); },
  startMusic() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.musGain.gain.cancelScheduledValues(t);
    this.musGain.gain.setTargetAtTime(this.musicOn ? 0.16 : 0, t, 0.4);
    if (!this.musicOn) return;
    if (this.buffers.music) {
      if (this.musicNode) return;
      if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; }
      const s = this.ctx.createBufferSource(); s.buffer = this.buffers.music; s.loop = true; s.connect(this.musGain); s.start(); this.musicNode = s; return;
    }
    if (this.musicTimer) return;
    Music.next = this.ctx.currentTime + 0.1;
    this.musicTimer = setInterval(() => Music.schedule(this.ctx, this.musGain), 120);
  },
};
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
function tone(ctx, dest, { f = 440, f2, type = 'sine', t = 0, d = 0.2, a = 0.005, v = 0.3, q }) {
  const o = ctx.createOscillator(), g = ctx.createGain(), t0 = ctx.currentTime + t;
  o.type = type; o.frequency.setValueAtTime(f, t0); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + d);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  o.connect(g); g.connect(dest); o.start(t0); o.stop(t0 + d + 0.05);
  return o;
}
let NOISE = null;
function noise(ctx, dest, { t = 0, d = 0.3, v = 0.3, type = 'bandpass', f = 1000, f2, q = 1 }) {
  if (!NOISE) { NOISE = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const ch = NOISE.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1; }
  const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain(), t0 = ctx.currentTime + t;
  s.buffer = NOISE; s.loop = true; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t0); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t0 + d);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  s.connect(fl); fl.connect(g); g.connect(dest); s.start(t0); s.stop(t0 + d + 0.05);
}
const SYN = {
  click: (c, d) => tone(c, d, { f: 900, f2: 1300, type: 'square', d: 0.06, v: 0.12 }),
  plant: (c, d) => { tone(c, d, { f: 170, f2: 55, type: 'sine', d: 0.22, v: 0.55 }); noise(c, d, { f: 600, type: 'lowpass', d: 0.15, v: 0.25 }); tone(c, d, { f: 520, f2: 780, type: 'triangle', t: 0.12, d: 0.12, v: 0.15 }); },
  water: (c, d) => { noise(c, d, { f: 2400, f2: 1200, d: 0.7, v: 0.16, q: 0.8 }); for (let i = 0; i < 6; i++) tone(c, d, { f: 1100 + Math.random() * 900, f2: 1800 + Math.random() * 600, t: 0.1 + i * 0.09, d: 0.07, v: 0.1 }); },
  harvest: (c, d) => [72, 76, 79, 84].forEach((m, i) => tone(c, d, { f: hz(m), type: 'triangle', t: i * 0.065, d: 0.22, v: 0.28 })),
  coins: (c, d, o) => { const n = clamp(o.n || 2, 1, 6); for (let i = 0; i < n; i++) { tone(c, d, { f: 1568, type: 'square', t: i * 0.07, d: 0.08, v: 0.07 }); tone(c, d, { f: 2093, type: 'square', t: i * 0.07 + 0.04, d: 0.16, v: 0.07 }); } },
  levelup: (c, d) => { [67, 72, 76, 79].forEach((m, i) => tone(c, d, { f: hz(m), type: 'square', t: i * 0.11, d: 0.16, v: 0.09 })); [72, 76, 79, 84].forEach(m => tone(c, d, { f: hz(m), type: 'triangle', t: 0.46, d: 0.9, v: 0.16 })); },
  unlock: (c, d) => { for (let i = 0; i < 8; i++) tone(c, d, { f: hz(79 + i * 2), type: 'sine', t: i * 0.05, d: 0.3, v: 0.12 }); },
  note: (c, d, o) => {           // скрипичный ключ: «скрипка» — пила + вибрато + фильтр
    const scale = [67, 69, 71, 74, 76, 79, 81], m = o.m || scale[Math.floor(Math.random() * scale.length)];
    const t0 = c.currentTime, osc = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), fl = c.createBiquadFilter(), g = c.createGain();
    osc.type = 'sawtooth'; osc.frequency.value = hz(m); lfo.frequency.value = 5.6; lg.gain.value = 5; lfo.connect(lg); lg.connect(osc.frequency);
    fl.type = 'lowpass'; fl.frequency.value = 2600; fl.Q.value = 2;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.22, t0 + 0.12); g.gain.setValueAtTime(0.22, t0 + 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.3);
    osc.connect(fl); fl.connect(g); g.connect(d); osc.start(t0); lfo.start(t0); osc.stop(t0 + 1.4); lfo.stop(t0 + 1.4);
  },
  steal: (c, d) => { noise(c, d, { type: 'highpass', f: 1200, f2: 5000, d: 0.28, v: 0.25 }); tone(c, d, { f: 500, f2: 1600, type: 'sine', d: 0.18, v: 0.16, t: 0.05 }); tone(c, d, { f: 1600, f2: 600, type: 'sine', d: 0.15, v: 0.12, t: 0.24 }); },
  error: (c, d) => { tone(c, d, { f: 220, f2: 150, type: 'square', d: 0.18, v: 0.1 }); tone(c, d, { f: 160, type: 'square', t: 0.12, d: 0.2, v: 0.08 }); },
  whoosh: (c, d) => noise(c, d, { f: 400, f2: 3000, d: 0.5, v: 0.2, q: 0.7 }),
  pop: (c, d) => tone(c, d, { f: 400, f2: 900, type: 'sine', d: 0.1, v: 0.2 }),
  thunder: (c, d) => { noise(c, d, { type: 'lowpass', f: 300, f2: 80, d: 2.2, v: 0.5 }); noise(c, d, { type: 'lowpass', f: 900, f2: 200, t: 0.05, d: 0.5, v: 0.25 }); },
  // мини-игры
  pin: (c, d) => tone(c, d, { f: 2400, f2: 1900, type: 'triangle', d: 0.03, v: 0.05 }),
  tremble: (c, d) => { for (let i = 0; i < 4; i++) tone(c, d, { f: 140 + Math.random() * 30, type: 'square', t: i * 0.035, d: 0.03, v: 0.05 }); },
  pinclick: (c, d) => { tone(c, d, { f: 3200, type: 'square', d: 0.015, v: 0.12 }); tone(c, d, { f: 1800, type: 'triangle', t: 0.02, d: 0.04, v: 0.08 }); },
  pinset: (c, d) => { tone(c, d, { f: 900, f2: 600, type: 'square', d: 0.05, v: 0.1 }); tone(c, d, { f: 1400, type: 'triangle', t: 0.05, d: 0.08, v: 0.08 }); },
  snap: (c, d) => { noise(c, d, { type: 'highpass', f: 3000, d: 0.08, v: 0.3 }); tone(c, d, { f: 700, f2: 200, type: 'square', d: 0.12, v: 0.1 }); },
  cast: (c, d) => { noise(c, d, { f: 3000, f2: 600, d: 0.35, v: 0.15, q: 0.6 }); noise(c, d, { type: 'lowpass', f: 900, t: 0.35, d: 0.25, v: 0.2 }); },
  bite: (c, d) => { noise(c, d, { type: 'lowpass', f: 700, d: 0.18, v: 0.3 }); tone(c, d, { f: 300, f2: 120, type: 'sine', d: 0.2, v: 0.2 }); },
  splash: (c, d) => { noise(c, d, { f: 1800, f2: 400, d: 0.5, v: 0.3, q: 0.5 }); for (let i = 0; i < 5; i++) tone(c, d, { f: 900 + Math.random() * 900, t: 0.1 + i * 0.07, d: 0.06, v: 0.08 }); },
  // шаги героя — по теме фермы (тихо)
  step: (c, d, o) => {
    const k = o.type || 'soft';
    if (k === 'soft') noise(c, d, { type: 'lowpass', f: 500, d: 0.07, v: 0.05 });
    else if (k === 'leaves') noise(c, d, { type: 'bandpass', f: 3000, f2: 1800, d: 0.09, v: 0.05, q: 0.6 });
    else if (k === 'asphalt') noise(c, d, { type: 'bandpass', f: 1400, d: 0.05, v: 0.07, q: 2 });
    else if (k === 'metal') tone(c, d, { f: 1700 + Math.random() * 300, type: 'triangle', d: 0.06, v: 0.04 });
    else if (k === 'blip') tone(c, d, { f: 220, f2: 180, type: 'square', d: 0.04, v: 0.03 });
    else if (k === 'stone') { noise(c, d, { type: 'lowpass', f: 900, d: 0.06, v: 0.06 }); tone(c, d, { f: 120, type: 'sine', d: 0.06, v: 0.05 }); }
  },
};
// Фоновая мелодия-луп: пентатоника, 92 bpm, тихо.
// Фоновая мелодия-луп: ноты, темп и тембр берутся из темы фермы (src/config/themes.js → music).
const Music = {
  next: 0, step: 0,
  schedule(ctx, dest) {
    const th = typeof Eng !== 'undefined' && Eng.theme && Eng.theme();
    const mu = (th && th.music) || { tempo: 92, wave: 'triangle', mel: [76, 0, 79, 76, 74, 0, 72, 0], bass: [48, 48, 55, 55] };
    const spb = 60 / mu.tempo / 2, L = mu.mel.length;
    while (this.next < ctx.currentTime + 0.4) {
      const t = this.next - ctx.currentTime, s = this.step % L, m = mu.mel[s];
      if (m) {
        tone(ctx, dest, { f: hz(m), type: mu.wave || 'triangle', t, d: spb * (mu.chip ? .9 : 1.8), v: mu.wave === 'square' ? 0.07 : 0.18, a: 0.01 });
        if (mu.chip && s % 2 === 0) tone(ctx, dest, { f: hz(m + 12), type: 'square', t: t + spb / 2, d: spb * .4, v: 0.04 });   // чиптюн-арпеджио
      }
      if (s % 4 === 0) { const bn = mu.bass[((s / 4) | 0) % mu.bass.length]; tone(ctx, dest, { f: hz(bn), type: mu.chip ? 'square' : 'sine', t, d: spb * (mu.drone ? 7.5 : 3.5), v: mu.chip ? 0.06 : 0.22 }); }
      if (mu.tick) noise(ctx, dest, { type: 'highpass', f: 5200, t, d: 0.025, v: s % 2 ? 0.05 : 0.09 });            // тиканье механизма
      else if (s % 2 === 1) noise(ctx, dest, { type: 'highpass', f: 7000, t, d: 0.04, v: mu.drone ? 0.015 : 0.04 });
      this.next += spb; this.step++;
    }
  },
};
function updateSoundBtns() {
  $('sndBtn').querySelector('img').src = spr(Sound.sfxOn ? 'sound_on' : 'sound_off');
  $('musBtn').querySelector('img').src = spr(Sound.musicOn ? 'music_on' : 'music_off');
}
document.addEventListener('pointerdown', () => Sound.init(), { capture: true });

// =====================================================================
//  ЭФФЕКТЫ («сочность»)
// =====================================================================
const fx = $('fx');
const ease = { out: t => 1 - Math.pow(1 - t, 3), inOut: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, back: t => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2) };
function tween(dur, fn, done) {
  if (REDUCED) dur = Math.min(dur, 120);
  const t0 = performance.now();
  return new Promise(res => {
    const f = t => { const k = clamp((t - t0) / dur, 0, 1); fn(k); if (k < 1) requestAnimationFrame(f); else { done && done(); res(); } };
    requestAnimationFrame(f);
  });
}
// полёт элемента по дуге из точки A в точку B (экранные координаты)
function fly(node, a, b, { dur = 750, arc = 140, s0 = 1, s1 = 0.5, rot = 0, delay = 0 } = {}) {
  node.classList.add('fly'); fx.appendChild(node);
  const w = node.offsetWidth, h = node.offsetHeight;
  node.style.transform = `translate(${a.x - w / 2}px, ${a.y - h / 2}px) scale(${s0})`;
  return sleep(delay).then(() => tween(dur, k => {
    const e = ease.inOut(k), x = a.x + (b.x - a.x) * e, y = a.y + (b.y - a.y) * e - Math.sin(Math.PI * e) * arc;
    node.style.transform = `translate(${x - w / 2}px, ${y - h / 2}px) scale(${s0 + (s1 - s0) * e}) rotate(${rot * e}deg)`;
  })).then(() => node.remove());
}
// всплывающее «+12» → летит к счётчику
function flyNumber(text, icon, from, target, delay = 0) {
  const n = el('div', 'fnum ot', `${text}${icon ? img(icon) : ''}`);
  return fly(n, from, centerOf(target), { dur: 900, arc: 90, s0: 1.15, s1: 0.7, delay }).then(() => bump(target));
}
function bump(plate) { plate.classList.remove('bump'); void plate.offsetWidth; plate.classList.add('bump'); }
function floatText(text, at, color = '#fff') {
  const n = el('div', 'fnum ot', esc(text)); n.style.color = color; n.style.fontSize = '17px'; fx.appendChild(n);
  n.style.left = '0'; n.style.top = '0';
  const w = n.offsetWidth;
  return tween(1100, k => { n.style.transform = `translate(${at.x - w / 2}px, ${at.y - 20 - k * 50}px)`; n.style.opacity = k < .7 ? 1 : 1 - (k - .7) / .3; }).then(() => n.remove());
}
// эффекты в мировых координатах (крепятся к грядке и масштабируются вместе со сценой)
function dust(plot, n = 8) {
  for (let i = 0; i < n; i++) {
    const d = el('div', 'dust'), s = 10 + Math.random() * 12, a = Math.PI * (0.05 + 0.9 * i / (n - 1));
    Object.assign(d.style, { left: 58 - s / 2 + 'px', top: 44 - s / 2 + 'px', width: s + 'px', height: s + 'px', zIndex: 8 });
    plot.appendChild(d);
    const dx = -Math.cos(a) * (36 + Math.random() * 24), dy = -Math.sin(a) * (14 + Math.random() * 14);
    tween(520, k => { const e = ease.out(k); d.style.transform = `translate(${dx * e}px, ${dy * e}px) scale(${1 + e})`; d.style.opacity = 1 - k; }).then(() => d.remove());
  }
}
function sparkleBurst(plot, n = 6) {
  for (let i = 0; i < n; i++) {
    const s = el('img', 'wfx'); s.src = spr('sparkle'); const sz = 16 + Math.random() * 14;
    Object.assign(s.style, { left: 58 - sz / 2 + 'px', top: 10 + 'px', width: sz + 'px', height: sz + 'px', zIndex: 9 });
    plot.appendChild(s);
    const a = Math.random() * Math.PI * 2, r = 30 + Math.random() * 30;
    tween(600, k => { const e = ease.out(k); s.style.transform = `translate(${Math.cos(a) * r * e}px, ${Math.sin(a) * r * e - 20 * e}px) rotate(${e * 180}deg) scale(${1 - k * .6})`; s.style.opacity = 1 - k * k; }).then(() => s.remove());
  }
}
async function plantAnim(plot) {
  const b = el('img', 'wfx'); b.src = spr('blank');
  Object.assign(b.style, { left: '34px', top: '0px', width: '48px', height: '48px', zIndex: 9 });
  plot.appendChild(b);
  await tween(420, k => { const y = -150 + 150 * (k < .75 ? ease.out(k / .75) : 1 - Math.sin((k - .75) / .25 * Math.PI) * .12); b.style.transform = `translateY(${y}px) rotate(${(1 - k) * 200}deg)`; });
  Sound.play('plant'); dust(plot);
  await tween(180, k => { b.style.transform = `translateY(${10 * k}px) scale(${1 - k}, ${1 - k * .4})`; b.style.opacity = 1 - k; });
  b.remove();
}
async function waterAnim(plot) {
  const can = el('img', 'wfx'); can.src = spr('tool_water');
  Object.assign(can.style, { left: '70px', top: '-70px', width: '64px', height: '64px', zIndex: 9, transformOrigin: '20% 80%' });
  plot.appendChild(can); Sound.play('water');
  await tween(260, k => { can.style.transform = `translateY(${(1 - ease.back(k)) * -30}px) scale(${.6 + .4 * k})`; can.style.opacity = k; });
  await tween(220, k => { can.style.transform = `rotate(${-38 * ease.out(k)}deg)`; });
  for (let i = 0; i < 10; i++) {
    const d = el('img', 'wfx'); d.src = spr('drop'); Object.assign(d.style, { left: 46 + Math.random() * 30 + 'px', top: '-30px', width: '12px', height: '16px', zIndex: 9 });
    plot.appendChild(d);
    const dx = -10 - Math.random() * 30, dly = i * 55;
    sleep(dly).then(() => tween(380, k => { d.style.transform = `translate(${dx * k}px, ${70 * k * k + 20 * k}px)`; d.style.opacity = k > .85 ? (1 - k) / .15 : 1; }).then(() => d.remove()));
  }
  await sleep(700);
  await tween(250, k => { can.style.transform = `rotate(${-38 * (1 - k)}deg) translateY(${-20 * k}px)`; can.style.opacity = 1 - k; });
  can.remove();
}
async function tiptoeThief(plot) {
  const t = el('img', 'wfx'); t.src = spr('thief');
  Object.assign(t.style, { left: '-90px', top: '-60px', width: '70px', height: '84px', zIndex: 10 }); plot.appendChild(t);
  await tween(1100, k => { const step = Math.abs(Math.sin(k * Math.PI * 5)); t.style.transform = `translate(${k * 110}px, ${-step * 10}px) rotate(${Math.sin(k * Math.PI * 5) * 6}deg)`; });
  Sound.play('steal');
  await tween(500, k => { t.style.transform = `translate(${110 - k * 200}px, ${-Math.abs(Math.sin(k * Math.PI * 6)) * 8}px) scaleX(-1)`; t.style.opacity = 1 - k; });
  t.remove();
}
// конфетти на canvas
function confetti(n = 140) {
  const c = $('confetti'), ctx = c.getContext('2d'); c.width = innerWidth; c.height = innerHeight;
  if (REDUCED) n = 20;
  const cols = ['#ffc531', '#ee5a43', '#46a6ff', '#59d35b', '#b46cff', '#ffffff'];
  const P = Array.from({ length: n }, () => ({ x: c.width / 2 + (Math.random() - .5) * 120, y: c.height * .42, vx: (Math.random() - .5) * 14, vy: -8 - Math.random() * 12, r: Math.random() * 6, w: 6 + Math.random() * 6, h: 4 + Math.random() * 6, c: cols[(Math.random() * cols.length) | 0], vr: (Math.random() - .5) * .4 }));
  const t0 = performance.now();
  const f = t => {
    ctx.clearRect(0, 0, c.width, c.height);
    for (const p of P) { p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2))); ctx.restore(); }
    if (t - t0 < 3200) requestAnimationFrame(f); else ctx.clearRect(0, 0, c.width, c.height);
  };
  requestAnimationFrame(f);
}

// =====================================================================
//  HUD
// =====================================================================
const shown = { coins: null, xp: null };
function rollNumber(node, from, to, dur = 700) {
  if (from === null || from === to) { node.textContent = fmtNum(to); return; }
  tween(dur, k => { node.textContent = fmtNum(from + (to - from) * ease.out(k)); });
}
function renderHud(opts = {}) {
  const me = G.me; if (!me) return;
  if (!opts.holdCoins) { rollNumber($('coins'), shown.coins, me.coins); shown.coins = me.coins; }
  if (!opts.holdXp) {
    $('lvl').textContent = me.level;
    const span = me.levelNext - me.levelStart, cur = me.xp - me.levelStart;
    $('xpbar').querySelector('b').style.width = clamp(cur / span * 100, 0, 100) + '%';
    $('xptext').textContent = `${fmtNum(cur)} / ${fmtNum(span)}`;
    shown.xp = me.xp;
  }
  const mb = $('mailBtn'); if (mb) { mb.style.display = G.mode === 'home' ? '' : 'none'; const n = me.unread + (G.extra ? G.extra.trades : 0), b = mb.querySelector('.badge'); b.style.display = n ? 'flex' : 'none'; b.textContent = n; }
}

// ---------- тосты ----------
function toast(text, { err = false, icon = null, ms = 2600 } = {}) {
  const t = el('div', 'toast' + (err ? ' err' : ''), (icon ? img(icon) : '') + `<span>${esc(text)}</span>`);
  $('toasts').appendChild(t);
  if (err) Sound.play('error');
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, ms);
  while ($('toasts').children.length > 3) $('toasts').firstElementChild.remove();
}
const oops = e => toast(e.message || String(e), { err: true });

// =====================================================================
//  ОКНА
// =====================================================================
const modalStack = [];
function modal(title, { body = '', tabs = null, onTab = null, cls = '', closable = true, onClose = null, width } = {}) {
  const scrim = el('div', 'scrim');
  const win = el('div', 'win ' + cls);
  if (width) win.style.width = `min(${width}px, 100%)`;
  win.innerHTML = `<div class="win-head ot">${esc(title)}</div>${closable ? `<button class="win-x">${img('close')}</button>` : ''}` +
    (tabs ? `<div class="tabs">${tabs.map((t, i) => `<button class="tab${i ? '' : ' on'}" data-t="${t[0]}">${esc(t[1])}</button>`).join('')}</div>` : '') + `<div class="win-body"></div>`;
  scrim.appendChild(win); $('modals').appendChild(scrim);
  const m = { scrim, win, body: win.querySelector('.win-body'), tab: tabs ? tabs[0][0] : null,
    close() { if (m.closed) return; m.closed = true; win.classList.add('out'); scrim.style.transition = 'opacity .18s'; scrim.style.opacity = 0; setTimeout(() => scrim.remove(), 180); modalStack.splice(modalStack.indexOf(m), 1); onClose && onClose(); },
    set(html) { m.body.innerHTML = html; return m.body; } };
  if (typeof body === 'string') m.body.innerHTML = body; else if (body) m.body.appendChild(body);
  if (closable) { win.querySelector('.win-x').onclick = () => { Sound.play('click'); m.close(); }; scrim.addEventListener('click', e => { if (e.target === scrim) m.close(); }); }
  if (tabs) win.querySelectorAll('.tab').forEach(b => b.onclick = () => {
    Sound.play('click'); win.querySelectorAll('.tab').forEach(x => x.classList.toggle('on', x === b)); m.tab = b.dataset.t; onTab && onTab(m.tab, m);
  });
  modalStack.push(m);
  Sound.play('pop');
  if (tabs && onTab) onTab(m.tab, m);
  return m;
}
function confirmBox(title, html, okText = 'Да', okCls = '') {
  return new Promise(res => {
    const m = modal(title, { body: `<div style="text-align:center;font-weight:700;padding:4px 4px 12px">${html}</div><div class="row" style="display:flex;gap:10px;justify-content:center"><button class="btn red" data-a="no">Отмена</button><button class="btn ${okCls}" data-a="yes">${okText}</button></div>`, width: 380, onClose: () => res(false) });
    m.body.querySelector('[data-a=yes]').onclick = () => { res(true); m.close(); };
    m.body.querySelector('[data-a=no]').onclick = () => { res(false); m.close(); };
  });
}
// очередь наград: новый уровень, новый ключ — по одной
const rewardQueue = []; let rewardOpen = false;
function queueReward(fn) { rewardQueue.push(fn); if (!rewardOpen) nextReward(); }
function nextReward() {
  const fn = rewardQueue.shift(); if (!fn) { rewardOpen = false; return; }
  rewardOpen = true; fn(() => setTimeout(nextReward, 250));
}
function showLevelUp(lv) {
  queueReward(done => {
    Sound.play('levelup'); confetti();
    const unl = (lv.unlocked || []).map(id => SEED(id)).filter(Boolean);
    const m = modal('Новый уровень!', { width: 400, onClose: done, body:
      `<div class="reward"><div class="hero">${img('rays', 'rays')}${img('star', 'main')}<div class="lvbig ot">${lv.level}</div></div>
       <h2>Уровень ${lv.level}</h2>${unl.length ? `<p>Открыты новые семена:</p><div class="unl">${unl.map(sd => `<div title="${esc(sd.name)}">${img(seedSpr(sd.id))}</div>`).join('')}</div>` : '<p>Дед Кузьмич тобой гордится!</p>'}
       <button class="btn gold big" data-ok>Ура!</button></div>` });
    m.body.querySelector('[data-ok]').onclick = () => m.close();
  });
}
function showNewKey(id, extra = '') {
  const k = KEY[id]; if (!k) return;
  queueReward(done => {
    Sound.play('unlock'); if (k.rarity !== 'common') confetti(80);
    const r = CFG.rarity[k.rarity];
    const m = modal('Новый ключ в связке!', { width: 400, onClose: done, body:
      `<div class="reward"><div class="hero">${img('rays', 'rays')}${img(keySpr(k.id), 'main ' + (k.rarity !== 'common' ? 'glow-' + k.rarity : ''))}</div>
       <span class="rar" style="background:${r.color || '#9a8a74'}">${esc(r.name)}</span>
       <h2>${esc(k.name)}</h2><p>${esc(k.desc)}</p>${extra}<button class="btn gold big" data-ok>В связку!</button></div>` });
    m.body.querySelector('[data-ok]').onclick = () => m.close();
  });
}

