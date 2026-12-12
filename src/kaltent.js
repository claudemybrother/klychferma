// Обращения сервера к API Калтента (OpenVK).
// Нужен токен аккаунта-ВЛАДЕЛЬЦА приложения: pay.verifyOrder отвечает только владельцу,
// а на kaltent.online даже pay.getIdByMarketingId требует авторизации.
const OVK_URL = (process.env.OVK_URL || 'https://kaltent.online').replace(/\/+$/, '');
const OVK_TOKEN = process.env.OVK_TOKEN || '';
const OVK_APP_ID = process.env.OVK_APP_ID || '';

const configured = () => !!OVK_TOKEN;
const paymentsConfigured = () => !!(OVK_TOKEN && OVK_APP_ID);

class OvkError extends Error {
  constructor(msg, code, network) { super(msg); this.code = code; this.network = !!network; }
}

async function call(method, params) {
  const qs = new URLSearchParams({ ...params, access_token: OVK_TOKEN, v: '5.131' });
  let r;
  try {
    // GET, как в документации OpenVK: параметры в строке запроса
    r = await fetch(`${OVK_URL}/method/${method}?${qs}`, { signal: AbortSignal.timeout(8000) });
  } catch (e) { throw new OvkError('Калтент не отвечает', -1, true); }
  let j;
  try { j = await r.json(); } catch (e) { throw new OvkError('Калтент вернул не JSON (HTTP ' + r.status + ')', -1, true); }
  if (j.error_code !== undefined) throw new OvkError(j.error_msg || 'Ошибка API', j.error_code);
  if (j.error) throw new OvkError(j.error.error_msg || 'Ошибка API', j.error.error_code);
  return j.response;
}

// marketing_id = hex(id) + "_" + base64(HMAC-sha512/224(hex, секрет Калтента)).
// Подделать нельзя; проверить может только Калтент → возвращает настоящий id.
async function idByMarketingId(mid) {
  const id = await call('pay.getIdByMarketingId', { marketing_id: mid });
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) throw new OvkError('Странный ответ на проверку пользователя', -2);
  return n;
}

async function userInfo(id) {
  const r = await call('users.get', { user_ids: String(id), fields: 'photo_100,photo_200' });
  const u = Array.isArray(r) ? r[0] : null;
  if (!u) return null;
  return { name: [u.first_name, u.last_name].filter(Boolean).join(' '), av: u.photo_100 || u.photo_200 || null };
}

const friendsCache = new Map();
async function friendIds(id) {
  const c = friendsCache.get(id);
  if (c && Date.now() - c.at < 10 * 60e3) return c.ids;
  const r = await call('friends.get', { user_id: String(id), count: '1000' });
  const items = Array.isArray(r) ? r : (r && r.items) || [];
  const ids = items.map(x => String(typeof x === 'object' ? x.id : x));
  friendsCache.set(id, { at: Date.now(), ids });
  return ids;
}

// Платёж: signature = "<unix time>," + HMAC-whirlpool("appId:amount:time").
// true — платёж настоящий, иначе OvkError (code 4 — подпись не сошлась).
async function verifyOrder(amount, signature) {
  const r = await call('pay.verifyOrder', { app_id: OVK_APP_ID, amount: String(amount), signature });
  return r === true || r === 1 || r === '1';
}

module.exports = { OVK_URL, configured, paymentsConfigured, idByMarketingId, userInfo, friendIds, verifyOrder, OvkError };
