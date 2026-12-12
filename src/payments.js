// Донат за голоса Калтента.
// Схема: клиент → /api/donate/prepare (можно ли купить) → VKAPI.buy(price, title) →
//        /api/donate/confirm {item, signature} → сервер проверяет pay.verifyOrder → начисляет.
// Подпись Калтента НЕ содержит id пользователя и товара — только сумму и время,
// поэтому товар определяем по item, а сумму для проверки берём из нашего конфига.
const C = require('./config');
const G = require('./game');
const ovk = require('./kaltent');

const DEV = process.env.DEV_PAYMENTS === '1';
const SIG_MAX_AGE = 30 * 60e3;          // подпись старше 30 минут не принимаем
const { fail } = G;

function itemOf(id) {
  const d = C.DONATE_BY_ID[String(id || '')];
  if (!d) fail('Нет такого товара');
  return d;
}

// Можно ли сейчас купить (проверяем ДО оплаты, чтобы человек не платил за невозможное).
async function eligibility(q, p, d) {
  const e = d.effect;
  if (e.plot && p.plots_paid >= C.BALANCE.maxPaidPlots) return 'Платных грядок уже максимум';
  if (e.trinket && JSON.parse(p.trinkets || '[]').includes(e.trinket)) return 'Этот брелок у тебя уже есть';
  if (e.costume && G.jsonList(p.costumes).includes(e.costume)) return 'Этот костюм у тебя уже есть';
  if (e.theme && G.jsonList(p.themes).includes(e.theme)) return 'Эта тема у тебя уже есть';
  if (e.grease) {
    if (p.grease_day === G.dayNum()) return 'Смазку можно брать раз в сутки';
    const plots = await G.farmView(q, p);
    if (!plots.some(x => x.state === 'growing')) return 'Сначала посади что-нибудь — смазывать нечего';
  }
  return null;
}

async function prepare(q, p, id) {
  const d = itemOf(id);
  const why = await eligibility(q, p, d);
  if (why) fail(why);
  return { item: d.id, price: d.price, title: d.title, dev: DEV };
}

async function applyEffect(q, p, d) {
  const e = d.effect, out = { item: d.id };
  if (e.coins) { p.coins += e.coins; out.coins = e.coins; }
  if (e.plot) { p.plots_paid += e.plot; out.plots = G.plotLimit(p); }
  if (e.trinket) { const t = JSON.parse(p.trinkets || '[]'); if (!t.includes(e.trinket)) t.push(e.trinket); p.trinkets = JSON.stringify(t); out.trinket = e.trinket; }
  if (e.frameDays) { p.frame_until = Math.max(Date.now(), p.frame_until) + e.frameDays * 86400e3; out.frameUntil = p.frame_until; }
  if (e.seeds) {
    const got = [];
    for (let i = 0; i < e.seeds.count; i++) { const s = e.seeds.pool[Math.floor(Math.random() * e.seeds.pool.length)]; await G.invAdd(q, p.id, 'seed:' + s, 1); got.push(s); }
    out.seeds = got;
  }
  if (e.gnomeHours) { require('./mechanics').addGnome(p, e.gnomeHours); out.gnomeUntil = p.gnome_until; }
  if (e.fert) { await G.invAdd(q, p.id, 'fert', e.fert); out.fert = e.fert; }
  if (e.decor) { await G.invAdd(q, p.id, 'decor:' + e.decor, 1); out.decor = e.decor; }
  if (e.costume) { const cs = G.jsonList(p.costumes); if (!cs.includes(e.costume)) cs.push(e.costume); p.costumes = JSON.stringify(cs); p.costume = e.costume; out.costume = e.costume; }
  if (e.theme) { const th = G.jsonList(p.themes); if (!th.includes(e.theme)) th.push(e.theme); p.themes = JSON.stringify(th); p.theme = e.theme; out.theme = e.theme; }
  if (e.grease) { out.ripened = await G.ripenAll(q, p); p.grease_day = G.dayNum(); }
  return out;
}

// Ответ buy(): { outSum, description, signature: "<unix time>,<hmac>" }
async function confirm(q, p, id, signature) {
  const d = itemOf(id), now = Date.now();
  signature = String(signature || '').trim();
  const isDev = signature.startsWith('dev,');
  if (isDev) {
    if (!DEV) fail('Тестовые покупки выключены на этом сервере', 403);
  } else {
    if (!/^\d{9,11},[0-9a-f]{128}$/i.test(signature)) fail('Странная подпись платежа');
    if (!ovk.paymentsConfigured()) fail('Платежи не настроены на сервере (нет OVK_TOKEN / OVK_APP_ID). Голоса не потеряны — напиши автору игры.', 503);
  }
  const sigTime = isDev ? now : Number(signature.split(',')[0]) * 1000;

  // повторное использование платежа
  const old = await q('SELECT * FROM purchases WHERE signature=$1', [signature]);
  let row = old.rows[0];
  if (row) {
    if (Number(row.player_id) !== p.id) fail('Этот платёж уже использован', 409);
    if (row.status === 'ok' || row.status === 'dev') fail('Этот платёж уже зачтён', 409);
    if (row.status === 'invalid' && row.item === d.id) fail('Платёж не прошёл проверку', 402);
    // 'pending' / 'error' — повторяем проверку (сбой сети); 'invalid' с другим товаром — проверяем сумму этого товара
    if (row.item !== d.id) {
      if (row.status !== 'invalid') fail('Этот платёж уже использован', 409);
      await q(`UPDATE purchases SET item=$2, price=$3, updated=$4 WHERE id=$1`, [row.id, d.id, d.price, now]);
    }
  } else {
    if (!isDev && Math.abs(now - sigTime) > SIG_MAX_AGE) fail('Платёж слишком старый');
    const r = await q(`INSERT INTO purchases(player_id,kid,item,price,signature,sig_time,status,created,updated)
                       VALUES($1,$2,$3,$4,$5,$6,'pending',$7,$7) RETURNING *`, [p.id, p.kid, d.id, d.price, signature, sigTime, now]);
    row = r.rows[0];
  }

  if (!isDev) {
    let ok = false;
    try { ok = await ovk.verifyOrder(d.price, signature); }
    catch (e) {
      if (e.network) {
        await q(`UPDATE purchases SET status='error', detail=$2, updated=$3 WHERE id=$1`, [row.id, e.message, Date.now()]);
        return { retry: true, error: 'Не удалось связаться с Калтентом. Покупка сохранена — попробуем ещё раз.' };
      }
      ok = false;
    }
    if (!ok) {
      await q(`UPDATE purchases SET status='invalid', detail=$2, updated=$3 WHERE id=$1`, [row.id, 'verifyOrder: false', Date.now()]);
      // не fail(): иначе транзакция откатится и запись о плохом платеже пропадёт
      return { __status: 402, error: 'Калтент не подтвердил платёж' };
    }
  }

  // Платёж настоящий. Если товар стал недоступен (например, смазку уже взяли), выдаём монеты взамен.
  const why = await eligibility(q, p, d);
  let granted;
  if (why) { p.coins += d.price * 150; granted = { item: d.id, coins: d.price * 150, replaced: why }; }
  else granted = await applyEffect(q, p, d);
  await q(`UPDATE purchases SET status=$2, detail=$3, updated=$4 WHERE id=$1`, [row.id, isDev ? 'dev' : 'ok', JSON.stringify(granted), Date.now()]);
  require('./hooks').emit('purchase', { player: p.id, item: d.id, price: d.price });
  return { granted };
}

module.exports = { DEV, prepare, confirm };
