// Robot maker: works like monster.js. The body says where head, arms and legs go, the head says where the face
// and the antenna go, so any combination fits together. White closed shapes with an 8px black outline.
// A robot is made of layers that can move on their own, because robots dance with their arms, head and antenna.
import { K, LINE, p, c, el, at, tube, ball, svg } from './monster.js';

const box = (x, y, w, h, r = 18, a = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" ${a}/>`;
const star = (r, q) => p(Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, d = i % 2 ? q : r; return `${i ? 'L' : 'M'}${(d * Math.cos(a)).toFixed(1)} ${(d * Math.sin(a)).toFixed(1)}`; }).join('') + 'Z');
const heart = s => p('M0 -22C0 -70 -75 -75 -80 -18C-84 25 -30 55 0 85C30 55 84 25 80 -18C75 -75 0 -70 0 -22Z', `transform="scale(${s})" stroke-width="${8 / s}"`);
const gear = (r, n, tooth) => { const q = []; for (let i = 0; i < n; i++) for (const [k, d] of [[-0.3, r], [-0.2, r + tooth], [0.2, r + tooth], [0.3, r]]) { const a = (i + k) / n * Math.PI * 2; q.push(`${(d * Math.cos(a)).toFixed(1)} ${(d * Math.sin(a)).toFixed(1)}`); } return p(`M${q.join('L')}Z`); };
const pair = f => f + `<g transform="translate(1000 0) scale(-1 1)">${f}</g>`;      // the right one, and the left one in the mirror

// Every head ends at y 465. eyes and mouth: their middle; top: where the antenna stands
const HEADS = [
  { d: pair(box(640, 295, 42, 84, 12)) + box(345, 205, 310, 260, 46), eyes: 308, mouth: 408, top: 205 },
  { d: p('M335 465V345A165 155 0 0 1 665 345V465Z'), eyes: 318, mouth: 412, top: 190 },
  { d: box(305, 215, 390, 250, 54) + box(338, 244, 324, 192, 34), eyes: 302, mouth: 394, top: 215 },
  { d: pair(c(656, 338, 30)) + p('M420 195H580L660 272V396L592 465H408L340 396V272Z'), eyes: 305, mouth: 404, top: 195 },
  { d: pair(p('M640 300H690V375H640Z')) + c(500, 327, 148), eyes: 300, mouth: 396, top: 181 },
  { d: p('M398 195H602Q622 195 628 215L682 440Q688 465 660 465H340Q312 465 318 440L372 215Q378 195 398 195Z'), eyes: 318, mouth: 410, top: 195 },
];

const EYES = [
  ball(-62, 0, 46, 5) + ball(62, 0, 46, -5),
  box(-118, -38, 236, 76, 38) + c(-52, 0, 19, K) + c(52, 0, 19, K),
  c(0, 0, 56) + c(0, 0, 36) + c(0, 0, 16, K),
  box(-106, -42, 84, 84, 14) + box(22, -42, 84, 84, 14) + box(-78, -14, 32, 32, 6, K) + box(46, -14, 32, 32, 6, K),
  [-62, 62].map(x => c(x, 0, 46) + p(`M${x - 46} 0H${x + 46}`) + p(`M${x - 17} 0A17 17 0 0 0 ${x + 17} 0Z`, K)).join(''),
  ball(-58, -4, 52, 4) + box(26, -30, 72, 64, 12) + c(62, 2, 14, K),
  at(-62, -4, heart(0.56)) + at(62, -4, heart(0.56)),
];

const MOUTHS = [
  box(-84, -28, 168, 56, 18) + p('M-42 -28V28M0 -28V28M42 -28V28', LINE),
  p('M-82 -24H82Q76 36 0 36Q-76 36 -82 -24Z'),
  box(-88, -28, 176, 56, 12) + p('M-88 6L-58 -12L-29 12L0 -12L29 12L58 -12L88 6', LINE),
  el(0, 0, 44, 33) + el(0, 0, 22, 14, K),
  p('M-86 -26H86V-8Q80 34 36 34H-36Q-80 34 -86 -8Z') + p('M-86 -4H86M-30 -26V-4M30 -26V-4', LINE),
  c(-60, -12, 23) + c(0, 10, 23) + c(60, -12, 23),
];

