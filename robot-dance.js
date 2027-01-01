// A robot dances with its arms, head and antenna, in the child's own colors. The app knows the parts, so every layer
// is cut out of the colored picture on its own. What another layer covered gets the nearest color of its own layer.
import { robotLayers } from './robot.js';
import { svg } from './monster.js';

const T = 1024, U = T / 1000;
const BEAT = 0.4, BEATS = 32;
export const SECONDS = BEATS * BEAT;
const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
const make = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// Every pixel that is not good takes the color of the nearest good one (two passes, good enough to look right).
function spread(d, good, w, h) {
  const from = new Int32Array(w * h).fill(-1), N = w * h;
  for (let i = 0; i < N; i++) if (good[i]) from[i] = i;
  const gap = (i, x, y) => { const f = from[i]; return f < 0 ? 1e9 : (x - f % w) ** 2 + (y - ((f / w) | 0)) ** 2; };
  const look = (i, x, y, q) => { if (from[q] >= 0 && gap(q, x, y) < gap(i, x, y)) from[i] = from[q]; };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) { const i = y * w + x; if (good[i]) continue; if (x) look(i, x, y, i - 1); if (y) { look(i, x, y, i - w); if (x) look(i, x, y, i - w - 1); if (x < w - 1) look(i, x, y, i - w + 1); } }
    for (let x = w - 2; x >= 0; x--) { const i = y * w + x; if (!good[i]) look(i, x, y, i + 1); }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (good[i]) continue; if (x < w - 1) look(i, x, y, i + 1); if (y < h - 1) { look(i, x, y, i + w); if (x) look(i, x, y, i + w - 1); if (x < w - 1) look(i, x, y, i + w + 1); } }
    for (let x = 1; x < w; x++) { const i = y * w + x; if (!good[i]) look(i, x, y, i - 1); }
  }
  for (let i = 0; i < N; i++) if (!good[i] && from[i] >= 0) { const a = i * 4, b = from[i] * 4; d[a] = d[b]; d[a + 1] = d[b + 1]; d[a + 2] = d[b + 2]; d[a + 3] = 255; }
}

