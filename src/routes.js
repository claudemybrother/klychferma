// Таблица API-роутов. Каждый обработчик: (q, p, body) → объект ответа.
// Деньги, опыт, цены и время клиент не присылает никогда — только «что сделать и где».
const G = require('./game');
const pay = require('./payments');
const Mech = require('./mechanics');
const Lying = require('./lyingkey');
const Social = require('./social');
const Mini = require('./minigames');
const Weather = require('./weather');
const Ach = require('./achievements');
const Clans = require('./clans');
const FW = require('./farmweek');
const withState = f => async (q, p, b) => ({ ...(await f(q, p, b)), state: await G.fullState(q, p) });

const routes = {
  '/api/state':        (q, p) => { Lying.markPresence(p.id, p.id); return G.fullState(q, p); },
  '/api/plant':        async (q, p, b) => ({ ...(await G.plant(q, p, b.plot, b.seed)), state: await G.fullState(q, p) }),
  '/api/water':        async (q, p, b) => ({ ...(await G.water(q, p, b.plot)), state: await G.fullState(q, p) }),
  '/api/harvest':      async (q, p, b) => ({ ...(await G.harvest(q, p, b.plot)), state: await G.fullState(q, p) }),
  '/api/sell':         async (q, p, b) => ({ ...(await G.sell(q, p, b.item, b.qty)), state: await G.fullState(q, p) }),
  '/api/buy-seed':     async (q, p, b) => ({ ...(await G.buySeed(q, p, b.seed, b.qty)), state: await G.fullState(q, p) }),
  '/api/buy-item':     async (q, p, b) => ({ ...(await G.buyItem(q, p, b.item, b.qty)), state: await G.fullState(q, p) }),
  '/api/fertilize':    async (q, p, b) => ({ ...(await G.fertilize(q, p, b.plot)), state: await G.fullState(q, p) }),
  '/api/plot/place':   async (q, p, b) => ({ ...(await G.placePlot(q, p, b.x, b.y)), state: await G.fullState(q, p) }),
  '/api/plot/move':    async (q, p, b) => ({ ...(await G.placePlot(q, p, b.x, b.y, b.idx)), state: await G.fullState(q, p) }),
  '/api/parcel/buy':   async (q, p, b) => ({ ...(await G.buyParcel(q, p, b.id)), state: await G.fullState(q, p) }),
  '/api/zone/unlock':  async (q, p, b) => ({ ...(await G.unlockZone(q, p, b.id)), state: await G.fullState(q, p) }),
  '/api/decor/buy':    async (q, p, b) => ({ ...(await G.buyDecor(q, p, b.item, b.qty)), state: await G.fullState(q, p) }),
  '/api/decor/place':  async (q, p, b) => ({ ...(await G.placeDecor(q, p, b.item, b.x, b.y, b.rot)), state: await G.fullState(q, p) }),
  '/api/decor/move':   async (q, p, b) => ({ ...(await G.moveDecor(q, p, b.id, b.x, b.y, b.rot)), state: await G.fullState(q, p) }),
  '/api/theme/buy':    withState((q, p, b) => G.buyTheme(q, p, String(b.id || ''))),
  '/api/theme/apply':  withState((q, p, b) => G.applyTheme(q, p, String(b.id || ''))),
  '/api/sign':         withState((q, p, b) => G.setSign(q, p, b.text)),
  // мини-игры: взлом замка и рыбалка
  '/api/pick/buy':     withState((q, p, b) => Mini.buyPick(q, p, b.n)),
  '/api/pick/craft':   withState((q, p) => Mini.craftPick(q, p)),
  '/api/lock/start':   (q, p, b) => Mini.lockStart(q, p, b.chest),
  '/api/lock/move':    (q, p, b) => Mini.lockMove(q, p, b.id, b.pin, b.h),
  '/api/lock/set':     async (q, p, b) => { const r = await Mini.lockSet(q, p, b.id, b.pin); return r.won || r.over || r.broke ? { ...r, state: await G.fullState(q, p) } : r; },
  '/api/lock/quit':    (q, p, b) => Mini.lockQuit(q, p, b.id),
  '/api/fish/state':   (q, p) => Mini.fishState(q, p),
  '/api/fish/cast':    (q, p) => Mini.fishCast(q, p),
  '/api/fish/hook':    withState((q, p, b) => Mini.fishHook(q, p, b.id)),
  '/api/junk/sell':    withState((q, p, b) => Mini.sellJunk(q, p, String(b.id || ''))),
  // связки (кланы)
  '/api/clan':          (q, p) => Clans.view(q, p),
  '/api/clan/search':   (q, p, b) => Clans.search(q, p, b.q),
  '/api/clan/create':   withState((q, p, b) => Clans.create(q, p, b)),
  '/api/clan/edit':     (q, p, b) => Clans.edit(q, p, b),
  '/api/clan/request':  withState((q, p, b) => Clans.request(q, p, b.id)),
  '/api/clan/invite':   (q, p, b) => Clans.invite(q, p, b.player),
  '/api/clan/answer':   (q, p, b) => Clans.answer(q, p, b.player, !!b.accept),
  '/api/clan/decline':  (q, p, b) => Clans.decline(q, p, b.id),
  '/api/clan/leave':    withState((q, p) => Clans.leave(q, p)),
  '/api/clan/kick':     (q, p, b) => Clans.kick(q, p, b.player),
  '/api/clan/transfer': (q, p, b) => Clans.transfer(q, p, b.player),
  '/api/clan/put':      withState((q, p, b) => Clans.deposit(q, p, String(b.item || ''), b.qty)),
  '/api/clan/take':     withState((q, p, b) => Clans.take(q, p, String(b.item || ''), b.qty)),
  '/api/clan/claim':    withState((q, p, b) => Clans.claim(q, p, String(b.id || ''))),
  '/api/clan/rating':   async q => ({ rating: await Clans.rating(q) }),
  // достижения, медали, титулы
  '/api/achievements': (q, p) => Ach.list(q, p),
  '/api/medals':       withState((q, p, b) => Ach.setMedals(q, p, b.ids)),
  '/api/title':        withState((q, p, b) => Ach.setTitle(q, p, b.id ? String(b.id) : null)),
  // погода и бродячий торговец
  '/api/weather':      async () => ({ weather: Weather.weatherView() }),
  '/api/merchant':     async (q, p) => ({ merchant: await Weather.merchantView(q, p) }),
  '/api/merchant/buy': withState((q, p, b) => Weather.merchantBuy(q, p, b.idx)),
  // посты и приглашения
  '/api/brag/use':     (q, p, b) => Social.useOffer(q, p, b.id),
  '/api/invite/info':  (q, p) => Social.inviteInfo(q, p),
  '/api/invite/redeem': withState((q, p, b) => Social.redeem(q, p, b.code)),
  '/api/invite/post':  (q, p) => Social.inviteText(q, p),
  '/api/costume':      async (q, p, b) => ({ ...(await G.setCostume(q, p, b.id)), state: await G.fullState(q, p) }),
  '/api/decor/store':  async (q, p, b) => ({ ...(await G.storeDecor(q, p, b.id)), state: await G.fullState(q, p) }),
  '/api/pickup':       async (q, p, b) => ({ ...(await G.pickup(q, p, b.id)), state: await G.fullState(q, p) }),
  '/api/tutorial':     (q, p, b) => G.setTutorial(q, p, b.step),
  '/api/journal':      async (q, p) => ({ events: await G.journal(q, p) }),
  '/api/top':          async (q, p, b) => ({ top: await G.top(q, b.by === 'collection' ? 'collection' : 'level') }),
  '/api/neighbors':    (q, p, b, ctx) => G.neighbors(q, p, ctx.friendKids),
  '/api/farm':         async (q, p, b) => { const f = await G.farmOf(q, p, b.id); Lying.markPresence(p.id, f.owner.id); f.fw = await FW.forVisit(q, p, f.owner.id); return f; },
  // «Ферма недели»
  '/api/farmweek':      (q, p) => FW.view(q, p),
  '/api/farmweek/like': (q, p, b) => FW.like(q, p, b.id),
  // «Лежал ключ»
  '/api/lying/active': async (q, p, b, ctx) => ({ events: await Lying.active(q, p, ctx.friendKids) }),
  '/api/lying/claim':  async (q, p, b) => ({ ...(await Lying.claim(q, p, b.id)), me: await G.meView(q, p) }),
  '/api/visit/water':  async (q, p, b) => ({ ...(await G.visitWater(q, p, b.id, b.plot)), me: await G.meView(q, p) }),
  '/api/visit/steal':  async (q, p, b) => ({ ...(await G.visitSteal(q, p, b.id, b.plot)), me: await G.meView(q, p) }),
  '/api/visit/toss':   (q, p, b) => G.visitToss(q, p, b.id),
  '/api/visit/raise':  async (q, p, b) => ({ ...(await G.visitRaise(q, p, b.id)), me: await G.meView(q, p) }),
  // этап 4
  '/api/workshop/smelt':     withState((q, p) => Mech.smelt(q, p)),
  '/api/workshop/disassemble': withState((q, p, b) => Mech.disassemble(q, p, b.item)),
  '/api/workshop/sharpen':   withState((q, p, b) => Mech.sharpen(q, p, b.key)),
  '/api/gnome/hire':         withState((q, p) => Mech.hireGnome(q, p)),
  '/api/dig':                withState((q, p) => Mech.dig(q, p)),
  '/api/chest/open':         withState((q, p, b) => Mech.openChest(q, p, b.id)),
  '/api/quests':             async (q, p) => ({ quests: await Mech.questList(q, p) }),
  '/api/quests/claim':       withState((q, p, b) => Mech.claimQuest(q, p, b.slot)),
  '/api/trades':             async (q, p) => ({ trades: await Mech.tradesOf(q, p) }),
  '/api/trade/offer':        withState((q, p, b) => Mech.tradeOffer(q, p, b.to, b.give, b.want)),
  '/api/trade/respond':      withState((q, p, b) => Mech.tradeRespond(q, p, b.id, !!b.accept)),
  '/api/trade/cancel':       withState((q, p, b) => Mech.tradeCancel(q, p, b.id)),
  '/api/gift':               withState((q, p, b) => Mech.gift(q, p, b.to, b.seed)),
  '/api/donate/prepare': (q, p, b) => pay.prepare(q, p, b.item),
  '/api/donate/confirm': async (q, p, b) => {
    const r = await pay.confirm(q, p, b.item, b.signature);
    return r.__status ? r : { ...r, state: await G.fullState(q, p) };
  },
};