// stands on y 0
const TOPS = [
  tube('M0 20V-78', 12) + c(0, -106, 32),
  at(52, 0, tube('M-10 24L30 -72', 12) + c(40, -96, 27)) + at(-52, 0, tube('M-10 24L30 -72', 12) + c(40, -96, 27), 1, true),
  p('M-60 -14V-34A60 58 0 0 1 60 -34V-14Z') + box(-84, -22, 168, 42, 12) + p('M0 -120V-152M-62 -98L-86 -122M62 -98L86 -122M-86 -52L-120 -62M86 -52L120 -62', `${LINE} stroke-width="12"`),
  tube('M0 12V-90', 12) + p('M0 -92C-50 -140 -140 -130 -140 -98C-140 -66 -50 -58 0 -92Z') + p('M0 -92C50 -140 140 -130 140 -98C140 -66 50 -58 0 -92Z') + c(0, -94, 17) + p('M-88 16A88 56 0 0 1 88 16Z'),
  box(-64, -138, 128, 140, 10) + p('M-64 -48H64', LINE) + box(-112, -22, 224, 40, 18),
  tube('M0 0V-80', 22) + box(-48, -20, 96, 38, 10) + at(0, -104, p('M-92 -26A92 92 0 0 0 76 58Q16 12 -92 -26Z') + tube('M-4 14L34 -34', 8) + c(42, -46, 18), 0.85, false, 8),
  [0, 1, 2].map(i => el(0, 4 - i * 26, 36, 17)).join('') + at(0, -104, star(56, 28)),
];

// Every body starts at y 510 and ends at 790. arm: the right shoulder; leg: how far the legs are from the middle; panel: its middle
const BODIES = [
  { d: box(340, 510, 320, 280, 40), arm: [660, 585], leg: 82, panel: 655 },
  { d: p('M392 510H608Q684 650 608 790H392Q316 650 392 510Z'), arm: [642, 590], leg: 74, panel: 652 },
  { d: p('M356 510H644Q676 510 670 540L628 764Q624 790 598 790H402Q376 790 372 764L330 540Q324 510 356 510Z'), arm: [664, 575], leg: 72, panel: 645 },
  { d: p('M424 510H576Q602 510 610 534L676 758Q684 790 652 790H348Q316 790 324 758L390 534Q398 510 424 510Z'), arm: [622, 585], leg: 92, panel: 672 },
  { d: c(500, 650, 142), arm: [628, 592], leg: 62, panel: 655 },
  { d: box(345, 510, 310, 280, 26) + p('M345 738H655', LINE) + c(372, 764, 7, K) + c(628, 764, 7, K), arm: [655, 580], leg: 84, panel: 625 },
];

const PANELS = [
  box(-88, -62, 176, 124, 18) + [-50, 0, 50].map(x => c(x, -26, 17) + c(x, 26, 17)).join(''),
  c(0, 0, 70) + p('M-70 0A70 70 0 0 1 70 0Z') + p('M0 0L34 -40', `${LINE} stroke-width="12"`) + c(0, 0, 12, K),
  at(0, -4, heart(0.84)),
  box(-90, -58, 180, 116, 18) + p('M-90 10H-44L-20 -34L14 36L36 10H90', LINE),
  gear(52, 8, 20) + c(0, 0, 24),
  box(-84, -46, 156, 92, 14) + box(72, -18, 22, 36, 6) + p('M-32 -46V46M20 -46V46', LINE),
  p('M18 -74L-56 14H-8L-22 74L56 -18H8Z'),
];

// Arms start at a round shoulder, drawn on top of the body. Turning around its middle never shows anything that was hidden.
const SHOULDER = c(0, 0, 36);
const ARMS = [
  tube('M10 10Q96 30 110 104', 40) + p('M66 104H156V134Q156 190 138 204Q122 200 126 166Q128 148 111 148Q94 148 96 166Q100 200 84 204Q66 190 66 134Z'),
  tube('M10 -6Q100 -4 112 -90', 40) + p('M76 -92Q72 -150 92 -152Q104 -152 104 -124Q104 -172 122 -172Q140 -172 138 -124Q144 -148 158 -142Q172 -134 154 -92Q146 -72 114 -72Q80 -72 76 -92Z'),
  [[128, 42], [91, 26], [52, 12]].map(([x, y]) => `<g transform="translate(${x} ${y}) rotate(22)">${box(-25, -32, 50, 64, 20)}</g>`).join('') + p('M162 34Q160 -10 180 -10Q200 -8 198 26Q226 46 214 80Q198 112 164 104Q132 92 138 58Q144 40 162 34Z'),
  box(0, -24, 120, 48, 14) + box(94, 10, 52, 110, 14) + c(120, 2, 32) + p('M76 120H164V150L144 196L128 156H112L96 196L76 150Z'),
  tube('M10 4Q70 -46 104 6T182 -44', 24) + at(190, -84, p('M-58 -56V6A58 58 0 0 0 58 6V-56H22V4A22 22 0 0 1 -22 4V-56Z') + p('M-58 -24H-22M22 -24H58', LINE), 1, false, 14),
  tube('M10 8Q90 20 130 82', 36) + at(150, 118, p('M-44 -18Q-44 -46 0 -46Q44 -46 44 -18V30Q44 58 0 58Q-44 58 -44 30Z') + p('M-44 6H44', LINE) + c(0, -20, 9, K), 1, false, -28),
];

