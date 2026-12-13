// =====================================================================
//  ДЕКОР. Покупается в магазине, ставится в режиме «Строительство».
//  price — монеты (или donate: true — только за голоса, см. DONATE), level — уровень открытия,
//  w×h — размер в тайлах (при повороте на 90° меняются местами), walk — можно ли ходить сквозь,
//  sprites — спрайт по повороту: [0°, 90°] (180°/270° — зеркально); без второго — зеркалится.
//  light — светится ночью.
// =====================================================================
const DECOR = [
  { id: 'fence', name: 'Заборчик', price: 12, level: 1, w: 1, h: 1, sprites: ['decor_fence', 'decor_fence_v'] },
  { id: 'flowerbed', name: 'Клумба', price: 35, level: 1, w: 1, h: 1, walk: false, sprites: ['decor_flowerbed'] },
  { id: 'bush', name: 'Кустик', price: 20, level: 1, w: 1, h: 1, sprites: ['bush'] },
  { id: 'lamp', name: 'Фонарь', price: 60, level: 2, w: 1, h: 1, sprites: ['lantern'], light: true },
  { id: 'bench', name: 'Скамейка', price: 80, level: 3, w: 2, h: 1, sprites: ['decor_bench', 'decor_bench_v'] },
  { id: 'stump', name: 'Пенёк', price: 25, level: 2, w: 1, h: 1, sprites: ['stump'] },
  { id: 'tree', name: 'Яблонька', price: 120, level: 4, w: 2, h: 2, sprites: ['tree'] },
  { id: 'key_statue', name: 'Статуя ключа', price: 300, level: 5, w: 1, h: 1, sprites: ['decor_key_statue'] },
  { id: 'well', name: 'Колодец', price: 220, level: 6, w: 2, h: 2, sprites: ['well'] },
  // особый — не продаётся: награда за приглашённого друга (обоим)
  { id: 'friendship', name: 'Ключ дружбы', special: true, w: 1, h: 1, sprites: ['decor_friendship'], light: true },
  // особые — награды за достижения (не продаются)
  { id: 'cup', name: 'Кубок фермы недели', special: true, w: 1, h: 1, sprites: ['decor_cup'], light: true, numbered: true },   // «cup:<неделя>»
  { id: 'scarecrow', name: 'Пугало-магнат', special: true, w: 1, h: 1, sprites: ['decor_scarecrow'] },
  { id: 'key_monument', name: 'Памятник великому ключнику', special: true, w: 1, h: 1, sprites: ['decor_key_monument'], light: true },
  // эксклюзив за голоса
  { id: 'arch', name: 'Арка из ключей', donate: true, w: 2, h: 1, sprites: ['decor_arch', 'decor_arch_v'] },
  { id: 'gold_statue', name: 'Золотой ключ на постаменте', donate: true, w: 1, h: 1, sprites: ['decor_gold_statue'], light: true },
  { id: 'fountain', name: 'Фонтан «Ключ-родник»', donate: true, w: 2, h: 2, sprites: ['decor_fountain'] },
];
module.exports = { DECOR, DECOR_BY_ID: Object.fromEntries(DECOR.map(d => [d.id, d])) };
