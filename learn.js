// Learn to draw: the lessons as pictures. The lines come from art/lessons.js, made by tools/build-lessons.js.
import LESSONS from './art/lessons.js';
export { LESSONS };
export const levelOf = lesson => lesson.steps.length <= 4 ? 0 : lesson.steps.length <= 6 ? 1 : 2;

const line = (points, style) => `<polyline points="${points}" ${style}/>`;
const dot = ([x, y, r], style) => `<circle cx="${x}" cy="${y}" r="${r}" ${style}/>`;
const wrap = (inner, cls = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000"${cls && ` class="${cls}"`}><g fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-width="14">${inner}</g></svg>`;
export const BRIGHT = '#ff6d00', DARK = '#333';
const draw = (step, color) => step.lines.map(l => line(l, `stroke="${color}"`)).join('') + step.dots.map(d => dot(d, `fill="${color}"`)).join('');

// The drawing after n steps; the newest step is bright, so the picture also works beside a real sheet of paper.
export const stepSvg = (lesson, n, bright = true) => wrap(lesson.steps.slice(0, n).map((s, i) => draw(s, bright && i === n - 1 ? BRIGHT : DARK)).join(''));

// ---------- showing a step: the new lines draw themselves, one after the other ----------
const PENCIL = '<g class="pencil"><path d="M0 0L14 -44L70 -100L100 -70L44 -14Z" fill="#ffca28" stroke="#5d4037" stroke-width="7"/><path d="M0 0L14 -44L44 -14Z" fill="#ffe0b2" stroke="#5d4037" stroke-width="7"/></g>';
// where: an element to put the picture in. look 'guide': pale lines to trace; 'example': a clear picture to copy.
// Returns a function that stops the animation.
export function showStep(where, lesson, n, look, play = true) {
  const old = look === 'guide' ? '#e0d8f3' : DARK, after = look === 'guide' ? '#bda6ee' : BRIGHT, steps = lesson.steps;
  const progress = steps.map((_, i) => dot([500 + (i - (steps.length - 1) / 2) * 34, 17, i === n - 1 ? 12 : 8], `fill="${i < n ? '#7c4dff' : '#d5cbe8'}"`)).join('');
  where.innerHTML = wrap(progress + steps.slice(0, n - 1).map(s => draw(s, old)).join('') + `<g class="new">${draw(steps[n - 1], play ? BRIGHT : after)}</g>` + (play ? PENCIL : ''), 'step');
  if (!play) return () => {};
  const pencil = where.querySelector('.pencil'), parts = [...where.querySelectorAll('.new > *')].map(e => {
    if (e.tagName === 'circle') return { e, x: +e.getAttribute('cx'), y: +e.getAttribute('cy'), r: +e.getAttribute('r'), len: 120 };
    const pts = e.getAttribute('points').split(' ').map(p => p.split(',').map(Number)), sum = [0];
    for (let i = 1; i < pts.length; i++) sum.push(sum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { e, pts, sum, len: sum[sum.length - 1] };
  });
  const LIFT = 130, total = parts.reduce((t, p) => t + p.len, 0), speed = Math.max(0.5, total / 6000);      // units in a millisecond; a step never takes much longer than 6 seconds
  parts.forEach(p => { p.e.style.visibility = 'hidden'; p.ms = Math.max(160, p.len / speed); });
  let raf = 0, at = 0, t0 = performance.now() + 250, over = false;
  const put = (p, k) => {
    p.e.style.visibility = 'visible';
    if (p.r) { p.e.setAttribute('r', Math.max(1, p.r * k)); return [p.x, p.y]; }
    const l = p.len * k; let i = 1; while (i < p.sum.length - 1 && p.sum[i] < l) i++;
    const q = (l - p.sum[i - 1]) / (p.sum[i] - p.sum[i - 1] || 1), a = p.pts[i - 1], b = p.pts[i];
    p.e.style.strokeDasharray = k < 1 ? `${l} ${p.len + 50}` : '';
    return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q];
  };
  const end = () => { if (over) return; over = true; cancelAnimationFrame(raf); parts.forEach(p => put(p, 1)); pencil.remove(); parts.forEach(p => p.e.setAttribute(p.r ? 'fill' : 'stroke', after)); };
  const frame = now => {
    if (over) return;
    if (!where.contains(pencil)) { over = true; return; }        // something else is shown there now
    if (at >= parts.length) { if (now > t0 + 350) end(); else raf = requestAnimationFrame(frame); return; }
    const p = parts[at], k = Math.min(1, Math.max(0, (now - t0) / p.ms));
    if (now >= t0) { const [x, y] = put(p, k); pencil.setAttribute('transform', `translate(${x} ${y})`); }
    if (k >= 1) { at++; t0 = now + LIFT; }
    raf = requestAnimationFrame(frame);
  };
  const [x, y] = parts[0].pts ? parts[0].pts[0] : [parts[0].x, parts[0].y]; pencil.setAttribute('transform', `translate(${x} ${y})`);
  raf = requestAnimationFrame(frame);
  return end;
}

// ---------- spaces to fill in a child's own drawing ----------
// A child's lines wobble and do not quite meet. Two roomy places joined only by a narrow opening count as two spaces:
// starting from the middle of every open place, areas grow until they touch. They become one, unless they touch in an
// opening that is narrow (GAP) and quickly gets wider on both sides, as between two ends of a line. A long narrow
// passage does not do that, so it stays in one piece. Small solid dots, such as eyes, do not count as lines here.
// labels: one number for each pixel, 0 is free and -1 is a line when it comes in. queue: room to work in.
const GAP = 16, WIDER = 1.7;            // half the widest opening, in pixels of the half-size map: 64 of 1536 pixels, about 4 % of the page
export function findSpaces(labels, size, queue) {
  const H = size >> 1, N = H * H, d = new Float32Array(N), far = 1e6;
  for (let y = 0; y < H; y++) for (let x = 0; x < H; x++) { const p = (y * size + x) * 2; d[y * H + x] = labels[p] < 0 || labels[p + 1] < 0 || labels[p + size] < 0 || labels[p + size + 1] < 0 ? 0 : far; }
  for (let s = 0; s < N; s++) {
    if (d[s]) continue;
    let head = 0, tail = 0, x0 = H, x1 = 0, y0 = H, y1 = 0; queue[tail++] = s; d[s] = -1;
    while (head < tail) {
      const p = queue[head++], x = p % H, y = (p / H) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let v = Math.max(0, y - 1); v <= Math.min(H - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(H - 1, x + 1); u++) { const q = v * H + u; if (!d[q]) { d[q] = -1; queue[tail++] = q; } }
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    if (Math.max(w, h) < 50 && tail > w * h * 0.6) for (let i = 0; i < tail; i++) d[queue[i]] = far;
  }
  for (let i = 0; i < N; i++) if (d[i] < 0) d[i] = 0;
  const D2 = Math.SQRT2;
  for (let y = 0; y < H; y++) for (let x = 0; x < H; x++) {
    const i = y * H + x; let v = d[i]; if (!v) continue;
    if (x) v = Math.min(v, d[i - 1] + 1);
    if (y) { v = Math.min(v, d[i - H] + 1); if (x) v = Math.min(v, d[i - H - 1] + D2); if (x < H - 1) v = Math.min(v, d[i - H + 1] + D2); }
    d[i] = v;
  }
  for (let y = H - 1; y >= 0; y--) for (let x = H - 1; x >= 0; x--) {
    const i = y * H + x; let v = d[i]; if (!v) continue;
    if (x < H - 1) v = Math.min(v, d[i + 1] + 1);
    if (y < H - 1) { v = Math.min(v, d[i + H] + 1); if (x < H - 1) v = Math.min(v, d[i + H + 1] + D2); if (x) v = Math.min(v, d[i + H - 1] + D2); }
    d[i] = v;
  }
  // all pixels, the most open ones first
  const Q = 4096, slot = v => Q - 1 - Math.min(Q - 1, (v * 4) | 0), start = new Int32Array(Q + 1), order = new Int32Array(N);
  for (let i = 0; i < N; i++) start[slot(d[i]) + 1]++;
  for (let i = 0; i < Q; i++) start[i + 1] += start[i];
  for (let i = 0; i < N; i++) order[start[slot(d[i])]++] = i;
  const part = new Int32Array(N), up = [0], peak = [0];      // up: the area that an area has become a part of
  const top = a => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
  const shut = [];                                          // the openings that stay closed: x, y, half the width
  const isOpening = (x, y, v, a, b) => {
    if (v >= GAP) return false;
    if (shut.some(([u, w, r]) => (u - x) ** 2 + (w - y) ** 2 <= (r + 3) ** 2)) return true;
    const need = v * WIDER + 1, reach = Math.ceil(v * 2.5 + 22); if (peak[a] < need || peak[b] < need) return false;
    let one = false, two = false;
    for (let w = Math.max(0, y - reach); w <= Math.min(H - 1, y + reach); w++) for (let u = Math.max(0, x - reach); u <= Math.min(H - 1, x + reach); u++) {
      const q = w * H + u; if (d[q] < need || !part[q] || (u - x) ** 2 + (w - y) ** 2 > reach * reach) continue;
      const t = top(part[q]); if (t === a) one = true; else if (t === b) two = true;
      if (one && two) { shut.push([x, y, v]); return true; }
    }
    return false;
  };
  for (let n = 0; n < N; n++) {
    const i = order[n], v = d[i]; if (!v) break;
    const x = i % H; let mine = 0, best = -1;
    for (let k = 0; k < 4; k++) {
      const j = k === 0 ? (x ? i - 1 : -1) : k === 1 ? (x < H - 1 ? i + 1 : -1) : k === 2 ? i - H : i + H;
      if (j < 0 || j >= N || !part[j]) continue;
      const a = top(part[j]);
      if (!mine) { mine = a; best = d[j]; continue; }
      if (a === mine) continue;
      if (isOpening(x, (i / H) | 0, v, a, mine)) { if (d[j] > best) { mine = a; best = d[j]; } continue; }
      const [big, small] = peak[a] > peak[mine] ? [a, mine] : [mine, a]; up[small] = big; mine = big;
    }
    if (!mine) { mine = up.length; up.push(mine); peak.push(v); }
    part[i] = mine;
  }
  // back to full size; pixels right beside a line take the number of their neighbor
  const number = new Map(), regions = [null]; let head = 0, tail = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const p = y * size + x, a = part[(y >> 1) * H + (x >> 1)]; if (labels[p] < 0 || !a) continue;
    const t = top(a); let id = number.get(t); if (!id) { id = regions.length; number.set(t, id); regions.push({ x0: size, y0: size, x1: 0, y1: 0, count: 0 }); }
    labels[p] = id; queue[tail++] = p;
  }
  while (head < tail) {
    const p = queue[head++], x = p % size, id = labels[p], r = regions[id], y = (p / size) | 0;
    r.count++; if (x < r.x0) r.x0 = x; if (x > r.x1) r.x1 = x; if (y < r.y0) r.y0 = y; if (y > r.y1) r.y1 = y;
    if (x && !labels[p - 1]) { labels[p - 1] = id; queue[tail++] = p - 1; }
    if (x < size - 1 && !labels[p + 1]) { labels[p + 1] = id; queue[tail++] = p + 1; }
    if (y && !labels[p - size]) { labels[p - size] = id; queue[tail++] = p - size; }
    if (y < size - 1 && !labels[p + size]) { labels[p + size] = id; queue[tail++] = p + size; }
  }
  for (let p = 0; p < labels.length; p++) if (!labels[p]) labels[p] = -1;      // a speck inside a scribble
  return regions;
}

// ---------- a photo to trace: shrunk, upright, and only ever in the memory of the open page ----------
export async function loadPhoto(file, longest = 1100) {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('not a picture')); img.src = url; });
    const k = Math.min(1, longest / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);     // the browser has already turned it upright
    return c;
  } finally { URL.revokeObjectURL(url); img.src = ''; }
}
