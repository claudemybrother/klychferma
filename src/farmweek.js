// «Ферма недели»: лайки, ленивые итоги недели, кубок с номером недели, титул на неделю, Зал славы.
// Планировщика нет (Render спит): итоги прошедших недель подводит первый запрос после их окончания.
const { FARMWEEK: F } = require('./config/farmweek');

const H = 3600e3, D = 24 * H, W = 7 * D;
const G = () => require('./game');
// граница недели — день/час из конфига по Новосибирску; 1970-01-01 был четвергом (+3 дня до понедельника)
const SHIFT = ((F.end.weekday - 1) * 24 + F.end.hour - 7 * 24) * H;     // смещение от «понедельник 00:00»
const weekOf = (t = Date.now()) => Math.floor((t + F.tzHours * H + 3 * D - SHIFT) / W);
const weekEnd = wk => (wk + 1) * W - 3 * D - F.tzHours * H + SHIFT;
// человеческий номер: ISO-неделя дня окончания (по Новосибирску) + год
function weekLabel(wk) {
  const d = new Date(weekEnd(wk) - 1 + F.tzHours * H);
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const y = t.getUTCFullYear(), n = Math.ceil(((t - Date.UTC(y, 0, 1)) / D + 1) / 7);
  return { n, year: y, from: weekEnd(wk - 1), to: weekEnd(wk) };
}

async function likesUsed(q, pid, wk) { return Number((await q('SELECT COUNT(*) AS n FROM farm_likes WHERE week=$1 AND liker=$2', [wk, pid])).rows[0].n); }
async function likesOf(q, target, wk) { return Number((await q('SELECT COUNT(*) AS n FROM farm_likes WHERE week=$1 AND target=$2', [wk, target])).rows[0].n); }

async function like(q, p, targetId) {
  const wk = weekOf(), t = await G().getPlayer(q, Number(targetId));
  if (!t) G().fail('Ферма не найдена');
  if (t.id === p.id) G().fail('Свою ферму лайкать нельзя 🙂');
  if (p.level < F.minLevel) G().fail(`Лайкать фермы можно с ${F.minLevel} уровня`);
  if ((await q('SELECT 1 FROM farm_likes WHERE week=$1 AND liker=$2 AND target=$3', [wk, p.id, t.id])).rows.length) G().fail('Эту ферму ты уже лайкнул на этой неделе');
  if (await likesUsed(q, p.id, wk) >= F.likesPerWeek) G().fail(`На этой неделе лайки кончились (${F.likesPerWeek} из ${F.likesPerWeek})`);
  await q('INSERT INTO farm_likes(week,liker,target,at) VALUES($1,$2,$3,$4)', [wk, p.id, t.id, Date.now()]);
  await q('INSERT INTO events(owner,actor,type,data,at) VALUES($1,$2,$3,$4,$5)', [t.id, p.id, 'like', JSON.stringify({}), Date.now()]);
  return { likes: await likesOf(q, t.id, wk), left: F.likesPerWeek - await likesUsed(q, p.id, wk) };
}
// для шапки чужой фермы
async function forVisit(q, p, targetId) {
  const wk = weekOf();
  return {
    likes: await likesOf(q, targetId, wk),
    liked: (await q('SELECT 1 FROM farm_likes WHERE week=$1 AND liker=$2 AND target=$3', [wk, p.id, targetId])).rows.length > 0,
    left: F.likesPerWeek - await likesUsed(q, p.id, wk), canLike: p.level >= F.minLevel,
  };
}

