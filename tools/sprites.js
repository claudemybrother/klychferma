// Генератор SVG-спрайтов «Ключевого огорода».
// node tools/sprites.js — ПЕРЕЗАПИШЕТ все .svg в public/assets/sprites.
// Если ты заменил спрайт своим PNG с тем же именем — PNG главнее, его генератор не трогает.
// Стиль: мягкие формы, толстый тёмный контур, заливка в 2–3 тона (основной + тень + блик).
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'public', 'assets', 'sprites');
fs.mkdirSync(OUT, { recursive: true });

const OL = '#3b2314';                // единый контур
let uid = 0;
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;
const circ = (cx, cy, r) => `M${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}Z`;
const P = d => `<path d="${d}"/>`;

// «Мультяшная» заливка: контур, тень по нижне-правому краю, основной цвет со смещением.
function toon(parts, c, o = {}) {
  const id = 'c' + (++uid), sw = o.sw ?? 6, dx = o.dx ?? -3, dy = o.dy ?? -3;
  return `<defs><clipPath id="${id}" clip-rule="evenodd">${parts}</clipPath></defs>` +
    `<g fill="${OL}" stroke="${OL}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round" fill-rule="evenodd">${parts}</g>` +
    `<g clip-path="url(#${id})" fill-rule="evenodd"><rect x="-999" y="-999" width="3000" height="3000" fill="${c.shade}"/>` +
    `<g fill="${c.base}" transform="translate(${dx} ${dy})">${parts}</g></g>`;
}
const hl = (d, op = 0.75) => `<path d="${d}" fill="#fff" opacity="${op}"/>`;
const line = (d, color, w = 3, extra = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const shadow = (cx, cy, rx, ry, op = 0.25) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#1d3a10" opacity="${op}"/>`;
const sparkle = (x, y, s, color = '#fff') => `<path d="M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z" fill="${color}"/>`;

// палитра
const PAL = {
  silver: { base: '#dbe3ea', shade: '#93a1af' },
  brass: { base: '#f3c24f', shade: '#c58a1c' },
  gold: { base: '#ffd23d', shade: '#dc8f10' },
  iron: { base: '#bd7a3f', shade: '#7e4a22' },
  steel: { base: '#b3bfcc', shade: '#6d7a89' },
  rubber: { base: '#4d5362', shade: '#2c303a' },
  blue: { base: '#4a8fe0', shade: '#2b5fae' },
  water: { base: '#6dd2ff', shade: '#2d8fd8' },
  green: { base: '#46dc8c', shade: '#1d9a58' },
  paper: { base: '#fffaf0', shade: '#d8ccaa' },
  wood: { base: '#d99d5c', shade: '#a2672f' },
  woodDark: { base: '#a8692f', shade: '#7a4a1e' },
  roof: { base: '#d0573c', shade: '#8f3423' },
  leaf: { base: '#7fd157', shade: '#3f9a35' },
  bush: { base: '#5dbb47', shade: '#347f2c' },
  stone: { base: '#b8bcc4', shade: '#7c818c' },
  red: { base: '#ee5a43', shade: '#a8301f' },
  purple: { base: '#a36cf0', shade: '#6b3cb8' },
  white: { base: '#ffffff', shade: '#c9d3de' },
  skin: { base: '#f8cfa6', shade: '#d99a72' },
  beard: { base: '#fbfbfb', shade: '#c8d0d8' },
  soil: { base: '#a96f3b', shade: '#7b4a22' },
  soilWet: { base: '#6e4424', shade: '#4b2c15' },
  yellow: { base: '#ffd447', shade: '#e09a12' },
};

const S = {};   // имя → svg

// ======================= КЛЮЧИ (96×96, вертикально: головка сверху) =======================
S.key_domofon = svg(96, 96,
  line(`M48 6 m-10 10 a10 10 0 1 0 20 0 a10 10 0 1 0 -20 0`, OL, 8) + line(`M48 6 m-10 10 a10 10 0 1 0 20 0 a10 10 0 1 0 -20 0`, '#c9d2db', 4) +
  toon(P(`M48 18C64 18 76 33 76 55C76 75 63 90 48 90C33 90 20 75 20 55C20 33 32 18 48 18Z` + circ(48, 29, 5)), PAL.blue) +
  hl('M30 40C32 30 38 25 44 24C40 30 34 36 30 46Z') +
  toon(`<circle cx="48" cy="62" r="15"/>`, PAL.silver, { sw: 5, dx: -2, dy: -2 }) +
  `<circle cx="48" cy="62" r="9" fill="none" stroke="#93a1af" stroke-width="2.5"/>` + hl('M38 58C39 53 43 50 47 50C44 53 41 56 40 61Z', 0.9) +
  `<circle cx="48" cy="40" r="3" fill="#ff5b5b" stroke="${OL}" stroke-width="1.5"/>`);

S.key_mailbox = svg(96, 96,
  toon(P(`M48 10C63 10 71 18 71 30C71 42 62 48 48 48C34 48 25 42 25 30C25 18 33 10 48 10Z` + circ(48, 24, 5)) +
    P('M43 44H53V80L48 88L43 80Z') + P('M53 58H62V63H58V67H63V72H57V76H53Z'), PAL.silver) +
  hl('M31 26C33 18 40 14 46 14C41 18 36 22 33 30Z') + line('M47 50V80', '#93a1af', 2.5));

S.key_garage = svg(96, 96,
  toon(P('M42 46H54V82L48 90L42 84Z') + P('M54 56H64V60H60V64H66V69H59V73H64V78H54Z'), PAL.brass) +
  line('M47 52V82', '#c58a1c', 2.5) +
  toon(P(`M28 8H68Q76 8 76 16V40Q76 50 66 50H30Q20 50 20 40V16Q20 8 28 8Z` + circ(48, 19, 5)), PAL.rubber) +
  line('M30 32H66M32 39H64', '#626a7c', 2.5) + hl('M26 16Q27 12 32 12H40Q32 14 29 22Z', 0.5));

const rustSpots = (pts) => pts.map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.75}" fill="#e0782f" opacity=".9"/><ellipse cx="${x + r * 0.3}" cy="${y + r * 0.2}" rx="${r * 0.45}" ry="${r * 0.35}" fill="#9a4515"/>`).join('');
S.key_soviet = svg(96, 96,
  toon(P(circ(48, 22, 17) + circ(48, 22, 9)) + P('M44 38H52V88H44Z') + P('M40 40H56V47H40Z') + P('M40 56H56V60H40Z') + P('M52 68H68V86H62V80H58V86H52Z'), PAL.iron) +
  rustSpots([[38, 16, 4], [58, 28, 3.5], [48, 66, 3], [62, 74, 3.5], [47, 82, 2.5]]) + hl('M34 18C35 11 41 7 47 7C42 10 38 14 36 21Z', 0.55));

S.key_wrench = svg(96, 96,
  toon(P('M37 4C27 8 23 17 25 27C27 37 35 43 42 43H54C61 43 69 37 71 27C73 17 69 8 59 4L57 21H39Z') + P('M42 40H54V80H42Z') +
    P(circ(48, 84, 11) + `M52 84L50 80.5H46L44 84L46 87.5H50Z`), PAL.steel) +
  `<text x="48" y="64" font-family="Comic Sans MS,Comic Sans,Chalkboard SE,Comic Neue,cursive" font-weight="900" font-size="12" text-anchor="middle" fill="#56616f" transform="rotate(-90 48 60)">13</text>` +
  hl('M29 20C30 12 35 8 39 7L38 14C34 15 32 18 31 24Z', 0.7));

const clef = 'M43 84C40 91 51 93 53 86L58 22C59 9 49 6 45 14C41 23 46 30 52 36C60 44 66 50 64 61C62 71 50 75 42 71C33 66 34 54 44 50C52 47 58 54 54 61';
S.key_treble = svg(96, 96,
  line(clef, OL, 15) + `<circle cx="42" cy="84" r="8" fill="${OL}"/>` +
  line(clef, '#dc8f10', 9) + line(clef, '#ffd23d', 6, 'transform="translate(-1 -1)"') + `<circle cx="42" cy="84" r="5" fill="#ffd23d"/>` +
  line('M56 30L57.5 22C58 14 52 12 49 16', '#fff', 2, 'opacity=".8"') + sparkle(70, 16, 6) + sparkle(24, 40, 4));

S.key_spring = svg(96, 96,
  toon(P('M36 14C34 8 38 4 40 2C42 6 42 10 40 13Z') + P('M48 10C46 4 49 0 50 -2C52 2 52 6 50 9Z') + P('M60 14C58 9 61 5 63 3C65 7 64 11 62 13Z'), PAL.water, { sw: 4 }) +
  `<g opacity=".93">` + toon(P(circ(48, 31, 18) + circ(48, 31, 7)) + P('M43 47H53V84Q48 93 43 84Z') + P('M53 62H63V67H58V72H64V78H53Z'), PAL.water) + `</g>` +
  line('M32 30Q36 26 40 30T48 30', '#e9fbff', 2.5) + line('M50 36Q54 32 58 36T64 36', '#e9fbff', 2) + line('M45 54Q48 58 45 62T45 70', '#e9fbff', 2) +
  hl('M34 22C37 16 43 13 48 13C43 17 39 21 37 27Z', 0.8));

S.key_crypto = svg(96, 96,
  toon(P('M43 46H53V88H43Z') + P('M53 60H61V66H53Z') + P('M53 72H65V78H53Z') + P('M43 66H37V72H43Z'), PAL.green) +
  line('M48 50V58H46V64', '#b8ffd6', 1.5) + line('M48 70V82', '#b8ffd6', 1.5) +
  toon(P('M28 8H68Q76 8 76 16V40Q76 48 68 48H28Q20 48 20 40V16Q20 8 28 8Z'), PAL.green) +
  `<rect x="27" y="14" width="42" height="27" rx="5" fill="#0c2a1c" stroke="${OL}" stroke-width="2"/>` +
  `<text x="48" y="34" font-family="Consolas,Courier New,monospace" font-weight="700" font-size="15" text-anchor="middle" fill="#6dffb0">0110</text>` +
  hl('M30 16H40L31 22Z', 0.35));

S.key_ege = svg(96, 96,
  toon(P(`M40 8C54 8 62 16 62 27C62 38 54 44 40 44C26 44 18 38 18 27C18 16 26 8 40 8Z` + circ(40, 22, 5)) +
    P('M35 40H45V80L40 88L35 80Z') + P('M45 56H54V61H50V65H55V70H49V74H45Z'), PAL.brass) +
  hl('M23 24C25 16 32 12 38 12C33 16 28 20 25 28Z') +
  line('M44 22C56 24 62 32 66 40', OL, 3) +
  `<g transform="rotate(14 72 54)">` + toon(P('M58 36H86Q90 36 90 40V70Q90 74 86 74H58Q54 74 54 70V40Q54 36 58 36Z' + circ(64, 42, 2.5)), PAL.paper, { sw: 4 }) +
  `<text x="72" y="58" font-family="Comic Sans MS,Comic Sans,Chalkboard SE,Comic Neue,cursive" font-weight="900" font-size="13" text-anchor="middle" fill="#d6332a">ЕГЭ</text>` +
  `<text x="72" y="68" font-family="Comic Sans MS,Comic Sans,Chalkboard SE,Comic Neue,cursive" font-weight="700" font-size="7.5" text-anchor="middle" fill="#7a5a3a">ответы</text></g>`);

S.key_golden = svg(96, 96,
  `<defs><mask id="gm"><rect x="0" y="0" width="96" height="96" fill="#fff"/><circle cx="48" cy="25" r="5" fill="#000"/></mask></defs>` +
  `<g mask="url(#gm)">` + toon(`<circle cx="48" cy="14" r="11"/><circle cx="36" cy="30" r="11"/><circle cx="60" cy="30" r="11"/><circle cx="48" cy="26" r="10"/>` +
    P('M44 36H52V88H44Z') + P('M40 44H56V49H40Z') + P('M40 54H56V58H40Z') + P('M52 70H66V76H60V80H68V88H52Z'), PAL.gold) + `</g>` +
  `<circle cx="48" cy="25" r="5" fill="none" stroke="${OL}" stroke-width="3"/>` +
  hl('M40 10C42 6 46 4 50 5C46 7 43 10 42 14Z', 0.9) + hl('M28 28C29 24 32 22 35 21C32 24 31 27 31 31Z', 0.8) + line('M46 62V84', '#fff4b0', 2) +
  sparkle(76, 18, 7) + sparkle(20, 56, 5) + sparkle(72, 62, 4));

S.key_money = svg(96, 96,
  toon(P('M44 44H52V88H44Z') + P('M52 68H64V73H58V77H66V82H52Z'), PAL.gold) +
  toon(P('M40 52H56V64H40Z'), { base: '#62c46c', shade: '#2f8a3c' }, { sw: 4 }) +
  `<text x="48" y="62" font-family="Comic Sans MS,Comic Sans,Chalkboard SE,Comic Neue,cursive" font-weight="900" font-size="9" text-anchor="middle" fill="#1f5e28">100</text>` +
  toon(P(circ(48, 26, 21)), PAL.gold) + `<circle cx="48" cy="26" r="15" fill="none" stroke="#dc8f10" stroke-width="2.5"/>` +
  line('M44 15V38M44 16H51C58 16 58 28 51 28H44M39 32H52M39 28H44', '#8a4f08', 3.5) + hl('M32 20C34 13 40 9 46 9C41 12 37 16 35 23Z') + sparkle(78, 14, 6));

// ---------- новые ключи (этап 2) ----------
const T = (x, y, txt, size, fill, extra = '') => `<text x="${x}" y="${y}" font-family="Comic Sans MS,Comic Sans,Chalkboard SE,Comic Neue,cursive" font-weight="900" font-size="${size}" text-anchor="middle" fill="${fill}" ${extra}>${txt}</text>`;
// стандартное «тело» ключа: стержень + бородка справа
const blade = (x = 43, top = 44, bot = 84, w = 10, teeth = true) => P(`M${x} ${top}H${x + w}V${bot}L${x + w / 2} ${bot + 6}L${x} ${bot}Z`) +
  (teeth ? P(`M${x + w} ${bot - 26}H${x + w + 9}V${bot - 21}H${x + w + 5}V${bot - 17}H${x + w + 10}V${bot - 12}H${x + w + 4}V${bot - 8}H${x + w}Z`) : '');
const PALX = {
  blackIron: { base: '#6a707c', shade: '#3c4049' }, darkIron: { base: '#9a8572', shade: '#635241' }, pink: { base: '#ff7aa8', shade: '#c43c6c' },
  rubberGreen: { base: '#3f9a4a', shade: '#25652e' }, blue2: { base: '#5aa0ef', shade: '#2f63b0' }, orange: { base: '#ffa53d', shade: '#c66a10' },
  gunmetal: { base: '#7b8494', shade: '#4a515e' }, jam: { base: '#e0384f', shade: '#9a1f30' }, card: { base: '#ffd86b', shade: '#d39a1b' },
};
S.key_barn = svg(96, 96, toon(P('M26 8H70V44H26Z' + 'M36 18H60V34H36Z') + blade(42, 42, 84, 12) + P('M30 62H42V70H30Z'), PALX.darkIron) +
  line('M30 12L66 12', '#c0ab96', 2) + rustSpots([[30, 40, 2.5], [62, 14, 2.5]]) + hl('M29 12H40L30 22Z', 0.4));
S.key_gate = svg(96, 96, toon(P(circ(48, 22, 15) + circ(48, 22, 7)) + P('M45 36H51V88H45Z') + P('M51 74H62V80H58V84H62V88H51Z'), PALX.blackIron) +
  line('M33 22C24 18 22 8 30 6M63 22C72 18 74 8 66 6', OL, 6) + line('M33 22C24 18 22 8 30 6M63 22C72 18 74 8 66 6', '#8a909c', 3) + hl('M38 14C40 10 44 8 48 8C44 11 41 13 40 17Z', 0.6));
S.key_nightstand = svg(96, 96, `<g transform="translate(10 4) scale(.8)">` +
  toon(`<circle cx="48" cy="16" r="10"/><circle cx="37" cy="30" r="10"/><circle cx="59" cy="30" r="10"/>` + P('M44 32H52V88H44Z') + P('M52 72H64V88H52Z'), PAL.brass) +
  `<circle cx="48" cy="26" r="4.5" fill="${OL}"/>` + `</g>` + sparkle(72, 70, 4));
S.key_pool = svg(96, 96, line('M48 26m-20 0a20 12 0 1 0 40 0a20 12 0 1 0 -40 0', OL, 12) + line('M48 26m-20 0a20 12 0 1 0 40 0a20 12 0 1 0 -40 0', '#3fb4e6', 7) +
  line('M30 22l4 8M38 16l3 9M48 14v9M58 16l-3 9M66 22l-4 8', '#1e7fb0', 2.5) +
  `<g transform="translate(14 22) scale(.7)">` + toon(P(circ(48, 30, 12) + circ(48, 30, 5)) + blade(44, 40, 84, 8), PAL.silver) + `</g>` +
  toon(P('M56 62Q56 58 60 58H74Q78 58 78 62V74Q78 78 74 78H60Q56 78 56 74Z'), PAL.water, { sw: 4 }) + T(67, 73, '17', 11, '#fff'));
S.key_tablet = svg(96, 96, toon(P('M40 6H56Q60 6 60 10V22H36V10Q36 6 40 6Z' + circ(48, 13, 3.5)) + P(circ(48, 52, 32)), PALX.jam || PAL.red) +
  toon(P(circ(48, 54, 20)), PAL.silver, { sw: 5, dx: -2, dy: -2 }) + `<circle cx="48" cy="54" r="13" fill="none" stroke="#93a1af" stroke-width="2.5"/>` +
  hl('M34 48C36 40 42 36 48 35C43 39 39 43 38 50Z', 0.9) + hl('M22 40C24 30 32 24 40 22C33 28 28 34 26 44Z', 0.45));
S.key_string = svg(96, 96, `<path d="M48 54C20 50 10 20 30 8C42 2 54 2 66 8C86 20 76 50 48 54" fill="none" stroke="${OL}" stroke-width="7"/>` +
  `<path d="M48 54C20 50 10 20 30 8C42 2 54 2 66 8C86 20 76 50 48 54" fill="none" stroke="#c8935a" stroke-width="3.5" stroke-dasharray="5 3"/>` +
  `<g transform="translate(16 32) scale(.66)">` + toon(P(circ(48, 30, 14) + circ(48, 30, 6)) + blade(43, 42, 84, 10), PAL.silver) + `</g>` +
  `<circle cx="48" cy="54" r="5" fill="#c8935a" stroke="${OL}" stroke-width="2.5"/>`);
S.key_doormat = svg(96, 96, `<g transform="rotate(-10 48 30)">` + toon(P(circ(48, 22, 14) + circ(48, 22, 6)) + blade(43, 34, 70, 10), PAL.brass) + `</g>` +
  toon(P('M4 56Q4 52 8 52H88Q92 52 92 56V86Q92 90 88 90H8Q4 90 4 86Z'), { base: '#b5803f', shade: '#7c5222' }) +
  [12, 20, 28, 36, 44, 52, 60, 68, 76, 84].map(x => line(`M${x} 58V84`, '#8f612e', 2)).join('') + T(48, 77, 'WELCOME', 12, '#fff3c4', `stroke="${OL}" stroke-width="2.5" paint-order="stroke"`));
S.key_adjustable = svg(96, 96, toon(P('M30 6H50V20H42V30H50V40H30Z') + P('M50 6C64 6 68 14 68 22C68 32 62 38 54 40H50V30H56V20H50Z') + P('M40 38H54V86Q47 94 40 86Z'), PAL.steel) +
  `<rect x="40" y="44" width="14" height="10" rx="2" fill="#6d7a89" stroke="${OL}" stroke-width="2.5"/>` + line('M43 46V52M47 46V52M51 46V52', OL, 1.5) +
  line('M47 60V84', '#dfe6ee', 2.5));
S.key_hex = svg(96, 96, line('M34 14V68Q34 80 46 80H72', OL, 16) + line('M34 14V68Q34 80 46 80H72', '#3c4049', 10) + line('M31 16V66', '#8a909c', 2.5) +
  `<path d="M28 14L34 8L40 14Z" fill="#5c626e" stroke="${OL}" stroke-width="2.5"/>` + T(56, 70, '6', 14, '#3c4049'));
S.key_bike = svg(96, 96, toon(blade(43, 48, 86, 10), PAL.silver) + toon(P(circ(48, 30, 24)), PAL.rubber) +
  `<g fill="none" stroke="#fff" stroke-width="3"><circle cx="38" cy="34" r="7"/><circle cx="58" cy="34" r="7"/><path d="M38 34L46 22H54L58 34M46 22L50 34H38"/></g>`);
