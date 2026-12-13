// =====================================================================
//  ДОСТИЖЕНИЯ. Проверяет и выдаёт сервер (src/achievements.js).
//  tier   — bronze | silver | gold
//  stat   — счётчик (растёт от событий игры: plant, water, nwater, harvest, harvest_rare, harvest_rusty, sell, sell:<ключ>,
//           craft, dig, chest, lockpick, pickbreak, fish, junk:<id>, steal, lying, merchant, trade, gift)
//  или check — вычисляемое: level | collection (разных ключей) | has (ключ в коллекции) | hasAll (все ключи из списка) | streak (дней подряд)
//  goal   — сколько нужно;  hidden — скрытое (до получения видно «???»)
//  icon   — спрайт в центре медали;  reward — { coins, seeds: {id: n}, decor: id, title: id }
// =====================================================================
const ACHIEVEMENTS = [
  // ---------- урожай ----------
  { id: 'harvest1', name: 'Первый урожай', desc: 'Собери первый ключ', tier: 'bronze', stat: 'harvest', goal: 1, icon: 'key_domofon', reward: { coins: 30 } },
  { id: 'harvest100', name: 'Огородник', desc: 'Собери 100 ключей', tier: 'silver', stat: 'harvest', goal: 100, icon: 'key_garage', reward: { coins: 300, seeds: { night: 2 } } },
  { id: 'harvest1000', name: 'Ключевой магнат', desc: 'Собери 1000 ключей', tier: 'gold', stat: 'harvest', goal: 1000, icon: 'key_money', reward: { coins: 1500, decor: 'scarecrow', title: 'magnate' } },
  { id: 'rare25', name: 'Редкий гость', desc: 'Вырасти 25 ключей редкости «необычный» и выше', tier: 'silver', stat: 'harvest_rare', goal: 25, icon: 'key_safe', reward: { coins: 250, seeds: { shiny: 3 } } },
  { id: 'plant50', name: 'Сеятель', desc: 'Посади 50 семян', tier: 'bronze', stat: 'plant', goal: 50, icon: 'seed_plain', reward: { coins: 80, seeds: { plain: 5 } } },
  { id: 'plant500', name: 'Посевная кампания', desc: 'Посади 500 семян', tier: 'silver', stat: 'plant', goal: 500, icon: 'seed_shiny', reward: { coins: 400, seeds: { mystery: 1 } } },
  { id: 'water50', name: 'Лейка в руке', desc: 'Полей свои грядки 50 раз', tier: 'bronze', stat: 'water', goal: 50, icon: 'tool_water', reward: { coins: 60 } },
  { id: 'water500', name: 'Повелитель влаги', desc: 'Полей свои грядки 500 раз', tier: 'silver', stat: 'water', goal: 500, icon: 'tool_water', reward: { coins: 350, seeds: { night: 2 } } },
  // ---------- соседи ----------
  { id: 'nwater30', name: 'Добрый сосед', desc: 'Полей соседям 30 грядок', tier: 'bronze', stat: 'nwater', goal: 30, icon: 'tool_neighbors', reward: { coins: 100 } },
  { id: 'nwater300', name: 'Душа деревни', desc: 'Полей соседям 300 грядок', tier: 'gold', stat: 'nwater', goal: 300, icon: 'tool_neighbors', reward: { coins: 800, seeds: { mystery: 2 }, title: 'kind' } },
  { id: 'steal20', name: 'Ловкие руки', desc: 'Стащи у соседей 20 ключей', tier: 'silver', stat: 'steal', goal: 20, icon: 'tool_hand', reward: { coins: 200 } },
  { id: 'gift5', name: 'Щедрая душа', desc: 'Подари соседям 5 семян', tier: 'bronze', stat: 'gift', goal: 5, icon: 'seed_mystery', reward: { coins: 80 } },
  { id: 'trade5', name: 'Меняла', desc: 'Соверши 5 обменов', tier: 'bronze', stat: 'trade', goal: 5, icon: 'tool_keyring', reward: { coins: 120 } },
  // ---------- торговля ----------
  { id: 'sell100', name: 'Торгаш', desc: 'Продай 100 ключей', tier: 'bronze', stat: 'sell', goal: 100, icon: 'coin', reward: { coins: 100 } },
  { id: 'sell1000', name: 'Оптовик', desc: 'Продай 1000 ключей', tier: 'silver', stat: 'sell', goal: 1000, icon: 'coin', reward: { coins: 600 } },
  // ---------- коллекция и уровень ----------
  { id: 'col10', name: 'Начинающий коллекционер', desc: 'Собери 10 разных ключей', tier: 'bronze', check: 'collection', goal: 10, icon: 'tool_keyring', reward: { coins: 100 } },
  { id: 'col25', name: 'Коллекционер', desc: 'Собери 25 разных ключей', tier: 'silver', check: 'collection', goal: 25, icon: 'tool_keyring', reward: { coins: 400, seeds: { mystery: 1 } } },
  { id: 'col35', name: 'Великий ключник', desc: 'Собери 35 разных ключей', tier: 'gold', check: 'collection', goal: 35, icon: 'key_golden', reward: { coins: 1200, decor: 'key_monument', title: 'collector' } },
  { id: 'lvl5', name: 'Пятёрочка', desc: 'Дорасти до 5 уровня', tier: 'bronze', check: 'level', goal: 5, icon: 'star', reward: { coins: 50 } },
  { id: 'lvl10', name: 'Опытный ключник', desc: 'Дорасти до 10 уровня', tier: 'silver', check: 'level', goal: 10, icon: 'star', reward: { coins: 250 } },
  { id: 'lvl20', name: 'Старейшина огорода', desc: 'Дорасти до 20 уровня', tier: 'gold', check: 'level', goal: 20, icon: 'star', reward: { coins: 1000, title: 'elder' } },
  { id: 'golden', name: 'Тот самый Золотой ключик', desc: 'Вырасти Золотой ключик', tier: 'gold', check: 'has', key: 'golden', goal: 1, icon: 'key_golden', reward: { coins: 300 } },
  { id: 'storm', name: 'Ловец молний', desc: 'Вырасти наэлектризованный ключ', tier: 'silver', check: 'hasAll', keys: ['zap'], goal: 1, icon: 'key_zap', reward: { coins: 200 } },
  { id: 'water4', name: 'Водяной', desc: 'Выуди из пруда все 4 водяных ключа', tier: 'gold', check: 'hasAll', keys: ['boathouse', 'icehole', 'mermaid', 'bridge'], goal: 4, icon: 'key_mermaid', reward: { coins: 700, title: 'waterman' } },
  { id: 'streak7', name: 'Без выходных', desc: 'Заходи 7 дней подряд', tier: 'silver', check: 'streak', goal: 7, icon: 'calendar', reward: { coins: 200, seeds: { shiny: 2 } } },
  // ---------- мастерская, сундуки, мини-игры ----------
  { id: 'craft20', name: 'Мастер на все руки', desc: '20 раз поработай в мастерской', tier: 'silver', stat: 'craft', goal: 20, icon: 'anvil', reward: { coins: 200 } },
  { id: 'dig20', name: 'Кладоискатель', desc: 'Покопай металлоискателем 20 раз', tier: 'silver', stat: 'dig', goal: 20, icon: 'detector_spot', reward: { coins: 200 } },
  { id: 'chest10', name: 'Открыватель', desc: 'Открой 10 сундуков', tier: 'bronze', stat: 'chest', goal: 10, icon: 'chest', reward: { coins: 120 } },
  { id: 'chest50', name: 'Хранитель сундуков', desc: 'Открой 50 сундуков', tier: 'gold', stat: 'chest', goal: 50, icon: 'chest', reward: { coins: 700, seeds: { mystery: 2 } } },
  { id: 'pick10', name: 'Медвежатник', desc: 'Взломай отмычкой 10 замков', tier: 'silver', stat: 'lockpick', goal: 10, icon: 'pick', reward: { coins: 250, title: 'safecracker' } },
  { id: 'fish25', name: 'Рыбак', desc: 'Поймай 25 раз что-нибудь в пруду', tier: 'bronze', stat: 'fish', goal: 25, icon: 'bobber', reward: { coins: 150 } },
  { id: 'lying1', name: 'Первым на месте', desc: 'Подбери ключ, который лежал', tier: 'silver', stat: 'lying', goal: 1, icon: 'key_thatone', reward: { coins: 200 } },
  // ---------- скрытые и смешные ----------
  { id: 'wrongdoor', name: 'Ключ не от той двери', desc: 'Продай 100 ключей от домофона', tier: 'silver', stat: 'sell:domofon', goal: 100, hidden: true, icon: 'key_domofon', reward: { coins: 300, title: 'wrongdoor' } },
  { id: 'boots', name: 'Сапожник', desc: 'Выуди из пруда 10 старых сапог', tier: 'bronze', stat: 'junk:boot', goal: 10, hidden: true, icon: 'junk_boot', reward: { coins: 100 } },
  { id: 'snap10', name: 'Хрусь!', desc: 'Сломай 10 отмычек', tier: 'bronze', stat: 'pickbreak', goal: 10, hidden: true, icon: 'pick', reward: { coins: 50, seeds: { rusty: 3 } } },
  { id: 'rusty10', name: 'Ржавчина не спит', desc: 'Собери 10 заржавевших урожаев', tier: 'bronze', stat: 'harvest_rusty', goal: 10, hidden: true, icon: 'key_soviet', reward: { coins: 60 } },
  { id: 'merchant5', name: 'Постоянный клиент', desc: 'Купи 5 товаров у бродячего торговца', tier: 'bronze', stat: 'merchant', goal: 5, hidden: true, icon: 'merchant', reward: { coins: 150 } },
];
const ACH_TIERS = { bronze: { name: 'Бронза', color: '#c77b3a' }, silver: { name: 'Серебро', color: '#9aa7b4' }, gold: { name: 'Золото', color: '#f0b324' } };
const MEDALS_MAX = 3;      // сколько медалей можно выставить в профиле
module.exports = { ACHIEVEMENTS, ACH_BY_ID: Object.fromEntries(ACHIEVEMENTS.map(a => [a.id, a])), ACH_TIERS, MEDALS_MAX };