// Только для разработки (DEV_AUTH=1): «перемотать время» на своей ферме.
if (process.env.DEV_AUTH === '1') {
  routes['/api/dev/ripen'] = async (q, p, b) => { await G.ripenAll(q, p, b.rust ? 9 * 3600e3 : 1); return { state: await G.fullState(q, p) }; };
  routes['/api/dev/give'] = async (q, p, b) => { await G.invAdd(q, p.id, String(b.item), Math.min(100, Math.floor(Number(b.qty) || 1))); return { state: await G.fullState(q, p) }; };
  // «перемотать» время игрока назад на ms: грядки, гном, металлоискатель, сундуки
  routes['/api/dev/time'] = async (q, p, b) => {
    const ms = Math.max(0, Number(b.ms) || 0);
    await q('UPDATE plots SET planted_at = planted_at - $2 WHERE player_id=$1 AND seed IS NOT NULL', [p.id, ms]);
    p.gnome_last -= ms; p.dig_at -= ms; p.chest_at -= ms;
    return { state: await G.fullState(q, p) };
  };
  // только для тестов: подсмотреть штифты и «подогнать» поклёвку
  routes['/api/dev/lockpins'] = async (q, p) => ({ pins: JSON.parse(((await q(`SELECT pins FROM lockpicks WHERE player_id=$1 AND state='active'`, [p.id])).rows[0] || {}).pins || '[]') });
  routes['/api/dev/fishbite'] = async (q, p, b) => { const r = (await q('SELECT cast_data FROM fishing WHERE player_id=$1', [p.id])).rows[0]; if (r && r.cast_data) { const c = JSON.parse(r.cast_data); c.bite = Date.now() - (Number(b.ago) || 0); await q('UPDATE fishing SET cast_data=$2 WHERE player_id=$1', [p.id, JSON.stringify(c)]); } return {}; };
  routes['/api/dev/weather'] = async (q, p, b) => { Weather._force(b.id); return { weather: Weather.weatherView() }; };
  routes['/api/dev/merchant'] = async (q, p, b) => { Weather._forceVisit(b.on !== false); return { merchant: await Weather.merchantView(q, p) }; };
  routes['/api/dev/clanquest'] = async (q, p, b) => { const cid = (await q('SELECT clan_id FROM clan_members WHERE player_id=$1', [p.id])).rows[0].clan_id; await q('INSERT INTO clan_quests(clan_id,week,qid,progress) VALUES($1,$2,$3,99999) ON CONFLICT(clan_id,week,qid) DO UPDATE SET progress=99999', [cid, Clans.weekNum(), String(b.id)]); return {}; };
  routes['/api/dev/fwshift'] = async q => { await q('UPDATE farm_likes SET week = week - 1'); return {}; };    // «перемотать» лайки на прошлую неделю
  routes['/api/dev/usewater'] = async (q, p, b) => { for (let i = 0; i < (Number(b.n) || 0); i++) await q('INSERT INTO actions(actor,target,type,day,at) VALUES($1,0,$2,$3,$4)', [p.id, 'water', G.dayNum(), Date.now()]); return {}; };
  routes['/api/dev/clanjoined'] = async (q, p, b) => { await q('UPDATE clan_members SET joined = joined - $2 WHERE player_id=$1', [p.id, Number(b.ms) || 0]); return {}; };
  routes['/api/dev/quest'] = async (q, p) => { await Mech.questList(q, p); await q('UPDATE quests SET progress=99 WHERE player_id=$1 AND day=$2 AND slot=0', [p.id, G.dayNum()]); return { ok: true }; };
  routes['/api/dev/lying'] = async (q, p, b) => ({ event: await Lying.spawn(q, { owner: Number(b.owner) || p.id }) });
  routes['/api/dev/coins'] = async (q, p) => { p.coins += 1000; p.xp += 200; p.level = G.levelInfo(p.xp).level; return { state: await G.fullState(q, p) }; };
}

module.exports = routes;
