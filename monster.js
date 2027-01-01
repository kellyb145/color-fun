// Monster maker: every part is a small function that returns SVG. A body says where the other parts go,
// so any combination fits together. White closed shapes with an 8px black outline, like all pictures.
export const K = 'fill="#000" stroke="none"', LINE = 'fill="none"';
export const p = (d, a = '') => `<path d="${d}" ${a}/>`;
export const c = (x, y, r, a = '') => `<circle cx="${x}" cy="${y}" r="${r}" ${a}/>`;
export const el = (x, y, rx, ry, a = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" ${a}/>`;
export const at = (x, y, inner, s = 1, flip = false, rot = 0) => `<g transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s}) rotate(${rot})">${inner}</g>`;
// a bent sausage shape (arms, legs, stalks): wide black stroke with a narrower white one on top
export const tube = (d, w) => `<path d="${d}" fill="none" stroke-width="${w + 16}"/><path d="${d}" fill="none" stroke="#fff" stroke-width="${w}"/>`;
export const ball = (x, y, r, look = 0) => c(x, y, r) + c(x + look, y + r * 0.08, r * 0.5, K) + c(x + look + r * 0.18, y - r * 0.14, r * 0.17, 'fill="#fff" stroke="none"');

// scalloped or spiky ring, for fluffy bodies
const ring = (cx, cy, rx, ry, n, out, spiky) => {
  let d = '';
  for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI * 2 - Math.PI / 2, x = cx + rx * Math.cos(a), y = cy + ry * Math.sin(a);
    if (!i) { d = `M${x.toFixed(1)} ${y.toFixed(1)}`; continue; }
    const m = (i - 0.5) / n * Math.PI * 2 - Math.PI / 2, mx = cx + (rx + out) * Math.cos(m), my = cy + (ry + out) * Math.sin(m);
    d += spiky ? `L${mx.toFixed(1)} ${my.toFixed(1)}L${x.toFixed(1)} ${y.toFixed(1)}` : `Q${mx.toFixed(1)} ${my.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d + 'Z';
};

// face: middle of the eyes, mouth: middle of the mouth, arm and leg: where the right one starts (the left mirrors it),
// top: [y of the head, how far apart horns and ears are, how far down they start], tummy: middle and size
const BODIES = [
  { d: 'M500 235C650 235 700 370 720 520C740 690 670 790 500 790C330 790 260 690 280 520C300 370 350 235 500 235Z', face: [500, 400], mouth: [500, 525], arm: [708, 520], leg: [585, 760], top: [240, 105, 22], tummy: [500, 680, 115, 72] },
  { d: ring(500, 520, 235, 255, 18, 62), face: [500, 420], mouth: [500, 545], arm: [735, 540], leg: [590, 765], top: [250, 120, 25], tummy: [500, 685, 105, 62] },
  { d: 'M330 250H670Q735 250 735 315V720Q735 785 670 785H330Q265 785 265 720V315Q265 250 330 250Z', face: [500, 400], mouth: [500, 530], arm: [732, 520], leg: [600, 762], top: [250, 150, 0], tummy: [500, 690, 125, 62] },
  { d: 'M500 225C600 225 640 300 640 375C640 430 625 455 660 490C750 560 750 790 500 790C250 790 250 560 340 490C375 455 360 430 360 375C360 300 400 225 500 225Z', face: [500, 350], mouth: [500, 450], arm: [705, 580], leg: [590, 765], top: [230, 80, 20], tummy: [500, 645, 125, 95] },
  { d: ring(500, 520, 215, 235, 16, 70, true), face: [500, 420], mouth: [500, 540], arm: [735, 540], leg: [585, 740], top: [250, 110, 25], tummy: [500, 675, 100, 58] },
  { d: 'M500 330C690 330 790 440 790 560C790 700 690 790 500 790C310 790 210 700 210 560C210 440 310 330 500 330Z', face: [500, 470], mouth: [500, 590], arm: [775, 580], leg: [610, 762], top: [335, 150, 22], tummy: [500, 715, 130, 48] },
];

const EYES = [
  ([x, y]) => ball(x - 68, y, 56, 6) + ball(x + 68, y, 56, -6),
  ([x, y]) => ball(x, y, 84),
  ([x, y]) => ball(x - 92, y + 12, 44, 5) + ball(x + 92, y + 12, 44, -5) + ball(x, y - 22, 50),
  ([x, y]) => at(x, y, p('M-125 0A55 55 0 0 1 -15 0Z') + p('M-125 0A55 55 0 0 0 -15 0Z') + p('M15 0A55 55 0 0 1 125 0Z') + p('M15 0A55 55 0 0 0 125 0Z') + c(-70, 24, 17, K) + c(70, 24, 17, K)),
  ([x, y]) => at(x, y, c(-72, 0, 58) + c(72, 0, 58) + p('M-14 0Q0 -14 14 0', LINE) + ball(-72, 2, 34) + ball(72, 2, 34)),
  ([x, y]) => p(`M${x - 118} ${y + 14}Q${x - 70} ${y - 52} ${x - 22} ${y + 14}M${x + 22} ${y + 14}Q${x + 70} ${y - 52} ${x + 118} ${y + 14}`, `${LINE} stroke-width="14"`),
];

const MOUTHS = [
  ([x, y]) => at(x, y, p('M-85 -20Q0 -2 85 -20Q75 70 0 70Q-75 70 -85 -20Z') + p('M-48 50Q0 8 48 50Q25 70 0 70Q-25 70 -48 50Z')),
  ([x, y]) => at(x, y, p('M-95 -22Q0 14 95 -22Q80 62 0 62Q-80 62 -95 -22Z') + p('M-62 -11L-40 30L-16 -4ZM16 -4L40 30L62 -11Z')),
  ([x, y]) => at(x, y, p('M-90 -10Q0 60 90 -10', `${LINE} stroke-width="12"`) + p('M-52 14L-40 52L-18 24Z')),
  ([x, y]) => at(x, y, el(0, 14, 40, 46) + el(0, 36, 24, 18)),
  ([x, y]) => at(x, y, p('M-85 -20H85Q95 -20 95 -8V36Q95 50 80 50H-80Q-95 50 -95 36V-8Q-95 -20 -85 -20Z') + p('M-48 -20V50M0 -20V50M48 -20V50M-95 15H95', LINE)),
  ([x, y]) => at(x, y, p('M-80 -10Q0 48 80 -10', `${LINE} stroke-width="12"`) + p('M8 18Q4 78 34 78Q64 78 56 6Q34 18 8 18Z')),
];

const both = (f, [x, y]) => at(x, y, f) + at(1000 - x, y, f, 1, true);
const ARMS = [
  b => both(tube('M-30 0Q70 -10 95 -110', 44) + c(100, -135, 42), b.arm),
  b => both(tube('M-30 0Q80 20 90 110', 44) + p('M55 105L70 185L95 150L118 188L135 105Q95 85 55 105Z'), b.arm),
  b => both(p('M-30 -45Q60 -190 175 -150Q150 -115 165 -75Q130 -75 120 -30Q85 -45 60 0Q30 -20 -30 30Z') + p('M10 -45Q80 -120 175 -150M20 -25Q80 -70 120 -30', LINE), b.arm),
  b => both(tube('M-30 0Q60 60 110 0T190 -70', 34) + c(110, 0, 13) + c(60, 26, 13), b.arm),
  b => both(tube('M-30 0Q50 10 90 -70', 40) + p('M60 -70Q30 -130 75 -160Q80 -110 105 -105Q130 -110 135 -160Q180 -130 150 -70Q105 -35 60 -70Z'), b.arm),
];

const LEGS = [
  b => both(tube('M0 -30V90', 60) + p('M-50 135Q-50 80 5 80Q90 80 90 135Q90 145 78 145H-38Q-50 145 -50 135Z'), b.leg),
  b => both(tube('M0 -30V80', 44) + p('M-20 70L-75 140H-35L-5 115L15 145L40 115L75 140H105L25 70Z'), b.leg),
  b => both(p('M-60 -40V60Q-60 130 0 130Q60 130 60 60V-40Z') + p('M-60 60H60', LINE) + c(-28, 97, 15) + c(20, 97, 15), b.leg),
  b => both(p('M-65 -40C-110 60 -70 140 -20 110C0 160 60 150 65 100C130 110 110 20 60 -40Z'), b.leg),
  b => both(tube('M0 -30V80', 40) + c(0, 118, 38) + c(0, 118, 13), b.leg) + '',
];

const TOPS = [
  () => '',
  ({ top: [y, x, dy] }) => { const f = p('M-34 30Q-45 -70 25 -120Q20 -40 42 30Z') + p('M-38 -20Q0 -5 26 -25', LINE); return at(500 + x, y + dy, f, 1, false, 12) + at(500 - x, y + dy, f, 1, true, 12); },
  ({ top: [y, x, dy] }) => { const f = tube('M0 40Q10 -40 30 -80', 14) + c(34, -105, 32); return at(500 + x * 0.6, y + dy * 0.5, f) + at(500 - x * 0.6, y + dy * 0.5, f, 1, true); },
  ({ top: [y] }) => at(500, y, p('M-95 25L-120 -95L-55 -45L0 -125L55 -45L120 -95L95 25Z') + c(0, -20, 18) + c(-120, -95, 14) + c(120, -95, 14) + c(0, -125, 14)),
  ({ top: [y, x, dy] }) => { const f = p('M-45 40Q-20 -110 60 -120Q130 -100 45 50Z') + p('M-8 20Q5 -70 58 -85Q85 -70 25 28Z'); return at(500 + x, y + dy, f, 1, false, 18) + at(500 - x, y + dy, f, 1, true, 18); },
  ({ top: [y] }) => at(500, y, p('M-20 30Q-95 -20 -75 -85Q-35 -60 -25 -20Q-35 -100 5 -140Q40 -90 28 -20Q45 -65 85 -80Q95 -15 25 30Z')),
  ({ top: [y] }) => at(500, y + 4, p('M-85 18L0 -165L85 18Z') + p('M-54 -48Q0 -20 54 -48M-28 -104Q0 -88 28 -104', LINE) + c(0, -172, 26)),
];

const TUMMIES = [
  () => '',
  ({ tummy: [x, y, rx, ry] }) => el(x, y, rx, ry),
  ({ tummy: [x, y, rx, ry] }) => el(x, y, rx, ry) + p(`M${x - rx * 0.92} ${y - ry * 0.38}Q${x} ${y - ry * 0.1} ${x + rx * 0.92} ${y - ry * 0.38}M${x - rx * 0.92} ${y + ry * 0.38}Q${x} ${y + ry * 0.66} ${x + rx * 0.92} ${y + ry * 0.38}`, LINE),
  ({ tummy: [x, y, rx, ry] }) => c(x - rx * 0.8, y - 10, 28) + c(x, y + ry * 0.2, 36) + c(x + rx * 0.8, y - 14, 24),
  ({ tummy: [x, y, , ry] }) => at(x, y, p('M0 -22C0 -70 -75 -75 -80 -18C-84 25 -30 55 0 85C30 55 84 25 80 -18C75 -75 0 -70 0 -22Z'), Math.min(1, ry / 72)),
  ({ tummy: [x, y, , ry] }) => at(x, y, p(Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 40 : 84; return `${i ? 'L' : 'M'}${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`; }).join('') + 'Z'), Math.min(1, ry / 76)),
];

// key, picture for the button, choices. The order here is the order of the buttons.
export const PARTS = [
  { key: 'body', n: BODIES.length }, { key: 'eyes', n: EYES.length }, { key: 'mouth', n: MOUTHS.length },
  { key: 'top', n: TOPS.length }, { key: 'arms', n: ARMS.length }, { key: 'legs', n: LEGS.length }, { key: 'tummy', n: TUMMIES.length },
];
export const svg = (inner, box = '0 0 1000 1000') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}"><g fill="#fff" stroke="#000" stroke-width="8" stroke-linejoin="round" stroke-linecap="round">${inner}</g></svg>`;

export function monsterSvg(m) {
  const b = BODIES[m.body] || BODIES[0], pick = (list, i) => list[i] || list[0];
  return svg('<g transform="translate(500 525) scale(1.08) translate(-500 -500)">' + pick(LEGS, m.legs)(b) + pick(ARMS, m.arms)(b) + pick(TOPS, m.top)(b) + p(b.d) + pick(TUMMIES, m.tummy)(b) + pick(EYES, m.eyes)(b.face) + pick(MOUTHS, m.mouth)(b.mouth) + '</g>');
}
// One part on its own, for the choice buttons.
export function partSvg(key, i, body = 0) {
  const b = BODIES[key === 'body' ? i : 0], [tx, ty, trx, try_] = b.tummy;
  switch (key) {
    case 'body': return svg(p(b.d), '190 200 620 620');
    case 'eyes': return svg(EYES[i]([150, 150]), '10 10 280 280');
    case 'mouth': return svg(MOUTHS[i]([150, 130]), '30 30 240 240');
    case 'top': return i ? svg(TOPS[i](b) + p(b.d), '270 5 460 460') : NONE;
    case 'arms': return svg(ARMS[i](b).split('</g>').slice(0, 1).join('') + '</g>', '610 330 380 380');
    case 'legs': return svg(LEGS[i](b).split('</g>').slice(0, 1).join('') + '</g>', '470 690 240 240');
    case 'tummy': return i ? svg(TUMMIES[i](b), `${tx - trx - 30} ${ty - trx - 30} ${2 * trx + 60} ${2 * trx + 60}`) : NONE;
  }
}
const NONE = '<svg viewBox="0 0 100 100"><path d="M30 30L70 70M70 30L30 70" stroke="#bbb" stroke-width="10" stroke-linecap="round"/></svg>';
export const randomMonster = () => Object.fromEntries(PARTS.map(({ key, n }) => [key, Math.floor(Math.random() * n)]));
