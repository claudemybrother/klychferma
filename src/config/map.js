// =====================================================================
//  КАРТА 48×36 тайлов (тайл = 64 px). Одна на всех; у каждого игрока свои
//  открытые зоны, купленные участки огорода, грядки и декор.
//  Карта собирается детерминированно из ZONES/OBJECTS ниже — меняй цифры и
//  перезапускай сервер; клиент получает готовую карту в /api/config.
//
//  Символы тайлов:  .  трава   =  дорожка   ~  вода   p  участок огорода
//                   T  дерево  R  камень    B  куст   X  занято зданием/объектом
//  Проходимы: . = p.  Остальное — нет.
// =====================================================================
const W = 48, H = 36, TILE = 64;

// Зоны. level — открывается сама на этом уровне; price/buyLevel — можно купить раньше за монеты.
const ZONES = [
  { id: 'garden',   name: 'Огород',             x: 1,  y: 1,  w: 22, h: 17, level: 1 },
  { id: 'workshop', name: 'Мастерская ключника', x: 24, y: 1,  w: 12, h: 13, level: 4,  price: 300,  buyLevel: 2 },
  { id: 'pond',     name: 'Пруд-родник',        x: 37, y: 1,  w: 10, h: 16, level: 6,  price: 600,  buyLevel: 4 },
  { id: 'dump',     name: 'Свалка',             x: 1,  y: 19, w: 15, h: 16, level: 7,  price: 900,  buyLevel: 5 },
  { id: 'garages',  name: 'Гаражи',             x: 17, y: 19, w: 15, h: 16, level: 10, price: 1600, buyLevel: 7 },
  { id: 'forest',   name: 'Лес с тайниками',    x: 33, y: 19, w: 14, h: 16, level: 12, price: 2600, buyLevel: 9 },
];

// Огород: участки 4×4 тайла. Игрок покупает участок и ставит грядки на его тайлы.
const GARDEN = { x0: 7, y0: 3, pw: 4, ph: 4, cols: 4, rows: 3,
  start: [0, 1],                                                     // даются сразу
  // цена и уровень участков по порядку открытия (индекс — № участка)
  prices: [0, 0, 120, 200, 320, 480, 650, 850, 1100, 1400, 1800, 2300],
  levels: [1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] };
// Лимит грядок: растёт с уровнем (+ платные грядки за голоса сверху).
const plotLimit = level => Math.min(24, 6 + 2 * (level - 1));

// Статичные объекты карты (занимают тайлы, рисуются спрайтом). x,y — левый верхний тайл.
const OBJECTS = [
  { id: 'house',    sprite: 'house',     x: 2,  y: 2,  w: 4, h: 3, zone: 'garden' },
  { id: 'mailbox',  sprite: 'mailbox',   x: 6,  y: 4,  w: 1, h: 1, zone: 'garden', action: 'journal' },
  { id: 'npc',      sprite: 'npc_oldman', x: 3, y: 6,  w: 1, h: 1, zone: 'garden', action: 'quests' },
  { id: 'lantern',  sprite: 'lantern',   x: 1,  y: 5,  w: 1, h: 1, zone: 'garden', light: true },
  { id: 'farmsign', sprite: 'sign_farm', x: 4,  y: 7,  w: 2, h: 1, zone: 'garden', action: 'sign' },   // табличка с названием фермы
  { id: 'well',     sprite: 'well',      x: 2,  y: 12, w: 2, h: 2, zone: 'garden' },
  { id: 'workshop', sprite: 'workshop',  x: 27, y: 3,  w: 5, h: 4, zone: 'workshop', action: 'workshop' },
  { id: 'anvil',    sprite: 'anvil',     x: 29, y: 8,  w: 1, h: 1, zone: 'workshop', action: 'workshop' },
  { id: 'fishing',  sprite: 'fish_spot', x: 37, y: 8,  w: 1, h: 1, zone: 'pond', action: 'fish' },   // мостки: рыбалка
  { id: 'spring_src', sprite: 'spring_src', x: 41, y: 12, w: 2, h: 2, zone: 'pond' },
  { id: 'detector', sprite: 'detector_spot', x: 7, y: 26, w: 2, h: 2, zone: 'dump', action: 'dig' },
  { id: 'junk1',    sprite: 'junk_pile', x: 3,  y: 21, w: 2, h: 2, zone: 'dump' },
  { id: 'junk2',    sprite: 'junk_pile', x: 11, y: 22, w: 2, h: 2, zone: 'dump' },
  { id: 'junk3',    sprite: 'junk_pile', x: 4,  y: 30, w: 2, h: 2, zone: 'dump' },
  { id: 'junk4',    sprite: 'junk_pile', x: 12, y: 31, w: 2, h: 2, zone: 'dump' },
  { id: 'garage1',  sprite: 'garage_box', x: 18, y: 20, w: 3, h: 3, zone: 'garages' },
  { id: 'garage2',  sprite: 'garage_box', x: 22, y: 20, w: 3, h: 3, zone: 'garages' },
  { id: 'garage3',  sprite: 'garage_box', x: 26, y: 20, w: 3, h: 3, zone: 'garages' },
  { id: 'garage4',  sprite: 'garage_box', x: 18, y: 29, w: 3, h: 3, zone: 'garages' },
  { id: 'garage5',  sprite: 'garage_box', x: 22, y: 29, w: 3, h: 3, zone: 'garages' },
  { id: 'garage6',  sprite: 'garage_box', x: 26, y: 29, w: 3, h: 3, zone: 'garages' },
];