S.key_lift = svg(96, 96, toon(P('M14 8H82Q86 8 86 12V20Q86 24 82 24H14Q10 24 10 20V12Q10 8 14 8Z') + P('M42 22H54V74H42Z') + P('M36 74H60L48 92Z'), PAL.silver) +
  `<path d="M42 80H54L48 88Z" fill="${OL}"/>` + hl('M14 11H40L16 18Z', 0.7) + line('M47 28V70', '#93a1af', 2.5));
S.key_hotel = svg(96, 96, `<g transform="rotate(-12 48 48)">` + toon(P('M14 22Q14 16 20 16H76Q82 16 82 22V76Q82 82 76 82H20Q14 82 14 76Z'), PALX.card) +
  `<rect x="14" y="26" width="68" height="10" fill="#4a3a20"/>` + T(48, 58, 'ROOM', 11, '#8a5a10') + T(48, 74, '404', 16, '#c8392a') +
  `<rect x="22" y="44" width="12" height="9" rx="2" fill="#ffe9a0" stroke="${OL}" stroke-width="2"/>` + hl('M18 22H40L20 30Z', 0.6) + `</g>`);
S.key_toy = svg(96, 96, toon(P('M48 30C40 10 18 6 12 18C8 30 24 38 44 34Z') + P('M48 30C56 10 78 6 84 18C88 30 72 38 52 34Z') + P('M44 30H52V84Q48 90 44 84Z'), PAL.brass) +
  `<circle cx="48" cy="31" r="6" fill="#ee5a43" stroke="${OL}" stroke-width="3"/>` + hl('M16 18C18 13 24 11 30 12C24 15 20 18 18 24Z', 0.7) + hl('M66 12C72 11 78 13 80 18C76 16 72 15 68 16Z', 0.6));
S.key_safe = svg(96, 96, toon(P('M42 38H54V84H42Z') + P('M54 62H70V84H54Z') + P('M42 62H26V84H42Z'), PALX.gunmetal) +
  line('M58 68H66M58 76H66M30 68H38M30 76H38', '#3a404b', 3) +
  toon(P(circ(48, 22, 19) + circ(48, 22, 8)), PAL.gold) + [0, 45, 90, 135, 180, 225, 270, 315].map(a => { const r = a * Math.PI / 180; return `<circle cx="${48 + Math.cos(r) * 14}" cy="${22 + Math.sin(r) * 14}" r="2" fill="#dc8f10"/>`; }).join('') +
  hl('M33 16C35 9 41 5 47 5C42 8 38 12 36 19Z', 0.8));
S.key_tractor = svg(96, 96, toon(blade(43, 50, 86, 10), PAL.silver) + toon(P('M26 8H70Q78 8 78 16V42Q78 54 66 54H30Q18 54 18 42V16Q18 8 26 8Z'), PALX.rubberGreen) +
  `<g transform="translate(26 18)"><rect x="6" y="4" width="18" height="12" fill="#ffd447" stroke="${OL}" stroke-width="2"/><rect x="20" y="10" width="14" height="10" fill="#ffd447" stroke="${OL}" stroke-width="2"/>` +
  `<circle cx="12" cy="22" r="8" fill="#3b2314"/><circle cx="12" cy="22" r="3.5" fill="#ffd447"/><circle cx="34" cy="25" r="5" fill="#3b2314"/><circle cx="34" cy="25" r="2" fill="#ffd447"/></g>`);
S.key_cuffs = svg(96, 96, line('M30 58m-18 0a18 18 0 1 0 36 0a18 18 0 1 0 -36 0', OL, 11) + line('M30 58m-18 0a18 18 0 1 0 36 0a18 18 0 1 0 -36 0', '#b3bfcc', 6) +
  line('M46 50L60 44', OL, 7) + line('M46 50L60 44', '#b3bfcc', 3) +
  `<g transform="translate(38 0) scale(.75)">` + toon(P(circ(30, 20, 13) + circ(30, 20, 5)) + P('M26 32H34V84H26Z') + P('M34 72H44V84H34Z'), PAL.silver) + `</g>` + sparkle(80, 72, 5));
S.key_jam = svg(96, 96, toon(P(circ(36, 20, 15) + circ(36, 20, 7)) + P('M32 34H40V86H32Z') + P('M40 70H50V86H40Z'), PAL.iron) +
  toon(P('M56 46H88V86Q88 90 84 90H60Q56 90 56 86Z'), { base: '#ff5b6e', shade: '#b72a3e' }) +
  `<rect x="54" y="38" width="36" height="10" rx="3" fill="#fff" stroke="${OL}" stroke-width="3"/>` + line('M58 38V48M66 38V48M74 38V48M82 38V48', '#ee5a43', 3) +
  `<rect x="61" y="58" width="22" height="16" rx="3" fill="#fffbe8" stroke="${OL}" stroke-width="2"/>` + T(72, 70, 'МАЛ', 8, '#b72a3e') + hl('M60 52H64V80H60Z', 0.5));
S.key_windows = svg(96, 96, toon(blade(43, 46, 86, 10), PAL.silver) +
  toon(P('M20 6H76V48H20Z'), PAL.wood) + `<rect x="27" y="12" width="19" height="15" fill="#8fd3ff" stroke="${OL}" stroke-width="2.5"/><rect x="50" y="12" width="19" height="15" fill="#8fd3ff" stroke="${OL}" stroke-width="2.5"/>` +
  `<rect x="27" y="29" width="19" height="13" fill="#8fd3ff" stroke="${OL}" stroke-width="2.5"/><rect x="50" y="29" width="19" height="13" fill="#8fd3ff" stroke="${OL}" stroke-width="2.5"/>` +
  hl('M29 14H36L29 20Z', 0.8) + hl('M52 14H59L52 20Z', 0.8) +
  `<g transform="rotate(-14 70 66)"><rect x="58" y="58" width="32" height="16" rx="3" fill="#fff" stroke="${OL}" stroke-width="2.5"/>` + T(74, 70, 'ЛИЦ.', 9, '#2b8a3a') + `</g>`);
S.key_apikey = svg(96, 96, toon(blade(43, 46, 86, 10), PAL.steel) + toon(P('M22 6H74Q80 6 80 12V42Q80 48 74 48H22Q16 48 16 42V12Q16 6 22 6Z'), { base: '#2b2f3a', shade: '#16181e' }) +
  T(48, 34, '{API}', 15, '#ffa53d') + line('M24 42H40', '#59d35b', 2.5) + line('M44 42H56', '#46a6ff', 2.5));
S.key_rate = svg(96, 96, toon(blade(43, 46, 86, 10), PAL.gold) + toon(P(circ(48, 26, 22)), PAL.red) +
  `<path d="M32 36L42 28L50 32L64 16" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M56 15H65V24" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>` +
  T(36, 22, '%', 11, '#ffe680') + hl('M30 16C32 10 38 6 44 5C39 9 35 12 33 18Z', 0.5));
S.key_heart = svg(96, 96, toon(P('M44 40H52V88H44Z') + P('M52 72H64V78H58V82H66V88H52Z'), PAL.gold) +
  toon(P('M48 46C26 34 14 24 14 14C14 6 20 2 27 2C34 2 40 6 48 14C56 6 62 2 69 2C76 2 82 6 82 14C82 24 70 34 48 46Z'), PALX.pink) +
  `<path d="M48 30C38 24 32 20 32 15C32 11 35 9 38 9C42 9 45 12 48 16C51 12 54 9 58 9C61 9 64 11 64 15C64 20 58 24 48 30Z" fill="#fff" opacity=".0"/>` +
  `<circle cx="48" cy="22" r="5" fill="${OL}"/>` + hl('M20 12C22 7 26 5 30 5C26 8 23 11 22 16Z', 0.8) + sparkle(84, 40, 6) + sparkle(14, 44, 4));
S.key_thatone = svg(96, 96, `<circle cx="48" cy="48" r="44" fill="#fff7c2" opacity=".55"/>` + `<circle cx="48" cy="48" r="36" fill="none" stroke="#ffd23d" stroke-width="3" stroke-dasharray="6 5"/>` +
  `<g transform="rotate(-30 48 48)">` + toon(`<circle cx="48" cy="20" r="14"/>` + P('M44 32H52V84H44Z') + P('M52 64H66V70H60V74H68V84H52Z') + P('M38 36H58V41H38Z'), PAL.gold, { sw: 6 }) +
  `<circle cx="48" cy="20" r="6" fill="#fff7c2" stroke="${OL}" stroke-width="3"/>` + hl('M38 14C40 9 44 7 48 7C44 10 41 12 40 17Z', 0.9) + `</g>` +
  sparkle(16, 18, 7) + sparkle(82, 76, 7) + sparkle(80, 14, 5) + sparkle(14, 78, 4));

// Ржавчина поверх любого ключа (для «проспал» — ржавых ключей)
S.rust = svg(96, 96, `<g opacity=".95">` + rustSpots([[40, 20, 6], [58, 30, 5], [46, 46, 4], [50, 60, 5], [56, 74, 4.5], [44, 82, 4], [30, 32, 3.5], [64, 16, 3]]) + `</g>`);

// Заготовка — нарезанная болванка без зубцов
S.blank = svg(96, 96,
  toon(P(`M48 10C63 10 71 18 71 30C71 42 62 48 48 48C34 48 25 42 25 30C25 18 33 10 48 10Z` + circ(48, 24, 5)) + P('M42 44H54V86Q48 92 42 86Z'), PAL.brass) +
  hl('M31 26C33 18 40 14 46 14C41 18 36 22 33 30Z') + line('M47 50V84', '#c58a1c', 2.5));

// ======================= СТАДИИ РОСТА =======================
S.sprout = svg(64, 64,
  line('M32 60V36', OL, 8) + line('M32 60V36', '#4f9a35', 4) +
  toon(P('M32 40C22 42 10 36 8 24C20 22 30 28 32 40Z') + P('M32 38C40 34 50 24 56 26C56 38 44 44 32 38Z'), PAL.leaf, { sw: 5 }) +
  line('M30 38C24 34 18 30 13 26', '#3f9a35', 2) + line('M34 37C40 34 46 30 52 28', '#3f9a35', 2) + hl('M14 25C18 24 22 26 24 28C19 28 16 27 14 25Z', 0.5));
S.bud_back = svg(80, 96,
  line('M40 94V44', OL, 9) + line('M40 94V44', '#4f9a35', 5) +
  toon(P('M40 74C26 76 10 68 6 52C22 50 36 60 40 74Z') + P('M40 70C50 64 66 52 76 56C74 70 56 76 40 70Z'), PAL.leaf, { sw: 5 }) +
  line('M38 72C28 66 18 60 11 54', '#3f9a35', 2.5) + line('M42 69C52 64 62 59 70 57', '#3f9a35', 2.5));
S.bud_front = svg(80, 96,
  toon(P('M40 58C28 58 22 48 24 36C28 42 34 44 40 44C46 44 52 42 56 36C58 48 52 58 40 58Z'), { base: '#8fdc61', shade: '#4fa83a' }, { sw: 5 }) +
  hl('M28 42C31 46 35 48 38 48C34 50 30 48 28 42Z', 0.55));
S.tuft = svg(80, 40,
  toon(P('M40 38C30 38 18 34 12 22C24 22 34 28 40 38Z') + P('M40 38C46 26 58 18 70 18C66 32 54 38 40 38Z') + P('M40 38C36 28 38 16 44 8C48 20 46 30 40 38Z'), PAL.leaf, { sw: 4.5 }));

// ======================= СЕМЕНА (пакетики) =======================
function seedPacket(c, emblem) {
  return svg(80, 96,
    toon(P('M14 14Q14 8 20 8H60Q66 8 66 14V84Q66 90 60 90H20Q14 90 14 84Z'), { base: c.paper || '#fff4d6', shade: '#d9c49a' }) +
    // зубчатый верх пакетика
    `<path d="M16 10L22 16L28 10L34 16L40 10L46 16L52 10L58 16L64 10" fill="none" stroke="#d9c49a" stroke-width="2.5" stroke-linejoin="round"/>` +
    `<rect x="18" y="58" width="44" height="26" rx="5" fill="${c.band}" stroke="${OL}" stroke-width="3"/>` +
    `<circle cx="40" cy="38" r="17" fill="${c.disc}" stroke="${OL}" stroke-width="3"/>` + emblem +
    hl('M20 20Q22 14 28 14H34L22 26Z', 0.6));
}
// семечко в форме «ключика» (головка-кольцо + маленькая бородка)
const seedBean = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})">` +
  toon(P('M0 -14C8 -14 12 -8 12 -2C12 6 6 10 0 14C-6 10 -12 6 -12 -2C-12 -8 -8 -14 0 -14Z' + circ(0, -3, 3.5)), c, { sw: 4, dx: -1.5, dy: -1.5 }) + '</g>';
S.seed_plain = seedPacket({ band: '#7fd157', disc: '#e8f7d0' }, seedBean(40, 38, 0.9, { base: '#c98a4b', shade: '#8a5a2b' }) +
  `<text x="40" y="77" font-family="Comic Sans MS,Comic Sans,Chalkboard SE,Comic Neue,cursive" font-size="10" font-weight="900" text-anchor="middle" fill="#fff">СЕМЕНА</text>`);
S.seed_rusty = seedPacket({ band: '#c8743a', disc: '#f3dcc4', paper: '#f3e3c8' }, seedBean(40, 38, 0.9, PAL.iron) + rustSpots([[36, 34, 2.5], [44, 42, 2]]) +
  `<text x="40" y="77" font-family="Comic Sans MS,Comic Sans,Chalkboard SE,Comic Neue,cursive" font-size="10" font-weight="900" text-anchor="middle" fill="#fff">РЖАВОЕ</text>`);
S.seed_shiny = seedPacket({ band: '#46a6ff', disc: '#e3f2ff' }, seedBean(40, 38, 0.9, PAL.gold) + sparkle(52, 27, 6) + sparkle(27, 47, 4) +
  `<text x="40" y="77" font-family="Comic Sans MS,Comic Sans,Chalkboard SE,Comic Neue,cursive" font-size="9" font-weight="900" text-anchor="middle" fill="#fff">БЛЕСТЯЩЕЕ</text>`);
S.seed_night = seedPacket({ band: '#2d3a7a', disc: '#1f2a5c', paper: '#e6e8ff' }, `<path d="M46 26A13 13 0 1 0 50 46A10 10 0 1 1 46 26Z" fill="#ffe680" stroke="${OL}" stroke-width="2.5"/>` +
  sparkle(30, 30, 3.5, '#fff8c4') + sparkle(32, 46, 2.5, '#fff8c4') + seedBean(36, 40, 0.55, { base: '#8fa0ff', shade: '#4b5bb8' }) +
  `<text x="40" y="77" font-family="Comic Sans MS,Comic Sans,Chalkboard SE,Comic Neue,cursive" font-size="10" font-weight="900" text-anchor="middle" fill="#ffe680">НОЧНОЕ</text>`);
S.seed_mystery = seedPacket({ band: '#8a4fd8', disc: '#f0e4ff' }, `<text x="40" y="50" font-family="Comic Sans MS,Comic Sans,Chalkboard SE,Comic Neue,cursive" font-size="30" font-weight="900" text-anchor="middle" fill="#8a4fd8" stroke="${OL}" stroke-width="2.5" paint-order="stroke">?</text>` +
  sparkle(55, 26, 5, '#ffc531') + sparkle(25, 50, 4, '#59d35b') +
  `<text x="40" y="77" font-family="Comic Sans MS,Comic Sans,Chalkboard SE,Comic Neue,cursive" font-size="9" font-weight="900" text-anchor="middle" fill="#fff">ЗАГАДКА</text>`);
S.fert = svg(80, 96, toon(P('M16 30Q10 86 40 88Q70 86 64 30L56 20H24Z'), { base: '#6fc06a', shade: '#3f8a3a' }) +
  toon(P('M22 12H58L56 22H24Z'), { base: '#4a9a45', shade: '#2f6a2c' }, { sw: 4 }) +
  `<rect x="22" y="44" width="36" height="28" rx="6" fill="#fffbe8" stroke="${OL}" stroke-width="3"/>` +
  toon(P('M40 68C30 66 26 58 28 50C36 50 40 58 40 68Z') + P('M40 68C42 58 48 52 54 52C54 60 48 66 40 68Z'), PAL.leaf, { sw: 3 }) +
  hl('M20 34Q22 28 26 26L22 44Z', 0.4));
S.moon = svg(48, 48, `<path d="M30 6A19 19 0 1 0 42 34A15 15 0 1 1 30 6Z" fill="#ffe680" stroke="${OL}" stroke-width="3.5"/>` +
  `<text x="34" y="18" font-family="Comic Sans MS,Comic Sans,Chalkboard SE,Comic Neue,cursive" font-size="11" font-weight="900" fill="#fff" stroke="${OL}" stroke-width="2" paint-order="stroke">z</text>`);

// стадия 2 — куст; стадия 3 — закрытый бутон, в котором прячется ключ
S.plant_bush = svg(80, 80,
  line('M40 78V40', OL, 9) + line('M40 78V40', '#4f9a35', 5) +
  toon(P('M40 62C26 64 10 56 6 40C22 38 36 48 40 62Z') + P('M40 58C50 52 66 40 76 44C74 58 56 64 40 58Z') +
    P('M40 46C30 42 24 30 28 16C38 20 44 32 40 46Z') + P('M40 44C46 34 56 28 64 28C62 38 52 44 40 44Z'), PAL.leaf, { sw: 5 }) +
  line('M38 60C28 54 18 48 11 42M42 57C52 52 62 47 70 45M39 44C34 36 31 28 30 20', '#3f9a35', 2.2));
S.pod = svg(80, 104,
  line('M40 102V62', OL, 9) + line('M40 102V62', '#4f9a35', 5) +
  toon(P('M40 92C26 94 10 86 6 70C22 68 36 78 40 92Z') + P('M40 88C50 82 66 70 76 74C74 88 56 94 40 88Z'), PAL.leaf, { sw: 5 }) +
  toon(P('M40 66C24 66 18 52 22 38C26 24 34 12 40 6C46 12 54 24 58 38C62 52 56 66 40 66Z'), { base: '#9ade6a', shade: '#4fa83a' }) +
  line('M40 12C34 28 32 46 36 64M40 12C46 28 48 46 44 64', '#4fa83a', 2.5) + hl('M28 36C30 26 34 18 38 14C34 24 32 32 32 42Z', 0.55));
S.pod_ripe = svg(80, 104,
  line('M40 102V62', OL, 9) + line('M40 102V62', '#4f9a35', 5) +
  toon(P('M40 92C26 94 10 86 6 70C22 68 36 78 40 92Z') + P('M40 88C50 82 66 70 76 74C74 88 56 94 40 88Z'), PAL.leaf, { sw: 5 }) +
  toon(P('M40 66C22 66 14 52 18 36C22 20 32 8 40 2C48 8 58 20 62 36C66 52 58 66 40 66Z'), { base: '#b3ea7c', shade: '#5cb540' }) +
  // светящиеся трещинки — ключ вот-вот покажется
  line('M40 8C34 26 32 44 36 62M40 8C46 26 48 44 44 62', '#fff8b0', 3.5) + line('M28 30L33 36M52 30L47 36', '#fff8b0', 2.5) +
  hl('M24 34C26 22 32 14 37 10C32 22 29 30 29 42Z', 0.6) + sparkle(62, 14, 6, '#fff8c4') + sparkle(16, 50, 4, '#fff8c4'));

