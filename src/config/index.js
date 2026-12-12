// =====================================================================
//  Ключевой огород — баланс и донат. Ключи — keys.js, семена — seeds.js.
// =====================================================================

const { KEYS, RARITY, RARITY_ORDER, RATE } = require('./keys');
const { SEEDS, MODS, FERTILIZER } = require('./seeds');
const MAP = require('./map');
const { DECOR, DECOR_BY_ID } = require('./decor');
const { THEMES, THEME_BY_ID, FARM_SIGN_MAX } = require('./themes');
const KEY_BY_ID = Object.fromEntries(KEYS.map(k => [k.id, k]));
const SEED_BY_ID = Object.fromEntries(SEEDS.map(s => [s.id, s]));

// Опыт, нужный для перехода с уровня L на L+1 (индекс 0 — с 1 на 2).
const LEVEL_STEPS = [15, 35, 60, 100, 150, 220, 300, 400, 520, 660, 820, 1000, 1200, 1450, 1700, 2000, 2350, 2750, 3200];
const levelStep = l => LEVEL_STEPS[l - 1] ?? Math.round(3200 * Math.pow(1.15, l - LEVEL_STEPS.length));

const BALANCE = {
  startCoins: 60,
  startSeeds: { plain: 3 },
  startPlots: 6,
  maxPaidPlots: 6,            // сверх лимита по уровню — только донатом (лимит по уровню — map.js → plotLimit)

  selfWaterCut: 0.20,         // свой полив: −20% от оставшегося времени, раз за цикл
  selfWaterXp: 1,
  neighborWaterCut: 0.10,     // полив соседом: −10% оставшегося времени, раз за цикл
  neighborWaterXp: 2,         // опыт поливающему
  neighborWatersPerDay: 20,   // сколько чужих грядок можно полить в сутки
  springCut: 0.10,            // ключ-родник: −10% времени соседним грядкам при созревании
  rustAfterHours: 8,          // через сколько часов после созревания ключ ржавеет
  rustySellFactor: 0.4,       // ржавый продаётся за 40%
  rustyXpFactor: 0.5,
  harvestCoins: 1,            // монетка «за находку» при каждом сборе
  tutorialGrowSec: 20,        // первая посадка в обучении зреет быстро
  stealsPerNeighborPerDay: 1, // краж у одного соседа в сутки
  tossesPerDay: 3,            // подбросить ржавый ключ: всего в сутки
  tossesPerNeighborPerDay: 1,
  maxLyingKeys: 5,            // сколько подброшенных ключей может лежать на ферме
  moneyBonus: { coinsMin: 100, coinsMax: 600, xpMin: 50, xpMax: 150 },
  dayOffsetHours: 3,          // сутки считаются по Москве (UTC+3)
};