// ---------- итоги (лениво) ----------
async function finalize(q, me) {
  const cur = weekOf();
  const last = (await q('SELECT MAX(week) AS w FROM farm_week')).rows[0].w;
  let from;
  if (last !== null && last !== undefined) from = Number(last) + 1;
  else { const m = (await q('SELECT MIN(week) AS w FROM farm_likes')).rows[0].w; from = m === null || m === undefined ? cur : Number(m); }
  const results = [];
  for (let wk = from; wk < cur; wk++) {
    // победитель — больше всех лайков; при равенстве — кто набрал их раньше
    const top = (await q(`SELECT target, COUNT(*) AS n, MAX(at) AS last FROM farm_likes WHERE week=$1 GROUP BY target ORDER BY n DESC, last ASC LIMIT 1`, [wk])).rows[0];
    const win = top && Number(top.n) >= F.minLikes ? Number(top.target) : null;
    await q('INSERT INTO farm_week(week,player_id,likes,decided) VALUES($1,$2,$3,$4) ON CONFLICT(week) DO NOTHING', [wk, win, win ? Number(top.n) : 0, Date.now()]);
    if (!win) continue;
    const until = weekEnd(wk) + F.titleDays * D, coins = F.reward.coins || 0;
    // если победитель — тот, кто сейчас делает запрос, меняем его в памяти (иначе savePlayer перезапишет)
    if (me && me.id === win) { me.coins += coins; me.fw_until = Math.max(me.fw_until || 0, until); await q('UPDATE players SET fw_until=$2 WHERE id=$1', [win, me.fw_until]); }
    else await q('UPDATE players SET coins=coins+$2, fw_until=GREATEST(fw_until,$3) WHERE id=$1', [win, coins, until]);
    if (F.reward.decor) await G().invAdd(q, win, `decor:${F.reward.decor}:${wk}`, 1);
    const L = weekLabel(wk);
    await q('INSERT INTO events(owner,actor,type,data,at) VALUES($1,$1,$2,$3,$4)', [win, 'farmweek', JSON.stringify({ week: wk, n: L.n, likes: Number(top.n) }), Date.now()]);
    await require('./social').createOffer(q, win, 'farmweek', { week: wk, n: L.n });
    results.push({ week: wk, winner: win });
  }
  return results;
}
// предложение похвастаться победой — один раз (создал его не сам игрок, а подведение итогов)
async function pendingBrags(q, p) {
  const r = await q(`SELECT id, event, data FROM brag_offers WHERE player_id=$1 AND event='farmweek' AND used=0 AND data NOT LIKE '%"shown"%'`, [p.id]);
  for (const o of r.rows) { const d = JSON.parse(o.data || '{}'); d.shown = 1; await q('UPDATE brag_offers SET data=$2 WHERE id=$1', [o.id, JSON.stringify(d)]); }
  return r.rows.map(o => ({ id: Number(o.id), event: o.event, data: JSON.parse(o.data || '{}') }));
}

// ---------- экран ----------
async function view(q, p) {
  const wk = weekOf(), Gm = G();
  const top = (await q(`SELECT p.*, x.n FROM (SELECT target, COUNT(*) AS n, MAX(at) AS last FROM farm_likes WHERE week=$1 GROUP BY target) x JOIN players p ON p.id=x.target
                        ORDER BY x.n DESC, x.last ASC LIMIT $2`, [wk, F.topShow])).rows.map(r => ({ ...Gm.publicPlayer(Gm.toPlayer(r)), likes: Number(r.n) }));
  const hall = (await q(`SELECT w.week, w.likes, p.* FROM farm_week w JOIN players p ON p.id=w.player_id WHERE w.player_id IS NOT NULL ORDER BY w.week DESC LIMIT $1`, [F.hallShow])).rows
    .map(r => ({ week: Number(r.week), label: weekLabel(Number(r.week)), likes: Number(r.likes), player: Gm.publicPlayer(Gm.toPlayer(r)) }));
  const liked = (await q('SELECT target FROM farm_likes WHERE week=$1 AND liker=$2', [wk, p.id])).rows.map(r => Number(r.target));
  return { week: wk, label: weekLabel(wk), ends: weekEnd(wk), likesPerWeek: F.likesPerWeek, left: F.likesPerWeek - liked.length, liked, minLevel: F.minLevel,
    myLikes: await likesOf(q, p.id, wk), top, hall, reward: F.reward, titleDays: F.titleDays };
}

module.exports = { weekOf, weekEnd, weekLabel, like, forVisit, finalize, pendingBrags, view };
