// =====================================================================
//  ВИДЫ КЛЮЧЕЙ. Ключи не покупаются — они вырастают из семян (см. seeds.js).
//  Новый ключ: допиши объект и положи спрайт public/assets/sprites/key_<id>.svg (или .png).
//
//  rarity  — common | uncommon | rare | epic | legendary
//  sell    — цена продажи одного ключа;  xp — опыт за сбор (добавляется к опыту семени)
//  seeds   — из каких семян выпадает (id из seeds.js). Пустой список / fromSeeds:false — не выпадает.
//  weight  — вес внутри своей редкости (по умолчанию 1): чем больше, тем чаще среди равных
//  tags    — метки для модификаторов: 'water' — «водяной» ключ (шанс выше рядом с ключом-родником)
//  effect  — особое поведение: note | spring | hash | bonus | rate (обрабатывается в game.js и клиенте)
// =====================================================================
const ALL = ['plain', 'rusty', 'shiny', 'night', 'mystery'];

const KEYS = [
  // ---------- обычные ----------
  { id: 'domofon', name: 'Ключ от домофона', rarity: 'common', sell: 4, xp: 2, weight: 6, seeds: ['plain', 'rusty', 'shiny'],
    desc: 'Пиликает «открыто», даже когда закрыто.' },
  { id: 'mailbox', name: 'Ключ от почтового ящика', rarity: 'common', sell: 9, xp: 3, weight: 4, seeds: ['plain', 'shiny', 'mystery'],
    desc: 'Открывает ящик, набитый рекламой пиццы.' },
  { id: 'garage', name: 'Гаражный ключ', rarity: 'common', sell: 22, xp: 4, weight: 2, seeds: ['plain', 'rusty', 'shiny', 'night'],
    desc: 'Пахнет бензином и папиными секретами.' },
  { id: 'soviet', name: 'Ржавый советский ключ', rarity: 'common', sell: 36, xp: 5, weight: 1, seeds: ['rusty', 'shiny', 'mystery'],
    desc: 'Найден в бабушкином серванте. От чего — не знает даже бабушка.' },
  { id: 'barn', name: 'Ключ от сарая', rarity: 'common', sell: 5, xp: 2, weight: 4, seeds: ['plain', 'rusty'],
    desc: 'Там грабли. На грабли лучше не наступать.' },
  { id: 'gate', name: 'Ключ от калитки', rarity: 'common', sell: 6, xp: 2, weight: 4, seeds: ['plain', 'rusty', 'shiny'],
    desc: 'Калитка всё равно открыта — щеколда сломана с 2009-го.' },
  { id: 'nightstand', name: 'Ключ от тумбочки', rarity: 'common', sell: 7, xp: 2, weight: 3, seeds: ['plain', 'shiny', 'mystery'],
    desc: 'Защищает самое ценное: зарядки от телефонов, которых уже нет.' },
  { id: 'pool', name: 'Ключ от шкафчика в бассейне', rarity: 'common', sell: 8, xp: 3, weight: 3, seeds: ['plain', 'shiny', 'night'], tags: ['water'],
    desc: 'На резинке. Оставляет на запястье след на весь день.' },
  { id: 'tablet', name: 'Магнитная таблетка', rarity: 'common', sell: 8, xp: 3, weight: 3, seeds: ['plain', 'shiny'],
    desc: 'Пиликает у подъезда. Не путать с аспирином.' },
  { id: 'string', name: 'Ключ на верёвочке', rarity: 'common', sell: 6, xp: 2, weight: 3, seeds: ['plain', 'rusty', 'mystery'],
    desc: 'Как у школьника на шее. Мама велела не терять.' },
  { id: 'doormat', name: 'Ключ под ковриком', rarity: 'common', sell: 10, xp: 3, weight: 2, seeds: ['plain', 'rusty', 'night'],
    desc: 'Самый надёжный тайник. Ну, кроме всех остальных.' },
  // ---------- необычные ----------
  { id: 'wrench', name: 'Гаечный ключ на 13', rarity: 'uncommon', sell: 65, xp: 10, weight: 2, seeds: ['plain', 'rusty', 'shiny', 'mystery'],
    desc: 'Не тот ключ, но тоже ключ.' },
  { id: 'treble', name: 'Скрипичный ключ', rarity: 'uncommon', sell: 110, xp: 12, seeds: ['plain', 'shiny', 'night', 'mystery'],
    desc: 'Открывает нотный стан. При сборе играет ноту.', effect: 'note' },
  { id: 'adjustable', name: 'Разводной ключ', rarity: 'uncommon', sell: 45, xp: 8, weight: 2, seeds: ['rusty', 'shiny', 'mystery'],
    desc: 'Подходит ко всему. Особенно к пальцам.' },
  { id: 'hex', name: 'Шестигранник от мебели', rarity: 'uncommon', sell: 30, xp: 8, weight: 2, seeds: ['plain', 'shiny', 'mystery'],
    desc: 'Из коробки со шкафом. Лишние детали — это нормально.' },
  { id: 'bike', name: 'Ключ от велозамка', rarity: 'uncommon', sell: 40, xp: 8, seeds: ['plain', 'shiny', 'night'],
    desc: 'Замок на месте. Велосипед — вопрос открытый.' },
  { id: 'lift', name: 'Ключ от лифта', rarity: 'uncommon', sell: 55, xp: 9, seeds: ['shiny', 'night', 'mystery'],
    desc: 'Треугольный. Есть только у лифтёра и у тебя.' },
  { id: 'hotel', name: 'Ключ-карта отеля', rarity: 'uncommon', sell: 50, xp: 9, seeds: ['shiny', 'night', 'mystery'],
    desc: 'Номер 404. Перестаёт работать ровно в ту секунду, когда нужна.' },
  { id: 'toy', name: 'Ключ от заводной игрушки', rarity: 'uncommon', sell: 35, xp: 8, seeds: ['plain', 'shiny', 'mystery'],
    desc: 'Три оборота — и мышка едет под диван навсегда.' },
  // ---------- редкие ----------
  { id: 'spring', name: 'Ключ-родник', rarity: 'rare', sell: 160, xp: 25, seeds: ['plain', 'shiny', 'night', 'mystery'], tags: ['water'],
    desc: 'Бьёт из-под земли. Созрев, ускоряет и «поливает удачей» соседние грядки.', effect: 'spring' },
  { id: 'crypto', name: 'Ключ шифрования', rarity: 'rare', sell: 200, xp: 25, seeds: ['shiny', 'night', 'mystery'],
    desc: '256 бит чистого счастья. При сборе показывает хэш.', effect: 'hash' },
  { id: 'safe', name: 'Ключ от сейфа', rarity: 'rare', sell: 140, xp: 22, seeds: ['shiny', 'night', 'mystery'],
    desc: 'Сейф пустой, но ключ — внушает.' },
  { id: 'tractor', name: 'Ключ зажигания трактора', rarity: 'rare', sell: 120, xp: 20, seeds: ['plain', 'shiny', 'mystery'],
    desc: 'Беларус заводится с полоборота. Ну, с пятого.' },
  { id: 'cuffs', name: 'Ключ от наручников', rarity: 'rare', sell: 110, xp: 20, seeds: ['night', 'mystery'],
    desc: 'Лучше иметь и не нуждаться, чем наоборот.' },
  { id: 'jam', name: 'Ключ от бабушкиной кладовки', rarity: 'rare', sell: 130, xp: 22, seeds: ['plain', 'shiny', 'night'],
    desc: 'За дверью — сорок банок малинового. Охраняется строже Форт-Нокса.' },
  // ---------- эпические ----------
  { id: 'ege', name: 'Ключ к ответам ЕГЭ', rarity: 'epic', sell: 290, xp: 50, seeds: ['shiny', 'night', 'mystery'],
    desc: 'Все ответы сходятся. К варианту, которого не было.' },
  { id: 'windows', name: 'Ключ от Windows', rarity: 'epic', sell: 240, xp: 45, seeds: ['shiny', 'mystery'],
    desc: 'Лицензионный, честно. Наклейка же есть.' },
  { id: 'apikey', name: 'API-ключ', rarity: 'epic', sell: 260, xp: 45, seeds: ['night', 'mystery'],
    desc: 'Не коммить в репозиторий. Уже закоммитил? Ой.' },
  { id: 'rate', name: 'Ключевая ставка', rarity: 'epic', sell: 200, xp: 40, seeds: ['shiny', 'night', 'mystery'], effect: 'rate',
    desc: 'Соседи могут её повышать — раз в сутки каждый. Продашь — ставка обнулится.' },
  // ---------- легендарные ----------
  { id: 'golden', name: 'Золотой ключик', rarity: 'legendary', sell: 340, xp: 120, seeds: ['night', 'mystery'],
    desc: 'Открывает дверцу за нарисованным очагом. Нос в комплект не входит.' },
  { id: 'money', name: 'Ключ от квартиры, где деньги лежат', rarity: 'legendary', sell: 600, xp: 150, seeds: ['night', 'mystery'],
    desc: 'Тот самый. Продашь — получишь случайный бонус.', effect: 'bonus' },
  { id: 'heart', name: 'Ключ от сердца', rarity: 'legendary', sell: 500, xp: 120, seeds: ['night', 'mystery'],
    desc: 'Подходит только к одному замку. Подбирать не советуем.' },
  // ---------- «наэлектризованные»: растут из семян, но в грозу — гораздо чаще (тег storm) ----------
  { id: 'zap', name: 'Наэлектризованный ключ', rarity: 'rare', sell: 150, xp: 24, weight: 0.4, seeds: ['shiny', 'night', 'mystery'], tags: ['storm'],
    desc: 'Бьёт током каждого, кто скажет «да это просто ключ».' },
  { id: 'thunder', name: 'Ключ от грозовой тучи', rarity: 'epic', sell: 270, xp: 48, weight: 0.4, seeds: ['night', 'mystery'], tags: ['storm'],
    desc: 'Если потерять — пойдёт дождь. Проверено на огурцах.' },
  // ---------- водяные: только с рыбалки на Пруду-роднике (из семян не растут) ----------
  { id: 'boathouse', name: 'Ключ от лодочной станции', rarity: 'common', sell: 14, xp: 3, seeds: [], fromSeeds: false, tags: ['water'], source: 'fishing',
    desc: 'Станцию закрыли в 1998-м. Лодки до сих пор ждут.' },
  { id: 'icehole', name: 'Ключ, который утопили в проруби', rarity: 'uncommon', sell: 45, xp: 9, seeds: [], fromSeeds: false, tags: ['water'], source: 'fishing',
    desc: 'Дядя Миша полез за ним в январе. Ключ нашёлся, дядя Миша — к весне.' },
  { id: 'mermaid', name: 'Ключ русалки', rarity: 'rare', sell: 150, xp: 22, seeds: [], fromSeeds: false, tags: ['water'], source: 'fishing',
    desc: 'Открывает сундук на дне. Сундук где-то не тут.' },
  { id: 'bridge', name: 'Связка, уроненная с моста', rarity: 'epic', sell: 250, xp: 45, seeds: [], fromSeeds: false, tags: ['water'], source: 'fishing',
    desc: '«Сфоткаю красиво над водой», — сказал хозяин. Последние слова связки.' },
  { id: 'thatone', name: 'Тот самый ключ, который лежал', rarity: 'legendary', sell: 800, xp: 200, seeds: [], fromSeeds: false,
    desc: 'Не растёт. Его можно только найти — когда он где-то лежит.' },
];

// «Ключевая ставка»: каждый сосед раз в сутки повышает её цену у хозяина на step, максимум max (доли).
const RATE = { step: 0.1, max: 2.0 };

const RARITY_ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
const RARITY = {
  common:    { name: 'обычный',     color: null,      xp: 0 },
  uncommon:  { name: 'необычный',   color: '#59d35b', xp: 0 },
  rare:      { name: 'редкий',      color: '#46a6ff', xp: 0 },
  epic:      { name: 'эпический',   color: '#b46cff', xp: 0 },
  legendary: { name: 'легендарный', color: '#ffc531', xp: 0 },
};

module.exports = { KEYS, RARITY, RARITY_ORDER, RATE, ALL_SEEDS: ALL };
