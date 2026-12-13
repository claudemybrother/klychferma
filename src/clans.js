// Связки (кланы). Всё на сервере: роли, заявки, склад с журналом, очки и задания недели.
// Название и описание хранятся как есть (без управляющих символов) и выводятся клиентом только как текст.
const crypto = require('crypto');
const { CLANS } = require('./config/clans');

const H = 3600e3, D = 24 * H, W = 7 * D;
const G = () => require('./game');
const fail = (...a) => G().fail(...a);
// неделя по Новосибирску с понедельника (1970-01-01 — четверг, поэтому +3 дня)
const weekNum = (t = Date.now()) => Math.floor((t + CLANS.tzHours * H + 3 * D) / W);
const weekEnd = wk => (wk + 1) * W - 3 * D - CLANS.tzHours * H;
const dayNum = (t = Date.now()) => Math.floor((t + CLANS.tzHours * H) / D);
const clean = (s, max) => Array.from(String(s ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').trim()).slice(0, max).join('');

// кэш «id связки → название и значок» — для подписи у аватара (publicPlayer синхронный)
const cache = new Map();
let warmed = false;
async function warm(q) {
  if (warmed) return;
  for (const c of (await q('SELECT id, name, icon FROM clans')).rows) cache.set(Number(c.id), { id: Number(c.id), name: c.name, icon: c.icon });
  warmed = true;
}
const publicClan = id => (id && cache.get(Number(id))) || null;

async function clanRow(q, id) { const r = (await q('SELECT * FROM clans WHERE id=$1', [Number(id)])).rows[0]; if (!r) fail('Связка не найдена', 404); return r; }
async function memberOf(q, pid) { return (await q('SELECT * FROM clan_members WHERE player_id=$1', [pid])).rows[0] || null; }
async function membersCount(q, cid) { return Number((await q('SELECT COUNT(*) AS n FROM clan_members WHERE clan_id=$1', [cid])).rows[0].n); }
async function log(q, cid, pid, action, item = null, qty = null) {
  await q('INSERT INTO clan_log(clan_id,player_id,action,item,qty,at) VALUES($1,$2,$3,$4,$5,$6)', [cid, pid, action, item, qty, Date.now()]);
}
async function mine(q, p) {
  const m = await memberOf(q, p.id);
  if (!m) fail('Ты не в связке');
  return { m, cid: Number(m.clan_id), head: m.role === 'head' };
}
const requireHead = r => { if (!r.head) fail('Это может только глава связки'); };
async function addMember(q, cid, pid, role) {
  if (await memberOf(q, pid)) fail('Игрок уже в связке');
  if (await membersCount(q, cid) >= CLANS.maxMembers) fail(`В связке уже ${CLANS.maxMembers} участников — мест нет`);
  await q('INSERT INTO clan_members(player_id,clan_id,role,joined) VALUES($1,$2,$3,$4)', [pid, cid, role, Date.now()]);
  await q('UPDATE players SET clan_id=$2 WHERE id=$1', [pid, cid]);
  await q('DELETE FROM clan_requests WHERE player_id=$1', [pid]);       // остальные заявки и приглашения больше не нужны
  await log(q, cid, pid, 'join');
}
async function removeMember(q, cid, pid, action) {
  await q('DELETE FROM clan_members WHERE player_id=$1 AND clan_id=$2', [pid, cid]);
  await q('UPDATE players SET clan_id=NULL WHERE id=$1', [pid]);
  await log(q, cid, pid, action);
}

// ---------- создание и управление ----------
async function create(q, p, b) {
  if (p.level < CLANS.createLevel) fail(`Связку можно создать с ${CLANS.createLevel} уровня`);
  if (await memberOf(q, p.id)) fail('Сначала выйди из своей связки');
  const name = clean(b.name, CLANS.nameMax);
  if (Array.from(name).length < 2) fail('Название — хотя бы 2 символа');
  const icon = CLANS.icons.includes(b.icon) ? b.icon : CLANS.icons[0];
  const key = name.toLowerCase().replace(/\s+/g, ' ');
  if ((await q('SELECT 1 FROM clans WHERE name_key=$1', [key])).rows.length) fail('Связка с таким названием уже есть');
  if (p.coins < CLANS.createPrice) fail('Не хватает монет');
  p.coins -= CLANS.createPrice;
  const r = await q('INSERT INTO clans(name,name_key,icon,descr,head_id,created) VALUES($1,$2,$3,$4,$5,$6) RETURNING id', [name, key, icon, clean(b.desc, CLANS.descMax), p.id, Date.now()]);
  const cid = Number(r.rows[0].id);
  await addMember(q, cid, p.id, 'head');
  p.clan_id = cid;
  cache.set(cid, { id: cid, name, icon });
  await log(q, cid, p.id, 'create');
  return { clan: cid };
}
async function edit(q, p, b) {
  const r = await mine(q, p); requireHead(r);
  const c = await clanRow(q, r.cid);
  const icon = CLANS.icons.includes(b.icon) ? b.icon : c.icon, desc = b.desc !== undefined ? clean(b.desc, CLANS.descMax) : c.descr;
  await q('UPDATE clans SET icon=$2, descr=$3 WHERE id=$1', [r.cid, icon, desc]);
  cache.set(r.cid, { id: r.cid, name: c.name, icon });
  await log(q, r.cid, p.id, 'edit');
  return {};
}
// игрок просит принять (или принимает приглашение, если оно есть)
async function request(q, p, cid) {
  if (p.level < CLANS.joinLevel) fail(`Вступать в связки можно с ${CLANS.joinLevel} уровня`);
  if (await memberOf(q, p.id)) fail('Ты уже в связке');
  const c = await clanRow(q, cid);
  const inv = (await q(`SELECT 1 FROM clan_requests WHERE clan_id=$1 AND player_id=$2 AND kind='invite'`, [c.id, p.id])).rows.length;
  if (inv) { await addMember(q, Number(c.id), p.id, 'member'); p.clan_id = Number(c.id); return { joined: true }; }
  if (await membersCount(q, c.id) >= CLANS.maxMembers) fail('В этой связке нет мест');
  await q(`INSERT INTO clan_requests(clan_id,player_id,kind,by_id,at) VALUES($1,$2,'request',$2,$3) ON CONFLICT(clan_id,player_id) DO UPDATE SET at=$3`, [c.id, p.id, Date.now()]);
  await q('INSERT INTO events(owner,actor,type,data,at) VALUES($1,$2,$3,$4,$5)', [c.head_id, p.id, 'clan', JSON.stringify({ stage: 'request', clan: c.name }), Date.now()]);
  return { requested: true };
}
// глава приглашает (или сразу принимает, если игрок уже просился)
async function invite(q, p, pid) {
  const r = await mine(q, p); requireHead(r);
  const t = await G().getPlayer(q, Number(pid)); if (!t || t.id === p.id) fail('Некого приглашать');
  if (await memberOf(q, t.id)) fail('Этот игрок уже в связке');
  const req = (await q(`SELECT 1 FROM clan_requests WHERE clan_id=$1 AND player_id=$2 AND kind='request'`, [r.cid, t.id])).rows.length;
  if (req) { await addMember(q, r.cid, t.id, 'member'); return { joined: true }; }
  if (t.level < CLANS.joinLevel) fail(`Игрок должен дорасти до ${CLANS.joinLevel} уровня`);
  await q(`INSERT INTO clan_requests(clan_id,player_id,kind,by_id,at) VALUES($1,$2,'invite',$3,$4) ON CONFLICT(clan_id,player_id) DO UPDATE SET kind='invite', at=$4`, [r.cid, t.id, p.id, Date.now()]);
  const c = await clanRow(q, r.cid);
  await q('INSERT INTO events(owner,actor,type,data,at) VALUES($1,$2,$3,$4,$5)', [t.id, p.id, 'clan', JSON.stringify({ stage: 'invite', clan: c.name }), Date.now()]);
  return { invited: true };
}
// глава отвечает на заявку
async function answer(q, p, pid, accept) {
  const r = await mine(q, p); requireHead(r);
  const req = (await q(`SELECT * FROM clan_requests WHERE clan_id=$1 AND player_id=$2 AND kind='request'`, [r.cid, Number(pid)])).rows[0];
  if (!req) fail('Заявки уже нет');
  if (!accept) { await q('DELETE FROM clan_requests WHERE clan_id=$1 AND player_id=$2', [r.cid, Number(pid)]); return { declined: true }; }
  await addMember(q, r.cid, Number(pid), 'member');
  return { joined: true };
}
// игрок отклоняет приглашение / отзывает заявку
async function decline(q, p, cid) { await q('DELETE FROM clan_requests WHERE clan_id=$1 AND player_id=$2', [Number(cid), p.id]); return {}; }
async function leave(q, p) {
  const r = await mine(q, p);
  const n = await membersCount(q, r.cid);
  if (r.head && n > 1) fail('Глава не может просто уйти — сначала передай главенство');
  await removeMember(q, r.cid, p.id, 'leave');
  p.clan_id = null;
  if (r.head) {     // глава ушёл последним — связка распадается, склад пропадает
    for (const t of ['clan_storage', 'clan_requests', 'clan_week', 'clan_quests']) await q(`DELETE FROM ${t} WHERE clan_id=$1`, [r.cid]);
    await q('DELETE FROM clans WHERE id=$1', [r.cid]);
    cache.delete(r.cid);
    return { disbanded: true };
  }
  return { left: true };
}
async function kick(q, p, pid) {
  const r = await mine(q, p); requireHead(r);
  if (Number(pid) === p.id) fail('Себя не выгнать');
  const m = await memberOf(q, Number(pid)); if (!m || Number(m.clan_id) !== r.cid) fail('Это не участник твоей связки');
  await removeMember(q, r.cid, Number(pid), 'kick');
  await q('INSERT INTO events(owner,actor,type,data,at) VALUES($1,$2,$3,$4,$5)', [Number(pid), p.id, 'clan', JSON.stringify({ stage: 'kick' }), Date.now()]);
  return { kicked: true };
}
async function transfer(q, p, pid) {
  const r = await mine(q, p); requireHead(r);
  const m = await memberOf(q, Number(pid)); if (!m || Number(m.clan_id) !== r.cid || Number(pid) === p.id) fail('Передать можно только участнику своей связки');
  await q(`UPDATE clan_members SET role='member' WHERE player_id=$1`, [p.id]);
  await q(`UPDATE clan_members SET role='head' WHERE player_id=$1`, [Number(pid)]);
  await q('UPDATE clans SET head_id=$2 WHERE id=$1', [r.cid, Number(pid)]);
  await log(q, r.cid, p.id, 'transfer', 'player:' + Number(pid));
  return { head: Number(pid) };
}

// ---------- общий склад ----------
const STORABLE = /^(seed:[a-z0-9_]+|key:[a-z0-9_]+(:rusty|:sharp)?|fert|pick|junk:[a-z]+)$/;
async function deposit(q, p, item, qty) {
  const r = await mine(q, p);
  qty = Math.floor(Number(qty));
  if (!(qty >= 1)) fail('Сколько положить?');
  if (item === 'coins') {
    if (p.coins < qty) fail('Не хватает монет');
    p.coins -= qty; await q('UPDATE clans SET coins=coins+$2 WHERE id=$1', [r.cid, qty]);
  } else {
    if (!STORABLE.test(String(item))) fail('Это на склад не положить');
    if (await G().invGet(q, p.id, item) < qty) fail('Столько нет');
    await G().invAdd(q, p.id, item, -qty);
    await q('INSERT INTO clan_storage(clan_id,item,qty) VALUES($1,$2,$3) ON CONFLICT(clan_id,item) DO UPDATE SET qty=clan_storage.qty+$3', [r.cid, item, qty]);
  }
  await log(q, r.cid, p.id, 'put', item, qty);
  return {};
}
async function take(q, p, item, qty) {
  const r = await mine(q, p);
  qty = Math.floor(Number(qty));
  if (!(qty >= 1)) fail('Сколько взять?');
  const day = dayNum(), S = CLANS.storage;
  const used = (await q('SELECT items, coins FROM clan_take WHERE player_id=$1 AND day=$2', [p.id, day])).rows[0] || { items: 0, coins: 0 };
  if (item === 'coins') {
    if (!r.head && Number(used.coins) + qty > S.coinsTakePerDay) fail(`Участник берёт со склада не больше ${S.coinsTakePerDay} монет в сутки`);
    const c = await clanRow(q, r.cid); if (Number(c.coins) < qty) fail('В казне столько нет');
    await q('UPDATE clans SET coins=coins-$2 WHERE id=$1', [r.cid, qty]); p.coins += qty;
    await q('INSERT INTO clan_take(player_id,day,items,coins) VALUES($1,$2,0,$3) ON CONFLICT(player_id,day) DO UPDATE SET coins=clan_take.coins+$3', [p.id, day, qty]);
  } else {
    if (!STORABLE.test(String(item))) fail('Такого на складе нет');
    if (!r.head && Number(used.items) + qty > S.memberTakePerDay) fail(`Участник берёт со склада не больше ${S.memberTakePerDay} предметов в сутки`);
    const have = Number(((await q('SELECT qty FROM clan_storage WHERE clan_id=$1 AND item=$2', [r.cid, item])).rows[0] || {}).qty || 0);
    if (have < qty) fail('На складе столько нет');
    await q('UPDATE clan_storage SET qty=qty-$3 WHERE clan_id=$1 AND item=$2', [r.cid, item, qty]);
    await G().invAdd(q, p.id, item, qty);
    await q('INSERT INTO clan_take(player_id,day,items,coins) VALUES($1,$2,$3,0) ON CONFLICT(player_id,day) DO UPDATE SET items=clan_take.items+$3', [p.id, day, qty]);
  }
  await log(q, r.cid, p.id, 'take', item, qty);
  return {};
}

// ---------- задания и очки недели ----------
// набор заданий на неделю — свой у каждой связки, детерминированно (не надо хранить расписание)
function questsOf(cid, wk = weekNum()) {
  const pool = CLANS.quests.slice(), out = [];
  for (let i = 0; i < CLANS.questsPerWeek && pool.length; i++) {
    const h = crypto.createHash('sha256').update(`cq:${cid}:${wk}:${i}`).digest().readUInt32BE(0);
    out.push(pool.splice(h % pool.length, 1)[0]);
  }
  return out;
}
// вызывается из Mech.track для каждого события участника
async function onTrack(q, p, type, n) {
  if (!p.clan_id) return;
  const cid = Number(p.clan_id), wk = weekNum(), pts = (CLANS.points[type] || 0) * n;
  if (pts) await q('INSERT INTO clan_week(clan_id,week,points) VALUES($1,$2,$3) ON CONFLICT(clan_id,week) DO UPDATE SET points=clan_week.points+$3', [cid, wk, pts]);
  for (const qd of questsOf(cid, wk)) if (qd.type === type)
    await q('INSERT INTO clan_quests(clan_id,week,qid,progress) VALUES($1,$2,$3,$4) ON CONFLICT(clan_id,week,qid) DO UPDATE SET progress=LEAST(clan_quests.progress+$4,$5)', [cid, wk, qd.id, Math.min(n, qd.n), qd.n]);
}
async function claim(q, p, qid) {
  const r = await mine(q, p), wk = weekNum();
  const qd = questsOf(r.cid, wk).find(x => x.id === qid); if (!qd) fail('Такого задания на этой неделе нет');
  const prog = Number(((await q('SELECT progress FROM clan_quests WHERE clan_id=$1 AND week=$2 AND qid=$3', [r.cid, wk, qid])).rows[0] || {}).progress || 0);
  if (prog < qd.n) fail('Задание ещё не выполнено');
  if (Date.now() - Number(r.m.joined) < CLANS.claimMinHours * H) fail(`Награду получают участники, которые в связке хотя бы ${CLANS.claimMinHours} ч`);
  const ins = await q('INSERT INTO clan_claims(clan_id,week,qid,player_id) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING player_id', [r.cid, wk, qid, p.id]);
  if (!ins.rows.length) fail('Награду за это задание ты уже забрал');
  const { pick, ...rest } = qd.reward;
  const got = await require('./mechanics').grant(q, p, rest);
  if (pick) { await G().invAdd(q, p.id, 'pick', pick); got.pick = pick; }
  return got;
}
async function rating(q, wk = weekNum()) {
  const r = await q(`SELECT c.id, c.name, c.icon, w.points, (SELECT COUNT(*) FROM clan_members m WHERE m.clan_id=c.id) AS members
                     FROM clan_week w JOIN clans c ON c.id=w.clan_id WHERE w.week=$1 ORDER BY w.points DESC, c.id LIMIT $2`, [wk, CLANS.ratingTop]);
  return r.rows.map((c, i) => ({ place: i + 1, id: Number(c.id), name: c.name, icon: c.icon, points: Number(c.points), members: Number(c.members) }));
}

// ---------- экран ----------
async function view(q, p) {
  const m = await memberOf(q, p.id), wk = weekNum();
  const invites = (await q(`SELECT r.clan_id, c.name, c.icon, (SELECT COUNT(*) FROM clan_members x WHERE x.clan_id=c.id) AS members FROM clan_requests r JOIN clans c ON c.id=r.clan_id
                            WHERE r.player_id=$1 AND r.at > $2 ORDER BY r.at DESC`, [p.id, Date.now() - CLANS.requestTtlDays * D])).rows;
  const base = { week: wk, weekEnds: weekEnd(wk), rating: await rating(q, wk), cfg: { createPrice: CLANS.createPrice, createLevel: CLANS.createLevel, joinLevel: CLANS.joinLevel, maxMembers: CLANS.maxMembers, nameMax: CLANS.nameMax, descMax: CLANS.descMax, icons: CLANS.icons, storage: CLANS.storage, claimMinHours: CLANS.claimMinHours } };
  const my = invites.map(x => ({ clan: Number(x.clan_id), name: x.name, icon: x.icon, members: Number(x.members) }));
  if (!m) {
    const kinds = Object.fromEntries((await q('SELECT clan_id, kind FROM clan_requests WHERE player_id=$1', [p.id])).rows.map(x => [Number(x.clan_id), x.kind]));
    return { ...base, clan: null, invites: my.filter(x => kinds[x.clan] === 'invite'), requested: my.filter(x => kinds[x.clan] === 'request').map(x => x.clan) };
  }
  const cid = Number(m.clan_id), c = await clanRow(q, cid);
  const members = (await q('SELECT p.*, m.role, m.joined FROM clan_members m JOIN players p ON p.id=m.player_id WHERE m.clan_id=$1 ORDER BY m.role=\'head\' DESC, m.joined', [cid])).rows
    .map(x => ({ ...G().publicPlayer(G().toPlayer(x)), role: x.role, joined: Number(x.joined) }));
  const storage = (await q('SELECT item, qty FROM clan_storage WHERE clan_id=$1 AND qty>0 ORDER BY item', [cid])).rows.map(x => ({ item: x.item, qty: Number(x.qty) }));
  const logRows = (await q('SELECT l.*, p.name FROM clan_log l LEFT JOIN players p ON p.id=l.player_id WHERE l.clan_id=$1 ORDER BY l.id DESC LIMIT $2', [cid, CLANS.storage.logSize])).rows
    .map(x => ({ who: x.name || '—', action: x.action, item: x.item, qty: x.qty === null ? null : Number(x.qty), at: Number(x.at) }));
  const prog = Object.fromEntries((await q('SELECT qid, progress FROM clan_quests WHERE clan_id=$1 AND week=$2', [cid, wk])).rows.map(x => [x.qid, Number(x.progress)]));
  const claimed = new Set((await q('SELECT qid FROM clan_claims WHERE week=$1 AND player_id=$2', [wk, p.id])).rows.map(x => x.qid));
  const quests = questsOf(cid, wk).map(qd => ({ id: qd.id, text: qd.text.replace('{n}', qd.n), n: qd.n, progress: prog[qd.id] || 0, reward: qd.reward, claimed: claimed.has(qd.id) }));
  const pts = Number(((await q('SELECT points FROM clan_week WHERE clan_id=$1 AND week=$2', [cid, wk])).rows[0] || {}).points || 0);
  const requests = m.role === 'head' ? (await q(`SELECT p.* FROM clan_requests r JOIN players p ON p.id=r.player_id WHERE r.clan_id=$1 AND r.kind='request' AND r.at > $2`, [cid, Date.now() - CLANS.requestTtlDays * D])).rows.map(x => G().publicPlayer(G().toPlayer(x))) : [];
  const used = (await q('SELECT items, coins FROM clan_take WHERE player_id=$1 AND day=$2', [p.id, dayNum()])).rows[0] || { items: 0, coins: 0 };
  return { ...base, invites: my, clan: { id: cid, name: c.name, icon: c.icon, desc: c.descr, coins: Number(c.coins), head: Number(c.head_id), role: m.role, joined: Number(m.joined),
    members, storage, log: logRows, quests, points: pts, requests, took: { items: Number(used.items), coins: Number(used.coins) } } };
}
async function search(q, p, text) {
  const t = clean(text, CLANS.nameMax).toLowerCase(), wk = weekNum();
  const r = await q(`SELECT c.id, c.name, c.icon, c.descr, (SELECT COUNT(*) FROM clan_members m WHERE m.clan_id=c.id) AS members,
                       COALESCE((SELECT points FROM clan_week w WHERE w.clan_id=c.id AND w.week=$2), 0) AS points
                     FROM clans c WHERE ($1 = '' OR c.name_key LIKE '%' || $1 || '%') ORDER BY points DESC, c.id DESC LIMIT 30`, [t, wk]);
  return { clans: r.rows.map(c => ({ id: Number(c.id), name: c.name, icon: c.icon, desc: c.descr, members: Number(c.members), points: Number(c.points), full: Number(c.members) >= CLANS.maxMembers })) };
}
async function sameClan(q, a, b) {
  const r = await q('SELECT COUNT(DISTINCT clan_id) AS c, COUNT(*) AS n FROM clan_members WHERE player_id IN ($1,$2)', [a, b]);
  return Number(r.rows[0].n) === 2 && Number(r.rows[0].c) === 1;
}

module.exports = { warm, publicClan, create, edit, request, invite, answer, decline, leave, kick, transfer, deposit, take, onTrack, claim, rating, view, search, sameClan, weekNum, weekEnd, questsOf };
