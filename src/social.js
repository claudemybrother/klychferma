// Посты на стену («Похвастаться?») и приглашения по коду.
const crypto = require('crypto');
const C = require('./config');
const G = require('./game');
const { BRAG, INVITE } = require('./config/social');
const ovk = require('./kaltent');

const H = 3600e3;
const gameLink = () => process.env.GAME_URL || (process.env.OVK_APP_ID ? `${ovk.OVK_URL}/app${process.env.OVK_APP_ID}` : ovk.OVK_URL);
const pick = a => a[Math.floor(Math.random() * a.length)];
const fill = (tpl, v) => tpl.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');

// ---------- предложения похвастаться (создаёт только сервер) ----------
async function createOffer(q, pid, event, data = {}) {
  if (!BRAG.templates[event]) return null;
  const r = await q('INSERT INTO brag_offers(player_id,event,data,created,used) VALUES($1,$2,$3,$4,0) RETURNING id', [pid, event, JSON.stringify(data), Date.now()]);
  return { id: Number(r.rows[0].id), event, data };
}
function bragLeft(p) { return p.brag_day === G.dayNum() ? Math.max(0, BRAG.perDay - p.brag_count) : BRAG.perDay; }
function countBrag(p) {
  const d = G.dayNum();
  if (p.brag_day !== d) { p.brag_day = d; p.brag_count = 0; }
  if (p.brag_count >= BRAG.perDay) G.fail(`Хвастаться можно не чаще ${BRAG.perDay} раз в сутки — лента друзей скажет спасибо`);
  p.brag_count++;
}
// Игрок нажал «Похвастаться» — отдаём текст поста. Публикует клиент (VKAPI.makePost) только по кнопке игрока.
async function useOffer(q, p, id) {
  const r = await q('SELECT * FROM brag_offers WHERE id=$1 AND player_id=$2', [Number(id), p.id]);
  const o = r.rows[0];
  if (!o) G.fail('Нечем хвастаться');
  if (Number(o.used)) G.fail('Этим уже похвастались');
  if (Number(o.created) < Date.now() - BRAG.offerTtlHours * H) G.fail('Новость устарела');
  countBrag(p);
  await q('UPDATE brag_offers SET used=1 WHERE id=$1', [o.id]);
  const d = JSON.parse(o.data || '{}');
  return { text: fill(pick(BRAG.templates[o.event]), { name: p.name, key: d.key ? (C.KEY_BY_ID[d.key] || {}).name || d.key : d.name || '', level: d.level || p.level, link: gameLink() }), left: bragLeft(p) };
}
// Собрать предложения, накопленные за запрос (p._brag), + новый уровень, кратный N.
async function flushOffers(q, p, levelBefore) {
  const out = [];
  for (const b of p._brag || []) { const o = await createOffer(q, p.id, b.event, b.data); if (o) out.push(o); }
  if (p.level > levelBefore) {
    const every = BRAG.levelEvery;
    if (Math.floor(p.level / every) > Math.floor(levelBefore / every)) { const o = await createOffer(q, p.id, 'level', { level: Math.floor(p.level / every) * every }); if (o) out.push(o); }
  }
  p._brag = [];
  return out;
}

// ---------- приглашения ----------
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
async function ensureCode(q, p) {
  if (p.invite_code) return p.invite_code;
  for (let i = 0; i < 20; i++) {
    const c = Array.from(crypto.randomBytes(5), b => ALPH[b % ALPH.length]).join('');
    const ex = await q('SELECT 1 FROM players WHERE invite_code=$1', [c]);
    if (!ex.rows.length) { p.invite_code = c; await q('UPDATE players SET invite_code=$2 WHERE id=$1', [p.id, c]); return c; }
  }
  G.fail('Не удалось придумать код, попробуй ещё раз');
}
const fullCode = c => `${INVITE.prefix}-${c}`;
async function inviteInfo(q, p) {
  const code = await ensureCode(q, p);
  const r = await q('SELECT id, name, av, level, invite_rewarded FROM players WHERE invited_by=$1 ORDER BY id', [p.id]);
  return {
    code: fullCode(code), link: gameLink(), rewardLevel: INVITE.rewardLevel, reward: INVITE.reward,
    invited: r.rows.map(x => ({ id: Number(x.id), name: x.name, av: x.av, level: Number(x.level), rewarded: !!Number(x.invite_rewarded) })),
    canRedeem: canRedeem(p), invitedBy: p.invited_by || null,
  };
}
const canRedeem = p => !p.invited_by && p.level < INVITE.newbieMaxLevel && Date.now() - p.created < INVITE.newbieHours * H;
async function redeem(q, p, raw) {
  if (p.invited_by) G.fail('Ты уже указал, кто тебя пригласил');
  if (!canRedeem(p)) G.fail('Код вводят только новички в первые дни игры');
  // принимаем «КЛЮЧ-AB2CD», «ключ ab2cd», «AB2CD»; кириллицу в самом коде не используем
  const c = String(raw || '').toUpperCase().replace(/[^A-ZА-ЯЁ0-9]/g, '').replace(/^(КЛЮЧ|KLUCH|KLYUCH)/, '');
  if (!/^[A-Z0-9]{5}$/.test(c)) G.fail('Странный код — проверь буквы');
  const r = await q('SELECT id, name FROM players WHERE invite_code=$1', [c]);
  if (!r.rows.length) G.fail('Такого кода нет');
  if (Number(r.rows[0].id) === p.id) G.fail('Себя пригласить нельзя 🙂');
  p.invited_by = Number(r.rows[0].id);
  await q('INSERT INTO events(owner,actor,type,data,at) VALUES($1,$2,$3,$4,$5)', [p.invited_by, p.id, 'invite', JSON.stringify({ stage: 'joined' }), Date.now()]);
  return { inviter: r.rows[0].name, rewardLevel: INVITE.rewardLevel };
}
// Награда обоим — когда приглашённый дорос до rewardLevel. Вызывается после каждого запроса.
async function checkInviteReward(q, p) {
  if (!p.invited_by || p.invite_rewarded || p.level < INVITE.rewardLevel) return null;
  const give = async pid => {
    for (const [id, n] of Object.entries(INVITE.reward.seeds || {})) await G.invAdd(q, pid, 'seed:' + id, n);
    if (INVITE.reward.decor) await G.invAdd(q, pid, 'decor:' + INVITE.reward.decor, 1);
  };
  await give(p.id); await give(p.invited_by);
  p.invite_rewarded = 1;
  await q('INSERT INTO events(owner,actor,type,data,at) VALUES($1,$2,$3,$4,$5)', [p.invited_by, p.id, 'invite', JSON.stringify({ stage: 'rewarded' }), Date.now()]);
  return { reward: INVITE.reward };
}
// Текст поста-приглашения (тоже считается в суточный лимит постов)
async function inviteText(q, p) {
  const code = await ensureCode(q, p);
  countBrag(p);
  return { text: fill(pick(BRAG.templates.invite), { name: p.name, code: fullCode(code), link: gameLink() }), left: bragLeft(p) };
}

module.exports = { createOffer, useOffer, flushOffers, inviteInfo, redeem, checkInviteReward, inviteText, bragLeft, gameLink };