// ======================= ГРЯДКИ =======================
function plot(c, wet) {
  const top = wet ? '#6e4424' : '#a96f3b', furrow = wet ? '#46290f' : '#7a4a22', ridge = wet ? '#8d5c34' : '#c99158';
  let s = toon(P('M6 26Q6 8 24 8H96Q114 8 114 26V66Q114 86 96 86H24Q6 86 6 66Z'), { base: c.front, shade: c.frontShade }, { dx: 0, dy: -3 });
  s += `<rect x="9" y="10" width="102" height="58" rx="16" fill="${top}"/>`;
  for (const y of [24, 39, 54]) s += line(`M18 ${y - 2}Q40 ${y - 6} 60 ${y - 2}T102 ${y - 2}`, ridge, 4) + line(`M18 ${y + 2}Q40 ${y - 2} 60 ${y + 2}T102 ${y + 2}`, furrow, 4);
  for (const [x, y, r] of [[26, 16, 2.5], [84, 62, 3], [96, 18, 2], [44, 62, 2]]) s += `<circle cx="${x}" cy="${y}" r="${r}" fill="${furrow}"/>`;
  if (wet) s += `<ellipse cx="40" cy="30" rx="14" ry="4" fill="#fff" opacity=".18"/><ellipse cx="80" cy="47" rx="10" ry="3" fill="#fff" opacity=".18"/><ellipse cx="30" cy="58" rx="6" ry="2" fill="#bfe8ff" opacity=".3"/>`;
  return svg(120, 92, s);
}
S.plot = plot({ front: '#83532a', frontShade: '#5f3a1b' }, false);
S.plot_wet = plot({ front: '#5a361b', frontShade: '#3d230f' }, true);
S.sign_buy = svg(96, 96,
  shadow(48, 88, 18, 5) + toon(P('M44 50H52V88H44Z'), PAL.woodDark, { sw: 5 }) +
  toon(P('M12 16Q12 10 18 10H78Q84 10 84 16V50Q84 56 78 56H18Q12 56 12 50Z'), PAL.wood) +
  line('M18 24H78M18 40H78', '#b97d43', 2) + `<circle cx="18" cy="16" r="2" fill="${OL}"/><circle cx="78" cy="16" r="2" fill="${OL}"/>` +
  line('M48 22V44M37 33H59', OL, 9) + line('M48 22V44M37 33H59', '#7ae07a', 5));

