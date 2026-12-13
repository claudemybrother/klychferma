// Титулы игроков. frame — спрайт рамки вокруг аватара (часть рамки, ник не перекрывает).
// Сейчас: «Ключник месяца» (донат). Дальше сюда добавятся титулы за достижения и «Ферму недели».
const TITLES = {
  month: { name: 'Ключник месяца', frame: 'frame_month' },
  farmweek: { name: 'Ферма недели', frame: 'frame_farmweek' },   // победителю — на неделю
  // за достижения (выбирается на экране «Достижения»)
  magnate: { name: 'Ключевой магнат', frame: 'frame_ach' },
  kind: { name: 'Душа деревни', frame: 'frame_ach' },
  collector: { name: 'Великий ключник', frame: 'frame_ach' },
  elder: { name: 'Старейшина огорода', frame: 'frame_ach' },
  waterman: { name: 'Водяной', frame: 'frame_ach' },
  safecracker: { name: 'Медвежатник', frame: 'frame_ach' },
  wrongdoor: { name: 'Ключ не от той двери', frame: 'frame_ach' },
};
module.exports = { TITLES };