// Донат: цены в голосах (1..13). Сервер берёт цену и эффект ТОЛЬКО отсюда.
// once: купить можно один раз; daily: раз в сутки.
const DONATE = [
  { id: 'coins',   price: 1,  title: 'Мешок монет',              icon: 'donate_coins',  desc: '+200 монет',                                        effect: { coins: 200 } },
  { id: 'grease',  price: 2,  title: 'Смазка',                   icon: 'donate_grease', desc: 'Все посаженные грядки мгновенно дозревают. Раз в сутки.', effect: { grease: true }, daily: true },
  { id: 'rareset', price: 3,  title: 'Набор хороших семян',      icon: 'donate_rareset',desc: '3 случайных семени: блестящие, ночные или загадочные', effect: { seeds: { count: 3, pool: ['shiny', 'night', 'mystery'] } } },
  { id: 'plot',    price: 5,  title: 'Новая грядка',             icon: 'donate_plot',   desc: '+1 грядка сверх бесплатного лимита (до 6 штук)',    effect: { plot: 1 } },
  { id: 'trinket_heart', price: 3, title: 'Брелок «Сердечко»',   icon: 'trinket_heart', desc: 'Висит на связке ключей. Видят все соседи.',        effect: { trinket: 'heart' }, once: true },
  { id: 'trinket_star',  price: 5, title: 'Брелок «Звезда»',     icon: 'trinket_star',  desc: 'Блестящая звезда на связку. Чисто для красоты.',    effect: { trinket: 'star' }, once: true },
  { id: 'trinket_crown', price: 7, title: 'Брелок «Корона»',     icon: 'trinket_crown', desc: 'Для тех, кто открывает любые двери.',               effect: { trinket: 'crown' }, once: true },
  { id: 'frame',   price: 10, title: 'Табличка «Ключник месяца»', icon: 'frame_month',  desc: 'Золотая рамка аватара в игре на 30 дней.',          effect: { frameDays: 30 } },
  // этапы 3–4: удобство и красота, но не сила (нет защиты от краж, нет легендарных ключей напрямую)
  { id: 'gnome24', price: 4,  title: 'Гном-слесарь на сутки',    icon: 'gnome',         desc: 'Поливает и собирает созревшее, пока тебя нет. 24 часа.', effect: { gnomeHours: 24 } },
  { id: 'fertpack', price: 2, title: 'Пачка удобрений',          icon: 'fert',          desc: '5 удобрений: +50% к шансу редких ключей на грядке.', effect: { fert: 5 } },
  { id: 'mysteryset', price: 3, title: 'Набор загадочных семян', icon: 'seed_mystery',  desc: '3 загадочных семени — широкий разброс шансов.', effect: { seeds: { count: 3, pool: ['mystery'] } } },
  { id: 'decor_arch', price: 3, title: 'Арка из ключей',          icon: 'decor_arch',    desc: 'Эксклюзивный декор 2×1. Ставится через «Стройку».', effect: { decor: 'arch' } },
  { id: 'decor_gold', price: 5, title: 'Золотой ключ на постаменте', icon: 'decor_gold_statue', desc: 'Эксклюзив, светится ночью.', effect: { decor: 'gold_statue' } },
  { id: 'decor_fountain', price: 7, title: 'Фонтан «Ключ-родник»', icon: 'decor_fountain', desc: 'Эксклюзивный фонтан 2×2.', effect: { decor: 'fountain' } },
  { id: 'costume_royal', price: 5, title: 'Костюм «Королевский ключник»', icon: 'hero_royal_d0', desc: 'Золотой фартук и фиолетовая рубаха. Видят соседи.', effect: { costume: 'royal' }, once: true },
  // темы ферм за голоса (за монеты — в src/config/themes.js)
  { id: 'theme_dungeon', price: 5,  title: 'Тема «Подземелье хранителя»', icon: 'theme_dungeon', desc: 'Каменный пол, факелы, паутина. Чистая красота, без бонусов.', effect: { theme: 'dungeon' }, once: true },
  { id: 'theme_retro', price: 10,   title: 'Тема «Ретро 8-бит»',          icon: 'theme_retro',   desc: 'Пиксели, чиптюн и ограниченная палитра.', effect: { theme: 'retro' }, once: true },
  { id: 'theme_keyhole', price: 13, title: 'Тема «Внутри замочной скважины»', icon: 'theme_keyhole', desc: 'Шестерёнки, штифты, пружины и тихое тиканье механизма.', effect: { theme: 'keyhole' }, once: true },
  { id: 'costume_night', price: 8, title: 'Костюм «Ночной сторож»', icon: 'hero_night_d0', desc: 'Тёмно-синий с золотой кепкой — для любителей ночных семян.', effect: { costume: 'night' }, once: true },
];
const DONATE_BY_ID = Object.fromEntries(DONATE.map(d => [d.id, d]));
// Правило доната: цена от 1 до DONATE_MAX_PRICE голосов (13 — ради темы). Ошибка в конфиге не даст серверу стартовать.
const DONATE_MAX_PRICE = 13;
for (const d of DONATE) if (!(Number.isInteger(d.price) && d.price >= 1 && d.price <= DONATE_MAX_PRICE)) throw new Error(`Донат «${d.id}»: цена ${d.price} вне 1..${DONATE_MAX_PRICE} голосов`);

// Звуки: если в public/assets/sfx лежит файл <имя>.mp3/.ogg/.wav — играет он,
// иначе звук синтезируется через WebAudio.
const SFX = ['click', 'plant', 'water', 'harvest', 'coins', 'levelup', 'note', 'steal', 'error', 'unlock', 'whoosh', 'pop', 'music'];

// ---------- На будущее (пока не используется) ----------
// FUTURE.lyingKey  — «Лежал ключ»: ключ спрятан где-то в соцсети, кто нашёл — забирает.
// FUTURE.locks     — замки и сундуки на фермах соседей, открываются определёнными ключами.
// FUTURE.weekly    — еженедельный рейтинг собирателей (данные уже пишутся в events: type='harvest').
const FUTURE = { lyingKey: null, locks: [], weekly: { enabled: false } };

// Миграция v2: во что превращаются старые заготовки «семя конкретного ключа» и посаженные грядки.
// [семя, количество] — по цене старой заготовки, чтобы игрок ничего не потерял.
const MIGRATE_V2_SEEDS = {
  domofon: ['plain', 1], mailbox: ['plain', 1], garage: ['plain', 3], soviet: ['shiny', 1], wrench: ['shiny', 1],
  treble: ['shiny', 2], spring: ['night', 2], crypto: ['mystery', 2], ege: ['mystery', 3], golden: ['mystery', 5], money: ['mystery', 8],
};

module.exports = { THEMES, THEME_BY_ID, FARM_SIGN_MAX, MAP, DECOR, DECOR_BY_ID, RATE, SEEDS, SEED_BY_ID, MODS, FERTILIZER, RARITY_ORDER, MIGRATE_V2_SEEDS, KEYS, KEY_BY_ID, RARITY, LEVEL_STEPS, levelStep, BALANCE, DONATE, DONATE_BY_ID, SFX, FUTURE };