// ======================= СЦЕНА =======================
function seeded(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
{
  const r = seeded(7); let s = `<rect width="128" height="128" fill="#86c94f"/>`;
  for (let i = 0; i < 14; i++) { const x = 6 + r() * 116, y = 6 + r() * 116, rr = 6 + r() * 10; s += `<ellipse cx="${x}" cy="${y}" rx="${rr}" ry="${rr * 0.6}" fill="${r() > 0.5 ? '#92d25b' : '#7bbd45'}" opacity=".7"/>`; }
  for (let i = 0; i < 22; i++) {
    const x = 8 + r() * 112, y = 10 + r() * 110, c = r() > 0.4 ? '#5fa53a' : '#a6dc68';
    s += line(`M${x - 4} ${y - 6}L${x} ${y}L${x + 1} ${y - 8}M${x} ${y}L${x + 5} ${y - 5}`, c, 1.8);
  }
  S.grass = svg(128, 128, s);
}
S.grass_patch = svg(180, 110, `<path d="M20 60C10 30 50 10 90 18C130 6 175 30 168 60C176 90 130 104 90 96C50 108 8 92 20 60Z" fill="#74b941" opacity=".8"/>` +
  [[40, 50], [70, 70], [110, 40], [140, 66], [90, 86]].map(([x, y]) => line(`M${x - 5} ${y - 7}L${x} ${y}L${x + 1} ${y - 10}M${x} ${y}L${x + 6} ${y - 6}`, '#559a33', 2.2)).join(''));

S.fence_h = svg(96, 56,
  `<rect x="-4" y="18" width="104" height="9" fill="#e2a868"/><rect x="-4" y="34" width="104" height="9" fill="#e2a868"/>` +
  `<rect x="-4" y="24" width="104" height="3" fill="#b0743a"/><rect x="-4" y="40" width="104" height="3" fill="#b0743a"/>` +
  line('M-4 18H100M-4 27H100M-4 34H100M-4 43H100', OL, 2.5) +
  [10, 58].map(x => toon(P(`M${x} 14L${x + 7} 6L${x + 14} 14V52H${x}Z`), PAL.wood, { sw: 4.5, dx: -2, dy: -1 }) + line(`M${x + 4} 16V48`, '#f0c08a', 2)).join(''));
S.fence_v = svg(32, 96,
  `<rect x="12" y="-4" width="8" height="104" fill="#e2a868"/>` + line('M12 -4V100M20 -4V100', OL, 2.5) +
  [14, 62].map(y => toon(`<rect x="6" y="${y}" width="20" height="22" rx="5"/>`, PAL.wood, { sw: 4.5, dx: -1, dy: -2 }) + `<rect x="10" y="${y + 3}" width="12" height="7" rx="3" fill="#f0c08a"/>`).join(''));
S.path = svg(200, 500,
  `<path d="M70 0C60 60 40 120 60 190C80 260 130 300 120 370C112 430 80 470 90 500H160C150 460 176 420 180 360C186 290 130 250 112 190C96 130 112 60 130 0Z" fill="#e9c98c" stroke="#c9a062" stroke-width="5"/>` +
  [[95, 40, 5], [80, 150, 4], [120, 230, 6], [140, 330, 4], [118, 420, 5], [100, 110, 3], [150, 470, 4], [70, 210, 3]].map(([x, y, r]) =>
    `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.7}" fill="#c9a062"/><ellipse cx="${x - 1}" cy="${y - 1}" rx="${r * 0.5}" ry="${r * 0.3}" fill="#f6e2b6"/>`).join(''));

S.house = svg(240, 240,
  shadow(120, 216, 100, 16, 0.3) +
  toon(P('M40 100H200V214H40Z'), PAL.wood) +
  [62, 84, 106, 150, 172, 194].map(x => line(`M${x} 104V212`, '#b97d43', 2.5)).join('') +
  toon(P('M150 26H170V70H150Z'), { base: '#b35c42', shade: '#7f3a26' }, { sw: 5 }) +
  toon(P('M10 116L120 28L230 116Q232 124 222 124H18Q8 124 10 116Z'), PAL.roof) +
  line('M44 98H196M70 76H170M96 54H144', '#a63d28', 3) + hl('M30 108L118 38L124 42L40 112Z', 0.25) +
  toon(P('M60 136H106V214H60Z'), PAL.woodDark, { sw: 5 }) + `<circle cx="98" cy="178" r="4" fill="#ffd23d" stroke="${OL}" stroke-width="2"/>` +
  line('M66 150H100M66 170H100M66 192H100', '#8a5524', 2) +
  toon(P('M120 136H188V178H120Z'), { base: '#bfe8ff', shade: '#7cc3ea' }, { sw: 5 }) +
  line('M154 136V178', OL, 3) + hl('M126 142H140L128 160Z', 0.7) +
  toon(P('M114 178H194V188H114Z'), PAL.woodDark, { sw: 4 }) +
  // табличка «КЛЮЧИ»: доска по центру фасада (x=120 — середина будки и конёк крыши), болты симметрично
  toon(P('M74 100H166Q172 100 172 106V128Q172 134 166 134H74Q68 134 68 128V106Q68 100 74 100Z'), { base: '#c98a4b', shade: '#8a5a2b' }, { sw: 4.5 }) +
  line('M74 112H166M74 123H166', '#a8692f', 1.5) + `<circle cx="76" cy="117" r="2.2" fill="${OL}"/><circle cx="164" cy="117" r="2.2" fill="${OL}"/>` +
  `<text x="120" y="125" font-family="Comic Sans MS,Comic Sans,Chalkboard SE,Comic Neue,cursive" font-weight="700" font-size="20" text-anchor="middle" fill="#fff" stroke="${OL}" stroke-width="4" stroke-linejoin="round" paint-order="stroke">КЛЮЧИ</text>` +
  line('M200 130H226', OL, 5) +
  `<g transform="translate(206 128) rotate(18) scale(.42)">` + toon(P(circ(30, 24, 18) + circ(30, 24, 8)) + P('M25 40H35V96H25Z') + P('M35 74H50V96H35Z'), PAL.gold) + `</g>`);

S.tree = svg(200, 230,
  shadow(100, 212, 70, 14, 0.3) + toon(P('M88 150Q86 190 78 210H122Q114 190 112 150Z'), PAL.woodDark) +
  line('M100 160V204', '#7a4a1e', 3) +
  toon(`<circle cx="60" cy="110" r="44"/><circle cx="140" cy="110" r="44"/><circle cx="100" cy="70" r="56"/><circle cx="100" cy="128" r="42"/>`, PAL.bush) +
  hl('M66 56C76 34 100 24 122 28C100 34 84 46 76 66Z', 0.35) + hl('M30 102C32 88 42 78 54 76C46 84 40 94 38 108Z', 0.3) +
  [[70, 96], [128, 80], [112, 132], [150, 118]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#ee5a43" stroke="${OL}" stroke-width="2"/>`).join(''));
S.bush = svg(110, 84, shadow(55, 74, 44, 8) + toon(`<circle cx="32" cy="50" r="24"/><circle cx="78" cy="50" r="24"/><circle cx="55" cy="36" r="28"/>`, PAL.bush) +
  hl('M36 26C42 16 54 12 64 14C54 18 46 24 42 32Z', 0.35));
S.bush_flower = svg(110, 84, shadow(55, 74, 44, 8) + toon(`<circle cx="32" cy="50" r="24"/><circle cx="78" cy="50" r="24"/><circle cx="55" cy="36" r="28"/>`, PAL.bush) +
  [[34, 40], [58, 26], [80, 44], [50, 56], [70, 62], [24, 58]].map(([x, y], i) =>
    `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map(a => `<circle cx="${Math.cos(a * Math.PI / 180) * 4}" cy="${Math.sin(a * Math.PI / 180) * 4}" r="3.4" fill="${i % 2 ? '#fff' : '#ff8fb8'}" stroke="${OL}" stroke-width="1"/>`).join('')}<circle r="2.4" fill="#ffd23d"/></g>`).join(''));
S.stone = svg(80, 56, shadow(40, 48, 32, 6) + toon(P('M10 40C6 24 20 10 40 10C62 8 76 22 72 38C70 48 56 50 40 50C22 50 12 48 10 40Z'), PAL.stone) +
  hl('M20 24C24 16 32 13 40 13C33 17 27 21 24 28Z', 0.55) + line('M48 30L56 36', '#8e939d', 2));
S.stone_small = svg(48, 36, shadow(24, 31, 18, 4) + toon(P('M6 26C4 16 12 8 24 8C36 7 44 15 42 24C41 30 33 31 24 31C14 31 7 30 6 26Z'), PAL.stone, { sw: 4.5 }) +
  hl('M12 16C14 12 18 10 22 10C18 13 15 15 14 19Z', 0.55));
S.flowers = svg(64, 56, [[16, 30, '#ff6b5b'], [34, 18, '#ffd447'], [50, 32, '#ffffff'], [28, 40, '#c48bff']].map(([x, y, c]) =>
  line(`M${x} ${y}V52`, '#3f9a35', 3) + `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map(a => `<circle cx="${Math.cos(a * Math.PI / 180) * 5}" cy="${Math.sin(a * Math.PI / 180) * 5}" r="4.4" fill="${c}" stroke="${OL}" stroke-width="1.5"/>`).join('')}<circle r="3" fill="#ffb31a" stroke="${OL}" stroke-width="1"/></g>`).join(''));
S.stump = svg(80, 64, shadow(40, 56, 32, 6) + toon(P('M12 22V44Q12 56 40 56Q68 56 68 44V22Z'), PAL.woodDark) +
  toon(`<ellipse cx="40" cy="22" rx="28" ry="11"/>`, { base: '#e7b277', shade: '#c88b4f' }, { sw: 5, dx: 0, dy: 0 }) +
  `<ellipse cx="40" cy="22" rx="17" ry="6" fill="none" stroke="#b97d43" stroke-width="2"/><ellipse cx="40" cy="22" rx="8" ry="3" fill="none" stroke="#b97d43" stroke-width="2"/>`);
function mailbox(flagUp) {
  return svg(80, 120, shadow(40, 112, 22, 6) + toon(P('M35 60H45V112H35Z'), PAL.woodDark, { sw: 5 }) +
    (flagUp ? '' : toon(P('M58 40H64V62H58Z'), PAL.yellow, { sw: 4 })) +
    toon(P('M12 64V34Q12 14 40 14Q68 14 68 34V64Z'), PAL.red) + hl('M18 34Q18 20 36 18Q24 24 22 38Z', 0.45) +
    toon(P('M12 52H68V64H12Z'), { base: '#c8402e', shade: '#8f2a1d' }, { sw: 4 }) + line('M22 40H40', OL, 3) +
    (flagUp ? toon(P('M60 18H66V50H60Z') + P('M66 18H80V28H66Z'), PAL.yellow, { sw: 4 }) : ''));
}
S.mailbox = mailbox(false);
S.mailbox_new = mailbox(true);
S.lantern = svg(64, 160, shadow(32, 152, 20, 5) + toon(P('M28 50H36V152H28Z') + P('M20 140H44V152H20Z'), { base: '#4d5362', shade: '#2c303a' }, { sw: 5 }) +
  toon(P('M14 24H50L44 56H20Z'), { base: '#fff1b0', shade: '#e2c560' }, { sw: 5 }) +
  toon(P('M10 16H54L46 6H18Z') + P('M16 56H48V62H16Z'), { base: '#4d5362', shade: '#2c303a' }, { sw: 5 }) +
  line('M32 26V54', '#3b2314', 2) + hl('M20 28H26L23 48H21Z', 0.7));
S.cloud = svg(320, 180, toon(`<circle cx="80" cy="110" r="52"/><circle cx="150" cy="80" r="66"/><circle cx="230" cy="100" r="56"/><circle cx="270" cy="128" r="36"/><circle cx="48" cy="134" r="30"/><rect x="48" y="110" width="230" height="54" rx="27"/>`,
  { base: '#ffffff', shade: '#c9dcef' }, { sw: 5, dx: 0, dy: -6 }));
S.well = svg(120, 140, shadow(60, 128, 48, 9) + toon(P('M16 76H104V124Q104 132 96 132H24Q16 132 16 124Z'), PAL.stone) +
  [94, 112].map(y => line(`M18 ${y}H102`, '#8e939d', 2.5)).join('') + line('M36 78V94M68 78V94M52 96V112M84 96V112M36 114V130M68 114V130', '#8e939d', 2.5) +
  toon(P('M24 30H32V78H24Z') + P('M88 30H96V78H88Z'), PAL.woodDark, { sw: 5 }) + toon(P('M10 34L60 6L110 34Z'), PAL.roof, { sw: 5 }) +
  toon(`<rect x="12" y="68" width="96" height="14" rx="7"/>`, { base: '#3c79b8', shade: '#244d7a' }, { sw: 5, dx: 0, dy: -2 }));

// ======================= ИНТЕРФЕЙС =======================
S.coin = svg(64, 64, toon(P(circ(32, 32, 26)), PAL.gold) + `<circle cx="32" cy="32" r="18" fill="none" stroke="#dc8f10" stroke-width="3"/>` +
  line('M32 20a5 5 0 1 0 .1 0M32 30V44M32 38H37M32 43H36', '#b06a08', 4) + hl('M14 26C16 16 24 10 32 9C25 14 20 19 18 28Z', 0.75));
S.star = svg(64, 64, toon(P('M32 4L40 22L60 24L45 37L49 58L32 48L15 58L19 37L4 24L24 22Z'), PAL.yellow) + hl('M24 24L31 10L33 16L28 26Z', 0.7));
S.vote = svg(64, 64, toon(P('M10 14Q10 6 18 6H46Q54 6 54 14V40Q54 48 46 48H30L18 58V48Q10 48 10 40Z'), PAL.purple) +
  line('M20 26L29 35L44 18', '#fff', 6) + hl('M14 12Q16 9 22 9H30Q20 12 16 20Z', 0.45));
S.shop = svg(64, 64, toon(P('M10 30H54V58H10Z'), PAL.wood) + toon(P('M18 40H34V58H18Z'), { base: '#bfe8ff', shade: '#7cc3ea' }, { sw: 4 }) +
  toon(P('M6 18L12 6H52L58 18V24Q58 30 51 30Q44 30 44 24Q44 30 38 30Q32 30 32 24Q32 30 26 30Q20 30 20 24Q20 30 13 30Q6 30 6 24Z'), PAL.red) +
  `<path d="M20 6L18 18V24M32 6V24M44 6L46 18V24" stroke="#fff" stroke-width="5" fill="none" opacity=".9"/>` + line('M38 46H48', OL, 3));
S.tool_water = svg(64, 64, toon(P('M14 24H44V54Q44 58 40 58H18Q14 58 14 54Z') + P('M44 34L58 18L62 22L48 44Z') + P('M6 24Q6 8 22 8H28Q40 8 40 20'), { base: '#4fc26b', shade: '#2b8a45' }) +
  toon(`<ellipse cx="59" cy="18" rx="5" ry="7" transform="rotate(40 59 18)"/>`, { base: '#3aa558', shade: '#22703a' }, { sw: 4 }) +
  `<path d="M10 24Q10 13 22 12H28Q36 12 36 20" fill="none" stroke="#4fc26b" stroke-width="3"/>` + hl('M18 28H24V50H18Z', 0.45));
S.tool_hand = svg(64, 64, toon(P('M18 58V36L12 26Q10 20 15 19Q19 18 22 23L26 30V12Q26 7 30 7Q34 7 34 12V28V8Q34 4 38 4Q42 4 42 9V28V12Q42 8 46 8Q50 8 50 13V30V20Q50 16 54 16Q58 16 58 21V42Q58 52 50 58Z'), PAL.white) +
  line('M34 14V28M42 14V28M50 22V30', '#c9d3de', 2.5) + toon(P('M16 52H52V62H16Z'), { base: '#ee5a43', shade: '#a8301f' }, { sw: 4 }));
S.tool_bag = svg(64, 64, toon(P('M14 26Q8 58 32 60Q56 58 50 26L44 18H20Z'), { base: '#d7b27a', shade: '#a8834a' }) +
  toon(P('M20 10H28V22H20Z') + P('M30 6H38V22H30Z'), PAL.brass, { sw: 4 }) + toon(P('M18 18Q32 24 46 18V24Q32 30 18 24Z'), { base: '#9c6a35', shade: '#6e4720' }, { sw: 4 }) +
  line('M22 36Q24 46 22 52M42 36Q40 46 42 52', '#b08d58', 2.5));
S.tool_keyring = svg(64, 64, line('M32 22m-14 0a14 14 0 1 0 28 0a14 14 0 1 0 -28 0', OL, 8) + line('M32 22m-14 0a14 14 0 1 0 28 0a14 14 0 1 0 -28 0', '#dbe3ea', 4) +
  `<g transform="translate(6 28) rotate(-25 10 10) scale(.36)">${toon(P(circ(30, 20, 18) + circ(30, 20, 7)) + P('M25 36H35V90H25Z') + P('M35 70H48V90H35Z'), PAL.brass)}</g>` +
  `<g transform="translate(22 34) scale(.36)">${toon(P(circ(30, 20, 18) + circ(30, 20, 7)) + P('M25 36H35V90H25Z') + P('M35 70H48V90H35Z'), PAL.silver)}</g>` +
  `<g transform="translate(36 28) rotate(25 10 10) scale(.36)">${toon(P(circ(30, 20, 18) + circ(30, 20, 7)) + P('M25 36H35V90H25Z') + P('M35 70H48V90H35Z'), PAL.gold)}</g>`);
const head = (x, y, r, hair, skin = PAL.skin) => toon(P(circ(x, y, r)), skin, { sw: 5 }) + toon(P(`M${x - r} ${y - 2}Q${x - r} ${y - r - 6} ${x} ${y - r - 4}Q${x + r} ${y - r - 6} ${x + r} ${y - 2}Q${x} ${y - r + 4} ${x - r} ${y - 2}Z`), hair, { sw: 4 }) +
  `<circle cx="${x - r * 0.35}" cy="${y + 2}" r="2.2" fill="${OL}"/><circle cx="${x + r * 0.35}" cy="${y + 2}" r="2.2" fill="${OL}"/>` + line(`M${x - 5} ${y + r * 0.45}Q${x} ${y + r * 0.7} ${x + 5} ${y + r * 0.45}`, OL, 2.2);
S.tool_neighbors = svg(64, 64, toon(P('M2 62Q4 44 20 44Q36 44 38 62Z'), PAL.blue, { sw: 4 }) + head(20, 30, 13, { base: '#e8902e', shade: '#a85f12' }) +
  toon(P('M28 62Q30 46 44 46Q60 46 62 62Z'), PAL.red, { sw: 4 }) + head(44, 32, 12, { base: '#6b4423', shade: '#452a12' }));
S.tool_toss = svg(64, 64, line('M6 44H18M4 52H14M10 36H18', '#fff', 3, 'opacity=".9"') +
  `<g transform="translate(18 4) rotate(35 24 28) scale(.55)">${toon(P(circ(48, 22, 17) + circ(48, 22, 9)) + P('M44 38H52V88H44Z') + P('M52 68H68V86H52Z'), PAL.iron)}${rustSpots([[40, 18, 4], [50, 60, 4], [58, 78, 4]])}</g>`);
const speaker = on => svg(48, 48, toon(P('M8 18H16L28 8V40L16 30H8Z'), PAL.white, { sw: 4 }) +
  (on ? line('M33 17Q38 24 33 31M37 12Q45 24 37 36', '#fff', 3.5) : line('M34 16L44 32M44 16L34 32', '#ff5b4a', 4.5)));
S.sound_on = speaker(true); S.sound_off = speaker(false);
const noteIcon = on => svg(48, 48, toon(P('M18 10L38 6V32A6 5 0 1 1 34 28V14L22 16.5V36A6 5 0 1 1 18 32Z'), PAL.white, { sw: 4 }) +
  (on ? '' : line('M8 8L42 42', '#ff5b4a', 5)));
S.music_on = noteIcon(true); S.music_off = noteIcon(false);
S.home = svg(64, 64, toon(P('M12 30V56H52V30L32 12Z'), PAL.wood) + toon(P('M4 32L32 6L60 32L54 36L32 16L10 36Z'), PAL.roof, { sw: 5 }) +
  toon(P('M26 40H38V56H26Z'), PAL.woodDark, { sw: 4 }));
S.close = svg(48, 48, toon(P(circ(24, 24, 19)), PAL.red, { sw: 5 }) + line('M17 17L31 31M31 17L17 31', '#fff', 5) + hl('M10 20C11 13 16 8 22 7C17 11 14 15 13 22Z', 0.5));
S.lock = svg(48, 48, line('M16 22V16Q16 6 24 6Q32 6 32 16V22', OL, 8) + line('M16 22V16Q16 6 24 6Q32 6 32 16V22', '#c9d3de', 4) +
  toon(P('M9 22H39V42Q39 44 37 44H11Q9 44 9 42Z'), PAL.gold, { sw: 5 }) + `<circle cx="24" cy="31" r="3.5" fill="${OL}"/>` + line('M24 33V38', OL, 3));
S.arrow = svg(80, 80, toon(P('M28 6H52V40H68L40 74L12 40H28Z'), PAL.yellow) + hl('M32 10H38V40H32Z', 0.6));
S.sparkle = svg(40, 40, sparkle(20, 20, 17, '#fff8c4') + sparkle(20, 20, 9, '#ffffff'));
S.drop = svg(24, 32, toon(P('M12 2Q22 16 22 21A10 10 0 0 1 2 21Q2 16 12 2Z'), PAL.water, { sw: 3 }) + hl('M8 16Q9 12 11 10Q10 15 10 19Z', 0.8));
S.bubble_ripe = svg(64, 64, toon(P('M32 4C48 4 60 14 60 28C60 42 48 50 34 50L26 60L26 50C14 48 4 40 4 28C4 14 16 4 32 4Z'), PAL.white, { sw: 4 }) +
  sparkle(32, 27, 15, '#ffc531') + sparkle(32, 27, 7, '#fff7c2'));
S.rays = svg(256, 256, `<g transform="translate(128 128)">` + Array.from({ length: 16 }, (_, i) =>
  `<path d="M0 0L${Math.cos((i * 22.5 - 5) * Math.PI / 180) * 130} ${Math.sin((i * 22.5 - 5) * Math.PI / 180) * 130}L${Math.cos((i * 22.5 + 5) * Math.PI / 180) * 130} ${Math.sin((i * 22.5 + 5) * Math.PI / 180) * 130}Z" fill="#fff3a0" opacity="${i % 2 ? 0.55 : 0.85}"/>`).join('') + `</g>`);
const trinket = (inner) => svg(64, 64, line('M32 10m-6 0a6 6 0 1 0 12 0a6 6 0 1 0 -12 0', OL, 6) + line('M32 10m-6 0a6 6 0 1 0 12 0a6 6 0 1 0 -12 0', '#dbe3ea', 3) + inner);
S.trinket_heart = trinket(toon(P('M32 58C14 46 8 36 8 28C8 20 14 15 21 15C26 15 30 18 32 22C34 18 38 15 43 15C50 15 56 20 56 28C56 36 50 46 32 58Z'), PAL.red) + hl('M14 26C14 21 18 18 22 18C18 21 17 24 17 28Z', 0.6));
S.trinket_star = trinket(toon(P('M32 16L38 30L54 31L42 41L46 57L32 48L18 57L22 41L10 31L26 30Z'), PAL.yellow) + sparkle(46, 22, 5));
S.trinket_crown = trinket(toon(P('M10 54L8 24L22 36L32 18L42 36L56 24L54 54Z'), PAL.gold) + [[18, 46, '#ee5a43'], [32, 44, '#4a8fe0'], [46, 46, '#46dc8c']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="4" fill="${c}" stroke="${OL}" stroke-width="2"/>`).join(''));
// Рамка титула «Ключник месяца»: золотое кольцо с лаврами вокруг аватара, корона и лента — на ВЕРХНЕМ крае,
// низ рамки тонкий — ник под аватаром ничем не перекрывается. Центр кольца (64,74), внутренний радиус 40.
S.frame_month = svg(128, 128,
  `<defs><mask id="fm"><rect width="128" height="128" fill="#fff"/><circle cx="64" cy="74" r="40" fill="#000"/></mask></defs>` +
  `<g mask="url(#fm)">` + toon(P(circ(64, 74, 47)), PAL.gold, { sw: 4 }) + `</g>` + `<circle cx="64" cy="74" r="40" fill="none" stroke="${OL}" stroke-width="3.5"/>` +
  Array.from({ length: 14 }, (_, i) => { const a = (200 + i * 10.5) * Math.PI / 180, x = 64 + Math.cos(a) * 44, y = 74 + Math.sin(a) * 44; return `<ellipse cx="${x}" cy="${y}" rx="5" ry="2.6" transform="rotate(${200 + i * 10.5 + 90} ${x} ${y})" fill="#4fae45" stroke="${OL}" stroke-width="1.3"/>`; }).join('') +
  Array.from({ length: 14 }, (_, i) => { const a = (340 - i * 10.5) * Math.PI / 180, x = 64 + Math.cos(a) * 44, y = 74 + Math.sin(a) * 44; return `<ellipse cx="${x}" cy="${y}" rx="5" ry="2.6" transform="rotate(${340 - i * 10.5 + 90} ${x} ${y})" fill="#4fae45" stroke="${OL}" stroke-width="1.3"/>`; }).join('') +
  // лента дугой по верхнему краю
  toon(P('M22 40Q64 14 106 40L100 50Q64 28 28 50Z'), PAL.red, { sw: 3.5, dx: 0, dy: -2 }) +
  toon(P('M22 40L12 44L18 50L10 56L28 50Z') + P('M106 40L116 44L110 50L118 56L100 50Z'), { base: '#c8402e', shade: '#8f2a1d' }, { sw: 3 }) +
  // корона
  toon(P('M46 30L44 8L54 18L64 4L74 18L84 8L82 30Z'), PAL.gold, { sw: 3.5 }) +
  [[54, 24, '#ee5a43'], [64, 22, '#4a8fe0'], [74, 24, '#46dc8c']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="3" fill="${c}" stroke="${OL}" stroke-width="1.5"/>`).join('') +
  sparkle(98, 20, 6) + sparkle(30, 22, 4));
S.avatar = svg(64, 64, `<circle cx="32" cy="32" r="31" fill="#cfe9b8"/>` + `<circle cx="32" cy="26" r="11" fill="#7fb35f"/>` + `<path d="M12 56Q14 40 32 40Q50 40 52 56Z" fill="#7fb35f"/>`);
S.donate_coins = svg(64, 64, toon(P('M14 30Q8 60 32 60Q56 60 50 30L42 20H22Z'), { base: '#d7b27a', shade: '#a8834a' }) +
  toon(P('M20 14L44 14L40 22H24Z'), { base: '#9c6a35', shade: '#6e4720' }, { sw: 4 }) + `<g transform="translate(18 32) scale(.44)">${toon(P(circ(32, 32, 26)), PAL.gold)}</g>` +
  [[50, 52], [8, 54]].map(([x, y]) => `<g transform="translate(${x - 8} ${y - 8}) scale(.28)">${toon(P(circ(32, 32, 26)), PAL.gold)}</g>`).join(''));
S.donate_grease = svg(64, 64, toon(P('M10 30H40V58H10Z') + P('M40 36L58 22L60 26L44 44Z'), PAL.red) + toon(P('M18 22H32V30H18Z'), PAL.steel, { sw: 4 }) +
  `<text x="25" y="50" font-family="Comic Sans MS,Comic Sans,Chalkboard SE,Comic Neue,cursive" font-size="10" font-weight="900" text-anchor="middle" fill="#fff">OIL</text>` +
  toon(P('M58 32Q62 38 62 41A4 4 0 0 1 54 41Q54 38 58 32Z'), { base: '#ffd447', shade: '#c98a10' }, { sw: 3 }));
S.donate_rareset = svg(64, 64, [['#59d35b', 14], ['#46a6ff', 28], ['#59d35b', 42]].map(([c, x]) => `<g transform="translate(${x - 8} 2) scale(.34)">${toon(P(circ(30, 20, 16) + circ(30, 20, 6)) + P('M25 34H35V80H25Z'), { base: c, shade: '#2b5f8a' })}</g>`).join('') +
  toon(P('M6 32H58V58H6Z'), PAL.wood) + toon(P('M4 28H60V36H4Z'), PAL.woodDark, { sw: 4 }) + line('M14 44H50', '#b97d43', 2.5));
S.donate_plot = svg(64, 64, `<g transform="translate(2 14) scale(.5)">${S.plot.replace(/<\/?svg[^>]*>/g, '')}</g>` + line('M44 6V30M32 18H56', OL, 10) + line('M44 6V30M32 18H56', '#7ae07a', 5));

S.mascot = svg(200, 240,
  // тело: рубашка + фартук
  toon(P('M30 240Q30 170 100 160Q170 170 170 240Z'), { base: '#6aa0d8', shade: '#3f6fa8' }) +
  line('M52 190L60 240M80 170L84 240M120 170L116 240M148 190L140 240', '#4f84bf', 3) +
  toon(P('M62 176Q100 186 138 176L146 240H54Z'), { base: '#b5713a', shade: '#7f4c22' }) +
  line('M62 176L52 160M138 176L148 160', '#7f4c22', 6) + toon(P('M80 200H120V224H80Z'), { base: '#9c5f2c', shade: '#6e4220' }, { sw: 4 }) +
  `<g transform="translate(88 186) rotate(-20) scale(.3)">${toon(P(circ(30, 20, 18) + circ(30, 20, 7)) + P('M25 36H35V96H25Z') + P('M35 74H48V96H35Z'), PAL.gold)}</g>` +
  // голова
  toon(P(circ(100, 96, 50)), PAL.skin) +
  toon(P('M52 104Q46 150 100 168Q154 150 148 104Q138 128 120 124Q100 134 80 124Q62 128 52 104Z'), PAL.beard) +
  toon(P('M70 118Q84 108 100 116Q116 108 130 118Q120 128 100 122Q80 128 70 118Z'), PAL.beard, { sw: 4 }) +
  line('M88 142Q100 136 112 142', '#c8d0d8', 3) + line('M78 150Q100 158 122 150', '#c8d0d8', 3) +
  toon(P(circ(100, 106, 13)), { base: '#f3a07a', shade: '#cf7250' }, { sw: 4.5 }) + hl('M93 100C94 96 97 94 100 94C97 97 96 99 96 103Z', 0.7) +
  `<path d="M74 88Q80 82 86 88" fill="none" stroke="${OL}" stroke-width="4" stroke-linecap="round"/><path d="M114 88Q120 82 126 88" fill="none" stroke="${OL}" stroke-width="4" stroke-linecap="round"/>` +
  toon(P('M66 78Q74 68 90 74Q80 80 68 82Z') + P('M134 78Q126 68 110 74Q120 80 132 82Z'), PAL.beard, { sw: 4 }) +
  `<ellipse cx="68" cy="102" rx="8" ry="5" fill="#ff9c8a" opacity=".55"/><ellipse cx="132" cy="102" rx="8" ry="5" fill="#ff9c8a" opacity=".55"/>` +
  // кепка
  toon(P('M48 70Q50 30 100 28Q150 30 152 70Q100 56 48 70Z'), { base: '#5b6f8f', shade: '#3a4a64' }) +
  toon(P('M40 72Q100 54 166 70Q170 80 160 80Q100 70 44 82Q34 80 40 72Z'), { base: '#4a5c78', shade: '#2e3b50' }, { sw: 5 }) +
  `<circle cx="100" cy="30" r="5" fill="#4a5c78" stroke="${OL}" stroke-width="3"/>` + hl('M60 56Q66 40 86 36Q72 44 66 58Z', 0.25) +
  // рука с большим ключом
  `<g transform="translate(150 128) rotate(20)">${toon(P(circ(14, 0, 16) + circ(14, 0, 7)) + P('M10 14H18V80H10Z') + P('M18 60H30V80H18Z'), PAL.gold)}</g>` +
  toon(P(circ(160, 178, 15)), PAL.skin, { sw: 5 }));

S.thief = svg(100, 120,
  shadow(50, 114, 26, 5) +
  toon(P('M78 70Q98 54 92 30Q86 40 80 46Q84 58 72 66Z'), { base: '#8b8f99', shade: '#5c606a' }, { sw: 4.5 }) + line('M88 38L82 44M86 50L78 56', '#3e424b', 4) +
  toon(P('M36 104L32 116H42L44 104Z') + P('M58 104L60 116H70L66 104Z'), { base: '#6b6f79', shade: '#454852' }, { sw: 4 }) +
  toon(P('M28 70Q28 46 50 44Q72 46 72 70Q72 106 50 106Q28 106 28 70Z'), { base: '#9da1ab', shade: '#6b6f79' }) +
  toon(P('M38 76Q50 70 62 76Q62 98 50 100Q38 98 38 76Z'), { base: '#e7e3dc', shade: '#bdb8ae' }, { sw: 3.5 }) +
  toon(P('M24 40Q22 16 50 14Q78 16 76 40Q76 52 50 54Q24 52 24 40Z') + P('M26 22L22 6L36 16Z') + P('M74 22L78 6L64 16Z'), { base: '#9da1ab', shade: '#6b6f79' }) +
  toon(P('M26 32Q50 22 74 32Q74 42 62 42Q56 42 50 38Q44 42 38 42Q26 42 26 32Z'), { base: '#2d2f36', shade: '#1a1b20' }, { sw: 3 }) +
  `<circle cx="38" cy="34" r="4" fill="#fff"/><circle cx="62" cy="34" r="4" fill="#fff"/><circle cx="39" cy="35" r="2" fill="${OL}"/><circle cx="63" cy="35" r="2" fill="${OL}"/>` +
  `<circle cx="50" cy="46" r="3.4" fill="${OL}"/>` + line('M44 50Q50 53 56 50', OL, 2) +
  toon(P('M8 62Q4 82 18 86Q32 84 28 62L22 56H14Z'), { base: '#d7b27a', shade: '#a8834a' }, { sw: 4 }) + line('M28 64Q36 60 40 66', OL, 4));

S.cursor_hand = svg(32, 32, `<g transform="scale(.5)">${toon(P('M18 58V36L12 26Q10 20 15 19Q19 18 22 23L26 30V12Q26 7 30 7Q34 7 34 12V28V8Q34 4 38 4Q42 4 42 9V28V12Q42 8 46 8Q50 8 50 13V30V20Q50 16 54 16Q58 16 58 21V42Q58 52 50 58Z'), PAL.white, { sw: 5 })}</g>`);

// ======================= ГЕРОЙ-КЛЮЧНИК (этап 3) =======================
// 64×80, три направления: d — к нам, u — спиной, s — профиль (влево — зеркально на клиенте).
// Кадры: 0 — стоит, 1/2 — шаги. Костюмы перекрашивают одежду.
const COSTUMES = {
  default: { shirt: '#4a8fe0', shirtD: '#2b5fae', apron: '#b5713a', apronD: '#7f4c22', cap: '#d0573c', capD: '#8f3423', pants: '#3c4a6b' },
  royal:   { shirt: '#a36cf0', shirtD: '#6b3cb8', apron: '#ffd23d', apronD: '#dc8f10', cap: '#ffd23d', capD: '#dc8f10', pants: '#4b2c7a' },
  night:   { shirt: '#2d3a7a', shirtD: '#161f4a', apron: '#4b5bb8', apronD: '#2d3a7a', cap: '#ffe680', capD: '#c9a020', pants: '#121a3a' },
};
function hero(dir, f, c) {
  const step = f === 1 ? 1 : f === 2 ? -1 : 0, skin = PAL.skin, hair = { base: '#9a5a2a', shade: '#6b3a16' };
  let s = shadow(32, 75, 15, 4, 0.3);
  // ноги
  const leg = (x, dy) => toon(P(`M${x} ${58 + dy}H${x + 8}V${71 + dy}Q${x + 8} ${74 + dy} ${x + 4} ${74 + dy}Q${x} ${74 + dy} ${x} ${71 + dy}Z`), { base: c.pants, shade: '#20283c' }, { sw: 4, dx: -1, dy: -1 });
  if (dir === 's') s += leg(26, -step * 2) + leg(30, step * 2);
  else s += leg(23, step > 0 ? -2 : 0) + leg(33, step < 0 ? -2 : 0);
  // руки
  const arm = (x, dy) => toon(P(`M${x} ${40 + dy}H${x + 7}V${55 + dy}Q${x + 3.5} ${59 + dy} ${x} ${55 + dy}Z`), { base: c.shirt, shade: c.shirtD }, { sw: 4, dx: -1, dy: -1 }) +
    `<circle cx="${x + 3.5}" cy="${57 + dy}" r="3.6" fill="${skin.base}" stroke="${OL}" stroke-width="2.5"/>`;
  if (dir !== 's') s += arm(12, step * 2) + arm(45, -step * 2);
  // тело + фартук + связка на поясе
  s += toon(P(dir === 's' ? 'M22 38Q22 34 26 34H38Q42 34 42 38V60H22Z' : 'M17 40Q17 34 23 34H41Q47 34 47 40V61H17Z'), { base: c.shirt, shade: c.shirtD });
  if (dir === 'd') s += toon(P('M22 42H42V63Q32 66 22 63Z'), { base: c.apron, shade: c.apronD }, { sw: 4 }) + line('M22 42L18 36M42 42L46 36', c.apronD, 2.5) +
    `<rect x="27" y="48" width="10" height="7" rx="2" fill="${c.apronD}"/>`;
  if (dir === 's') s += toon(P('M30 40H42V61Q36 63 30 61Z'), { base: c.apron, shade: c.apronD }, { sw: 4 });
  if (dir === 'u') s += line('M19 44H45', c.apronD, 3);
  // связка ключей на поясе (покачивается при ходьбе)
  const kx = dir === 'u' ? 44 : dir === 's' ? 24 : 44, ky = 58 + step;
  s += `<circle cx="${kx}" cy="${ky}" r="4.2" fill="none" stroke="${OL}" stroke-width="3.5"/><circle cx="${kx}" cy="${ky}" r="4.2" fill="none" stroke="#ffd23d" stroke-width="1.8"/>` +
    `<path d="M${kx - 2} ${ky + 3}l-2 6M${kx + 2} ${ky + 3}l2 6M${kx} ${ky + 4}v6" stroke="#ffd23d" stroke-width="2.4" stroke-linecap="round"/>`;
  if (dir === 's') s += arm(30 + step * 2, 0);
  // голова
  s += toon(P(circ(32, 22, 15)), skin);
  if (dir === 'd') {
    s += `<circle cx="26.5" cy="24" r="2.3" fill="${OL}"/><circle cx="37.5" cy="24" r="2.3" fill="${OL}"/>` + line('M28 30Q32 33 36 30', OL, 2.2) +
      `<ellipse cx="23" cy="28" rx="3" ry="2" fill="#ff9c8a" opacity=".6"/><ellipse cx="41" cy="28" rx="3" ry="2" fill="#ff9c8a" opacity=".6"/>` +
      toon(P('M17 18Q18 4 32 4Q46 4 47 18Q40 13 32 13Q24 13 17 18Z'), { base: c.cap, shade: c.capD }, { sw: 4 }) +
      toon(P('M18 17Q32 12 46 17Q46 21 42 20Q32 16 22 20Q18 21 18 17Z'), { base: c.capD, shade: '#3a1a10' }, { sw: 3.5 });
  } else if (dir === 'u') {
    s += toon(P('M17 24Q16 34 32 37Q48 34 47 24Q40 30 32 30Q24 30 17 24Z'), hair, { sw: 4 }) +
      toon(P('M16 20Q17 4 32 4Q47 4 48 20Q40 16 32 16Q24 16 16 20Z'), { base: c.cap, shade: c.capD }, { sw: 4 });
  } else {
    s += `<circle cx="22" cy="24" r="2.3" fill="${OL}"/>` + toon(P('M17 26Q13 27 14 30Q16 32 19 30Z'), skin, { sw: 3 }) + line('M20 32Q23 33 25 31', OL, 2) +
      toon(P('M30 26Q34 36 44 32Q48 26 46 20Q40 22 30 26Z'), hair, { sw: 3.5 }) +
      toon(P('M17 18Q18 4 34 4Q48 5 47 19Q40 13 30 14Q22 14 17 18Z'), { base: c.cap, shade: c.capD }, { sw: 4 }) +
      toon(P('M10 18Q20 13 32 15Q30 20 22 19Q14 21 10 18Z'), { base: c.capD, shade: '#3a1a10' }, { sw: 3.5 });
  }
  return svg(64, 80, s);
}
for (const [cn, c] of Object.entries(COSTUMES)) for (const d of ['d', 'u', 's']) for (const f of [0, 1, 2]) S[`hero_${cn}_${d}${f}`] = hero(d, f, c);

// ======================= ЗДАНИЯ И ОБЪЕКТЫ КАРТЫ =======================
S.workshop = svg(320, 260, shadow(160, 244, 150, 14, 0.3) +
  toon(P('M24 110H296V246H24Z'), { base: '#b9bfc8', shade: '#868d99' }) +
  [52, 80, 108].map(y => line(`M28 ${y + 40}H292`, '#9aa1ad', 2)).join('') +
  toon(P('M8 120L60 40H260L312 120Q314 128 304 128H16Q6 128 8 120Z'), { base: '#6b7686', shade: '#454e5c' }) +
  line('M40 92H280M56 66H264', '#56606e', 3) +
  toon(P('M226 20H252V74H226Z'), { base: '#8a5a3a', shade: '#5a3520' }, { sw: 5 }) + `<circle cx="239" cy="12" r="9" fill="#d8d8d8" opacity=".7"/><circle cx="250" cy="0" r="7" fill="#d8d8d8" opacity=".5"/>` +
  toon(P('M120 150H200V246H120Z'), PAL.woodDark) + line('M160 150V246', OL, 3) + `<circle cx="150" cy="200" r="4" fill="#ffd23d" stroke="${OL}" stroke-width="2"/><circle cx="170" cy="200" r="4" fill="#ffd23d" stroke="${OL}" stroke-width="2"/>` +
  toon(P('M44 150H100V196H44Z') + P('M220 150H276V196H220Z'), { base: '#ffd98a', shade: '#e0a84a' }, { sw: 5 }) + line('M72 150V196M248 150V196', OL, 3) +
  toon(P('M90 92H230Q236 92 236 98V124Q236 130 230 130H90Q84 130 84 124V98Q84 92 90 92Z'), { base: '#fff3cf', shade: '#e2c98a' }, { sw: 4 }) +
  `<text x="160" y="120" font-family="Comic Sans MS,Comic Sans,Chalkboard SE,Comic Neue,cursive" font-weight="900" font-size="22" text-anchor="middle" fill="#c8392a">МАСТЕРСКАЯ</text>` +
  `<g transform="translate(282 96) rotate(30) scale(.5)">${toon(P(circ(30, 24, 18) + circ(30, 24, 8)) + P('M25 40H35V96H25Z') + P('M35 74H50V96H35Z'), PAL.gold)}</g>`);
S.anvil = svg(80, 72, shadow(40, 66, 30, 5) + toon(P('M28 44H52V60H60V66H20V60H28Z'), { base: '#5a606c', shade: '#383c45' }, { sw: 5 }) +
  toon(P('M6 26Q6 22 10 22H62Q74 22 76 30Q66 34 58 34H54V44H26V34H18Q6 34 6 26Z'), { base: '#7b8494', shade: '#4a515e' }) + hl('M12 25H56L14 30Z', 0.5) +
  `<g transform="translate(46 2) rotate(20) scale(.38)">${toon(P('M10 10H50V30H10Z') + P('M26 30H34V90H26Z'), PAL.woodDark)}</g>`);
S.spring_src = svg(128, 112, shadow(64, 100, 56, 10, 0.25) + toon(P('M10 70Q10 44 64 44Q118 44 118 70Q118 96 64 96Q10 96 10 70Z'), PAL.stone) +
  toon(P('M24 70Q24 56 64 56Q104 56 104 70Q104 84 64 84Q24 84 24 70Z'), PAL.water, { sw: 4 }) +
  line('M64 64Q60 40 64 14M64 14Q52 20 44 34M64 14Q76 20 84 34', '#bfefff', 5) + line('M64 64Q60 40 64 14', '#fff', 2) +
  [[44, 36], [84, 36], [64, 10]].map(([x, y]) => toon(P(`M${x} ${y - 7}Q${x + 5} ${y} ${x + 5} ${y + 2}A5 5 0 0 1 ${x - 5} ${y + 2}Q${x - 5} ${y} ${x} ${y - 7}Z`), PAL.water, { sw: 3 })).join(''));
S.detector_spot = svg(128, 128, `<ellipse cx="64" cy="80" rx="58" ry="36" fill="#a07a4a" stroke="#7a5a32" stroke-width="4"/>` +
  [[40, 74], [82, 92], [64, 64], [96, 70], [30, 92]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="7" ry="4" fill="#7a5a32"/>`).join('') +
  `<g transform="translate(40 4) rotate(-18)">` + line('M24 10V84', OL, 8) + line('M24 10V84', '#c9d3de', 4) + toon(P('M4 84Q24 74 44 84Q44 96 24 98Q4 96 4 84Z'), { base: '#ee5a43', shade: '#a8301f' }, { sw: 4 }) +
  toon(P('M14 6H34V22H14Z'), PAL.rubber, { sw: 4 }) + `<circle cx="24" cy="14" r="3" fill="#6dffb0"/></g>`);
S.junk_pile = svg(128, 112, shadow(64, 102, 58, 10, 0.3) +
  toon(P('M8 96Q14 60 40 52Q52 30 72 38Q96 34 106 60Q124 72 120 96Z'), { base: '#8d7b6a', shade: '#5c4c3e' }) +
  toon(P('M30 66H58V90H30Z'), { base: '#c96b3c', shade: '#8a4420' }, { sw: 4 }) + `<circle cx="84" cy="72" r="14" fill="#3b3f4a" stroke="${OL}" stroke-width="4"/><circle cx="84" cy="72" r="5" fill="#8a909c"/>` +
  line('M60 46L92 30', OL, 7) + line('M60 46L92 30', '#b3bfcc', 3) + rustSpots([[40, 76, 4], [100, 88, 3], [20, 88, 3]]) +
  `<g transform="translate(50 74) rotate(-30) scale(.35)">${toon(P(circ(30, 20, 16) + circ(30, 20, 7)) + P('M25 34H35V90H25Z'), PAL.iron)}</g>`);
S.garage_box = svg(192, 176, shadow(96, 166, 92, 10, 0.3) + toon(P('M8 40H184V164H8Z'), { base: '#a9b2bd', shade: '#7a838f' }) +
  toon(P('M2 44L16 18H176L190 44Z'), { base: '#6b7686', shade: '#454e5c' }) +
  toon(P('M30 64H162V164H30Z'), { base: '#7d8ca0', shade: '#55637a' }) + [80, 96, 112, 128, 144].map(y => line(`M32 ${y}H160`, '#5f6d82', 3)).join('') +
  `<rect x="84" y="140" width="24" height="8" rx="3" fill="#3b3f4a" stroke="${OL}" stroke-width="2"/>` + rustSpots([[44, 150, 4], [150, 72, 3]]) +
  T(96, 58, '№ ' + '13', 14, '#3b2314'));
S.npc_oldman = svg(64, 84, shadow(32, 79, 15, 4, 0.3) +
  toon(P('M16 44Q16 36 24 36H40Q48 36 48 44V74H16Z'), { base: '#6aa0d8', shade: '#3f6fa8' }) +
  toon(P('M21 44H43V76Q32 78 21 76Z'), { base: '#b5713a', shade: '#7f4c22' }, { sw: 4 }) +
  toon(P(circ(32, 24, 15)), PAL.skin) + toon(P('M18 26Q16 46 32 50Q48 46 46 26Q42 34 32 32Q22 34 18 26Z'), PAL.beard, { sw: 4 }) +
  toon(P(circ(32, 27, 4.5)), { base: '#f3a07a', shade: '#cf7250' }, { sw: 3 }) + line('M24 21Q26 19 28 21M36 21Q38 19 40 21', OL, 2.5) +
  toon(P('M16 18Q18 4 32 4Q46 4 48 18Q32 12 16 18Z'), { base: '#5b6f8f', shade: '#3a4a64' }, { sw: 4 }) +
  `<g transform="translate(46 34) rotate(20) scale(.32)">${toon(P(circ(14, 0, 16) + circ(14, 0, 7)) + P('M10 14H18V80H10Z') + P('M18 60H30V80H18Z'), PAL.gold)}</g>` +
  toon(P('M38 2Q38 -4 44 -4H58Q64 -4 64 2V12Q64 18 58 18H50L46 24V18H44Q38 18 38 12Z'), PAL.white, { sw: 3 }) + T(51, 12, '!', 13, '#ee5a43'));
S.sign_zone = svg(128, 112, shadow(64, 104, 30, 6) + toon(P('M58 56H70V104H58Z'), PAL.woodDark, { sw: 5 }) +
  toon(P('M10 12Q10 6 16 6H112Q118 6 118 12V58Q118 64 112 64H16Q10 64 10 58Z'), PAL.wood) + line('M16 24H112M16 44H112', '#b97d43', 2) +
  `<g transform="translate(46 14) scale(.75)">${line('M16 22V16Q16 6 24 6Q32 6 32 16V22', OL, 8) + line('M16 22V16Q16 6 24 6Q32 6 32 16V22', '#c9d3de', 4) + toon(P('M9 22H39V42Q39 44 37 44H11Q9 44 9 42Z'), PAL.gold, { sw: 5 })}</g>`);
S.fog = svg(256, 160, `<g opacity=".92">` + [[50, 100, 50], [120, 80, 62], [196, 96, 52], [90, 120, 44], [160, 120, 46], [230, 126, 36], [20, 130, 34]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#f4f6fa"/>`).join('') +
  [[70, 86, 30], [130, 66, 34], [190, 84, 28]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffffff"/>`).join('') + `</g>`);

// ======================= ДЕКОР (этап 3) =======================
S.decor_fence = svg(64, 64, `<rect x="-2" y="26" width="68" height="7" fill="#e2a868" stroke="${OL}" stroke-width="2.5"/><rect x="-2" y="40" width="68" height="7" fill="#e2a868" stroke="${OL}" stroke-width="2.5"/>` +
  [8, 42].map(x => toon(P(`M${x} 20L${x + 7} 12L${x + 14} 20V58H${x}Z`), PAL.wood, { sw: 4, dx: -2, dy: -1 })).join(''));
S.decor_fence_v = svg(64, 64, `<rect x="28" y="-2" width="8" height="68" fill="#e2a868" stroke="${OL}" stroke-width="2.5"/>` +
  [6, 38].map(y => toon(`<rect x="22" y="${y}" width="20" height="20" rx="5"/>`, PAL.wood, { sw: 4, dx: -1, dy: -2 })).join(''));
S.decor_flowerbed = svg(64, 64, toon(P('M6 40Q6 30 32 30Q58 30 58 40V50Q58 60 32 60Q6 60 6 50Z'), PAL.stone, { sw: 4 }) +
  `<ellipse cx="32" cy="40" rx="22" ry="7" fill="#6e4424"/>` + [[18, 34, '#ff6b5b'], [32, 28, '#ffd447'], [46, 34, '#c48bff'], [25, 40, '#fff'], [40, 40, '#ff8fb8']].map(([x, y, c]) =>
    line(`M${x} ${y}V${y + 8}`, '#3f9a35', 2.5) + `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map(a => `<circle cx="${Math.cos(a * Math.PI / 180) * 4}" cy="${Math.sin(a * Math.PI / 180) * 4}" r="3.4" fill="${c}" stroke="${OL}" stroke-width="1.2"/>`).join('')}<circle r="2.2" fill="#ffb31a"/></g>`).join(''));
S.decor_bench = svg(128, 64, shadow(64, 58, 56, 5) + toon(P('M14 36H24V58H14Z') + P('M104 36H114V58H104Z'), PAL.woodDark, { sw: 4 }) +
  toon(P('M6 30Q6 26 10 26H118Q122 26 122 30V38Q122 42 118 42H10Q6 42 6 38Z'), PAL.wood) + toon(P('M10 8H118V22H10Z'), PAL.wood, { sw: 4 }) + line('M20 22V28M108 22V28', OL, 4));
S.decor_bench_v = svg(64, 128, shadow(32, 120, 24, 6) + toon(P('M20 8Q20 4 24 4H40Q44 4 44 8V116Q44 120 40 120H24Q20 120 20 116Z'), PAL.wood) +
  line('M24 30H40M24 62H40M24 94H40', '#b97d43', 2.5) + toon(P('M44 10H52V114H44Z'), PAL.woodDark, { sw: 4 }));
S.decor_key_statue = svg(64, 96, shadow(32, 90, 22, 5) + toon(P('M14 70H50V88H14Z'), PAL.stone, { sw: 4 }) +
  `<g transform="translate(8 0) scale(.5)">${toon(P(circ(48, 22, 17) + circ(48, 22, 8)) + P('M43 38H53V120H43Z') + P('M53 96H70V120H53Z'), PAL.stone)}</g>` + hl('M18 72H30L18 78Z', 0.5));
S.decor_gold_statue = svg(64, 96, shadow(32, 90, 22, 5) + toon(P('M12 66H52V88H12Z'), { base: '#8a5a3a', shade: '#5a3520' }, { sw: 4 }) + line('M14 72H50', '#ffd23d', 3) +
  `<g transform="translate(8 -4) scale(.5)">${toon(`<circle cx="48" cy="20" r="11"/><circle cx="36" cy="34" r="11"/><circle cx="60" cy="34" r="11"/>` + P('M44 40H52V128H44Z') + P('M52 104H68V128H52Z'), PAL.gold)}</g>` + sparkle(52, 12, 6) + sparkle(12, 30, 4));
S.decor_arch = svg(128, 96, toon(P('M8 92V44Q8 6 64 6Q120 6 120 44V92H100V48Q100 26 64 26Q28 26 28 48V92Z'), PAL.wood) +
  Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (i / 8), x = 64 - Math.cos(a) * 46, y = 46 - Math.sin(a) * 32; return `<g transform="translate(${x - 6} ${y}) scale(.2)">${toon(P(circ(30, 20, 16) + circ(30, 20, 7)) + P('M25 34H35V80H25Z'), i % 2 ? PAL.gold : PAL.silver)}</g>`; }).join(''));
S.decor_arch_v = svg(64, 128, toon(P('M20 8H44V120H20Z'), PAL.wood) + Array.from({ length: 6 }, (_, i) => `<g transform="translate(24 ${12 + i * 18}) scale(.2)">${toon(P(circ(30, 20, 16) + circ(30, 20, 7)) + P('M25 34H35V80H25Z'), i % 2 ? PAL.gold : PAL.silver)}</g>`).join(''));
S.decor_fountain = svg(128, 128, shadow(64, 118, 58, 8) + toon(P('M8 88Q8 66 64 66Q120 66 120 88Q120 112 64 112Q8 112 8 88Z'), PAL.stone) +
  toon(P('M20 88Q20 76 64 76Q108 76 108 88Q108 100 64 100Q20 100 20 88Z'), PAL.water, { sw: 4 }) + toon(P('M56 50H72V86H56Z'), PAL.stone, { sw: 4 }) +
  `<g transform="translate(38 -6) scale(.55)">${toon(P(circ(48, 22, 17) + circ(48, 22, 7)) + P('M43 38H53V80H43Z'), PAL.water)}</g>` +
  line('M64 30Q44 40 36 80M64 30Q84 40 92 80', '#bfefff', 3.5));

// ======================= ВОДЯНЫЕ КЛЮЧИ (только с рыбалки) =======================
// бородка + стержень, общий кусок для простых ключей
const keyBody = (c, x = 48) => toon(P(`M${x - 5} 44H${x + 5}V84L${x} 90L${x - 5} 84Z`) + P(`M${x + 5} 60H${x + 15}V65H${x + 10}V70H${x + 16}V76H${x + 5}Z`), c);
S.key_boathouse = svg(96, 96, keyBody(PAL.brass) + line('M47 50V82', '#c58a1c', 2.5) +
  toon(P(circ(48, 26, 18) + circ(48, 26, 7)), PAL.brass) +
  // поплавок-брелок на кольце
  line('M30 34Q18 40 20 52', OL, 3) + toon(P('M20 50C26 50 28 56 28 62C28 70 24 76 20 76C16 76 12 70 12 62C12 56 14 50 20 50Z'), PAL.red, { sw: 4 }) +
  `<rect x="12" y="62" width="16" height="6" fill="#fff" stroke="${OL}" stroke-width="2"/>` + hl('M36 18C39 13 44 11 48 11C44 14 40 18 38 23Z'));
S.key_icehole = svg(96, 96, `<g opacity=".95">` + keyBody({ base: '#d6f3ff', shade: '#7fc3e6' }) +
  toon(P(circ(48, 26, 18) + circ(48, 26, 7)), { base: '#d6f3ff', shade: '#7fc3e6' }) + `</g>` +
  toon(P('M34 42L37 54L40 42Z') + P('M56 42L58 50L61 42Z') + P('M44 86L47 95L50 86Z'), { base: '#ffffff', shade: '#a9dcf5' }, { sw: 3 }) +
  line('M36 20L44 26M52 18L58 24', '#ffffff', 3) + sparkle(72, 18, 7) + sparkle(22, 60, 5));
S.key_mermaid = svg(96, 96, keyBody({ base: '#46d3b8', shade: '#178f84' }) +
  // головка — хвост русалки
  toon(P('M48 46C40 40 36 30 40 20C34 16 26 12 20 14C24 22 30 26 38 28C34 36 38 44 48 46Z') + P('M48 46C56 40 60 30 56 20C62 16 70 12 76 14C72 22 66 26 58 28C62 36 58 44 48 46Z'), { base: '#5fe0c8', shade: '#1d9c8c' }) +
  line('M44 30Q48 34 52 30M43 38Q48 42 53 38', '#c7fff3', 2.5) + `<circle cx="48" cy="22" r="5" fill="#ffd2f0" stroke="${OL}" stroke-width="2.5"/>` + sparkle(80, 40, 6, '#c7fff3'));
S.key_bridge = svg(96, 96, `<circle cx="48" cy="22" r="14" fill="none" stroke="${OL}" stroke-width="8"/><circle cx="48" cy="22" r="14" fill="none" stroke="#dbe3ea" stroke-width="4"/>` +
  `<g transform="rotate(-28 48 36)">` + keyBody(PAL.silver, 48) + `</g>` + `<g transform="rotate(24 48 36)">` + keyBody(PAL.brass, 48) + `</g>` + keyBody(PAL.iron, 48) +
  toon(P('M14 80C14 74 18 68 20 66C22 68 26 74 26 80C26 84 23 87 20 87C17 87 14 84 14 80Z') + P('M72 72C72 68 75 64 76 62C77 64 80 68 80 72C80 75 78 77 76 77C74 77 72 75 72 72Z'), PAL.water, { sw: 3 }));

// ======================= МУСОР ИЗ ПРУДА, ОТМЫЧКА, РЫБАЛКА =======================
S.junk_boot = svg(96, 96, shadow(46, 88, 34, 6) + toon(P('M30 10H58V56L80 64Q88 68 86 78V84H22V70Q26 60 30 56Z'), { base: '#7c6a4e', shade: '#4e3f2b' }) +
  line('M30 70H86', '#4e3f2b', 4) + line('M36 20H54M36 32H54', '#a8946e', 3) + toon(P('M60 14C66 10 70 14 66 20C64 24 58 22 60 14Z'), PAL.leaf, { sw: 3 }));
S.junk_can = svg(96, 96, shadow(48, 88, 26, 6) + toon(P('M26 24H70V82Q48 90 26 82Z'), PAL.steel) + `<ellipse cx="48" cy="24" rx="22" ry="7" fill="#dfe6ee" stroke="${OL}" stroke-width="4"/>` +
  `<rect x="26" y="42" width="44" height="22" fill="#e86a4a" stroke="${OL}" stroke-width="3"/>` + line('M34 53H62', '#fff', 3) + line('M60 22L72 10', OL, 4));
S.junk_bunch = svg(96, 96, `<circle cx="48" cy="30" r="18" fill="none" stroke="${OL}" stroke-width="9"/><circle cx="48" cy="30" r="18" fill="none" stroke="#b07b47" stroke-width="5"/>` +
  toon(P('M28 46H34V80H28Z') + P('M44 50H50V86H44Z') + P('M60 46H66V78H60Z'), PAL.iron, { sw: 4 }));
S.pick = svg(96, 96, toon(P('M18 80L30 68L36 74L24 86Z') + P('M30 68L70 28L74 32L36 74Z') + P('M70 28L80 12L86 16L74 32Z'), PAL.steel, { sw: 5 }) +
  toon(P('M12 74L28 58L42 72L26 88Z'), PAL.red, { sw: 5 }) + line('M20 74L28 82M24 70L32 78', '#ffb4a6', 2.5) + sparkle(78, 44, 6));
S.fish_spot = svg(96, 128, shadow(48, 120, 38, 7) + toon(P('M44 40H52V120H44Z'), PAL.woodDark) +
  toon(P('M12 14H84Q88 14 88 18V46Q88 50 84 50H12Q8 50 8 46V18Q8 14 12 14Z'), PAL.wood) +
  toon(P('M22 32C30 22 46 22 56 32C46 42 30 42 22 32Z') + P('M56 32L68 22V42Z'), PAL.blue, { sw: 3.5 }) + `<circle cx="30" cy="30" r="2.5" fill="${OL}"/>` +
  // удочка, прислонённая к столбу, и ведёрко
  line('M58 118L84 58', OL, 5) + line('M58 118L84 58', '#c58a1c', 2.5) + line('M84 58Q92 80 88 96', '#ffffff', 1.5) +
  toon(P('M14 96H38L35 120H17Z'), PAL.steel, { sw: 4 }) + line('M14 96Q26 82 38 96', OL, 3));
S.bobber = svg(64, 80, toon(P('M32 4V20') + P('M32 20C44 20 52 32 52 44C52 60 42 72 32 72C22 72 12 60 12 44C12 32 20 20 32 20Z'), PAL.red, { sw: 4 }) +
  `<path d="M12 46H52C52 60 42 72 32 72C22 72 12 60 12 46Z" fill="#fff" stroke="${OL}" stroke-width="4"/>` + line('M32 2V20', OL, 4) + hl('M20 34C22 28 26 25 30 24C27 28 24 32 23 38Z'));


// ======================= ПОГОДА (иконки 64×64) И ТОРГОВЕЦ =======================
const cloud = (x, y, k, c = PAL.white) => toon(P(`M${x} ${y + 14 * k}C${x - 14 * k} ${y + 14 * k} ${x - 14 * k} ${y - 6 * k} ${x} ${y - 4 * k}C${x + 2 * k} ${y - 16 * k} ${x + 22 * k} ${y - 18 * k} ${x + 26 * k} ${y - 6 * k}C${x + 40 * k} ${y - 8 * k} ${x + 42 * k} ${y + 14 * k} ${x + 28 * k} ${y + 14 * k}Z`), c, { sw: 4 });
S.wx_clear = svg(64, 64, `<g stroke="${OL}" stroke-width="7" stroke-linecap="round">${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path d="M32 6V12" transform="rotate(${a} 32 32)"/>`).join('')}</g>` +
  `<g stroke="#ffd23d" stroke-width="3.5" stroke-linecap="round">${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path d="M32 6V12" transform="rotate(${a} 32 32)"/>`).join('')}</g>` + toon(P(circ(32, 32, 14)), PAL.gold, { sw: 4 }) + hl('M23 28C24 23 28 20 32 20C29 23 26 26 25 31Z'));
S.wx_rain = svg(64, 64, cloud(14, 22, 1, { base: '#e6eef6', shade: '#a9b8c8' }) + [14, 28, 42].map((x, i) => toon(P(`M${x} ${44 + i % 2 * 4}C${x - 4} ${52 + i % 2 * 4} ${x - 4} ${56 + i % 2 * 4} ${x} ${56 + i % 2 * 4}C${x + 4} ${56 + i % 2 * 4} ${x + 4} ${52 + i % 2 * 4} ${x} ${44 + i % 2 * 4}Z`), PAL.water, { sw: 3 })).join(''));
S.wx_storm = svg(64, 64, cloud(14, 20, 1, { base: '#9aa6b8', shade: '#5f6b7e' }) + toon(P('M34 30L22 46H32L26 62L44 40H34L40 30Z'), PAL.yellow, { sw: 4 }));
S.wx_fog = svg(64, 64, cloud(16, 18, .9, { base: '#f2f4f6', shade: '#c4ccd4' }) + ['M8 40H44', 'M18 48H56', 'M6 56H40'].map(d => line(d, OL, 7) + line(d, '#dfe6ec', 3.5)).join(''));
S.wx_snow = svg(64, 64, cloud(14, 20, 1) + [[18, 46], [34, 52], [48, 44]].map(([x, y]) => `<g stroke="${OL}" stroke-width="5" stroke-linecap="round"><path d="M${x - 6} ${y}H${x + 6}M${x} ${y - 6}V${y + 6}M${x - 4} ${y - 4}L${x + 4} ${y + 4}M${x + 4} ${y - 4}L${x - 4} ${y + 4}"/></g><g stroke="#fff" stroke-width="2.2" stroke-linecap="round"><path d="M${x - 6} ${y}H${x + 6}M${x} ${y - 6}V${y + 6}M${x - 4} ${y - 4}L${x + 4} ${y + 4}M${x + 4} ${y - 4}L${x - 4} ${y + 4}"/></g>`).join(''));
S.wx_wind = svg(64, 64, ['M6 22H38C46 22 48 12 42 10C38 9 35 12 36 15', 'M6 34H50C58 34 60 44 54 46C50 47 47 44 48 41', 'M10 46H30'].map(d => line(d, OL, 8) + line(d, '#e8f4ff', 4)).join('') +
  toon(P('M46 52C50 48 56 50 56 54C52 58 48 58 46 52Z'), PAL.leaf, { sw: 3 }));
// Бродячий торговец: человечек с огромным рюкзаком, увешанным ключами
S.merchant = svg(80, 104, shadow(40, 98, 28, 6) +
  toon(P('M40 20Q66 20 68 46V84Q68 92 60 92H44Z'), { base: '#b5793c', shade: '#7e4f22' }) + line('M50 40H66M50 56H66M50 72H66', '#7e4f22', 3) +
  toon(P('M56 30L60 26L64 30L60 34Z') + P('M58 46L62 42L66 46L62 50Z'), PAL.gold, { sw: 2.5 }) +
  toon(P('M22 56H46V90H22Z'), { base: '#5a8fd0', shade: '#36609a' }) + toon(P('M24 90H32V98H24Z') + P('M36 90H44V98H36Z'), PAL.rubber, { sw: 3 }) +
  toon(P(circ(34, 40, 14)), PAL.skin, { sw: 4 }) + `<circle cx="30" cy="40" r="2.2" fill="${OL}"/><circle cx="39" cy="40" r="2.2" fill="${OL}"/>` + line('M30 47Q34 50 38 47', OL, 2.5) +
  toon(P('M16 30Q34 14 52 30Q34 26 16 30Z') + P('M24 28Q34 8 44 28Z'), { base: '#7a4ab8', shade: '#4e2b82' }, { sw: 4 }) + toon(P('M30 22L34 14L38 22Z'), PAL.gold, { sw: 2 }));


// ======================= «НАЭЛЕКТРИЗОВАННЫЕ» КЛЮЧИ (гроза) =======================
const bolt = (x, y, k = 1) => toon(P(`M${x + 4 * k} ${y}L${x - 6 * k} ${y + 14 * k}H${x + 1 * k}L${x - 4 * k} ${y + 26 * k}L${x + 10 * k} ${y + 10 * k}H${x + 3 * k}L${x + 8 * k} ${y}Z`), PAL.yellow, { sw: 3 });
S.key_zap = svg(96, 96, keyBody({ base: '#9fd4ff', shade: '#4f8fd0' }) + toon(P(circ(48, 26, 18) + circ(48, 26, 7)), { base: '#9fd4ff', shade: '#4f8fd0' }) +
  bolt(20, 20) + bolt(74, 46, .8) + line('M30 12L24 6M66 12L72 6M28 40L20 44', '#fff36a', 3) + sparkle(76, 18, 6, '#fff36a'));
S.key_thunder = svg(96, 96, keyBody({ base: '#8f97b0', shade: '#5c6378' }) +
  toon(P('M48 46C36 46 26 40 26 30C26 22 32 16 40 16C42 8 50 4 58 6C66 8 70 14 70 20C76 22 78 28 76 34C74 42 64 46 48 46Z'), { base: '#a7b0c8', shade: '#6b7490' }) +
  bolt(44, 22, .9) + toon(P('M30 52C28 56 28 58 30 60C32 58 32 56 30 52Z') + P('M68 56C66 60 66 62 68 64C70 62 70 60 68 56Z'), PAL.water, { sw: 2.5 }));

// ======================= ДОСТИЖЕНИЯ: медали, рамка титула, календарь, наградной декор =======================
const medal = (c, ribbon) => svg(96, 112, toon(P('M30 4H46L54 44H38Z') + P('M66 4H50L42 44H58Z'), ribbon, { sw: 4 }) +
  toon(P(circ(48, 70, 36)), c, { sw: 5 }) + `<circle cx="48" cy="70" r="27" fill="none" stroke="${OL}" stroke-width="2.5" opacity=".5"/>` + hl('M24 60C26 48 36 40 46 38C38 44 30 52 28 64Z', .6));
S.medal_bronze = medal({ base: '#e09a5a', shade: '#a45e26' }, { base: '#4a8fe0', shade: '#2b5fae' });
S.medal_silver = medal({ base: '#e8eef4', shade: '#9aa7b4' }, { base: '#ee5a43', shade: '#a8301f' });
S.medal_gold = medal({ base: '#ffd23d', shade: '#dc8f10' }, { base: '#46a85a', shade: '#2a7038' });
S.medal_hidden = medal({ base: '#cfc6b4', shade: '#968c78' }, { base: '#9a8a74', shade: '#6e604c' });
// рамка титула за достижения: серебряный венок + звёздочка сверху (ник не перекрывает — как frame_month)
S.frame_ach = svg(128, 128,
  `<defs><mask id="fa"><rect width="128" height="128" fill="#fff"/><circle cx="64" cy="74" r="40" fill="#000"/></mask></defs>` +
  `<g mask="url(#fa)">` + toon(P(circ(64, 74, 47)), PAL.silver, { sw: 4 }) + `</g>` + `<circle cx="64" cy="74" r="40" fill="none" stroke="${OL}" stroke-width="3.5"/>` +
  Array.from({ length: 12 }, (_, i) => { const a = (205 + i * 11) * Math.PI / 180, x = 64 + Math.cos(a) * 44, y = 74 + Math.sin(a) * 44; return `<ellipse cx="${x}" cy="${y}" rx="5" ry="2.6" transform="rotate(${205 + i * 11 + 90} ${x} ${y})" fill="#7fb8d8" stroke="${OL}" stroke-width="1.3"/>`; }).join('') +
  Array.from({ length: 12 }, (_, i) => { const a = (335 - i * 11) * Math.PI / 180, x = 64 + Math.cos(a) * 44, y = 74 + Math.sin(a) * 44; return `<ellipse cx="${x}" cy="${y}" rx="5" ry="2.6" transform="rotate(${335 - i * 11 + 90} ${x} ${y})" fill="#7fb8d8" stroke="${OL}" stroke-width="1.3"/>`; }).join('') +
  toon(P('M64 6L71 20L86 22L75 32L78 47L64 40L50 47L53 32L42 22L57 20Z'), PAL.gold, { sw: 3.5 }) + sparkle(96, 22, 5) + sparkle(32, 24, 4));
S.calendar = svg(64, 64, toon(P('M8 12H56V58H8Z'), PAL.paper, { sw: 4 }) + toon(P('M8 12H56V24H8Z'), PAL.red, { sw: 4 }) +
  line('M20 6V16M44 6V16', OL, 4) + `<path d="M20 40L28 48L44 32" fill="none" stroke="#3aa04a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`);
// декор-награды
S.decor_scarecrow = svg(64, 112, shadow(32, 106, 20, 5) + toon(P('M30 40H34V104H30Z') + P('M8 50H56V56H8Z'), PAL.woodDark, { sw: 4 }) +
  toon(P('M18 48H46L50 82H14Z'), { base: '#5a8fd0', shade: '#36609a' }, { sw: 4 }) + toon(P(circ(32, 32, 13)), { base: '#f3d48a', shade: '#c9a04f' }, { sw: 4 }) +
  `<circle cx="27" cy="31" r="2" fill="${OL}"/><circle cx="37" cy="31" r="2" fill="${OL}"/>` + line('M27 38Q32 41 37 38', OL, 2) +
  toon(P('M12 22H52L46 16H18Z') + P('M22 16Q32 0 42 16Z'), { base: '#b5793c', shade: '#7e4f22' }, { sw: 3.5 }) +
  toon(P('M44 60L50 54L56 60L50 66Z'), PAL.gold, { sw: 2.5 }) + toon(P('M50 66V78'), PAL.gold, { sw: 2.5 }));
S.decor_key_monument = svg(64, 112, shadow(32, 106, 24, 5) + toon(P('M10 84H54V104H10Z'), PAL.stone, { sw: 4 }) + toon(P('M16 76H48V86H16Z'), PAL.stone, { sw: 4 }) +
  `<g transform="translate(9 -4) scale(.48)">${toon(P(circ(48, 30, 22) + circ(48, 30, 10)) + P('M42 50H54V160H42Z') + P('M54 124H74V134H66V144H76V156H54Z'), PAL.gold)}</g>` +
  sparkle(54, 14, 6) + sparkle(10, 40, 4) + line('M18 94H46', '#7c818c', 2.5));


// ======================= ЗНАЧКИ СВЯЗОК (щит 64×72) =======================
const shield = (c, inner) => svg(64, 72, toon(P('M32 4L58 12V36Q58 58 32 68Q6 58 6 36V12Z'), c, { sw: 5 }) + `<path d="M32 12L50 18V36Q50 52 32 60Q14 52 14 36V18Z" fill="#fff" opacity=".22"/>` + inner);
S.clan_key = shield(PAL.blue, `<g transform="translate(14 12) scale(.38)">${toon(P(circ(48, 26, 18) + circ(48, 26, 7)) + P('M43 44H53V88H43Z') + P('M53 64H66V72H53Z'), PAL.gold)}</g>`);
S.clan_lock = shield(PAL.red, toon(P('M20 34H44V56H20Z'), PAL.gold, { sw: 3.5 }) + line('M24 34V28Q24 18 32 18Q40 18 40 28V34', OL, 4) + `<circle cx="32" cy="43" r="3" fill="${OL}"/>` + line('M32 45V50', OL, 3));
S.clan_carrot = shield(PAL.green, toon(P('M26 26Q32 22 38 26L33 58Q32 60 31 58Z'), { base: '#ff9a3a', shade: '#d06a10' }, { sw: 3 }) + toon(P('M32 24Q26 12 22 14Q28 18 30 24Z') + P('M32 24Q38 12 42 14Q36 18 34 24Z'), PAL.leaf, { sw: 2.5 }));
S.clan_crown = shield(PAL.purple, toon(P('M16 48L14 24L24 34L32 18L40 34L50 24L48 48Z'), PAL.gold, { sw: 3.5 }) + `<circle cx="32" cy="40" r="3" fill="#ee5a43" stroke="${OL}" stroke-width="1.5"/>`);
S.clan_skull = shield(PAL.rubber, toon(P('M32 18C44 18 48 26 48 34C48 40 44 42 42 44V50H22V44C20 42 16 40 16 34C16 26 20 18 32 18Z'), PAL.white, { sw: 3.5 }) + `<circle cx="26" cy="34" r="4" fill="${OL}"/><circle cx="38" cy="34" r="4" fill="${OL}"/>` + line('M28 48V52M32 48V52M36 48V52', OL, 2));
S.clan_drop = shield(PAL.water, toon(P('M32 16C40 28 46 36 46 44C46 52 40 58 32 58C24 58 18 52 18 44C18 36 24 28 32 16Z'), PAL.blue, { sw: 3.5 }) + hl('M24 42C24 36 27 32 30 28C29 34 28 38 28 44Z', .7));
S.clan_star = shield(PAL.wood, toon(P('M32 16L37 28L50 29L40 38L43 51L32 44L21 51L24 38L14 29L27 28Z'), PAL.yellow, { sw: 3.5 }));
S.clan_gear = shield(PAL.steel, toon(P(Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; const x = 32 + Math.cos(a) * 16, y = 38 + Math.sin(a) * 16; return `M${x - 4} ${y - 4}H${x + 4}V${y + 4}H${x - 4}Z`; }).join('') + circ(32, 38, 13) + circ(32, 38, 5)), PAL.brass, { sw: 3 }));


