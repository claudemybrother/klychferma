// =====================================================================
//  СВЯЗКИ (кланы). Логика — src/clans.js. Неделя — по Новосибирску, с понедельника.
// =====================================================================
const CLANS = {
  createPrice: 1500,          // создать связку, монет
  createLevel: 5,             // с какого уровня можно создать
  joinLevel: 2,               // с какого уровня можно вступить
  maxMembers: 10,             // участников в связке
  nameMax: 24,                // название — до 24 символов, выводится только как текст
  descMax: 140,               // описание
  icons: ['clan_key', 'clan_lock', 'clan_carrot', 'clan_crown', 'clan_skull', 'clan_drop', 'clan_star', 'clan_gear'],
  requestTtlDays: 7,          // заявки и приглашения живут неделю
  // общий склад: класть может каждый; брать участнику — не больше N предметов в сутки, главе — без лимита
  storage: { memberTakePerDay: 5, coinsTakePerDay: 300, logSize: 60 },
  tzHours: 7,
  // очки рейтинга недели: за действия участников
  points: { harvest: 1, nwater: 2, chest: 5, lockpick: 5, fish: 2, lying: 20, merchant: 3 },
  // задания недели: прогресс общий для всей связки; награда — каждому участнику (забирает сам)
  questsPerWeek: 3,
  quests: [
    { id: 'harvest', text: 'Соберите вместе {n} ключей', type: 'harvest', n: 400, reward: { coins: 250, seeds: { shiny: 2 } } },
    { id: 'nwater', text: 'Полейте соседям {n} грядок', type: 'nwater', n: 120, reward: { coins: 200, fert: 2 } },
    { id: 'chest', text: 'Откройте {n} сундуков', type: 'chest', n: 25, reward: { coins: 250, pick: 2 } },
    { id: 'fish', text: 'Поймайте в пруду {n} раз', type: 'fish', n: 60, reward: { coins: 200, seeds: { night: 1 } } },
    { id: 'plant', text: 'Посадите {n} семян', type: 'plant', n: 300, reward: { coins: 200, seeds: { plain: 5 } } },
    { id: 'sell', text: 'Продайте {n} ключей', type: 'sell', n: 500, reward: { coins: 300 } },
  ],
  claimMinHours: 24,          // награду за задание недели берёт тот, кто в связке не меньше суток (нельзя «забежать» за наградой)
  ratingTop: 20,
};
module.exports = { CLANS };
