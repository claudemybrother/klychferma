// Шина игровых событий — точка расширения для будущих механик.
// События: 'harvest', 'ripen', 'sell', 'visit', 'purchase'.
// Пример будущего модуля (src/features/lying-key.js):
//   hooks.on('harvest', ctx => { /* шанс, что ключ «лежит» где-то в соцсети */ });
// Обработчики синхронные и не должны бросать исключения в игровую логику.
const handlers = {};
module.exports = {
  on(ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); },
  emit(ev, ctx) { for (const fn of handlers[ev] || []) { try { fn(ctx); } catch (e) { console.error('hook', ev, e); } } },
};