// ======================= «ФЕРМА НЕДЕЛИ»: кубок и рамка победителя =======================
S.decor_cup = svg(64, 112, shadow(32, 106, 22, 5) + toon(P('M14 86H50V104H14Z'), { base: '#8a5a3a', shade: '#5a3520' }, { sw: 4 }) +
  `<rect x="20" y="90" width="24" height="10" rx="2" fill="#ffd23d" stroke="${OL}" stroke-width="2"/>` +
  toon(P('M28 70H36V86H28Z') + P('M22 84H42V90H22Z'), PAL.gold, { sw: 3.5 }) +
  toon(P('M14 24H50V40Q50 70 32 72Q14 70 14 40Z'), PAL.gold, { sw: 4.5 }) +
  line('M14 32Q2 32 4 44Q6 54 18 54', OL, 6) + line('M14 32Q2 32 4 44Q6 54 18 54', '#ffd23d', 3) +
  line('M50 32Q62 32 60 44Q58 54 46 54', OL, 6) + line('M50 32Q62 32 60 44Q58 54 46 54', '#ffd23d', 3) +
  `<g transform="translate(20 30) scale(.25)">${toon(P(circ(48, 26, 18) + circ(48, 26, 7)) + P('M43 44H53V90H43Z') + P('M53 66H66V74H53Z'), PAL.white, { sw: 8 })}</g>` +
  hl('M20 30C22 28 24 28 26 28C24 36 23 46 24 56C20 50 19 40 20 30Z', .55) + sparkle(54, 16, 6) + sparkle(10, 20, 4));
