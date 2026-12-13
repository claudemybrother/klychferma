'use strict';
// =====================================================================
//  ДВИЖОК СЦЕНЫ: свой Canvas 2D (без Phaser — см. README «Почему свой движок»).
//  • земля рисуется кусками 8×8 тайлов в кэш-канвасы (перерисовка только при смене фермы/зума);
//  • SVG-спрайты растрируются один раз под текущий масштаб (бакеты), дальше — drawImage;
//  • рисуется только видимое; объекты сортируются по глубине (y);
//  • DOM-слой #overlay повторяет камеру — в нём живут «сочные» эффекты (пыль, капли, лейка).
// =====================================================================
const Eng = (() => {
  const T = 64, CH = 8;                         // тайл и размер куска земли (в тайлах)
  let M = null;                                  // карта из CFG.map
  const canvas = document.createElement('canvas'); canvas.id = 'scene';
  const ctx = canvas.getContext('2d');
  const overlay = el('div'); overlay.id = 'overlay';
  let VW = 0, VH = 0, DPR = 1;
  const cam = { x: 0, y: 0, z: 1, manual: false };
  const IM = {};                                 // имя спрайта → Image
  const cache = new Map();                       // растр спрайтов
  let chunks = new Map(), chunkBucket = 0;
  let farm = { plots: [], decor: [], parcels: [], zones: ['garden'], lying: [], extra: [] };
  let hits = [];
  const UI = [];                                  // отложенные подписи/полоски/значки — рисуются последними                                  // хит-боксы, собранные при отрисовке (для тапов)
  const hero = { x: 0, y: 0, dir: 'd', flip: false, moving: false, path: [], t: 0, costume: 'default', work: 0, onArrive: null };
  const keys = new Set();
  let tod = 'day', last = performance.now(), running = false;
  const api = { onTap: null, marks: [], ghost: null, hover: null, buildMode: false };

  // ---------- спрайты ----------
  function loadImages(names) { for (const n of names) { const i = new Image(); i.src = spr(n); IM[n] = i; } }
  // ТЕМА: спрайт с тем же именем из assets/themes/<id>/ подменяет обычный
  let TH = null, THA = {};
  const R = name => THA[name] ? 'th/' + TH.id + '/' + name : name;
  function loadTheme(id) {
    TH = (CFG.themes || []).find(t => t.id === id) || (CFG.themes || [])[0] || null;
    THA = TH ? (CFG.themeAssets || {})[TH.id] || {} : {};
    for (const [n, file] of Object.entries(THA)) { const k = 'th/' + TH.id + '/' + n; if (!IM[k]) { const i = new Image(); i.onload = () => { cache.clear(); chunks = new Map(); }; i.src = 'assets/themes/' + TH.id + '/' + file; IM[k] = i; } }
  }
  const pixel = () => !!(TH && TH.pixel);
  const bucketOf = s => { if (pixel()) return 0.38; for (const b of [0.5, 0.75, 1, 1.5, 2, 3]) if (s <= b) return b; return 3; };
  function bmp(name, w, h) {
    name = R(name);
    const im = IM[name]; if (!im || !im.complete || !im.naturalWidth) return null;
    const s = bucketOf(cam.z * DPR), key = name + '|' + w + '|' + h + '|' + s;
    let c = cache.get(key);
    if (!c) {
      c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w * s)); c.height = Math.max(1, Math.ceil(h * s));
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      cache.set(key, c);
      if (cache.size > 900) cache.delete(cache.keys().next().value);
    }
    return c;
  }
  const aspect = name => { const im = IM[R(name)]; return im && im.naturalWidth ? im.naturalHeight / im.naturalWidth : 1; };
  function draw(name, x, y, w, h, flip) {     // x,y — левый верх в мировых координатах
    const b = bmp(name, w, h); if (!b) return;
    if (flip) { ctx.save(); ctx.translate(x + w, y); ctx.scale(-1, 1); ctx.drawImage(b, 0, 0, w, h); ctx.restore(); }
    else ctx.drawImage(b, x, y, w, h);
  }

  // ---------- карта и проходимость ----------
  const tile = (x, y) => (x < 0 || y < 0 || x >= M.W || y >= M.H) ? 'T' : M.rows[y][x];
  const zoneAt = (x, y) => { const z = M.zones.find(z => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h); return z ? z.id : null; };
  const parcelAt = (x, y) => { const g = M.garden, cx = Math.floor((x - g.x0) / g.pw), cy = Math.floor((y - g.y0) / g.ph); return (x < g.x0 || y < g.y0 || cx >= g.cols || cy >= g.rows) ? -1 : cy * g.cols + cx; };
  const zoneOpen = (x, y) => { const z = zoneAt(x, y); return z === null || farm.zones.includes(z); };
  let blocked = new Set();                         // тайлы, занятые декором (непроходимым)
  function rebuildBlocked() {
    blocked = new Set();
    for (const d of farm.decor) { const it = decorItem(d.item); if (!it || it.walk) continue; for (const [x, y] of footprint(it, d.x, d.y, d.rot)) blocked.add(x + ',' + y); }
  }
  const walkable = (x, y) => '.=p'.includes(tile(x, y)) && zoneOpen(x, y) && !blocked.has(x + ',' + y);
  const decorItem = id => CFG.decor.find(d => d.id === String(id || '').split(':')[0]);    // «cup:57» → кубок
  function footprint(it, x, y, rot) { const [w, h] = rot % 2 ? [it.h, it.w] : [it.w, it.h]; const o = []; for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) o.push([i, j]); return o; }

  // A* по тайлам (4 направления). goals — Set строк "x,y".
  function findPath(sx, sy, goals) {
    if (goals.has(sx + ',' + sy)) return [];
    const gl = [...goals].map(s => s.split(',').map(Number));
    const h = (x, y) => Math.min(...gl.map(([gx, gy]) => Math.abs(gx - x) + Math.abs(gy - y)));
    const open = [[h(sx, sy), 0, sx, sy]], came = new Map(), g = new Map([[sx + ',' + sy, 0]]);
    let n = 0;
    while (open.length && n++ < 6000) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
      const [, gc, x, y] = open.splice(bi, 1)[0], k = x + ',' + y;
      if (goals.has(k)) { const path = []; let c = k; while (c !== sx + ',' + sy) { path.unshift(c.split(',').map(Number)); c = came.get(c); } return path; }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, nk = nx + ',' + ny;
        if (!walkable(nx, ny) && !goals.has(nk)) continue;
        if (!walkable(nx, ny)) continue;
        const ng = gc + 1;
        if (ng < (g.get(nk) ?? Infinity)) { g.set(nk, ng); came.set(nk, k); open.push([ng + h(nx, ny), ng, nx, ny]); }
      }
    }
    return null;
  }
  const heroTile = () => [Math.floor(hero.x / T), Math.floor(hero.y / T)];
  // Идти к тайлам-целям: к соседним с объектом (или на сам объект, если рядом нельзя встать)
  function goalsAround(cells, allowOn) {
    const goals = new Set(), on = new Set(cells.map(([x, y]) => x + ',' + y));
    for (const [x, y] of cells) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (x + dx) + ',' + (y + dy); if (!on.has(k) && walkable(x + dx, y + dy)) goals.add(k); }
    if (allowOn) for (const [x, y] of cells) if (walkable(x, y)) goals.add(x + ',' + y);
    return goals;
  }
  function walkTo(goals, faceCells) {
    return new Promise(res => {
      const [hx, hy] = heroTile(), path = goals.size ? findPath(hx, hy, goals) : null;
      if (!path) { res(false); return; }
      cam.manual = false;
      if (hero.onArrive) { const f = hero.onArrive; hero.onArrive = null; f(); }
      hero.path = path.map(([x, y]) => [x * T + T / 2, y * T + T / 2 + 10]);
      hero.onArrive = () => {
        if (faceCells && faceCells.length) {
          const [fx, fy] = faceCells[0], dx = fx * T + T / 2 - hero.x, dy = fy * T + T / 2 - hero.y;
          if (Math.abs(dx) > Math.abs(dy)) { hero.dir = 's'; hero.flip = dx > 0; } else { hero.dir = dy > 0 ? 'd' : 'u'; hero.flip = false; }
        }
        res(true);
      };
      if (!hero.path.length) { const f = hero.onArrive; hero.onArrive = null; f(); }
    });
  }
  const stopHero = () => { hero.path = []; if (hero.onArrive) { const f = hero.onArrive; hero.onArrive = null; f(); } };

  // ---------- земля: кэш кусками ----------
  const rnd = (x, y, s = 1) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  function renderChunk(cx, cy, b) {
    const c = document.createElement('canvas'); c.width = c.height = Math.ceil(CH * T * b);
    const g = c.getContext('2d'); g.scale(b, b);
    const x0 = cx * CH, y0 = cy * CH;
    const grass = IM[R('grass')] || IM.grass, GR = (TH && TH.ground) || {};
    if (pixel()) g.imageSmoothingEnabled = false;
    // трава
    for (let y = 0; y < CH * T; y += 128) for (let x = 0; x < CH * T; x += 128) if (grass.complete) g.drawImage(grass, x, y, 128, 128);
    for (let ty = y0; ty < y0 + CH; ty++) for (let tx = x0; tx < x0 + CH; tx++) {
      const t = tile(tx, ty), px = (tx - x0) * T, py = (ty - y0) * T;
      if (t === '.' && rnd(tx, ty) < 0.18) { g.fillStyle = rnd(tx, ty, 2) < .5 ? 'rgba(80,150,50,.25)' : 'rgba(170,220,110,.25)'; g.beginPath(); g.ellipse(px + 32, py + 32, 22 + rnd(tx, ty, 3) * 14, 12, 0, 0, 7); g.fill(); }
      if (t === '=') {
        g.fillStyle = GR.path || '#e9c98c'; g.fillRect(px, py, T, T);
        g.strokeStyle = GR.pathEdge || '#c9a062'; g.lineWidth = 4;
        const edge = (nx, ny, x1, y1, x2, y2) => { if (tile(nx, ny) !== '=') { g.beginPath(); g.moveTo(px + x1, py + y1); g.lineTo(px + x2, py + y2); g.stroke(); } };
        edge(tx, ty - 1, 0, 2, T, 2); edge(tx, ty + 1, 0, T - 2, T, T - 2); edge(tx - 1, ty, 2, 0, 2, T); edge(tx + 1, ty, T - 2, 0, T - 2, T);
        for (let i = 0; i < 3; i++) { const r = 2 + rnd(tx, ty, i) * 3; g.fillStyle = '#c9a062'; g.beginPath(); g.ellipse(px + 8 + rnd(tx, ty, i + 5) * 48, py + 8 + rnd(tx, ty, i + 9) * 48, r, r * .7, 0, 0, 7); g.fill(); }
      }
      if (t === '~') {
        g.fillStyle = GR.water || '#56b4e8'; g.fillRect(px, py, T, T);
        g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(px + 10 + rnd(tx, ty) * 20, py + 20 + rnd(tx, ty, 2) * 24, 18, 3);
        g.fillStyle = GR.shore || '#e9d6a0';
        if (tile(tx, ty - 1) !== '~') g.fillRect(px, py, T, 8);
        if (tile(tx, ty + 1) !== '~') g.fillRect(px, py + T - 8, T, 8);
        if (tile(tx - 1, ty) !== '~') g.fillRect(px, py, 8, T);
        if (tile(tx + 1, ty) !== '~') g.fillRect(px + T - 8, py, 8, T);
      }
      if (t === 'p') {
        const pid = parcelAt(tx, ty), owned = farm.parcels.includes(pid);
        if (owned) {
          g.fillStyle = GR.soil || '#9c6a3c'; g.fillRect(px, py, T, T);
          g.strokeStyle = GR.furrow || '#7a4a22'; g.lineWidth = 3;
          for (const yy of [16, 34, 52]) { g.beginPath(); g.moveTo(px + 4, py + yy); g.quadraticCurveTo(px + 32, py + yy - 4, px + 60, py + yy); g.stroke(); }
          g.strokeStyle = 'rgba(255,220,170,.25)'; g.lineWidth = 2;
          for (const yy of [12, 30, 48]) { g.beginPath(); g.moveTo(px + 6, py + yy); g.quadraticCurveTo(px + 32, py + yy - 4, px + 58, py + yy); g.stroke(); }
          g.strokeStyle = GR.soilEdge || '#5f3a1b'; g.lineWidth = 4;
          const edge = (nx, ny, x1, y1, x2, y2) => { if (!(tile(nx, ny) === 'p' && farm.parcels.includes(parcelAt(nx, ny)))) { g.beginPath(); g.moveTo(px + x1, py + y1); g.lineTo(px + x2, py + y2); g.stroke(); } };
          edge(tx, ty - 1, 0, 2, T, 2); edge(tx, ty + 1, 0, T - 2, T, T - 2); edge(tx - 1, ty, 2, 0, 2, T); edge(tx + 1, ty, T - 2, 0, T - 2, T);
        } else {
          g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 3; g.setLineDash([8, 8]);
          const edge = (nx, ny, x1, y1, x2, y2) => { if (parcelAt(nx, ny) !== pid) { g.beginPath(); g.moveTo(px + x1, py + y1); g.lineTo(px + x2, py + y2); g.stroke(); } };
          edge(tx, ty - 1, 0, 3, T, 3); edge(tx, ty + 1, 0, T - 3, T, T - 3); edge(tx - 1, ty, 3, 0, 3, T); edge(tx + 1, ty, T - 3, 0, T - 3, T);
          g.setLineDash([]);
        }
      }
    }
    return c;
  }
  function chunk(cx, cy) {
    const b = bucketOf(cam.z * DPR);
    if (b !== chunkBucket) { chunks = new Map(); chunkBucket = b; }
    const k = cx + ',' + cy; let c = chunks.get(k);
    if (!c) { c = renderChunk(cx, cy, b); chunks.set(k, c); }
    return c;
  }

  // ---------- статичная природа (деревья, камни, кусты) ----------
  let nature = [];
  function buildNature() {
    nature = [];
    for (let y = 0; y < M.H; y++) for (let x = 0; x < M.W; x++) {
      const t = M.rows[y][x];
      if (t === 'T') { const vars = ['tree', 'tree_2', 'tree_3'].filter((v, i) => !i || THA[v]), sv = vars[Math.floor(rnd(x, y, 9) * vars.length)], w = 92 + rnd(x, y) * 24; nature.push({ s: sv, x: x * T + T / 2 - w / 2, y: (y + 1) * T - w * aspect(sv) + 8, w, h: w * aspect(sv), z: (y + 1) * T, flip: rnd(x, y, 4) < .5 }); }
      if (t === 'R') nature.push({ s: 'stone', x: x * T + 4, y: y * T + 18, w: 56, h: 39, z: (y + 1) * T });
      if (t === 'B') nature.push({ s: rnd(x, y) < .4 ? 'bush_flower' : 'bush', x: x * T - 4, y: y * T + 6, w: 72, h: 55, z: (y + 1) * T });
    }
  }

  // ---------- рисование кадра ----------
  const plotAt = (x, y) => farm.plots.find(p => p.x === x && p.y === y);
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    VW = canvas.parentNode.clientWidth; VH = canvas.parentNode.clientHeight;
    canvas.width = Math.round(VW * DPR); canvas.height = Math.round(VH * DPR);
    canvas.style.width = VW + 'px'; canvas.style.height = VH + 'px';
    clampCam();
  }
  function clampCam() {
    const hw = VW / 2 / cam.z, hh = VH / 2 / cam.z, WW = M.W * T, WH = M.H * T;
    cam.x = WW < hw * 2 ? WW / 2 : clamp(cam.x, hw, WW - hw);
    cam.y = WH < hh * 2 ? WH / 2 : clamp(cam.y, hh - 40 / cam.z, WH - hh + 90 / cam.z);
  }
  const w2s = (x, y) => ({ x: (x - cam.x) * cam.z + VW / 2, y: (y - cam.y) * cam.z + VH / 2 });
  const s2w = (x, y) => ({ x: (x - VW / 2) / cam.z + cam.x, y: (y - VH / 2) / cam.z + cam.y });

  function frame(t) {
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    update(dt, t);
    stepWeather(dt, t);
    render(t);
    if (running) requestAnimationFrame(frame);
  }
  function update(dt, t) {
    // клавиатура
    let kx = 0, ky = 0;
    if (keys.has('a') || keys.has('arrowleft')) kx--; if (keys.has('d') || keys.has('arrowright')) kx++;
    if (keys.has('w') || keys.has('arrowup')) ky--; if (keys.has('s') || keys.has('arrowdown')) ky++;
    const speed = 210;
    hero.moving = false;
    if (kx || ky) {
      if (hero.path.length || hero.onArrive) stopHero();          // ручное управление прерывает поход
      const l = Math.hypot(kx, ky), nx = hero.x + kx / l * speed * dt, ny = hero.y + ky / l * speed * dt;
      const ok = (x, y) => walkable(Math.floor(x / T), Math.floor(y / T));
      if (ok(nx, hero.y)) hero.x = nx; if (ok(hero.x, ny)) hero.y = ny;
      setDir(kx, ky); hero.moving = true; cam.manual = false;
    } else if (hero.path.length) {
      const [tx, ty] = hero.path[0], dx = tx - hero.x, dy = ty - hero.y, d = Math.hypot(dx, dy), st = speed * dt;
      if (d <= st) { hero.x = tx; hero.y = ty; hero.path.shift(); if (!hero.path.length && hero.onArrive) { const f = hero.onArrive; hero.onArrive = null; f(); } }
      else { hero.x += dx / d * st; hero.y += dy / d * st; }
      setDir(dx, dy); hero.moving = true;
    }
    if (hero.moving) { hero.t += dt; hero.stepT = (hero.stepT || 0) + dt; if (hero.stepT > .3) { hero.stepT = 0; api.onStep && api.onStep(TH ? TH.step : 'soft'); } }
    stepParticles(dt);
    if (hero.work > 0) hero.work = Math.max(0, hero.work - dt);
    // камера мягко следует
    if (!cam.manual) { const k = 1 - Math.pow(0.002, dt); cam.x += (hero.x - cam.x) * k; cam.y += (hero.y - 30 - cam.y) * k; }
    clampCam();
  }
  function setDir(dx, dy) { if (Math.abs(dx) > Math.abs(dy)) { hero.dir = 's'; hero.flip = dx > 0; } else if (dy) { hero.dir = dy > 0 ? 'd' : 'u'; hero.flip = false; } }

  function render(t) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.imageSmoothingEnabled = !pixel();
    ctx.fillStyle = (TH && TH.ground && TH.ground.bg) || '#5a9a3a'; ctx.fillRect(0, 0, VW, VH);
    const z = cam.z, tl = s2w(0, 0), br = s2w(VW, VH);
    ctx.setTransform(z * DPR, 0, 0, z * DPR, (VW / 2 - cam.x * z) * DPR, (VH / 2 - cam.y * z) * DPR);
    // земля
    const cx0 = Math.max(0, Math.floor(tl.x / (CH * T))), cy0 = Math.max(0, Math.floor(tl.y / (CH * T)));
    const cx1 = Math.min(Math.ceil(M.W / CH) - 1, Math.floor(br.x / (CH * T))), cy1 = Math.min(Math.ceil(M.H / CH) - 1, Math.floor(br.y / (CH * T)));
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) ctx.drawImage(chunk(cx, cy), cx * CH * T, cy * CH * T, CH * T, CH * T);
    // блики на воде
    const vis = (x, y, w, h) => x + w > tl.x - 40 && x < br.x + 40 && y + h > tl.y - 40 && y < br.y + 40;
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2;
    for (let ty = Math.max(0, Math.floor(tl.y / T)); ty <= Math.min(M.H - 1, br.y / T); ty++) for (let tx = Math.max(0, Math.floor(tl.x / T)); tx <= Math.min(M.W - 1, br.x / T); tx++) {
      if (tile(tx, ty) !== '~' || rnd(tx, ty, 7) > .35) continue;
      const ph = (t / 1000 + rnd(tx, ty) * 6) % 3 / 3;
      ctx.globalAlpha = Math.sin(ph * Math.PI) * .8; ctx.beginPath(); ctx.moveTo(tx * T + 14 + ph * 20, ty * T + 30); ctx.quadraticCurveTo(tx * T + 24 + ph * 20, ty * T + 26, tx * T + 34 + ph * 20, ty * T + 30); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // список объектов с глубиной
    hits = [];
    const list = [];
    for (const n of nature) if (vis(n.x, n.y, n.w, n.h)) list.push(n);
    for (const o of M.objects) {
      const w = o.w * T + 16, h = w * aspect(o.sprite), x = o.x * T - 8, y = (o.y + o.h) * T - h + 6;
      if (vis(x, y, w, h)) list.push({ s: o.sprite, x, y, w, h, z: (o.y + o.h) * T, hit: { type: 'object', obj: o }, obj: o });
      if (o.id === 'farmsign' && farm.sign && vis(x, y, w, h)) UI.push(() => signText(farm.sign, x, y, w, h));
    }
    for (const d of farm.decor) {
      const it = decorItem(d.item); if (!it) continue;
      const rot = d.rot % 4, [fw, fh] = rot % 2 ? [it.h, it.w] : [it.w, it.h];
      const sname = rot % 2 && it.sprites[1] ? it.sprites[1] : it.sprites[0], flip = rot >= 2 || (rot % 2 === 1 && !it.sprites[1]);
      const w = fw * T, h = w * aspect(sname), x = d.x * T, y = (d.y + fh) * T - h;
      if (vis(x, y, w, h)) list.push({ s: sname, x, y, w, h, z: (d.y + fh) * T - 1, flip, hit: { type: 'decor', decor: d }, sel: api.selDecor === d.id });
      // кубок фермы недели: номер недели на табличке постамента (слой подписей)
      const v = String(d.item).split(':')[1];
      if (it.numbered && v && vis(x, y, w, h) && typeof fwLabel === 'function') { const n = '№' + fwLabel(Number(v)).n; UI.push(() => { ctx.font = 'bold 11px "Comic Sans MS", "Comic Sans", "Chalkboard SE", "Comic Neue", Nunito, cursive'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#3b2314'; ctx.fillText(n, x + w / 2, y + h * 0.845); }); }
    }
    for (const p of farm.plots) list.push({ plot: p, z: (p.y + 1) * T - 2, x: p.x * T, y: p.y * T - 60, w: T, h: T + 60 });
    for (const l of farm.lying) list.push({ lying: l, z: (l.y + 1) * T - 3, x: l.x * T, y: l.y * T, w: T, h: T });
    for (const e of farm.extra) list.push({ ...e, z: e.z ?? (e.ty + 1) * T - 1 });
    list.push({ hero: true, z: hero.y + 1 });
    list.sort((a, b) => a.z - b.z);
    for (const o of list) {
      if (o.hero) drawHero(t);
      else if (o.plot) drawPlot(o.plot, t);
      else if (o.lying) drawLying(o.lying, t);
      else if (o.extraDraw) o.extraDraw(ctx, t, draw);
      else {
        if (o.sel) { ctx.save(); ctx.shadowColor = '#ffe066'; ctx.shadowBlur = 18; }
        draw(o.s, o.x, o.y, o.w, o.h, o.flip);
        if (o.sel) ctx.restore();
      }
      if (o.hit) hits.push({ x: o.x, y: o.y, w: o.w, h: o.h, ...o.hit });
    }
    drawFog(t, tl, br);
    drawGhost();
    drawParticles(false);
    drawNight(t);
    drawParticles(true);
    drawWeather(t);
    // слой подписей — поверх всего, включая ночь (читается на любой теме и в темноте)
    ctx.setTransform(z * DPR, 0, 0, z * DPR, (VW / 2 - cam.x * z) * DPR, (VH / 2 - cam.y * z) * DPR);
    for (const f of UI) f();
    UI.length = 0;
    drawMarks(t);
    // DOM-слой эффектов повторяет камеру
    overlay.style.transform = `translate(${VW / 2 - cam.x * z}px, ${VH / 2 - cam.y * z}px) scale(${z})`;
  }
  function drawHero(t) {
    const fr = hero.moving ? [1, 0, 2, 0][Math.floor(hero.t * 8) % 4] : 0;
    const name = `hero_${hero.costume}_${hero.dir}${fr}`, w = 58, h = 72;
    const bob = hero.work > 0 ? -Math.abs(Math.sin(hero.work * 14)) * 6 : 0;
    // в профиль спрайт смотрит влево; вправо — зеркально
    draw(IM[name] ? name : `hero_default_${hero.dir}${fr}`, hero.x - w / 2, hero.y - h + 8 + bob, w, h, hero.dir === 's' && hero.flip);
  }
  function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  const RCOL = { common: 'rgba(255,255,220,.7)', uncommon: 'rgba(89,211,91,.85)', rare: 'rgba(70,166,255,.85)', epic: 'rgba(180,108,255,.9)', legendary: 'rgba(255,210,70,.95)' };
  function drawPlot(p0, t) {
    const p = Game.eff(p0), cx = p.x * T + T / 2, by = (p.y + 1) * T;
    const wet = p.state === 'growing' && (p.selfWatered || p.nbWatered);
    draw(wet ? 'plot_wet' : 'plot', p.x * T + 2, p.y * T + 10, T - 4, (T - 4) * 92 / 120);
    const tall = p && p.state !== 'empty' ? (p.stage >= 3 ? 50 : 24) : 0;      // пустая грядка — только свой тайл
    hits.push({ x: p.x * T, y: p.y * T - tall, w: T, h: T + tall, type: 'plot', plot: p0 });
    if (!p || p.state === 'empty') return;
    const ph = (t / 1000 + p.x * .37 + p.y * .61);
    ctx.save(); ctx.translate(cx, by - 26);
    if (p.aura && p.stage >= 3) {
      const r = 34 + Math.sin(ph * 3.4) * 4, g = ctx.createRadialGradient(0, -16, 2, 0, -16, r);
      g.addColorStop(0, RCOL[p.state === 'rusty' ? 'common' : p.aura]); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -16, r, 0, 7); ctx.fill();
    }
    if (p.stage === 1) { const s = 1 + Math.sin(ph * 2) * .03; ctx.scale(1 / s, s); draw('sprout', -17, -30, 34, 34); }
    else if (p.stage === 2) { const s = 1 + Math.sin(ph * 2) * .03; ctx.scale(1 / s, s); draw('plant_bush', -21, -40, 42, 42); }
    else if (p.stage === 3) draw('pod', -18, -52, 36, 47);
    else {
      ctx.rotate(Math.sin(ph * 3.6) * .09);
      if (p.aura && p.aura !== 'common' && p.state !== 'rusty') { ctx.shadowColor = RCOL[p.aura]; ctx.shadowBlur = 12; }
      draw('pod_ripe', -21, -58, 42, 55);
      ctx.shadowBlur = 0;
      if (p.state === 'rusty') draw('rust', -16, -50, 32, 32);
    }
    ctx.restore();
    // всё, что поверх растения (полоска, время, ×N, пузырь, значки), — в слой подписей: он рисуется
    // после ВСЕХ объектов карты и после ночи, поэтому следующий ряд грядок его не перекрывает
    UI.push(() => plotOverlay(p, cx, by, ph));
  }
  const FONT = '"Comic Sans MS", "Comic Sans", "Chalkboard SE", "Comic Neue", Nunito, cursive';
  const txt = (s, x, y, col = '#fff', lw = 4) => { ctx.lineWidth = lw; ctx.strokeStyle = '#3b2314'; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); ctx.fillStyle = col; ctx.fillText(s, x, y); };
  const hhmm = h => String(Math.floor(h) % 24).padStart(2, '0') + ':' + String(Math.round((h % 1) * 60)).padStart(2, '0');
// Название фермы на табличке: только fillText (никакого HTML) — текст хозяина не может выполнить код у гостей.
  // Доска — верхние 60% спрайта; длинное название переносится на 2 строки и ужимается.
  function signText(text, x, y, w, h) {
    const st = (TH && TH.sign) || {}, bx = x + w * 0.1, bw = w * 0.8, cy = y + h * 0.34;
    const family = st.font === 'serif' ? 'Georgia, "Times New Roman", serif' : st.font === 'stencil' ? '"Arial Black", Impact, sans-serif' : FONT;
    const words = String(text).split(' '); let lines = [String(text)];
    ctx.font = 'bold 14px ' + family;
    if (ctx.measureText(text).width > bw && words.length > 1) {      // перенос по словам на 2 строки
      let best = [text, ''], diff = Infinity;
      for (let i = 1; i < words.length; i++) { const a = words.slice(0, i).join(' '), b = words.slice(i).join(' '), d = Math.abs(ctx.measureText(a).width - ctx.measureText(b).width); if (d < diff) { diff = d; best = [a, b]; } }
      lines = best;
    }
    let size = lines.length > 1 ? 13 : 15;
    ctx.font = `bold ${size}px ${family}`;
    while (size > 7 && Math.max(...lines.map(l => ctx.measureText(l).width)) > bw) { size--; ctx.font = `bold ${size}px ${family}`; }
    if (st.font === 'pixel') {
      // пиксельный шрифт: пишем мелко в маленький холст и растягиваем без сглаживания
      const k = 3, c = document.createElement('canvas'), g = c.getContext('2d');
      c.width = Math.ceil(bw / k); c.height = Math.ceil((size * 1.3 * lines.length + 4) / k);
      g.font = `bold ${Math.max(5, Math.round(size / k))}px monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = st.color || '#fff';
      lines.forEach((l, i) => g.fillText(l, c.width / 2, (i + .5) * c.height / lines.length));
      ctx.imageSmoothingEnabled = false; ctx.drawImage(c, bx, cy - c.height * k / 2, c.width * k, c.height * k); ctx.imageSmoothingEnabled = !pixel();
      return;
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    lines.forEach((l, i) => {
      const yy = cy + (i - (lines.length - 1) / 2) * size * 1.15;
      if (st.color === '#3b2314') { ctx.fillStyle = st.color; ctx.fillText(l, x + w / 2, yy); }
      else txt(l, x + w / 2, yy, st.color || '#fff', 3);
    });
    ctx.textBaseline = 'alphabetic';
  }
  function plotOverlay(p, cx, by, ph) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (api.selPlot === p.idx) { ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 4; roundRect(p.x * T + 1, p.y * T + 8, T - 2, T - 10, 12); ctx.stroke(); }
    if (p.stage === 4) {
      ctx.font = 'bold 13px ' + FONT;
      if (p.yield > 1) txt('×' + p.left, cx + 22, by - 52);
      draw('bubble_ripe', cx + 6, by - 108 + Math.sin(ph * 4) * 4, 28, 28);
    }
    let mx = p.x * T + 4;
    if (p.fert) { draw('fert', mx, by - 22, 14, 17); mx += 15; }
    if (p.springNear) { draw('drop', mx, by - 20, 11, 15); mx += 13; }
    if (p.state === 'growing') {
      // полоска прогресса над растением, время — прямо на ней
      // полоска сразу над верхушкой растения и в ширину клетки — соседние полоски не наезжают друг на друга
      const label = p.sleeping ? '🌙 до ' + hhmm(CFG.mods.night.from) : (p.ripeAt ? fmtLeft(p.ripeAt - now()) : '…');
      const top = [0, 56, 66, 80][p.stage] || 80;
      const w = T - 6, h = 15, x = cx - w / 2, y = by - top - h - 2;
      ctx.fillStyle = 'rgba(59,35,20,.9)'; ctx.strokeStyle = '#3b2314'; ctx.lineWidth = 2; roundRect(x, y, w, h, 8); ctx.fill();
      ctx.fillStyle = p.sleeping ? '#7f8fe6' : '#5fb83a'; roundRect(x + 2, y + 2, Math.max(6, (w - 4) * p.prog), h - 4, 6); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.25)'; roundRect(x + 3, y + 3, Math.max(4, (w - 6) * p.prog), 3, 2); ctx.fill();
      ctx.font = 'bold ' + (p.sleeping ? 10 : 11) + 'px ' + FONT; txt(label, cx, y + h / 2 + 1, '#fff', 3.5);
      if (p.selfWatered || p.nbWatered) draw('drop', x - 3, y - 9, 9, 12);
    }
    ctx.textBaseline = 'alphabetic';
  }
  function drawLying(l, t) {
    const x = l.x * T + 6, y = l.y * T + 10 + Math.sin(t / 400 + l.x) * 3;
    ctx.save(); ctx.translate(x + 26, y + 26); ctx.rotate(1.2); draw(l.sprite || 'key_soviet', -24, -24, 48, 48); if (!l.sprite) draw('rust', -24, -24, 48, 48); ctx.restore();
    hits.push({ x: l.x * T, y: l.y * T - 10, w: T, h: T + 10, type: 'lying', lying: l });
  }
  function drawFog(t, tl, br) {
    for (const z of M.zones) {
      if (farm.zones.includes(z.id)) continue;
      const x = z.x * T, y = z.y * T, w = z.w * T, h = z.h * T;
      if (x > br.x || y > br.y || x + w < tl.x || y + h < tl.y) continue;
      ctx.fillStyle = 'rgba(225,232,242,.72)'; ctx.fillRect(x, y, w, h);
      for (let yy = y - 40; yy < y + h; yy += 110) for (let xx = x - 60 + ((yy / 110) % 2) * 90; xx < x + w; xx += 190) {
        const dx = Math.sin(t / 3000 + xx * .01 + yy * .02) * 12;
        draw('fog', xx + dx, yy, 230, 144);
      }
      const sx = x + w / 2 - 70, sy = y + h / 2 - 90;
      draw('sign_zone', sx, sy, 140, 122);
      ctx.font = 'bold 18px "Comic Sans MS", "Comic Sans", "Chalkboard SE", "Comic Neue", Nunito, cursive'; ctx.textAlign = 'center';
      const lab = (s, yy, col = '#fff', size = 18) => { ctx.font = `bold ${size}px "Comic Sans MS", "Comic Sans", "Chalkboard SE", "Comic Neue", Nunito, cursive`; ctx.lineWidth = 5; ctx.strokeStyle = '#3b2314'; ctx.strokeText(s, x + w / 2, yy); ctx.fillStyle = col; ctx.fillText(s, x + w / 2, yy); };
      lab(z.name, sy + 150);
      lab(`откроется на ${z.level} уровне`, sy + 174, '#fff3a0', 15);
      if (z.price) lab(`или за ${fmtNum(z.price)} монет (с ${z.buyLevel} ур.)`, sy + 194, '#ffe9c4', 13);
      hits.push({ x, y, w, h, type: 'zone', zone: z });
    }
  }
  function drawMarks(t) {
    ctx.font = 'bold 13px "Comic Sans MS", "Comic Sans", "Chalkboard SE", "Comic Neue", Nunito, cursive'; ctx.textAlign = 'center';
    for (const m of api.marks) {
      const x = m.tx * T + T / 2 - 22, y = m.ty * T - 44 + Math.sin(t / 250 + m.n) * 2;
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#3b2314'; ctx.lineWidth = 3; roundRect(x - 2, y - 2, 34, 22, 10); ctx.fill(); ctx.stroke();
      if (m.icon) draw(m.icon, x + 1, y, 18, 18);
      ctx.fillStyle = '#c8392a'; ctx.fillText(String(m.n), x + 25, y + 14);
    }
  }
  function drawGhost() {
    const g = api.ghost; if (!g) return;
    ctx.save(); ctx.globalAlpha = .7;
    if (g.cells) for (const [x, y] of g.cells) { ctx.fillStyle = g.ok ? 'rgba(120,230,110,.45)' : 'rgba(255,90,70,.5)'; ctx.fillRect(x * T + 2, y * T + 2, T - 4, T - 4); }
    if (g.sprite) draw(g.sprite, g.x, g.y, g.w, g.h, g.flip);
    ctx.restore();
  }
  // Частицы в воздухе по теме (экранные координаты, лимит из конфига темы)
  const parts = [];
  function stepParticles(dt) {
    const P = (TH && TH.particles) || { type: 'none', max: 0 }, max = REDUCED ? Math.ceil((P.max || 0) / 3) : (P.max || 0);
    while (parts.length < max && Math.random() < .3) parts.push(newPart(P.type, true));
    if (parts.length > max) parts.length = max;
    for (const q of parts) { q.x += q.vx * dt; q.y += q.vy * dt; q.r += q.vr * dt; q.age += dt;
      if (q.y > VH + 20 || q.y < -30 || q.x < -30 || q.x > VW + 30 || q.age > q.life) Object.assign(q, newPart(q.type, false)); }
  }
  function newPart(type, anywhere) {
    const y0 = anywhere ? Math.random() * VH : (type === 'embers' || type === 'pixels' ? VH + 10 : -10);
    const base = { type, x: Math.random() * VW, y: y0, r: Math.random() * 6, vr: (Math.random() - .5) * 2, age: 0, life: 6 + Math.random() * 8 };
    if (type === 'leaves') return { ...base, vx: 20 + Math.random() * 30, vy: 30 + Math.random() * 30, c: ['#e0662a', '#f0a030', '#c8402a', '#e8c040'][Math.floor(Math.random() * 4)] };
    if (type === 'dust') return { ...base, vx: 8 + Math.random() * 12, vy: (Math.random() - .5) * 6, c: 'rgba(220,220,210,.55)' };
    if (type === 'sparks') return { ...base, y: Math.random() * VH, vx: (Math.random() - .5) * 6, vy: -4 - Math.random() * 6, c: '#fff3a0', life: 1.5 + Math.random() * 2 };
    if (type === 'pixels') return { ...base, vx: 0, vy: -18 - Math.random() * 14, c: ['#f8d800', '#58c858', '#80c8f8', '#fff'][Math.floor(Math.random() * 4)] };
    if (type === 'embers') return { ...base, vx: (Math.random() - .5) * 10, vy: -16 - Math.random() * 16, c: '#ffa030' };
    return { ...base, vx: 0, vy: 0, life: 0 };
  }
  function drawParticles(glowing) {
    if (!parts.length) return;
    const g = ['sparks', 'embers'].includes(parts[0].type);
    if (g !== glowing) return;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    for (const q of parts) {
      ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.r); ctx.fillStyle = q.c;
      if (q.type === 'leaves') { ctx.beginPath(); ctx.moveTo(0, -5); ctx.quadraticCurveTo(5, 0, 0, 5); ctx.quadraticCurveTo(-5, 0, 0, -5); ctx.fill(); }
      else if (q.type === 'pixels') { ctx.fillRect(-3, -3, 6, 6); }
      else if (q.type === 'sparks') { ctx.globalAlpha = Math.sin(q.age / q.life * Math.PI); ctx.fillRect(-1, -4, 2, 8); ctx.fillRect(-4, -1, 8, 2); }
      else { ctx.globalAlpha = q.type === 'embers' ? Math.max(0, 1 - q.age / q.life) : .7; ctx.beginPath(); ctx.arc(0, 0, q.type === 'embers' ? 2.2 : 1.8, 0, 7); ctx.fill(); }
      ctx.restore();
    }
  }
// ---------- погода (общая для всех ферм; вид зависит от темы) ----------
  let WX = 'clear', flash = 0, nextBolt = 0;
  const wparts = [];
  const WMAX = { rain: 150, storm: 190, snow: 110, wind: 36, fog: 0, clear: 0 };
  function stepWeather(dt, t) {
    const indoor = TH && TH.indoor, px = pixel();
    let max = WMAX[WX] || 0; if (indoor && (WX === 'rain' || WX === 'storm')) max = Math.round(max / 5);
    if (REDUCED) max = Math.ceil(max / 3);
    while (wparts.length < max) wparts.push(newDrop(true));
    if (wparts.length > max) wparts.length = max;
    for (const q of wparts) { q.x += q.vx * dt; q.y += q.vy * dt; q.age += dt; if (q.y > VH + 20 || q.x > VW + 40 || q.x < -40 || q.age > q.life) Object.assign(q, newDrop(false)); }
    if (WX === 'storm' && t > nextBolt) { flash = indoor ? .35 : 1; nextBolt = t + 6000 + Math.random() * 9000; api.onThunder && api.onThunder(); }
    flash = Math.max(0, flash - dt * 2.2);
  }
  function newDrop(anywhere) {
    const indoor = TH && TH.indoor, y = anywhere ? Math.random() * VH : -10, x = Math.random() * (VW + 80) - 40;
    if (WX === 'rain' || WX === 'storm') return indoor
      ? { k: 'drip', x, y, vx: 0, vy: 260 + Math.random() * 80, age: 0, life: 9 }
      : { k: 'rain', x, y, vx: WX === 'storm' ? -160 : -60, vy: 620 + Math.random() * 220, age: 0, life: 9 };
    if (WX === 'snow') return { k: indoor ? 'ash' : 'snow', x, y, vx: (Math.random() - .5) * 30, vy: 30 + Math.random() * 40, s: 1.5 + Math.random() * 2.5, age: 0, life: 40 };
    if (WX === 'wind') { const c = TH && TH.id === 'autumn' ? ['#e0662a', '#f0a030', '#c8402a'] : TH && TH.indoor ? ['#bdb3a2', '#d8d0c0'] : TH && TH.id === 'garage' ? ['#d8d2c0', '#b9b2a0', '#8fa0b0'] : ['#7fc04a', '#5aa83a', '#a6d860'];
      return { k: TH && TH.id === 'garage' ? 'paper' : 'leaf', x: anywhere ? Math.random() * VW : -30, y: Math.random() * VH, vx: 220 + Math.random() * 160, vy: (Math.random() - .3) * 40, r: Math.random() * 6, age: 0, life: 8, c: c[Math.floor(Math.random() * c.length)] }; }
    return { k: 'none', x, y, vx: 0, vy: 0, age: 0, life: 0 };
  }
  function drawWeather(t) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const px = pixel(), indoor = TH && TH.indoor;
    if (WX === 'rain' || WX === 'storm') { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = WX === 'storm' ? 'rgba(95,105,140,.42)' : 'rgba(150,165,195,.28)'; ctx.fillRect(0, 0, VW, VH); ctx.globalCompositeOperation = 'source-over'; }
    if (WX === 'fog') {
      ctx.fillStyle = indoor ? 'rgba(200,190,170,.30)' : 'rgba(235,240,245,.36)'; ctx.fillRect(0, 0, VW, VH);
      for (let i = 0; i < 5; i++) { const x = ((t / 60 + i * 260) % (VW + 400)) - 200, y = VH * (0.15 + i * 0.18), r = 220;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
    }
    for (const q of wparts) {
      if (q.k === 'rain') { ctx.strokeStyle = 'rgba(210,230,255,.55)'; ctx.lineWidth = px ? 2 : 1.3; ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x + q.vx * .025, q.y + q.vy * .025); ctx.stroke(); }
      else if (q.k === 'drip') { ctx.fillStyle = 'rgba(160,200,230,.8)'; ctx.fillRect(Math.round(q.x), Math.round(q.y), 2, 7); }
      else if (q.k === 'snow' || q.k === 'ash') { ctx.fillStyle = q.k === 'ash' ? 'rgba(190,180,170,.8)' : 'rgba(255,255,255,.92)'; const x = q.x + Math.sin(t / 700 + q.y / 40) * 8;
        if (px) ctx.fillRect(Math.round(x / 3) * 3, Math.round(q.y / 3) * 3, 3, 3); else { ctx.beginPath(); ctx.arc(x, q.y, q.s, 0, 7); ctx.fill(); } }
      else if (q.k === 'leaf' || q.k === 'paper') { ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.r + t / 300); ctx.fillStyle = q.c;
        if (q.k === 'paper' || px) ctx.fillRect(-4, -3, 8, 6); else { ctx.beginPath(); ctx.moveTo(0, -5); ctx.quadraticCurveTo(5, 0, 0, 5); ctx.quadraticCurveTo(-5, 0, 0, -5); ctx.fill(); } ctx.restore(); }
    }
    if (flash > 0) {
      ctx.fillStyle = indoor ? `rgba(255,220,150,${(flash * .35).toFixed(3)})` : `rgba(240,245,255,${(flash * .6).toFixed(3)})`; ctx.fillRect(0, 0, VW, VH);
      if (!indoor && flash > .7) { ctx.strokeStyle = '#fffbe0'; ctx.lineWidth = 3; ctx.beginPath(); let x = VW * (.2 + (nextBolt % 1000) / 1600), y = 0; ctx.moveTo(x, y);
        while (y < VH * .55) { x += (Math.random() - .5) * 60; y += 30 + Math.random() * 30; ctx.lineTo(x, y); } ctx.stroke(); }
    }
  }
  function drawNight(t) {
    const tint = TH && TH.tint ? TH.tint[tod] : (tod === 'day' ? null : tod === 'night' ? 'rgba(40,52,130,.78)' : 'rgba(255,170,110,.55)');
    const LT = (TH && TH.lights) || {}, power = tod === 'night' ? (LT.night ?? .55) : tod === 'sunset' ? (LT.night ?? .55) * .45 : (LT.day || 0);
    if (!tint && !power) return;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (tint) { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = tint; ctx.fillRect(0, 0, VW, VH); }
    ctx.globalCompositeOperation = 'lighter';
    const lights = [];
    for (const o of M.objects) if (o.light) lights.push([o.x * T + 32, o.y * T + 10, 170]);
    lights.push([M.objects[0].x * T + 190, M.objects[0].y * T + 110, 90]);     // окно домика
    for (const d of farm.decor) { const it = decorItem(d.item); if (it && it.light) lights.push([d.x * T + 32, d.y * T + 6, 150]); }
    const fl = 1 + Math.sin(t / 130) * (LT.flicker ? .09 : .03);
    // лампочка в гаражах ночью мигает
    const blink = LT.blink && tod === 'night' && (Math.sin(t / 90) + Math.sin(t / 37)) > 1.55 ? 0.2 : 1;
    for (const [lx, ly, r] of lights) {
      const s = w2s(lx, ly), rr = r * cam.z * fl * (LT.flicker ? 1 + Math.sin(t / 70 + lx) * .06 : 1);
      if (s.x < -rr || s.y < -rr || s.x > VW + rr || s.y > VH + rr) continue;
      const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, rr);
      g.addColorStop(0, `rgba(255,210,120,${(power * blink).toFixed(3)})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(s.x - rr, s.y - rr, rr * 2, rr * 2);
    }
    // светлячки (в деревне и осеннем саду)
    if (tod === 'night' && (!TH || ['village', 'autumn'].includes(TH.id))) for (let i = 0; i < 18; i++) {
      const wx = (rnd(i, 1) * M.W * T + Math.sin(t / 2000 + i) * 60), wy = (rnd(i, 2) * M.H * T + Math.cos(t / 1700 + i) * 40), s = w2s(wx, wy);
      if (s.x < 0 || s.y < 0 || s.x > VW || s.y > VH) continue;
      const a = (Math.sin(t / 500 + i * 2) + 1) / 2; ctx.fillStyle = `rgba(255,245,140,${a * .9})`; ctx.beginPath(); ctx.arc(s.x, s.y, 3 * cam.z + 1, 0, 7); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // ---------- ввод ----------
  const ptrs = new Map(); let drag = null, pinch = null;
  function onDown(e) {
    canvas.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1) drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false };
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: cam.z }; drag = null; }
  }
  function onMove(e) {
    const r = canvas.getBoundingClientRect();
    if (!ptrs.has(e.pointerId)) { if (api.buildMode) api.hover = s2w(e.clientX - r.left, e.clientY - r.top); return; }
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && ptrs.size === 2) { const [a, b] = [...ptrs.values()]; setZoom(pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d); return; }
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 8) drag.moved = true;
      if (drag.moved) { cam.manual = true; cam.x = drag.cx - dx / cam.z; cam.y = drag.cy - dy / cam.z; clampCam(); }
    }
  }
  function onUp(e) {
    const r = canvas.getBoundingClientRect();
    const wasTap = drag && !drag.moved && ptrs.size === 1 && !pinch;
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) pinch = null;
    if (wasTap) tap(e.clientX - r.left, e.clientY - r.top);
    if (!ptrs.size) drag = null;
  }
  function setZoom(z, at) {
    const before = at ? s2w(at.x, at.y) : null;
    cam.z = clamp(z, 0.45, 1.8);
    if (before) { const after = s2w(at.x, at.y); cam.x += before.x - after.x; cam.y += before.y - after.y; cam.manual = true; }
    clampCam();
  }
  function tap(sx, sy) {
    const w = s2w(sx, sy), tx = Math.floor(w.x / T), ty = Math.floor(w.y / T);
    let hit = null;
    for (let i = hits.length - 1; i >= 0; i--) { const h = hits[i]; if (w.x >= h.x && w.x <= h.x + h.w && w.y >= h.y && w.y <= h.y + h.h) { hit = h; break; } }
    // грядку/лежащий ключ точнее искать по тайлу (кроны деревьев не должны их перекрывать)
    const p = plotAt(tx, ty); if (p && (!hit || hit.type === 'plot' || hit.type === 'object' && !hit.obj.action)) hit = { type: 'plot', plot: p };
    // пустой тайл участка под чужим высоким бутоном — это всё-таки земля
    if (hit && hit.type === 'plot' && !p && tile(tx, ty) === 'p' && hit.plot.y !== ty) hit = null;
    // закрытая зона — всегда окно зоны (не зависит от того, что было нарисовано в прошлом кадре)
    if (!zoneOpen(tx, ty)) hit = { type: 'zone', zone: M.zones.find(z => z.id === zoneAt(tx, ty)) };
    if (!hit) hit = { type: tile(tx, ty) === 'p' ? 'soil' : 'ground' };
    if (hit.type === 'zone' && !api.buildMode) { /* туман — сразу окно зоны */ }
    api.onTap && api.onTap({ ...hit, tx, ty, wx: w.x, wy: w.y, sx, sy });
  }

  // ---------- якоря для DOM-эффектов (размер старой грядки 116×88, масштаб под тайл) ----------
  const anchors = new Map();
  function anchor(tx, ty) {
    const k = tx + ',' + ty; let a = anchors.get(k);
    if (!a) {
      a = el('div', 'anchor'); a.style.left = tx * T + T / 2 - 58 + 'px'; a.style.top = (ty + 1) * T - 82 + 'px';
      overlay.appendChild(a); anchors.set(k, a);
    }
    return a;
  }

  // ---------- публичное ----------
  return Object.assign(api, {
    T, cam, hero, overlay, canvas,
    init(map) {
      M = map;
      $('viewport').prepend(canvas); $('viewport').appendChild(overlay);
      loadImages(Object.keys(CFG.sprites));
      loadTheme('village');
      buildNature();
      const r = () => { resize(); };
      addEventListener('resize', r); r();
      canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); drag = pinch = null; });
      canvas.addEventListener('wheel', e => { e.preventDefault(); const r = canvas.getBoundingClientRect(); setZoom(cam.z * (e.deltaY < 0 ? 1.12 : 1 / 1.12), { x: e.clientX - r.left, y: e.clientY - r.top }); }, { passive: false });
      addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; const k = e.key.toLowerCase(); if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { keys.add(k); e.preventDefault(); } });
      addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
      addEventListener('blur', () => keys.clear());
      cam.z = clamp(Math.min(innerWidth / 900, innerHeight / 680), 0.6, 1.0);
      if (!running) { running = true; requestAnimationFrame(frame); }
    },
    setFarm(f, { keepHero } = {}) {
      const parcelsChanged = JSON.stringify(f.parcels) !== JSON.stringify(farm.parcels);
      farm = { plots: f.plots || [], decor: f.decor || [], parcels: f.parcels || [], zones: f.zones || ['garden'], lying: f.lying || [], extra: f.extra || farm.extra || [], sign: f.sign || '' };
      if (parcelsChanged) chunks = new Map();
      rebuildBlocked();
      if (!keepHero) { stopHero(); hero.x = 6 * T + T / 2; hero.y = 6 * T + T / 2 + 10; hero.path = []; cam.x = hero.x; cam.y = hero.y; cam.manual = false; hero.dir = 'd'; }
    },
    setExtra(list) { farm.extra = list; },
    setTod(t) { tod = t; },
    setWeather(id) { if (id === WX) return; WX = id || 'clear'; wparts.length = 0; },
    weather: () => WX,
    setTheme(id) { if (TH && TH.id === id) return; loadTheme(id); cache.clear(); chunks = new Map(); parts.length = 0; buildNature(); },
    theme: () => TH,
    setCostume(c) { hero.costume = c || 'default'; },
    walkable, tile, zoneAt, parcelAt, zoneOpen, footprint, decorItem, plotAt, aspect,
    walkToTile(tx, ty) { const goals = new Set(); if (walkable(tx, ty)) goals.add(tx + ',' + ty); else for (const k of goalsAround([[tx, ty]])) goals.add(k); return walkTo(goals); },
    walkNear(cells, allowOn = false) { return walkTo(goalsAround(cells, allowOn), cells); },
    stop: stopHero,
    work(sec = .45) { hero.work = sec; return sleep(sec * 1000); },
    anchor, w2s, s2w,
    tileScreen(tx, ty) { return w2s(tx * T + T / 2, ty * T + T / 2); },
    heroScreen() { return w2s(hero.x, hero.y - 40); },
    focus(tx, ty) { cam.x = tx * T + T / 2; cam.y = ty * T + T / 2; cam.manual = true; clampCam(); },
    redrawGround() { chunks = new Map(); },
    zoomBy(k) { setZoom(cam.z * k, { x: VW / 2, y: VH / 2 }); },
  });
})();