// ---------- сборка карты ----------
function seeded(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const zoneAt = (x, y) => (ZONES.find(z => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h) || {}).id || null;
const parcelAt = (x, y) => {
  const g = GARDEN, cx = Math.floor((x - g.x0) / g.pw), cy = Math.floor((y - g.y0) / g.ph);
  if (x < g.x0 || y < g.y0 || cx >= g.cols || cy >= g.rows) return -1;
  return cy * g.cols + cx;
};

function build() {
  const t = Array.from({ length: H }, () => Array(W).fill('.'));
  const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < H) t[y][x] = c; };
  // рамка леса по краю
  for (let x = 0; x < W; x++) { set(x, 0, 'T'); set(x, H - 1, 'T'); }
  for (let y = 0; y < H; y++) { set(0, y, 'T'); set(W - 1, y, 'T'); }
  // дороги между зонами
  for (let x = 1; x < W - 1; x++) set(x, 18, '=');
  for (let y = 1; y < 18; y++) { set(23, y, '='); set(36, y, '='); }
  for (let y = 19; y < H - 1; y++) { set(16, y, '='); set(32, y, '='); }
  for (let x = 6; x < 23; x++) set(x, 16, '=');           // дорожка вдоль огорода
  for (let y = 5; y < 17; y++) set(6, y, '=');             // от домика вниз
  for (let x = 24; x < 36; x++) set(x, 10, '=');           // через мастерскую
  // участки огорода
  const g = GARDEN;
  for (let y = g.y0; y < g.y0 + g.rows * g.ph; y++) for (let x = g.x0; x < g.x0 + g.cols * g.pw; x++) set(x, y, 'p');
  // пруд
  for (let y = 2; y < 16; y++) for (let x = 38; x < 46; x++) {
    const dx = (x - 41.5) / 3.6, dy = (y - 7.5) / 5.2;
    if (dx * dx + dy * dy < 1) set(x, y, '~');
  }
  // объекты занимают тайлы
  for (const o of OBJECTS) for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) set(x, y, 'X');
  // природа: детерминированно, не на дорогах/участках/объектах и не впритык к ним
  const r = seeded(4242);
  const free = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const c = (t[y + dy] || [])[x + dx]; if (c === '=' || c === 'p' || c === 'X') return false; } return true; };
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (t[y][x] !== '.' || !free(x, y)) continue;
    const z = zoneAt(x, y), v = r();
    if (z === 'forest') { if (v < 0.34) set(x, y, 'T'); else if (v < 0.38) set(x, y, 'B'); }
    else if (z === 'dump') { if (v < 0.07) set(x, y, 'R'); }
    else if (z === 'pond') { if (v < 0.08) set(x, y, 'T'); else if (v < 0.13) set(x, y, 'B'); }
    else if (z === 'garden') { if (v < 0.035) set(x, y, 'B'); else if (v < 0.05) set(x, y, 'R'); }
    else if (z) { if (v < 0.05) set(x, y, 'T'); else if (v < 0.08) set(x, y, 'R'); }
  }
  return t.map(row => row.join(''));
}
const ROWS = build();
const tileAt = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? 'T' : ROWS[y][x];
const WALKABLE = new Set(['.', '=', 'p']);

// Раскладка грядок по умолчанию (новый игрок и миграция v4): шахматный порядок по участкам.
function defaultPlotSpots() {
  const g = GARDEN, out = [];
  for (let p = 0; p < g.cols * g.rows; p++) {
    const px = g.x0 + (p % g.cols) * g.pw, py = g.y0 + Math.floor(p / g.cols) * g.ph;
    for (let y = py; y < py + g.ph; y++) for (let x = px; x < px + g.pw; x++) if ((x + y) % 2 === 0) out.push([x, y, p]);
  }
  return out;
}

module.exports = { defaultPlotSpots, W, H, TILE, ZONES, GARDEN, OBJECTS, plotLimit, ROWS, tileAt, zoneAt, parcelAt, WALKABLE,
  publicMap: () => ({ W, H, TILE, rows: ROWS, zones: ZONES, garden: GARDEN, objects: OBJECTS }) };