S.frame_farmweek = svg(128, 128,
  `<defs><mask id="fw"><rect width="128" height="128" fill="#fff"/><circle cx="64" cy="74" r="40" fill="#000"/></mask></defs>` +
  `<g mask="url(#fw)">` + toon(P(circ(64, 74, 47)), { base: '#7fd157', shade: '#3f9a35' }, { sw: 4 }) + `</g>` + `<circle cx="64" cy="74" r="40" fill="none" stroke="${OL}" stroke-width="3.5"/>` +
  Array.from({ length: 10 }, (_, i) => { const a = (150 + i * 24) * Math.PI / 180, x = 64 + Math.cos(a) * 44, y = 74 + Math.sin(a) * 44; return `<circle cx="${x}" cy="${y}" r="4" fill="${['#ee5a43', '#ffd23d', '#a36cf0', '#4a8fe0'][i % 4]}" stroke="${OL}" stroke-width="1.5"/>`; }).join('') +
  `<g transform="translate(46 0) scale(.56)">` + toon(P('M14 24H50V40Q50 62 32 64Q14 62 14 40Z') + P('M28 62H36V70H28Z') + P('M20 68H44V76H20Z'), PAL.gold, { sw: 6 }) + `</g>` +
  sparkle(36, 16, 5) + sparkle(94, 14, 6));