// paint: canvas with the child's colors (no outlines). Returns something that can draw the robot in any pose.
export async function makePuppet({ paint, parts, stickers = [], still = () => true }) {
  const list = robotLayers(parts), urls = [];
  const images = await Promise.all(list.map(l => new Promise((res, rej) => {
    const url = URL.createObjectURL(new Blob([svg(l.art).replace('<svg', `<svg width="${T}" height="${T}"`)], { type: 'image/svg+xml' })); urls.push(url);
    const img = new Image(); img.onload = () => res(img); img.onerror = rej; img.src = url;
  }))).finally(() => urls.forEach(u => URL.revokeObjectURL(u)));
  if (!still()) return null;
  const work = make(T, T), wc = work.getContext('2d', { willReadFrequently: true }), N = T * T;
  wc.fillStyle = '#fff'; wc.fillRect(0, 0, T, T); wc.drawImage(paint, 0, 0, T, T);
  const color = wc.getImageData(0, 0, T, T).data;
  const over = new Uint8Array(N), owner = new Uint8Array(N);      // over: covered by a layer further to the front; owner: the front layer, 0 is the background
  const cut = (x0, y0, w, h, isGood) => {
    const c = make(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), good = new Uint8Array(w * h);
    for (let y = 0, q = 0; y < h; y++) for (let x = 0; x < w; x++, q++) {
      const i = (y + y0) * T + x + x0; im.data[q * 4] = color[i * 4]; im.data[q * 4 + 1] = color[i * 4 + 1]; im.data[q * 4 + 2] = color[i * 4 + 2]; im.data[q * 4 + 3] = 255; good[q] = isGood(i) ? 1 : 0;
    }
    spread(im.data, good, w, h); g.putImageData(im, 0, 0);
    return c;
  };
  const layers = new Array(list.length);
  for (let n = list.length - 1; n >= 0; n--) {                    // from front to back
    wc.clearRect(0, 0, T, T); wc.drawImage(images[n], 0, 0, T, T);
    const a = wc.getImageData(0, 0, T, T).data; let x0 = T, y0 = T, x1 = 0, y1 = 0;
    for (let i = 0; i < N; i++) if (a[i * 4 + 3]) { const x = i % T, y = (i / T) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const w = x1 - x0 + 1, h = y1 - y0 + 1, c = cut(x0, y0, w, h, i => a[i * 4 + 3] === 255 && a[i * 4] === 255 && !over[i]), g = c.getContext('2d');
    g.globalCompositeOperation = 'multiply'; g.drawImage(images[n], -x0, -y0, T, T);      // its own outlines, drawn fresh
    g.globalCompositeOperation = 'destination-in'; g.drawImage(images[n], -x0, -y0, T, T);
    for (let i = 0; i < N; i++) if (a[i * 4 + 3]) { if (!over[i]) owner[i] = n + 1; over[i] = 1; }
    layers[n] = { ...list[n], c, x: x0, y: y0, stickers: [] };
  }
  const free = i => { const x = i % T, y = (i / T) | 0, D = 5; return !over[i] && !(x >= D && over[i - D]) && !(x < T - D && over[i + D]) && !(y >= D && over[i - D * T]) && !(y < T - D && over[i + D * T]); };   // right beside an outline the color can be missing
  const back = { c: cut(0, 0, T, T, free), x: 0, y: 0 };
  work.width = 0;
  // a sticker moves with the part it sits on
  const backStickers = [];
  for (const s of stickers) { const x = Math.round(s.x * U), y = Math.round(s.y * U), o = x >= 0 && y >= 0 && x < T && y < T ? owner[y * T + x] : 0; (o ? layers[o - 1].stickers : backStickers).push(s); }
  const putStickers = (ctx, some) => { ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; for (const s of some) { ctx.font = `${s.s}px ${EMOJI}`; ctx.fillText(s.e, s.x, s.y + s.s * 0.06); } };
  const turn = (ctx, [x, y], deg) => { ctx.translate(x, y); ctx.rotate(deg * Math.PI / 180); ctx.translate(-x, -y); };
  return {
    layers,
    // pose: x and lean move everything, wide turns it around, up lifts the body off the legs, left and right (0..1) swing the arms
    draw(ctx, size, { x = 0, lean = 0, wide = 1, up = 0, left = 0, right = 0, nod = 0, high = 0, top = 0 }) {
      ctx.save(); ctx.scale(size / 1000, size / 1000);
      ctx.drawImage(back.c, 0, 0, 1000, 1000); putStickers(ctx, backStickers);
      ctx.translate(500 + x, 955); ctx.scale(0.86 * wide, 0.86); ctx.rotate(lean * Math.PI / 180); ctx.translate(-500, -965);
      for (const l of layers) {
        ctx.save();
        if (l.key !== 'legs') ctx.translate(0, -up);
        if (l.key === 'head' || l.on === 'head') { ctx.translate(0, -high); turn(ctx, [500, 490], nod); }
        if (l.key === 'top') turn(ctx, l.turn, top);
        if (l.key === 'left') turn(ctx, l.turn, l.swing * left);
        if (l.key === 'right') turn(ctx, l.turn, l.swing * right);
        ctx.drawImage(l.c, l.x / U, l.y / U, l.c.width / U, l.c.height / U); putStickers(ctx, l.stickers);
        ctx.restore();
      }
      ctx.restore();
    },
    free() { back.c.width = 0; for (const l of layers) l.c.width = 0; },
  };
}

// The dance: one pose for every half beat. The robot snaps into it and stands still until the next one.
const STEPS = BEATS * 2;
export function poseAt(step) {
  if (step >= STEPS - 2) return { left: 1, right: 1, high: 14, up: 14 };               // ta-da
  const part = Math.floor(step / 16) % 4, s = step % 16, beat = s >> 1, odd = s % 2, side = beat % 2 ? 1 : -1;
  if (part === 0) return { left: side < 0 ? 1 : 0, right: side > 0 ? 1 : 0, nod: side * (odd ? 9 : 4), up: odd ? 12 : 0, top: -side * 8 };      // one arm, other arm
  if (part === 1) return { up: [0, 24, 0, 12][s % 4], high: [0, 14, 14, 0][s % 4], left: [0, 0.5, 1, 0.5][s % 4], right: [0, 0.5, 1, 0.5][s % 4], top: odd ? 9 : -9 };      // up and down
  if (part === 2) { const walk = [-1, -2, -3, -2, -1, 0, 1, 2, 3, 2, 1, 0, -1, 0, 1, 0][s]; return { x: walk * 29, lean: odd ? 4 : -4, nod: odd ? -7 : 7, left: odd ? 0.7 : 0.1, right: odd ? 0.1 : 0.7 }; }      // steps to the side
  return { wide: [1, 0.55, 0.12, -0.55, -1, -0.55, -0.12, 0.55][s % 8], left: 0.55, right: 0.55, up: odd ? 10 : 0, nod: 0, top: odd ? 9 : -9 };      // turns around in clicks
}
const KEYS = ['x', 'lean', 'up', 'left', 'right', 'nod', 'high', 'top'], SNAP = 0.07;
export function poseIn(t) {
  const step = Math.min(STEPS - 1, Math.floor(t / (BEAT / 2))), k = Math.min(1, (t - step * BEAT / 2) / SNAP), a = step ? poseAt(step - 1) : {}, b = poseAt(step), now = {};
  for (const q of KEYS) now[q] = (a[q] || 0) + ((b[q] || 0) - (a[q] || 0)) * k;
  const wa = a.wide || 1, wb = b.wide || 1; now.wide = wa + (wb - wa) * k; if (Math.abs(now.wide) < 0.08) now.wide = 0.08;
  return now;
}

// Beeps and boops. Half beats; null is a rest, a pair slides from one note to the other.
const TUNE = [0, null, 12, 12, 0, null, 7, null, 3, null, 15, 15, 3, null, [10, 22], null,
  5, null, 17, 17, 5, null, 12, null, 7, 7, 19, null, 7, 11, [14, 26], null,
  0, 12, 0, 12, 3, 15, 3, 15, 5, 17, 5, 17, 7, 19, [7, 24], null,
  12, null, 7, null, 3, null, 0, null, [0, 12], null, [3, 15], null, 7, 7, 12, 24];
function music(audio) {
  const out = audio.createGain(), soft = audio.createBiquadFilter(); out.gain.value = 0.09; soft.type = 'lowpass'; soft.frequency.value = 2600; out.connect(soft).connect(audio.destination);
  const note = (from, to, t, len, type, vol) => {
    const o = audio.createOscillator(), g = audio.createGain(), hz = n => 220 * 2 ** (n / 12);
    o.type = type; o.frequency.setValueAtTime(hz(from), t); if (to !== from) o.frequency.exponentialRampToValueAtTime(hz(to), t + len * 0.9);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.setValueAtTime(vol, t + len * 0.75); g.gain.linearRampToValueAtTime(0.0001, t + len);      // starts and stops at once, like a machine
    o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
  };
  const t0 = audio.currentTime + 0.05, half = BEAT / 2;
  TUNE.forEach((n, i) => { if (n != null) { const [a, b] = Array.isArray(n) ? n : [n, n]; note(a, b, t0 + i * half, half * (a === b ? 0.6 : 1.4), 'square', 0.8); } if (i % 4 === 0) note(-12, -24, t0 + i * half, half * 0.5, 'triangle', 1.6); if (i % 4 === 2) note(40, 40, t0 + i * half, 0.03, 'square', 0.3); });
  return () => { out.gain.setTargetAtTime(0, audio.currentTime, 0.04); setTimeout(() => soft.disconnect(), 300); };
}

// Returns a function that stops it. Loading the parts takes a moment; until then the picture just stands there.
export function robotDance({ ctx, size, paint, parts, stickers, audio, onEnd, onStart = () => {} }) {
  let raf = 0, over = false, puppet = null, quiet = () => {};
  const stop = () => { if (over) return; over = true; cancelAnimationFrame(raf); quiet(); if (puppet) { puppet.free(); ctx.clearRect(0, 0, size, size); } onEnd(); };
  makePuppet({ paint, parts, stickers, still: () => !over }).then(made => {
    if (over) { if (made) made.free(); return; }
    puppet = made; quiet = audio ? music(audio) : quiet; onStart();
    const t0 = performance.now();
    const frame = now => { const t = (now - t0) / 1000; if (t > SECONDS) { stop(); return; } puppet.draw(ctx, size, poseIn(Math.max(0, t))); raf = requestAnimationFrame(frame); };
    raf = requestAnimationFrame(frame);
  }).catch(e => { console.warn('robot dance', e); stop(); });
  return stop;
}
