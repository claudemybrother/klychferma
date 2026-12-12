// Имитация API Калтента для проверки боевого пути (вход по marketing_id, pay.verifyOrder).
// node tools/mock-ovk.js → слушает :3078. Только для тестов.
const http = require('http');
const VALID_SIG = new Set();
const T = Math.floor(Date.now() / 1000);
VALID_SIG.add(T + ',' + 'a'.repeat(128));          // «настоящий» платёж на 3 голоса
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), m = u.pathname.replace('/method/', ''), p = Object.fromEntries(u.searchParams);
  const out = o => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (p.access_token !== 'owner-token') return out({ error_code: 5, error_msg: 'User authorization required' });
  if (m === 'pay.getIdByMarketingId') return p.marketing_id === '2a_' + 'Q'.repeat(38) ? out({ response: 42 }) : out({ error_code: 4, error_msg: 'Invalid marketing id' });
  if (m === 'users.get') return out({ response: [{ id: 42, first_name: 'Ключник', last_name: 'Настоящий', photo_100: 'https://kaltent.online/a.jpg' }] });
  if (m === 'friends.get') return out({ response: { count: 0, items: [] } });
  if (m === 'pay.verifyOrder') return String(p.signature).endsWith(',' + 'a'.repeat(128)) && p.amount === '3' && p.app_id === '7' ? out({ response: true }) : out({ error_code: 4, error_msg: 'Invalid order' });
  out({ error_code: 3, error_msg: 'Unknown method' });
}).listen(3078, () => console.log('mock ovk :3078, valid sig ' + T));