// «Ключ дружбы» — награда за приглашённого друга: ключ с бородкой-сердцем на постаменте
S.decor_friendship = svg(64, 96, shadow(32, 90, 22, 5) + toon(P('M12 66H52V88H12Z'), { base: '#e8a0c0', shade: '#b06088' }, { sw: 4 }) + line('M14 72H50', '#fff', 2) +
  `<g transform="translate(10 -2) scale(.46)">` + toon(P('M48 46C26 34 14 24 14 14C14 6 20 2 27 2C34 2 40 6 48 14C56 6 62 2 69 2C76 2 82 6 82 14C82 24 70 34 48 46Z') + P('M44 40H52V128H44Z') + P('M52 104H66V128H52Z'), PAL.gold, { sw: 8 }) +
  `<circle cx="48" cy="22" r="6" fill="${OL}"/></g>` + toon(P('M50 30C44 26 42 22 42 19C42 16 44 15 46 15C48 15 49 16 50 18C51 16 52 15 54 15C56 15 58 16 58 19C58 22 56 26 50 30Z'), PAL.red, { sw: 2.5 }) + sparkle(14, 20, 5));
S.chest = svg(80, 72, shadow(40, 66, 32, 5) + toon(P('M8 30H72V64H8Z'), PAL.woodDark) + toon(P('M8 30Q8 8 40 8Q72 8 72 30Z'), PAL.wood) +
  line('M8 30H72', OL, 3) + toon(P('M18 8H26V64H18Z') + P('M54 8H62V64H54Z'), PAL.gold, { sw: 3 }) +
  toon(P('M32 26H48V44H32Z'), PAL.gold, { sw: 4 }) + `<circle cx="40" cy="33" r="3" fill="${OL}"/>` + line('M40 35V40', OL, 2.5));
S.chest_open = svg(80, 72, shadow(40, 66, 32, 5) + toon(P('M8 30H72V64H8Z'), PAL.woodDark) + `<rect x="12" y="30" width="56" height="10" fill="#3b2314"/>` +
  toon(P('M8 30L14 4H66L72 30Z'), PAL.wood) + sparkle(40, 22, 12, '#fff3a0') + sparkle(22, 26, 5) + sparkle(58, 24, 6));

S.tool_build = svg(64, 64, `<g transform="rotate(-35 32 32)">` + toon(P('M28 22H36V60Q32 64 28 60Z'), PAL.woodDark, { sw: 4 }) +
  toon(P('M12 8H46Q52 8 52 14V24Q52 28 46 28H12Q8 28 8 22V14Q8 8 12 8Z'), PAL.steel) + hl('M12 11H34L12 16Z', 0.6) + `</g>` +
  toon(P('M40 42H58V58H40Z'), PAL.wood, { sw: 4 }) + line('M40 50H58M49 42V58', '#b97d43', 2));

S.gnome = svg(64, 76, shadow(32, 72, 15, 4, 0.3) +
  toon(P('M20 70V60H28V70Z') + P('M36 70V60H44V70Z'), { base: '#5a3a1e', shade: '#3a2410' }, { sw: 4 }) +
  toon(P('M16 46Q16 36 24 36H40Q48 36 48 46V62H16Z'), { base: '#3f9a4a', shade: '#25652e' }) +
  toon(P('M22 46H42V64Q32 66 22 64Z'), { base: '#b5713a', shade: '#7f4c22' }, { sw: 3.5 }) +
  toon(P(circ(32, 32, 11)), PAL.skin, { sw: 4 }) +
  toon(P('M21 34Q20 52 32 56Q44 52 43 34Q38 40 32 39Q26 40 21 34Z'), PAL.beard, { sw: 3.5 }) +
  `<circle cx="28" cy="31" r="1.8" fill="${OL}"/><circle cx="36" cy="31" r="1.8" fill="${OL}"/>` + toon(P(circ(32, 36, 3.5)), { base: '#f3a07a', shade: '#cf7250' }, { sw: 2.5 }) +
  toon(P('M19 26Q24 4 44 2Q40 12 45 26Q32 22 19 26Z'), PAL.red, { sw: 4 }) +
  `<g transform="translate(46 40) rotate(30) scale(.3)">${toon(P('M37 4C27 8 23 17 25 27C27 37 35 43 42 43H54C61 43 69 37 71 27C73 17 69 8 59 4L57 21H39Z') + P('M42 40H54V100H42Z'), PAL.steel)}</g>`);

// ======================= ИКОНКА ПРИЛОЖЕНИЯ (512×512) =======================
// Золотой ключ вырастает из грядки: на зелёном фоне с лучами, листья у основания, искры.
S.app_icon = svg(512, 512,
  `<defs><radialGradient id="ibg" cx="50%" cy="38%" r="70%"><stop offset="0" stop-color="#c8f27e"/><stop offset=".55" stop-color="#7cc84a"/><stop offset="1" stop-color="#3f8f2e"/></radialGradient>
   <clipPath id="iclip"><rect x="16" y="16" width="480" height="480" rx="110"/></clipPath></defs>` +
  `<rect x="16" y="16" width="480" height="480" rx="110" fill="url(#ibg)"/>` +
  `<g clip-path="url(#iclip)">` +
  // лучи за ключом
  `<g transform="translate(256 200)" opacity=".35">` + Array.from({ length: 12 }, (_, i) => { const a = i * 30 * Math.PI / 180, b = (i * 30 + 12) * Math.PI / 180; return `<path d="M0 0L${Math.cos(a) * 420} ${Math.sin(a) * 420}L${Math.cos(b) * 420} ${Math.sin(b) * 420}Z" fill="#fff8c4"/>`; }).join('') + `</g>` +
  // грядка
  `<ellipse cx="256" cy="452" rx="230" ry="90" fill="#2f6e22" opacity=".35"/>` +
  toon(P('M40 420Q40 350 256 350Q472 350 472 420V520H40Z'), { base: '#a96f3b', shade: '#6e4420' }, { sw: 12, dx: 0, dy: -10 }) +
  line('M80 398Q256 376 432 398', '#c99158', 9) + line('M80 410Q256 388 432 410', '#7a4a22', 9) +
  line('M60 446Q256 424 452 446', '#c99158', 9) + line('M60 458Q256 436 452 458', '#7a4a22', 9) +
  `</g>` +
  // ключ (головка-кольцо сверху, бородка внизу уходит в землю)
  `<g transform="translate(256 0)">` +
  toon(P(circ(0, 150, 92) + circ(0, 150, 40)) + P('M-28 230H28V380H-28Z') + P('M28 290H82V318H62V338H90V380H28Z'), PAL.gold, { sw: 16, dx: -9, dy: -9 }) +
  hl('M-74 128C-64 86 -30 62 6 58C-26 76 -48 104 -56 146Z', 0.8) + line('M-6 250V364', '#fff4b0', 8) +
  `</g>` +
  // листья у основания
  toon(P('M256 392C210 396 160 380 142 340C190 334 236 352 256 392Z') + P('M256 392C276 352 324 330 372 336C360 378 306 398 256 392Z'), PAL.leaf, { sw: 11 }) +
  line('M250 388C222 372 192 360 160 346M262 388C292 372 322 356 354 344', '#3f9a35', 5) +
  sparkle(400, 110, 34, '#fff8c4') + sparkle(400, 110, 16, '#ffffff') + sparkle(112, 196, 22, '#fff8c4') + sparkle(388, 250, 14, '#ffffff') +
  `<rect x="16" y="16" width="480" height="480" rx="110" fill="none" stroke="${OL}" stroke-width="14"/>`);

// ======================= ЛОГОТИП =======================
// Логотип вставляется в страницу целиком (inline), поэтому шрифт Nunito из /fonts к нему применяется.
S.logo = svg(640, 290,
  `<defs><linearGradient id="lg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff176"/><stop offset=".55" stop-color="#ffc531"/><stop offset="1" stop-color="#f08a12"/></linearGradient>` +
  `<linearGradient id="lg2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b6f27a"/><stop offset=".6" stop-color="#5fc23e"/><stop offset="1" stop-color="#2f8a2a"/></linearGradient></defs>` +
  `<g font-family="'Comic Sans MS', 'Comic Sans', 'Chalkboard SE', 'Comic Neue', cursive" font-weight="700" text-anchor="middle" stroke-linejoin="round" paint-order="stroke">` +
  `<text x="320" y="104" font-size="100" textLength="560" lengthAdjust="spacingAndGlyphs" fill="url(#lg1)" stroke="${OL}" stroke-width="16">Ключевой</text>` +
  `<text x="320" y="104" font-size="100" textLength="560" lengthAdjust="spacingAndGlyphs" fill="none" stroke="#fff" stroke-width="2.5" opacity=".55" transform="translate(-2 -3)">Ключевой</text>` +
  `<text x="372" y="214" font-size="104" textLength="300" lengthAdjust="spacingAndGlyphs" fill="url(#lg2)" stroke="${OL}" stroke-width="16">город</text>` +
  `<text x="372" y="214" font-size="104" textLength="300" lengthAdjust="spacingAndGlyphs" fill="none" stroke="#fff" stroke-width="2.5" opacity=".5" transform="translate(-2 -3)">город</text></g>` +
  // «о» — это головка ключа; бородка свисает вниз
  `<g transform="translate(150 140)">` + toon(P(circ(30, 40, 36) + circ(30, 40, 17)) + P('M22 72H38V122H22Z') + P('M38 98H56V104H48V110H58V122H38Z'), PAL.gold, { sw: 9, dx: -4, dy: -4 }) +
  hl('M2 34C6 16 20 6 34 5C22 12 14 22 10 38Z', 0.8) + sparkle(72, 6, 10) + `</g>` +
  `<g transform="translate(120 196) rotate(-20)">` + toon(P('M0 0C-14 -2 -24 -12 -26 -26C-12 -26 -2 -14 0 0Z'), PAL.leaf, { sw: 5 }) + `</g>`);

// ======================= ЗАПИСЬ =======================
let n = 0;
// ======================= ТЕМЫ ФЕРМ (этап 2.1) =======================
// Каждая тема подменяет спрайты с теми же именами в public/assets/themes/<id>/.
// Размеры совпадают с обычными: grass 128², plot 120×92, house 240², tree 200×230, bush 110×84,
// stone 80×56, lantern 64×160, sign_farm 128×96.
const TH = { village: {}, autumn: {}, garage: {}, keyhole: {}, retro: {}, dungeon: {} };
// табличка с названием фермы (текст рисует игра поверх доски)
const signFarm = (board, post, extra = '') => svg(128, 96, shadow(64, 90, 44, 5) +
  toon(P('M28 50H38V90H28Z') + P('M90 50H100V90H90Z'), post, { sw: 4.5 }) +
  toon(P('M10 14Q10 6 18 6H110Q118 6 118 14V52Q118 60 110 60H18Q10 60 10 52Z'), board) + extra);
S.sign_farm = signFarm(PAL.wood, PAL.woodDark, line('M18 22H110M18 44H110', '#b97d43', 2) + `<circle cx="18" cy="14" r="2.2" fill="${OL}"/><circle cx="110" cy="14" r="2.2" fill="${OL}"/>`);

// --- Осенний сад ---
{
  const r = seeded(31); let g = `<rect width="128" height="128" fill="#c99a45"/>`;
  for (let i = 0; i < 14; i++) g += `<ellipse cx="${6 + r() * 116}" cy="${6 + r() * 116}" rx="${8 + r() * 10}" ry="${5 + r() * 5}" fill="${r() > .5 ? '#d8ab52' : '#b8863a'}" opacity=".7"/>`;
  for (let i = 0; i < 16; i++) { const x = 8 + r() * 112, y = 10 + r() * 110; g += line(`M${x - 4} ${y - 6}L${x} ${y}L${x + 1} ${y - 8}M${x} ${y}L${x + 5} ${y - 5}`, r() > .5 ? '#a8742e' : '#e0b860', 1.8); }
  for (let i = 0; i < 9; i++) { const x = 10 + r() * 108, y = 10 + r() * 108, c = ['#e0662a', '#f0a030', '#c8402a', '#e8c040'][i % 4]; g += `<path d="M${x} ${y - 5}Q${x + 5} ${y} ${x} ${y + 5}Q${x - 5} ${y} ${x} ${y - 5}Z" fill="${c}" stroke="#6b3a16" stroke-width="1" transform="rotate(${r() * 180} ${x} ${y})"/>`; }
  TH.autumn.grass = svg(128, 128, g);
  const canopy = (c1, c2) => toon(`<circle cx="60" cy="110" r="44"/><circle cx="140" cy="110" r="44"/><circle cx="100" cy="70" r="56"/><circle cx="100" cy="128" r="42"/>`, { base: c1, shade: c2 });
  TH.autumn.tree = svg(200, 230, shadow(100, 212, 70, 14, 0.3) + toon(P('M88 150Q86 190 78 210H122Q114 190 112 150Z'), PAL.woodDark) +
    canopy('#f0902a', '#b85a18') + hl('M66 56C76 34 100 24 122 28C100 34 84 46 76 66Z', 0.35) +
    [[70, 96, '#e0482a'], [128, 80, '#f4c040'], [112, 132, '#e0482a'], [150, 118, '#f4c040'], [86, 140, '#f4c040']].map(([x, y, c]) => `<path d="M${x} ${y - 6}Q${x + 6} ${y} ${x} ${y + 6}Q${x - 6} ${y} ${x} ${y - 6}Z" fill="${c}" stroke="${OL}" stroke-width="1.5"/>`).join(''));
  TH.autumn.tree_2 = svg(200, 230, shadow(100, 212, 70, 14, 0.3) + toon(P('M88 150Q86 190 78 210H122Q114 190 112 150Z'), PAL.woodDark) +
    canopy('#d8482a', '#8f2a18') + hl('M66 56C76 34 100 24 122 28C100 34 84 46 76 66Z', 0.3));
  const pumpkin = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">` + toon(`<ellipse cx="-14" cy="0" rx="16" ry="18"/><ellipse cx="14" cy="0" rx="16" ry="18"/><ellipse cx="0" cy="0" rx="18" ry="20"/>`, { base: '#f08a28', shade: '#b85a10' }, { sw: 4 }) +
    line('M-8 -16Q-12 0 -8 16M8 -16Q12 0 8 16', '#c86a18', 2) + toon(P('M-3 -20H3L5 -30H-1Z'), PAL.woodDark, { sw: 3 }) + `</g>`;
  TH.autumn.bush = svg(110, 84, shadow(55, 74, 44, 8) + toon(`<circle cx="32" cy="54" r="20"/><circle cx="78" cy="54" r="20"/>`, { base: '#8aa83a', shade: '#5a7a22' }) + pumpkin(38, 52, 0.9) + pumpkin(74, 58, 0.7));
  TH.autumn.stone = svg(80, 56, shadow(40, 48, 32, 6) + toon(P('M8 44Q12 22 40 18Q68 22 72 44Q40 54 8 44Z'), { base: '#e08a3a', shade: '#a8561a' }) +
    [[26, 32, '#e8c040'], [48, 28, '#d8482a'], [58, 38, '#f4c040'], [36, 40, '#c8402a']].map(([x, y, c]) => `<path d="M${x} ${y - 5}Q${x + 5} ${y} ${x} ${y + 5}Q${x - 5} ${y} ${x} ${y - 5}Z" fill="${c}" stroke="${OL}" stroke-width="1"/>`).join(''));
  TH.autumn.house = S.house.replace(/#d0573c/g, '#e8892a').replace(/#8f3423/g, '#a8561a').replace(/#a63d28/g, '#c86a18') .replace('</svg>',
    [[40, 96, '#e0482a'], [110, 60, '#f4c040'], [170, 90, '#d8482a'], [196, 108, '#f0902a']].map(([x, y, c]) => `<path d="M${x} ${y - 6}Q${x + 6} ${y} ${x} ${y + 6}Q${x - 6} ${y} ${x} ${y - 6}Z" fill="${c}" stroke="${OL}" stroke-width="1.5"/>`).join('') + pumpkin(44, 204, 0.8) + '</svg>');
  const leaves = [[24, 20, '#e0482a'], [90, 60, '#f4c040'], [60, 34, '#f0902a']].map(([x, y, c]) => `<path d="M${x} ${y - 5}Q${x + 5} ${y} ${x} ${y + 5}Q${x - 5} ${y} ${x} ${y - 5}Z" fill="${c}" stroke="${OL}" stroke-width="1"/>`).join('');
  TH.autumn.plot = S.plot.replace('</svg>', leaves + '</svg>');
  TH.autumn.plot_wet = S.plot_wet.replace('</svg>', leaves + '</svg>');
  TH.autumn.sign_farm = signFarm({ base: '#c97a3a', shade: '#8a4a1e' }, PAL.woodDark, `<path d="M104 10Q112 16 104 22Q96 16 104 10Z" fill="#e0482a" stroke="${OL}" stroke-width="1.5"/>`);
}

// --- Гаражный кооператив ---
{
  const r = seeded(17); let g = `<rect width="128" height="128" fill="#6d7179"/>`;
  for (let i = 0; i < 90; i++) g += `<rect x="${r() * 126}" y="${r() * 126}" width="2" height="2" fill="${r() > .5 ? '#7d828a' : '#5d6168'}"/>`;
  g += line('M10 30L34 42L40 64L62 70', '#3d4046', 2) + line('M80 96L96 88L112 100', '#3d4046', 2) + line('M70 14L74 30', '#3d4046', 1.5);
  g += `<ellipse cx="96" cy="40" rx="14" ry="7" fill="#2a2c30" opacity=".5"/><ellipse cx="30" cy="104" rx="10" ry="5" fill="#2a2c30" opacity=".45"/>`;
  TH.garage.grass = svg(128, 128, g);
  // гараж-«ракушка»: металлический полуцилиндр
  TH.garage.tree = svg(200, 230, shadow(100, 214, 86, 12, 0.35) + toon(P('M14 210V130Q14 60 100 60Q186 60 186 130V210Z'), { base: '#5a9a6a', shade: '#2f6a3e' }) +
    [80, 100, 120, 140, 160, 180].map(y => line(`M20 ${y + 20}H180`, '#3f7a4e', 2)).join('') + toon(P('M70 140H130V210H70Z'), { base: '#4a7a58', shade: '#2a5236' }, { sw: 4 }) +
    `<circle cx="120" cy="176" r="4" fill="#ccc" stroke="${OL}" stroke-width="2"/>` + rustSpots([[40, 120, 6], [160, 150, 5], [90, 90, 4]]) + hl('M30 120Q36 80 80 70Q48 86 40 126Z', 0.3));
  const tire = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">` + toon(`<ellipse cx="0" cy="0" rx="40" ry="16"/>`, { base: '#2c2e33', shade: '#16171a' }, { sw: 4 }) + `<ellipse cx="0" cy="0" rx="20" ry="7" fill="#101114"/>` + line('M-32 -4L-26 6M-14 -12L-10 12M14 -12L10 12M32 -4L26 6', '#44474e', 2) + `</g>`;
  TH.garage.tree_2 = svg(200, 230, shadow(100, 214, 60, 10, 0.35) + tire(100, 196, 1.3) + tire(100, 170, 1.3) + tire(100, 144, 1.3) + tire(100, 118, 1.3) + tire(100, 92, 1.3));
  TH.garage.tree_3 = svg(200, 230, shadow(100, 214, 50, 9, 0.35) + toon(P('M60 210V80Q60 70 100 70Q140 70 140 80V210Q140 218 100 218Q60 218 60 210Z'), { base: '#3c6aa8', shade: '#22467a' }) +
    line('M60 110Q100 120 140 110M60 170Q100 180 140 170', '#22467a', 4) + `<ellipse cx="100" cy="76" rx="40" ry="9" fill="#2e558a" stroke="${OL}" stroke-width="4"/>` + rustSpots([[80, 140, 7], [120, 190, 6], [110, 96, 5]]));
  TH.garage.bush = svg(110, 84, shadow(55, 74, 44, 8) + tire(55, 58, 1) + toon(`<circle cx="44" cy="46" r="12"/><circle cx="62" cy="40" r="14"/><circle cx="72" cy="50" r="10"/>`, { base: '#6aa040', shade: '#3f6a22' }, { sw: 4 }));
  TH.garage.stone = svg(80, 56, shadow(40, 50, 32, 6) + toon(P('M10 18H70V48H10Z'), { base: '#a8acb3', shade: '#767b84' }) + `<rect x="22" y="26" width="12" height="14" fill="#5d6168"/><rect x="46" y="26" width="12" height="14" fill="#5d6168"/>`);
  TH.garage.house = svg(240, 240, shadow(120, 220, 104, 14, 0.35) +
    toon(P('M24 90H216V214H24Z'), { base: '#b5583a', shade: '#7a3420' }) +
    Array.from({ length: 6 }, (_, j) => Array.from({ length: 8 }, (_, i) => `<rect x="${28 + i * 24 + (j % 2) * 12}" y="${96 + j * 19}" width="22" height="17" fill="none" stroke="#8a3c22" stroke-width="2"/>`).join('')).join('') +
    toon(P('M14 94L24 70H216L226 94Z'), { base: '#5d6168', shade: '#3a3d44' }) +
    toon(P('M60 120H180V214H60Z'), { base: '#9aa3ae', shade: '#6d7681' }) + [136, 152, 168, 184, 200].map(y => line(`M62 ${y}H178`, '#6d7681', 3)).join('') +
    line('M120 70V84', OL, 4) + `<circle cx="120" cy="92" r="9" fill="#fff4b0" stroke="${OL}" stroke-width="3"/>` +
    toon(P('M84 98H156V114H84Z'), { base: '#e8e8e8', shade: '#b0b0b0' }, { sw: 3 }) + `<text x="120" y="111" font-family="Comic Sans MS,Comic Sans,cursive" font-weight="700" font-size="12" text-anchor="middle" fill="#3b2314">КЛЮЧИ</text>`);
  const tirePlot = wet => svg(120, 92, `<ellipse cx="60" cy="56" rx="56" ry="32" fill="#1a1b1e" stroke="${OL}" stroke-width="5"/>` + `<ellipse cx="60" cy="52" rx="54" ry="28" fill="#2c2e33"/>` +
    `<ellipse cx="60" cy="50" rx="38" ry="18" fill="${wet ? '#5a3a1e' : '#8a5a32'}" stroke="#101114" stroke-width="3"/>` + line('M34 48Q60 44 86 48M38 56Q60 52 82 56', wet ? '#3e2610' : '#6a4222', 3) +
    [[14, 44], [104, 44], [30, 74], [90, 74], [60, 80]].map(([x, y]) => line(`M${x - 3} ${y - 4}L${x + 3} ${y + 4}`, '#44474e', 3)).join('') + (wet ? `<ellipse cx="50" cy="46" rx="10" ry="3" fill="#fff" opacity=".2"/>` : ''));
  TH.garage.plot = tirePlot(false); TH.garage.plot_wet = tirePlot(true);
  TH.garage.lantern = svg(64, 160, shadow(32, 152, 18, 5) + toon(P('M29 30H35V152H29Z'), { base: '#6d7179', shade: '#3d4046' }, { sw: 4 }) +
    line('M32 30L50 30L50 40', OL, 4) + `<circle cx="50" cy="46" r="8" fill="#fff4b0" stroke="${OL}" stroke-width="3"/>` + hl('M46 42L50 40L48 46Z', 0.8));
  TH.garage.sign_farm = signFarm({ base: '#b8c0ca', shade: '#7d8794' }, { base: '#5d6168', shade: '#3a3d44' }, [16, 112].map(x => `<circle cx="${x}" cy="14" r="2.5" fill="#5d6168"/><circle cx="${x}" cy="52" r="2.5" fill="#5d6168"/>`).join(''));
}