// How far an arm swings, in degrees: from how it is drawn to far out. Never towards the face.
const SWING = [-80, 62, -50, -45, 48, -80];

// Legs go behind the body: they start at about y 750 and end above 965
const LEGS = [
  ({ leg }) => pair(box(500 + leg - 30, 740, 60, 150, 8) + p(`M${462 + leg} 950V922Q${462 + leg} 872 ${505 + leg} 872Q${572 + leg} 876 ${576 + leg} 936Q${576 + leg} 950 ${562 + leg} 950Z`)),
  ({ leg }) => pair(box(500 + leg - 24, 740, 48, 130, 8) + c(500 + leg, 890, Math.min(64, leg - 8)) + c(500 + leg, 890, 26)),
  () => box(400, 740, 200, 90, 8) + box(290, 812, 420, 142, 71) + c(366, 883, 42) + c(500, 883, 42) + c(634, 883, 42),
  () => p('M424 740H576V800L540 880H460L424 800Z') + c(500, 870, 88) + c(500, 870, 46) + c(500, 870, 14, K),
  ({ leg }) => pair([0, 1, 2, 3].map(i => el(500 + leg, 872 - i * 32, 42, 22)).join('') + p(`M${Math.max(440 + leg, 512)} 952Q${Math.max(436 + leg, 508)} 892 ${500 + leg} 892Q${564 + leg} 892 ${560 + leg} 952Z`)),
  ({ leg }) => pair(p(`M${468 + leg} 838Q${440 + leg} 900 ${500 + leg} 962Q${560 + leg} 900 ${532 + leg} 838Z`) + p(`M${484 + leg} 838Q${470 + leg} 880 ${500 + leg} 914Q${530 + leg} 880 ${516 + leg} 838Z`) + p(`M${474 + leg} 740H${526 + leg}L${550 + leg} 842H${450 + leg}Z`)),
];

export const ROBOT_PARTS = [
  { key: 'head', n: HEADS.length }, { key: 'eyes', n: EYES.length }, { key: 'mouth', n: MOUTHS.length }, { key: 'top', n: TOPS.length },
  { key: 'body', n: BODIES.length }, { key: 'panel', n: PANELS.length }, { key: 'arms', n: ARMS.length }, { key: 'legs', n: LEGS.length },
];
const pick = (list, i) => list[i] || list[0];

// From back to front. turn: the point a layer turns around; on: the layer it is fixed to
export function robotLayers(m) {
  const h = pick(HEADS, m.head), b = pick(BODIES, m.body), [x, y] = b.arm, arm = SHOULDER + pick(ARMS, m.arms);
  return [
    { key: 'legs', art: pick(LEGS, m.legs)(b), turn: [500, 950] },
    { key: 'neck', art: box(452, 440, 96, 96, 10), turn: [500, 520] },
    { key: 'body', art: b.d + at(500, b.panel, pick(PANELS, m.panel)), turn: [500, 790] },
    { key: 'top', art: at(500, h.top, pick(TOPS, m.top)), turn: [500, h.top], on: 'head' },
    { key: 'head', art: h.d + at(500, h.eyes, pick(EYES, m.eyes)) + at(500, h.mouth, pick(MOUTHS, m.mouth)), turn: [500, 490] },
    { key: 'left', art: at(1000 - x, y, arm, 1, true), turn: [1000 - x, y], swing: -pick(SWING, m.arms) },
    { key: 'right', art: at(x, y, arm), turn: [x, y], swing: pick(SWING, m.arms) },
  ];
}
export const robotSvg = m => svg(robotLayers(m).map(l => l.art).join(''));

// One part on its own, for the choice buttons.
export function robotPartSvg(key, i) {
  switch (key) {
    case 'head': return svg(HEADS[i].d, '290 130 420 420');
    case 'eyes': return svg(EYES[i], '-130 -130 260 260');
    case 'mouth': return svg(MOUTHS[i], '-100 -100 200 200');
    case 'top': return svg(TOPS[i] + p('M-150 60V40Q-150 0 -100 0H100Q150 0 150 40V60', LINE), '-160 -215 320 320');
    case 'body': return svg(BODIES[i].d, '310 460 380 380');
    case 'panel': return svg(PANELS[i], '-105 -105 210 210');
    case 'arms': return svg(SHOULDER + ARMS[i], '-85 -190 400 400');
    case 'legs': return svg(LEGS[i](BODIES[0]), '270 690 460 300');
  }
}
export const randomRobot = () => Object.fromEntries(ROBOT_PARTS.map(({ key, n }) => [key, Math.floor(Math.random() * n)]));
