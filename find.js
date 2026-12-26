// Look and find: small things hidden in a picture, painted almost the same color as the place they hide in.
// Shapes are drawn in a 100 x 100 box around 0,0. The first path is the outline, the second (optional) the details.
export const THINGS = {
  heart: ['M0 40C-60 0 -42 -45 -15 -38Q-2 -34 0 -20Q2 -34 15 -38C42 -45 60 0 0 40Z'],
  star: ['M0 -46L13 -16L45 -13L21 9L28 41L0 24L-28 41L-21 9L-45 -13L-13 -16Z'],
  moon: ['M12 -44C-30 -44 -48 -8 -34 20C-20 46 18 48 34 24C4 28 -14 -10 12 -44Z'],
  fish: ['M44 0C28 -30 -8 -30 -20 -6L-46 -26V26L-20 6C-8 30 28 30 44 0Z', 'M24 -7a4 4 0 1 0 .1 0M4 -16Q-6 0 4 16'],
  key: ['M-26 -22A22 22 0 1 0 -6 9H20V24H32V9H44V-9H-6A22 22 0 0 0 -26 -22Z', 'M-26 -9a9 9 0 1 0 .1 0'],
  mushroom: ['M-44 4C-44 -54 44 -54 44 4H16L20 42H-20L-16 4Z', 'M-16 4H16M-18 -20a7 7 0 1 0 .1 0M16 -24a7 7 0 1 0 .1 0'],
  leaf: ['M-38 40C-46 -20 -4 -44 42 -42C46 6 18 44 -26 30Z', 'M-38 40Q-10 0 24 -24'],
  apple: ['M0 -20C-24 -36 -44 -16 -40 10C-36 40 -14 48 0 40C14 48 36 40 40 10C44 -16 24 -36 0 -20Z', 'M0 -20Q0 -36 12 -46'],
  bell: ['M0 -44C26 -42 26 -10 30 8L42 26H12A12 12 0 0 1 -12 26H-42L-30 8C-26 -10 -26 -42 0 -44Z', 'M-30 8H30'],
  crown: ['M-42 32L-46 -26L-20 -4L0 -40L20 -4L46 -26L42 32Z', 'M-42 16H42'],
  candy: ['M-20 -14L-46 -26V26L-20 14A24 24 0 0 0 20 14L46 26V-26L20 -14A24 24 0 0 0 -20 -14Z', 'M-8 -22Q6 0 -8 22M8 -22Q22 0 8 22'],
  boat: ['M-46 12H-6V-44L36 6V12H46L30 40H-30Z', 'M-6 12H36'],
  house: ['M-46 -2L0 -44L46 -2H34V40H-34V-2Z', 'M-12 40V12H12V40'],
  butterfly: ['M0 -12C10 -48 50 -46 44 -14C42 0 30 4 24 4C44 14 34 44 14 38Q2 34 0 18Q-2 34 -14 38C-34 44 -44 14 -24 4C-30 4 -42 0 -44 -14C-50 -46 -10 -48 0 -12Z', 'M0 -24V28'],
  umbrella: ['M0 -44C30 -44 46 -20 46 4H6V30A15 15 0 0 1 -24 30H-12A4 4 0 0 0 -6 30V4H-46C-46 -20 -30 -44 0 -44Z', 'M-16 4Q-14 -24 0 -44Q14 -24 16 4'],
  bone: ['M-22 -10A14 14 0 1 0 -40 0A14 14 0 1 0 -22 10H22A14 14 0 1 0 40 0A14 14 0 1 0 22 -10Z'],
  cup: ['M-34 -34H24V-22C52 -26 52 14 22 14Q18 38 0 38H-10C-30 38 -34 20 -34 -34Z', 'M24 -12Q36 -12 34 -4Q32 2 24 2'],
  cat: ['M-36 -44L-14 -26H14L36 -44V4C36 50 -36 50 -36 4Z', 'M-14 -4v6M14 -4v6M-10 18Q0 28 10 18'],
  car: ['M-46 22V2L-28 -4L-16 -28H18L32 -4L46 2V22H34A12 12 0 0 1 10 22H-10A12 12 0 0 1 -34 22Z', 'M-26 -4H30M2 -28V-4'],
  balloon: ['M0 -46C40 -46 40 10 6 24L12 36H-12L-6 24C-40 10 -40 -46 0 -46Z', 'M0 36Q8 42 0 48'],
};
export const LEVELS = [
  { n: 5, size: 86, tone: 0.30, extra: 0 },
  { n: 8, size: 66, tone: 0.20, extra: 3 },
  { n: 12, size: 50, tone: 0.11, extra: 6 },
];
const paths = {};
const path2d = (name, i) => (paths[name + i] = paths[name + i] || new Path2D(THINGS[name][i]));
export const thingSvg = (name, fill = '#ffd54f') => `<svg viewBox="-54 -54 108 108"><path d="${THINGS[name][0]}" fill="${fill}" stroke="#333" stroke-width="6" stroke-linejoin="round"/>` +
  (THINGS[name][1] ? `<path d="${THINGS[name][1]}" fill="none" stroke="#333" stroke-width="5" stroke-linecap="round"/>` : '') + '</svg>';

const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const shade = ([r, g, b], k) => `rgb(${[r, g, b].map(v => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)).join(',')})`;

// Choose where things hide. dist: distance of every pixel to the nearest outline, labels: which space it is in,
// edge: spaces that touch the border (only half of the things may hide there, or it would all be sky).
export function hide({ dist, labels, edge, size: S, level, colorAt }) {
  const L = LEVELS[level], names = shuffle(Object.keys(THINGS)), unit = S / 1000, spots = [], want = L.n + L.extra;
  for (let size = L.size; spots.length < want && size >= 30; size *= 0.86) {
    const need = size * unit * 0.56;
    for (let t = 0; t < 5000 && spots.length < want; t++) {
      const i = Math.floor(Math.random() * S * S); if (dist[i] < need) continue;
      const x = i % S, y = (i / S) | 0, id = labels[i];
      if (edge.has(id) && spots.filter(s => edge.has(s.id)).length >= want / 2 && size > 34) continue;
      if (spots.some(s => Math.hypot(s.x - x, s.y - y) < (s.size + size) * unit * 0.72)) continue;
      spots.push({ x, y, id, size, rot: (Math.random() - 0.5) * (level ? 1.6 : 0.6), name: names[spots.length], found: false });
    }
  }
  shuffle(spots).forEach((s, i) => { s.wanted = i < L.n; s.rgb = colorAt(s.x, s.y); });
  return spots;
}
export function drawThing(ctx, s, unit, tone) {
  const [r, g, b] = s.rgb, light = r * 0.3 + g * 0.59 + b * 0.11 > 110, k = s.size * unit / 100;
  ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.found ? 0 : s.rot); ctx.scale(k * (s.pop || 1), k * (s.pop || 1));
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.fillStyle = s.found ? '#ffd54f' : shade(s.rgb, light ? -tone * 0.45 : tone * 0.45);
  ctx.strokeStyle = s.found ? '#333' : shade(s.rgb, light ? -tone * 1.5 : tone * 1.5);
  ctx.lineWidth = 6; ctx.fill(path2d(s.name, 0)); ctx.stroke(path2d(s.name, 0));
  if (THINGS[s.name][1]) { ctx.lineWidth = 5; ctx.stroke(path2d(s.name, 1)); }
  ctx.restore();
}
