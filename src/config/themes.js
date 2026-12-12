// =====================================================================
//  ТЕМЫ ФЕРМ — чистая косметика, без бонусов. Гости видят ферму в теме хозяина.
//  Ассеты: public/assets/themes/<id>/<имя>.svg|png — подменяют спрайт с тем же именем
//  (grass, plot, plot_wet, house, tree, tree_2, tree_3, bush, stone, lantern, sign_farm, decor_fence …).
//  Чего нет в папке темы — берётся обычный спрайт. Варианты tree_2/tree_3 чередуются по карте.
//
//  price:  { coins: N } — за монеты на сервере;  donate: 'id товара в DONATE' — за голоса.
//  ground: цвета дорожек, воды и вскопанных участков (трава/пол — спрайт grass темы).
//  tint:   цвет «освещения» по времени суток (multiply поверх сцены); null — без тонировки.
//  lights: яркость фонарей ночью (0..1), blink — мигание (лампочка в гаражах).
//  particles: частицы в воздухе (leaves | dust | sparks | pixels | embers | none), max — лимит.
//  music:  мелодия (MIDI-ноты, 0 — пауза), bass, tempo (bpm), wave (форма звука), tick — тиканье.
//  step:   звук шагов героя (soft | asphalt | metal | blip | stone | leaves).
//  pixel:  true — пиксельная отрисовка (ретро).
//  sign:   стиль таблички с названием фермы (цвет текста, шрифт).
// =====================================================================
// indoor: true — «под крышей»: дождь показывается редкой капелью с потолка, снег — пылью/пеплом, молния — далёкой вспышкой
const THEMES = [
  { id: 'village', name: 'Деревня', desc: 'Тот самый огород: трава, яблони и будка ключника.', price: { coins: 0 },
    ground: { path: '#e9c98c', pathEdge: '#c9a062', water: '#56b4e8', shore: '#e9d6a0', soil: '#9c6a3c', furrow: '#7a4a22', soilEdge: '#5f3a1b', bg: '#5a9a3a' },
    tint: { day: null, sunset: 'rgba(255,170,110,.55)', night: 'rgba(40,52,130,.78)' }, lights: { night: 0.55 },
    particles: { type: 'none', max: 0 },
    music: { tempo: 92, wave: 'triangle', mel: [76, 0, 79, 76, 74, 0, 72, 0, 74, 76, 0, 79, 81, 0, 79, 0, 76, 0, 74, 72, 69, 0, 72, 0, 74, 0, 76, 74, 72, 0, 0, 0], bass: [48, 48, 55, 55, 53, 53, 50, 55] },
    step: 'soft', sign: { color: '#fff', font: 'comic' } },

  { id: 'autumn', name: 'Осенний сад', desc: 'Листопад, тыквы, рыжая трава и тёплое низкое солнце.', price: { coins: 2500 },
    ground: { path: '#d9a86a', pathEdge: '#a8743a', water: '#4f9ccc', shore: '#d9b77a', soil: '#8a5a32', furrow: '#5f3a1b', soilEdge: '#4a2c14', bg: '#a8782e' },
    tint: { day: 'rgba(255,205,150,.35)', sunset: 'rgba(255,140,70,.6)', night: 'rgba(60,40,110,.78)' }, lights: { night: 0.6 },
    particles: { type: 'leaves', max: 26 },
    music: { tempo: 84, wave: 'sine', mel: [69, 0, 72, 74, 76, 0, 74, 72, 69, 0, 67, 0, 69, 0, 0, 0, 72, 0, 74, 76, 79, 0, 76, 74, 72, 0, 69, 0, 67, 0, 0, 0], bass: [45, 45, 52, 52, 50, 50, 43, 52] },
    step: 'leaves', sign: { color: '#fff3c4', font: 'comic' } },

  { id: 'garage', name: 'Гаражный кооператив', desc: 'Асфальт в трещинах, гаражи-ракушки, грядки в покрышках и лампочка над воротами.', price: { coins: 3500 },
    ground: { path: '#9aa0a8', pathEdge: '#6d737c', water: '#4a6f8a', shore: '#7d838c', soil: '#6e5a48', furrow: '#4a3a2c', soilEdge: '#2f2f35', bg: '#5d6168' },
    tint: { day: 'rgba(220,225,235,.25)', sunset: 'rgba(255,160,100,.5)', night: 'rgba(30,35,70,.82)' }, lights: { night: 0.7, blink: true },
    particles: { type: 'dust', max: 18 },
    music: { tempo: 100, wave: 'square', mel: [64, 0, 64, 67, 0, 69, 67, 0, 64, 0, 62, 0, 60, 0, 0, 0, 64, 0, 64, 67, 0, 71, 69, 0, 67, 0, 64, 0, 62, 0, 0, 0], bass: [40, 40, 47, 47, 45, 45, 43, 47] },
    step: 'asphalt', sign: { color: '#f4f4f4', font: 'stencil' } },

  { id: 'keyhole', name: 'Внутри замочной скважины', desc: 'Мир внутри замка: шестерёнки, латунные штифты и пружины, тихое тиканье.', donate: 'theme_keyhole', indoor: true,
    ground: { path: '#c9a24a', pathEdge: '#8a6a22', water: '#7a6040', shore: '#b08a3a', soil: '#6a5030', furrow: '#4a3418', soilEdge: '#2c1e0c', bg: '#7a5e2a' },
    tint: { day: 'rgba(255,230,170,.3)', sunset: 'rgba(255,170,90,.5)', night: 'rgba(40,30,20,.8)' }, lights: { night: 0.75 },
    particles: { type: 'sparks', max: 20 },
    music: { tempo: 76, wave: 'triangle', tick: true, mel: [72, 0, 0, 79, 0, 0, 76, 0, 74, 0, 0, 72, 0, 0, 0, 0, 71, 0, 0, 77, 0, 0, 74, 0, 72, 0, 0, 71, 0, 0, 0, 0], bass: [48, 48, 43, 43, 45, 45, 43, 43] },
    step: 'metal', sign: { color: '#fff3c4', font: 'serif', plate: '#e8c35a' } },

  { id: 'retro', name: 'Ретро 8-бит', desc: 'Пиксели, ограниченная палитра и чиптюн. Ностальгия в каждом квадратике.', donate: 'theme_retro', pixel: true,
    ground: { path: '#c8a050', pathEdge: '#7a5a20', water: '#3060c8', shore: '#c8c860', soil: '#905a28', furrow: '#5a3418', soilEdge: '#2a1808', bg: '#30a030' },
    tint: { day: null, sunset: 'rgba(255,150,90,.55)', night: 'rgba(20,20,90,.8)' }, lights: { night: 0.5 },
    particles: { type: 'pixels', max: 16 },
    music: { tempo: 132, wave: 'square', chip: true, mel: [72, 76, 79, 84, 79, 76, 72, 0, 74, 77, 81, 86, 81, 77, 74, 0, 72, 76, 79, 84, 86, 84, 79, 76, 77, 74, 71, 74, 72, 0, 0, 0], bass: [48, 48, 50, 50, 48, 48, 43, 48] },
    step: 'blip', sign: { color: '#fff', font: 'pixel' } },

  { id: 'dungeon', name: 'Подземелье хранителя', desc: 'Каменный пол, факелы, паутина, сундуки и грядки в каменных кадках.', donate: 'theme_dungeon', indoor: true,
    ground: { path: '#7d7a72', pathEdge: '#4d4a44', water: '#2e4f5e', shore: '#5d5a52', soil: '#4a3a2c', furrow: '#2f241a', soilEdge: '#1a1410', bg: '#3e3b36' },
    tint: { day: 'rgba(120,110,140,.45)', sunset: 'rgba(130,90,110,.6)', night: 'rgba(20,15,35,.85)' }, lights: { night: 0.9, day: 0.5, flicker: true },
    particles: { type: 'embers', max: 22 },
    music: { tempo: 70, wave: 'sine', drone: true, mel: [57, 0, 0, 60, 0, 0, 59, 0, 57, 0, 0, 0, 55, 0, 0, 0, 57, 0, 0, 63, 0, 0, 62, 0, 60, 0, 59, 0, 57, 0, 0, 0], bass: [33, 33, 33, 33, 31, 31, 33, 33] },
    step: 'stone', sign: { color: '#e8e0c8', font: 'serif', plate: '#6d6a62' } },
];
const THEME_BY_ID = Object.fromEntries(THEMES.map(t => [t.id, t]));
// Табличка с названием фермы: сколько символов можно (хранится как есть, выводится только как текст)
const FARM_SIGN_MAX = 32;
module.exports = { THEMES, THEME_BY_ID, FARM_SIGN_MAX };
