// =====================================================================
//  МЕХАНИКИ ЭТАПА 4: мастерская, гномы, металлоискатель, сундуки, задания, обмен.
//  Все цифры здесь; логика — src/mechanics.js.
//  Формат награды/лута:  { coins: [мин, макс] | n, xp: n, seeds: { id: n }, seedPool: [[id, вес], …], fert: n,
//                          keyRarity: [[редкость, вес], …], gnomeHours: n }
// =====================================================================
const H = 3600e3;

// ---------- Мастерская (зона workshop) ----------
const WORKSHOP = {
  // переплавка: N ржавых ключей → 1 случайное семя «уровнем выше» ржавого
  smelt: { count: 3, seedPool: [['plain', 50], ['shiny', 35], ['night', 10], ['mystery', 5]] },
  // разборка ключа → семена (по редкости ключа)
  disassemble: {
    common: { seeds: { rusty: 1 } },
    uncommon: { seeds: { plain: 2 } },
    rare: { seeds: { shiny: 1 } },
    epic: { seeds: { night: 1 } },
    legendary: { seeds: { mystery: 2 } },
  },
  // заточка: +25% к цене продажи, один раз на ключ; стоит 20% цены продажи
  sharpen: { bonus: 0.25, costFactor: 0.2 },
};

// ---------- Гномы-слесари ----------
// Пока гном нанят, сервер «проигрывает» его обход при каждом заходе: поливает растущее
// и собирает созревшее (пока не заржавело). Посадкой гном не занимается.
const GNOMES = {
  coin: { hours: 6, price: 450, level: 3 },   // за монеты
  questHours: 2,                               // бесплатный — наградой за задание
  donateHours: 24,                             // за голоса (см. DONATE)
  maxHours: 72,                                // больше суток вперёд не копится
};

// ---------- Металлоискатель (зона dump) ----------
const DIG = {
  cooldownHours: 3,
  loot: [
    [30, { coins: [20, 80] }],
    [22, { seeds: { plain: 2 } }],
    [14, { fert: 1 }],
    [14, { seedPool: [['shiny', 70], ['night', 30]] }],
    [12, { keyRarity: [['common', 70], ['uncommon', 30]], rusty: true }],
    [6, { keyRarity: [['rare', 100]] }],
    [2, { keyRarity: [['epic', 80], ['legendary', 20]], label: 'Редкая находка!' }],
  ],
};

// ---------- Замки и сундуки ----------
// Появляются на открытых зонах фермы; открываются ключом нужного вида (ключ расходуется).
const CHESTS = {
  max: 3, everyHours: 3, lifeHours: 48,
  ownKeyChance: 0.7,        // с этим шансом замок под ключ, который у игрока уже был в коллекции
  tiers: [                  // [вес, редкость ключа-замка, лут]
    [45, 'common', { coins: [50, 120], seeds: { plain: 2 } }],
    [30, 'uncommon', { coins: [120, 260], seedPool: [['shiny', 100]], fert: 1 }],
    [17, 'rare', { coins: [250, 480], seedPool: [['night', 60], ['mystery', 40]], fert: 2 }],
    [7, 'epic', { coins: [500, 900], seeds: { mystery: 2 }, xp: 80 }],
    [1, 'legendary', { coins: [1200, 2000], seeds: { mystery: 3 }, xp: 200 }],
  ],
};

// ---------- Задания деда Кузьмича ----------
// Каждый день — 3 задания из пула (детерминированно по игроку и дню).
const QUESTS = [
  { id: 'harvest5', text: 'Собери 5 ключей', type: 'harvest', n: 5, reward: { coins: 40, xp: 10 } },
  { id: 'harvest12', text: 'Собери 12 ключей', type: 'harvest', n: 12, reward: { coins: 90, xp: 25 } },
  { id: 'plant4', text: 'Посади 4 семени', type: 'plant', n: 4, reward: { coins: 30, seeds: { plain: 2 } } },
  { id: 'plant8', text: 'Посади 8 семян', type: 'plant', n: 8, reward: { seeds: { shiny: 1 }, xp: 15 } },
  { id: 'water5', text: 'Полей 5 грядок', type: 'water', n: 5, reward: { coins: 35, fert: 1 } },
  { id: 'nwater3', text: 'Полей 3 грядки соседям', type: 'nwater', n: 3, reward: { coins: 60, xp: 20 } },
  { id: 'sell6', text: 'Продай 6 ключей', type: 'sell', n: 6, reward: { coins: 50 } },
  { id: 'rare1', text: 'Вырасти необычный ключ или реже', type: 'harvest_rare', n: 1, reward: { seeds: { shiny: 1 }, xp: 20 } },
  { id: 'dig1', text: 'Покопай металлоискателем на Свалке', type: 'dig', n: 1, reward: { coins: 50, xp: 15 }, zone: 'dump' },
  { id: 'chest1', text: 'Открой сундук ключом', type: 'chest', n: 1, reward: { coins: 80, xp: 25 } },
  { id: 'craft2', text: 'Поработай в мастерской 2 раза', type: 'craft', n: 2, reward: { gnomeHours: 2 }, zone: 'workshop' },
  { id: 'gnome', text: 'Посади 3 семени — и гном поможет', type: 'plant', n: 3, reward: { gnomeHours: 2 } },
];
const QUESTS_PER_DAY = 3;
// Награда за вход подряд: индекс — день серии (после 7-го идёт по кругу с 7-го)
const STREAK = [
  { coins: 30 }, { coins: 50 }, { seeds: { plain: 3 } }, { coins: 80, fert: 1 }, { seeds: { shiny: 1 } }, { coins: 150 }, { seeds: { mystery: 1 }, coins: 200 },
];

// ---------- Обмен и подарки ----------
const TRADE = { maxPending: 3, lifeHours: 72 };
const GIFT = { perDay: 1 };

module.exports = { H, WORKSHOP, GNOMES, DIG, CHESTS, QUESTS, QUESTS_PER_DAY, STREAK, TRADE, GIFT };