// --- Внутри замочной скважины ---
{
  const r = seeded(53); let g = `<rect width="128" height="128" fill="#b08a3a"/>`;
  g += `<rect x="0" y="0" width="64" height="64" fill="#b8923e"/><rect x="64" y="64" width="64" height="64" fill="#b8923e"/>`;
  for (const [x, y] of [[6, 6], [58, 6], [6, 58], [58, 58], [70, 70], [122, 70], [70, 122], [122, 122], [70, 6], [122, 6], [6, 70], [6, 122], [58, 70], [58, 122], [70, 58], [122, 58]]) g += `<circle cx="${x}" cy="${y}" r="3" fill="#e8c35a" stroke="#6a4a18" stroke-width="1.5"/>`;
  for (let i = 0; i < 10; i++) { const x = r() * 120, y = r() * 120; g += line(`M${x} ${y}l${8 + r() * 14} ${r() * 4 - 2}`, '#d8b45a', 1); }
  g += line('M0 64H128M64 0V128', '#7a5a22', 2);
  TH.keyhole.grass = svg(128, 128, g);
  const gear = (cx, cy, R, n, c) => { let d = ''; for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n, rr = i % 2 ? R : R * 1.22, a2 = (i + 1) * Math.PI / n; d += (i ? 'L' : 'M') + (cx + Math.cos(a) * rr) + ' ' + (cy + Math.sin(a) * rr) + 'L' + (cx + Math.cos(a2 - 0.08) * rr) + ' ' + (cy + Math.sin(a2 - 0.08) * rr); } return toon(P(d + 'Z' + circ(cx, cy, R * 0.35)), c); };
  TH.keyhole.tree = svg(200, 230, shadow(100, 214, 70, 12, 0.35) + toon(P('M92 150H108V214H92Z'), { base: '#8a6a2a', shade: '#5a4214' }) + gear(100, 104, 70, 12, { base: '#e0b848', shade: '#9a7418' }) + hl('M50 70Q70 40 100 36Q74 52 62 80Z', 0.35));
  TH.keyhole.tree_2 = svg(200, 230, shadow(100, 214, 50, 10, 0.35) + [0, 1, 2].map(i => toon(P(`M${64 + i * 26} ${210}V${70 + i * 30}Q${64 + i * 26} ${60 + i * 30} ${76 + i * 26} ${60 + i * 30}Q${88 + i * 26} ${60 + i * 30} ${88 + i * 26} ${70 + i * 30}V210Z`), { base: i === 1 ? '#c87a3a' : '#e8c35a', shade: i === 1 ? '#8a4a1a' : '#9a7418' })).join('') +
    line('M70 120V200M96 150V200M122 180V200', '#fff4b0', 3));
  TH.keyhole.tree_3 = svg(200, 230, shadow(100, 214, 44, 9, 0.35) + Array.from({ length: 8 }, (_, i) => `<ellipse cx="100" cy="${200 - i * 18}" rx="40" ry="10" fill="none" stroke="${OL}" stroke-width="9"/><ellipse cx="100" cy="${200 - i * 18}" rx="40" ry="10" fill="none" stroke="${i % 2 ? '#d8b04a' : '#f0d070'}" stroke-width="4"/>`).join(''));
  TH.keyhole.bush = svg(110, 84, shadow(55, 74, 44, 8) + gear(38, 52, 22, 8, { base: '#c8963a', shade: '#8a5a18' }) + gear(74, 46, 18, 7, { base: '#e8c35a', shade: '#9a7418' }));
  TH.keyhole.stone = svg(80, 56, shadow(40, 48, 30, 6) + toon(P(circ(40, 30, 22)), { base: '#c8a048', shade: '#8a6420' }) + line('M26 30H54M40 16V44', '#5a3e10', 5));
  TH.keyhole.house = svg(240, 240, shadow(120, 220, 96, 14, 0.35) + toon(P('M36 214V110Q36 40 120 40Q204 40 204 110V214Z'), { base: '#d8b04a', shade: '#9a7418' }) +
    `<circle cx="120" cy="112" r="56" fill="#b88a2a" stroke="${OL}" stroke-width="5"/>` + `<circle cx="120" cy="112" r="40" fill="#e8c35a" stroke="${OL}" stroke-width="4"/>` +
    toon(P(circ(120, 98, 14) + 'M112 104L106 150H134L128 104Z'), { base: '#2a1e10', shade: '#140e06' }, { sw: 3 }) +
    [[56, 186], [184, 186], [56, 120], [184, 120]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="#f0d070" stroke="${OL}" stroke-width="2.5"/>`).join('') + hl('M54 100Q60 60 100 50Q70 70 64 110Z', 0.35) +
    toon(P('M70 180H170V196H70Z'), { base: '#f0d070', shade: '#b08a2a' }, { sw: 3 }) + `<text x="120" y="193" font-family="Georgia,serif" font-weight="700" font-size="12" text-anchor="middle" fill="#3b2314">КЛЮЧИ</text>`);
  const tray = wet => svg(120, 92, toon(P('M6 30Q6 14 22 14H98Q114 14 114 30V64Q114 82 98 82H22Q6 82 6 64Z'), { base: '#d8b04a', shade: '#8a6a1a' }) +
    `<rect x="16" y="22" width="88" height="48" rx="10" fill="${wet ? '#4a3418' : '#6a5030'}"/>` + line('M22 38Q60 34 98 38M22 54Q60 50 98 54', wet ? '#2c1e0c' : '#4a3418', 3) +
    [[12, 20], [108, 20], [12, 76], [108, 76]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="#f0d070" stroke="${OL}" stroke-width="1.5"/>`).join(''));
  TH.keyhole.plot = tray(false); TH.keyhole.plot_wet = tray(true);
  TH.keyhole.lantern = S.lantern.replace(/#4d5362/g, '#c8963a').replace(/#2c303a/g, '#8a5a18');
  TH.keyhole.sign_farm = signFarm({ base: '#e8c35a', shade: '#a8821e' }, { base: '#8a6a2a', shade: '#5a4214' }, `<rect x="16" y="12" width="96" height="42" rx="6" fill="none" stroke="#8a6420" stroke-width="2"/>`);
}

// --- Ретро 8-бит: пиксель-арт из квадратов ---
{
  const pix = (W, H, k, fn) => { let s = ''; const g = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => fn(x, y)));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let c = g[y][x];
      if (!c) { const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => (g[y + dy] || [])[x + dx] && (g[y + dy][x + dx]) !== '#000'); if (nb) c = '#101010'; }
      if (c && c !== '#000') s += `<rect x="${x * k}" y="${y * k}" width="${k}" height="${k}" fill="${c}"/>`;
    } return svg(W * k, H * k, s); };
  const rr = seeded(8);
  TH.retro.grass = pix(16, 16, 8, () => { const v = rr(); return v < .12 ? '#58c858' : v < .24 ? '#208020' : '#30a030'; }).replace(/fill="#101010"/g, 'fill="#30a030"');
  TH.retro.tree = pix(20, 23, 10, (x, y) => { const d1 = Math.hypot(x - 10, y - 8) < 7.5, d2 = Math.hypot(x - 5, y - 11) < 5, d3 = Math.hypot(x - 15, y - 11) < 5;
    if (d1 || d2 || d3) return (x + y) % 5 === 0 ? '#80e060' : (x > 11 && y > 9) ? '#207820' : '#38b038';
    if (x >= 8 && x <= 11 && y >= 14 && y <= 21) return x === 8 ? '#a06030' : '#784018'; return null; });
  TH.retro.bush = pix(11, 8, 10, (x, y) => (Math.hypot(x - 3, y - 5) < 3.2 || Math.hypot(x - 7, y - 5) < 3.2 || Math.hypot(x - 5, y - 3) < 3) ? ((x + y) % 4 === 0 ? '#80e060' : '#30a030') : null);
  TH.retro.stone = pix(8, 6, 10, (x, y) => (Math.hypot((x - 3.5) / 1.4, y - 3) < 2.6) ? (x < 3 && y < 3 ? '#e0e0e0' : '#9a9a9a') : null);
  TH.retro.house = pix(24, 24, 10, (x, y) => {
    if (y < 10 && Math.abs(x - 12) <= y + 1 && y >= 1) return y % 3 === 0 ? '#a02020' : '#d83030';
    if (y >= 10 && y <= 22 && x >= 3 && x <= 20) {
      if (x >= 6 && x <= 9 && y >= 14) return x === 9 && y === 18 ? '#f8d800' : '#784018';
      if (x >= 13 && x <= 18 && y >= 13 && y <= 17) return (x === 15 || y === 15) ? '#101010' : '#80c8f8';
      if (y === 11 && x >= 8 && x <= 15) return '#f8f0c0';
      return (y + (x > 11 ? 1 : 0)) % 4 === 0 ? '#c08040' : '#e0a050';
    } return null; });
  const rplot = wet => pix(12, 9, 10, (x, y) => (x >= 1 && x <= 10 && y >= 1 && y <= 7) ? (y === 7 ? (wet ? '#3a2008' : '#5a3418') : (y % 2 === 0 ? (wet ? '#4a2a10' : '#784018') : (wet ? '#603818' : '#a06030'))) : null);
  TH.retro.plot = rplot(false); TH.retro.plot_wet = rplot(true);
  TH.retro.lantern = pix(6, 16, 10, (x, y) => (y <= 4 && x >= 1 && x <= 4) ? (y === 0 || y === 4 ? '#303030' : '#f8e860') : (x >= 2 && x <= 3 && y > 4) ? '#505050' : null);
  TH.retro.sign_farm = pix(16, 12, 8, (x, y) => (y >= 1 && y <= 7 && x >= 1 && x <= 14) ? (y % 3 === 0 ? '#a06030' : '#c08040') : ((x === 4 || x === 11) && y > 7 && y < 12) ? '#784018' : null);
}

// --- Подземелье хранителя ---
{
  const r = seeded(77); let g = `<rect width="128" height="128" fill="#5a5750"/>`;
  for (const [x, y, w, h] of [[2, 2, 60, 40], [66, 2, 60, 58], [2, 46, 40, 40], [46, 46, 34, 80], [84, 64, 42, 62], [2, 90, 40, 36]])
    g += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${r() > .5 ? '#6d6a62' : '#63605a'}" stroke="#3a3832" stroke-width="2"/>`;
  g += line('M20 14L30 24L28 34M90 30L100 38M60 100L66 112', '#3a3832', 1.5) + `<circle cx="104" cy="96" r="3" fill="#4a5a3a" opacity=".6"/><circle cx="24" cy="64" r="4" fill="#4a5a3a" opacity=".5"/>`;
  TH.dungeon.grass = svg(128, 128, g);
  TH.dungeon.tree = svg(200, 230, shadow(100, 214, 54, 10, 0.4) + toon(P('M64 214V200H136V214Z') + P('M72 200V60H128V200Z') + P('M58 60V44H142V60Z'), { base: '#8a867c', shade: '#55524a' }) +
    line('M84 70V190M100 70V190M116 70V190', '#6d6a62', 3) + line('M76 120L88 130', '#3a3832', 2) + `<path d="M128 70Q150 80 146 110" fill="none" stroke="#c8c8c8" stroke-width="1" opacity=".7"/>` + hl('M76 64H86V196H76Z', 0.15));
  TH.dungeon.tree_2 = svg(200, 230, shadow(100, 214, 48, 9, 0.4) + toon(P('M62 210Q56 150 62 96Q100 84 138 96Q144 150 138 210Q100 222 62 210Z'), PAL.woodDark) +
    line('M60 120Q100 130 140 120M58 180Q100 190 142 180', OL, 6) + line('M60 120Q100 130 140 120M58 180Q100 190 142 180', '#6d6a62', 3) + `<ellipse cx="100" cy="96" rx="38" ry="10" fill="#8a5a2a" stroke="${OL}" stroke-width="4"/>`);
  TH.dungeon.tree_3 = svg(200, 230, shadow(100, 214, 58, 10, 0.4) + toon(P('M44 214V110H156V214Z'), PAL.wood) + line('M44 140H156M44 178H156M80 110V214M120 110V214', '#8a5a2a', 4) +
    toon(P('M40 110L60 80H140L160 110Z'), PAL.woodDark, { sw: 5 }));
  TH.dungeon.bush = svg(110, 84, shadow(55, 74, 40, 7) + `<g stroke="#e8e8e8" stroke-width="1.2" fill="none" opacity=".85"><path d="M10 10L60 60M10 60L60 10M35 5V65M5 35H65"/><path d="M20 20Q35 28 50 20Q42 35 50 50Q35 42 20 50Q28 35 20 20Z"/><path d="M27 27Q35 31 43 27Q39 35 43 43Q35 39 27 43Q31 35 27 27Z"/></g>` +
    [[70, 60, '#c8b8a0'], [86, 66, '#a89880']].map(([x, y, c]) => toon(P(`M${x - 8} ${y}Q${x} ${y - 14} ${x + 8} ${y}Z`) + P(`M${x - 2} ${y}H${x + 2}V${y + 10}H${x - 2}Z`), { base: c, shade: '#6a5a48' }, { sw: 3 })).join(''));
  TH.dungeon.stone = svg(80, 56, shadow(40, 48, 32, 6) + toon(P('M8 46L16 28L30 32L36 18L52 24L64 20L72 46Z'), { base: '#7d7a72', shade: '#4d4a44' }));
  TH.dungeon.house = svg(240, 240, shadow(120, 220, 104, 14, 0.4) + toon(P('M30 214V96L120 36L210 96V214Z'), { base: '#7d7a72', shade: '#4d4a44' }) +
    Array.from({ length: 6 }, (_, j) => line(`M34 ${112 + j * 18}H206`, '#55524a', 2)).join('') + Array.from({ length: 12 }, (_, i) => line(`M${40 + i * 15 + ((i % 2) * 6)} ${112 + (i % 6) * 18}V${130 + (i % 6) * 18}`, '#55524a', 2)).join('') +
    toon(P('M90 214V150Q90 120 120 120Q150 120 150 150V214Z'), PAL.woodDark) + line('M100 150V212M110 140V212M120 136V212M130 140V212M140 150V212', '#7a4a1e', 2) +
    toon(P('M168 130H176V160H168Z'), PAL.woodDark, { sw: 3 }) + `<path d="M172 128Q162 116 172 100Q182 116 172 128Z" fill="#ffb030" stroke="${OL}" stroke-width="2.5"/><path d="M172 124Q167 116 172 108Q177 116 172 124Z" fill="#fff0a0"/>` +
    toon(P('M80 98H160V114H80Z'), { base: '#a8a49a', shade: '#6d6a62' }, { sw: 3 }) + `<text x="120" y="111" font-family="Georgia,serif" font-weight="700" font-size="12" text-anchor="middle" fill="#2a2620">КЛЮЧИ</text>`);
  const tub = wet => svg(120, 92, toon(P('M8 30L18 14H102L112 30V70Q112 84 98 84H22Q8 84 8 70Z'), { base: '#8a867c', shade: '#55524a' }) +
    `<rect x="18" y="22" width="84" height="44" rx="6" fill="${wet ? '#33281c' : '#4a3a2c'}"/>` + line('M24 36Q60 32 96 36M24 52Q60 48 96 52', wet ? '#1e170f' : '#2f241a', 3) + line('M14 74H106M60 66V84', '#55524a', 2));
  TH.dungeon.plot = tub(false); TH.dungeon.plot_wet = tub(true);
  TH.dungeon.lantern = svg(64, 160, shadow(32, 152, 16, 5) + toon(P('M28 50H36V152H28Z'), PAL.woodDark, { sw: 4 }) + toon(P('M22 44H42L38 54H26Z'), { base: '#6d6a62', shade: '#3a3832' }, { sw: 3 }) +
    `<path d="M32 44Q18 26 32 4Q46 26 32 44Z" fill="#ff9a20" stroke="${OL}" stroke-width="3"/><path d="M32 40Q24 28 32 14Q40 28 32 40Z" fill="#fff0a0"/>`);
  TH.dungeon.sign_farm = signFarm({ base: '#9a968c', shade: '#5d5a52' }, { base: '#6d6a62', shade: '#3a3832' }, line('M20 20L30 26M96 48L104 40', '#55524a', 1.5));
}
// превью тем (карточки магазина и донат): плитка земли + характерный предмет
const nest = (s, x, y, w, h) => s.replace(/^<svg ([^>]*?)width="\d+" height="\d+"/, `<svg $1x="${x}" y="${y}" width="${w}" height="${h}"`);
for (const id of Object.keys(TH)) {
  const t = { ...TH[id] }, grass = t.grass || S.grass, tree = t.tree || S.tree, house = t.house || S.house;
  S['theme_' + id] = svg(128, 128, `<clipPath id="tc"><rect x="4" y="4" width="120" height="120" rx="22"/></clipPath><g clip-path="url(#tc)">` + nest(grass, 4, 4, 120, 120) +
    nest(house, 8, 20, 78, 78) + nest(tree, 66, 34, 64, 74) + nest(t.plot || S.plot, 30, 88, 54, 41) + `</g><rect x="4" y="4" width="120" height="120" rx="22" fill="none" stroke="${OL}" stroke-width="6"/>`);
}

for (const [name, content] of Object.entries(S)) {
  if (fs.existsSync(path.join(OUT, name + '.png'))) continue;
  fs.writeFileSync(path.join(OUT, name + '.svg'), content);
  n++;
}
console.log(`Спрайтов записано: ${n} → ${OUT}`);
// ассеты тем — в public/assets/themes/<id>/ (PNG с тем же именем важнее, его не трогаем)
let tn = 0;
for (const [id, set] of Object.entries(TH)) {
  const dir = path.join(__dirname, '..', 'public', 'assets', 'themes', id);
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, content] of Object.entries(set)) { if (fs.existsSync(path.join(dir, name + '.png'))) continue; fs.writeFileSync(path.join(dir, name + '.svg'), content); tn++; }
}
console.log(`Ассетов тем записано: ${tn}`);
module.exports = S;
