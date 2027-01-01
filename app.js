import PACKS from './art/index.js';
import EXTRAS from './art/extras/index.js';
import { PARTS, monsterSvg, partSvg, randomMonster } from './monster.js';
import { LEVELS as FIND_LEVELS, hide, drawThing, thingSvg } from './find.js';
import { dance } from './dance.js';
import { ROBOT_PARTS, robotSvg, robotPartSvg, randomRobot } from './robot.js';
import { robotDance } from './robot-dance.js';
import { LESSONS, levelOf, stepSvg, showStep, findSpaces, loadPhoto } from './learn.js';

// ---------- constants ----------
const SIZE = 1536;               // internal canvas resolution (square)
const WALL = 140;                // pixels darker than this are outline
const DILATE = 4;                // paint tucks this far under the outline
const MAX_UNDO = 25;
const MAX_UNDO_BYTES = 60e6;       // an older iPad closes the page when it uses too much memory

const COLORS = [
  '#e53935', '#fb8c00', '#fdd835', '#9ccc65', '#43a047', '#26a69a', '#4fc3f7',
  '#1e88e5', '#3949ab', '#8e24aa', '#b39ddb', '#f48fb1', '#ec407a', '#ffccbc',
  '#d7a86e', '#8d6e63', '#5d4037', '#9e9e9e', '#212121', '#ffffff', 'rainbow',
];
const TOOLS = [
  { id: 'fill', icon: '🪣' },
  { id: 'marker', icon: '🖊️' },
  { id: 'crayon', icon: '🖍️' },
  { id: 'brush', icon: '🖌️' },
  { id: 'glitter', icon: '✨' },
  { id: 'eraser', icon: '🧽' },
];
const SIZES = [0.55, 1, 1.7];
const STICKERS = ['⭐', '❤️', '🌈', '🦄', '🐶', '🐱', '🐰', '🦋', '🌸', '🍭', '🎈', '👑', '🌙', '☀️', '🚀', '🐠',
  '🦕', '🍩', '🎃', '🦃', '🍂', '🎄', '🎁', '⛄', '❄️', '🐧', '🦊', '🍓', '💝', '💌', '🌹', '🤖', '👾', '🦖', '🐝', '🐞',
  '⚽', '🏀', '🏈', '🏆', '🍕', '🍦', '🧁', '😎'];
const STICKER_SIZES = [100, 160, 240];          // art units (picture is 1000 wide)
const NUM_BRUSH = 64;                           // color by number brush width (canvas px)
const NUM_DONE = 0.8;                           // share of a space that counts as colored in
const INK = { pen: 21, eraser: 70 };             // learn to draw: line and eraser width (canvas px)
const BASE_WIDTH = { marker: 30, crayon: 34, brush: 46, glitter: 34, eraser: 44 };

// ---------- tiny helpers ----------
const $ = s => document.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const canvas = (w = SIZE, h = SIZE) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);

const lightness = hex => parseInt(hex.slice(1, 3), 16) * 0.3 + parseInt(hex.slice(3, 5), 16) * 0.59 + parseInt(hex.slice(5, 7), 16) * 0.11;

// ---------- storage (IndexedDB, failures are non-fatal) ----------
// Every call settles: a failed one is tried once more on a new connection, and one that never answers is given up.
const db = (() => {
  let p = null, stuck = false;
  const open = () => {
    if (p) return p;
    const mine = p = new Promise((res, rej) => {
      const r = indexedDB.open('colorfun', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('paint'); r.result.createObjectStore('thumbs'); };
      r.onsuccess = () => { const d = r.result; d.onclose = () => forget(mine); d.onversionchange = () => { d.close(); forget(mine); }; res(d); };
      r.onerror = () => rej(r.error);
    });
    return mine;
  };
  const forget = q => { if (p === q) p = null; };
  const once = async (store, mode, fn) => {
    let timer; const mine = open();
    const late = new Promise((_, rej) => { timer = setTimeout(() => { stuck = true; rej(new Error('no answer')); }, stuck ? 1000 : 5000); });
    const work = mine.then(d => new Promise((res, rej) => {
      const t = d.transaction(store, mode), req = fn(t.objectStore(store));
      t.oncomplete = () => res(req.result);
      t.onerror = t.onabort = () => rej(t.error || new Error('aborted'));     // a full device only aborts
    }));
    try { const v = await Promise.race([work, late]); stuck = false; return v; }
    catch (e) { forget(mine); mine.then(d => d.close(), () => {}); throw e; }
    finally { clearTimeout(timer); }
  };
  // { ok, value }: ok is false when it failed, so nobody takes a failed read for "nothing saved"
  const tx = async (store, mode, fn, wanted = () => true) => {
    for (let i = 0; i < 2 && wanted(); i++) try { return { ok: true, value: await once(store, mode, fn) }; } catch (e) { console.warn('storage', e); }
    return { ok: false };
  };
  // What could not be saved stays here while the app is open, and is tried again after the next save that works.
  const waiting = new Map(), newest = new Map(); let count = 0;
  const put = async (store, k, v) => {
    const key = `${store}/${k}`, me = ++count, latest = () => newest.get(key) === me;
    newest.set(key, me);
    const { ok } = await tx(store, 'readwrite', s => s.put(v, k), latest);
    if (latest()) { if (ok) waiting.delete(key); else waiting.set(key, [store, k, v, me]); }
    if (ok) for (const [q, w] of [...waiting]) { if (waiting.get(q) === w && newest.get(q) === w[3]) { waiting.delete(q); put(w[0], w[1], w[2]); } }   // not when a newer save is on its way
    return ok;
  };
  const read = async (store, k) => { const w = waiting.get(`${store}/${k}`); return w ? { ok: true, value: w[2] } : tx(store, 'readonly', s => s.get(k)); };
  return {
    read, put,
    get: async (store, k) => (await read(store, k)).value,        // where a failure and nothing saved may look the same
    del: (store, k) => { const key = `${store}/${k}`; newest.set(key, ++count); waiting.delete(key); return tx(store, 'readwrite', s => s.delete(k)); },
  };
})();
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}

// ---------- sound (tiny synthesized pop, no files) ----------
let audioCtx;
function sound() {
  audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state !== 'running') audioCtx.resume();   // iPad pauses it whenever the app was in the background
  return audioCtx;
}
function pop(freq = 520) {
  try {
    const audio = sound();
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
    o.type = 'sine'; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 2.2, t + 0.08);
    g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.16);
  } catch (e) {}
}

// ---------- screens ----------
function show(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  if (id === 'draw') layoutBoard();
}
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => show(b.dataset.go));

function inSeason(pack) {
  if (!pack.season) return false;
  const d = new Date(), md = `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const { from, to } = pack.season;
  return from <= to ? (md >= from && md <= to) : (md >= from || md <= to);
}

// ---------- modes ----------
const MODES = [
  { id: 'color', icon: '🎨', title: 'Color' },
  { id: 'number', icon: '🔢', title: 'Numbers' },
  { id: 'dots', icon: '⭐', title: 'Dots' },
  { id: 'find', icon: '🔍', title: 'Find' },
  { id: 'monster', icon: '👾', title: 'Monsters' },
  { id: 'robot', icon: '🤖', title: 'Robots' },
  { id: 'learn', icon: '✏️', title: 'Draw' },
  { id: 'scratch', icon: '🪄', title: 'Scratch' },
  { id: 'mirror', icon: '🦋', title: 'Mirror' },
  { id: 'puzzle', icon: '🧩', title: 'Puzzle' },
];
const GAMES = ['number', 'dots', 'scratch', 'puzzle', 'find'];   // modes that run a game on the picture
let mode = 'color';
try { mode = localStorage.getItem('colorfun-mode') || 'color'; } catch (e) {}
if (!MODES.some(m => m.id === mode)) mode = 'color';

// Pictures a mode can use: numbers needs color hints or regions, dots needs a dot path.
function picturesFor(pack) {
  if (mode === 'color') return pack.pictures;
  if (MAKERS[mode] || mode === 'learn') return [];
  if (mode === 'mirror') return pack.id === 'draw' ? pack.pictures : [];
  if (pack.id === 'draw') return [];
  if (mode === 'dots') return pack.pictures.filter(p => EXTRAS[p.id] && EXTRAS[p.id].dots && EXTRAS[p.id].dots.length > 2);
  return pack.pictures;
}
const saveKey = id => mode === 'color' ? id : `${mode}:${id}`;

function renderModes() {
  const bar = $('#modes'); bar.innerHTML = '';
  for (const m of MODES) {
    const b = el('button', 'mode' + (m.id === mode ? ' sel' : ''), `<span class="emoji">${m.icon}</span><span>${m.title}</span>`);
    b.onclick = () => {
      mode = m.id;
      try { localStorage.setItem('colorfun-mode', mode); } catch (e) {}
      pop(620); renderHome();
    };
    bar.append(b);
  }
}

function renderHome() {
  renderModes(); fromGallery = false;
  const grid = $('#packGrid'); grid.innerHTML = '';
  if (MAKERS[mode]) { renderShelf(grid); return; }
  if (mode === 'learn') { renderLessons(grid); return; }
  const packs = [...PACKS].sort((a, b) => inSeason(b) - inSeason(a)).filter(p => picturesFor(p).length);
  for (const pack of packs) {
    const t = el('button', 'tile' + (inSeason(pack) ? ' season' : ''));
    t.append(el('div', 'emoji', pack.icon), el('div', '', pack.title));
    t.setAttribute('aria-label', pack.title);
    t.onclick = () => openPack(pack);
    grid.append(t);
  }
}

let currentPack;
function openPack(pack, back = false) {
  const top = back ? $('#pack').scrollTop : 0;    // coming back from a picture: stay at the same place
  currentPack = pack;
  $('#packTitle').textContent = `${pack.icon} ${pack.title}`;
  const m = MODES.find(x => x.id === mode);
  $('#packMode').textContent = mode === 'color' ? '' : m.icon;
  const grid = $('#picGrid'); grid.innerHTML = '';
  for (const pic of picturesFor(pack)) {
    const t = el('button', 'tile');
    const th = el('div', 'thumb', pic.src ? `<img src="${pic.thumb || pic.src}" alt="">` : pic.svg);
    t.setAttribute('aria-label', pic.title);
    t.append(th);
    t.onclick = () => openPicture(pic);
    grid.append(t);
    const key = saveKey(pic.id);
    Promise.resolve(saving.get(key)).then(() => db.get('thumbs', key)).then(url => { if (url) th.innerHTML = `<img src="${url}" alt="">`; });
  }
  show('pack');
  $('#pack').scrollTop = top;
}

// ---------- drawing state ----------
const paint = $('#paint'), lines = $('#lines'), fx = $('#fx'), cover = $('#cover');
[paint, lines, fx].forEach(c => { c.width = SIZE; c.height = SIZE; });
cover.width = cover.height = 1;                  // full size only while scratching, to save memory
const cctx = cover.getContext('2d');
const pctx = paint.getContext('2d', { willReadFrequently: true });
const lctx = lines.getContext('2d');
const fctx = fx.getContext('2d');
const scratch = canvas(), sctx = scratch.getContext('2d');
const backup = canvas(), bctx = backup.getContext('2d');

// slot: the name under which the paint canvas is saved (a drawing that is not finished yet saves its lines, not colors)
const state = {
  pic: null, slot: '', tool: 'fill', color: COLORS[0], size: 1, stayInLines: true,
  labels: null, regions: [], maskCache: new Map(), undo: [], undoBytes: 0, saveTimer: 0, unread: {}, had: false, stickers: [], ready: false,
};

// Rasterize the picture's line art, build the transparent outline overlay and region label map.
const labelBuf = new Int16Array(SIZE * SIZE), stackBuf = new Int32Array(SIZE * SIZE);   // reused for every picture
// ink: a canvas or bitmap with a child's own lines, in place of the picture's line art.
async function loadLineArt(pic, still, ink) {
  const url = ink ? '' : pic.src || URL.createObjectURL(new Blob([pic.svg.replace('<svg', `<svg width="${SIZE}" height="${SIZE}"`)], { type: 'image/svg+xml' }));
  const img = ink || new Image(), made = !ink && !pic.src;
  if (!ink) await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
  if (!still()) { if (made) URL.revokeObjectURL(url); return; }
  const src = canvas(), c = src.getContext('2d', { willReadFrequently: true });
  c.fillStyle = '#fff'; c.fillRect(0, 0, SIZE, SIZE);
  c.drawImage(img, 0, 0, SIZE, SIZE);
  if (made) URL.revokeObjectURL(url);
  const data = c.getImageData(0, 0, SIZE, SIZE).data;
  src.width = src.height = 0;      // Safari keeps canvas memory for a long time unless it is given back

  // outline overlay: darkness becomes alpha, so white areas are see-through
  const ov = lctx.createImageData(SIZE, SIZE), o = ov.data;
  const N = SIZE * SIZE, labels = labelBuf.fill(0);
  for (let i = 0, j = 0; i < N; i++, j += 4) {
    const lum = (data[j] * 0.3 + data[j + 1] * 0.59 + data[j + 2] * 0.11);
    o[j + 3] = 255 - lum;
    if (lum < WALL) labels[i] = -1;
  }
  lctx.putImageData(ov, 0, 0);

  if (ink) { setSpaces(labels, findSpaces(labels, SIZE, stackBuf)); return; }
  // connected components of non-outline pixels (scanline flood fill)
  const regions = [null];
  const stack = stackBuf;
  for (let start = 0; start < N; start++) {
    if (labels[start] !== 0) continue;
    const id = regions.length;
    let x0 = SIZE, y0 = SIZE, x1 = 0, y1 = 0, count = 0, sp = 0;
    stack[sp++] = start; labels[start] = id;
    while (sp) {
      const p = stack[--sp], x = p % SIZE, y = (p / SIZE) | 0;
      count++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && labels[p - 1] === 0) { labels[p - 1] = id; stack[sp++] = p - 1; }
      if (x < SIZE - 1 && labels[p + 1] === 0) { labels[p + 1] = id; stack[sp++] = p + 1; }
      if (y > 0 && labels[p - SIZE] === 0) { labels[p - SIZE] = id; stack[sp++] = p - SIZE; }
      if (y < SIZE - 1 && labels[p + SIZE] === 0) { labels[p + SIZE] = id; stack[sp++] = p + SIZE; }
    }
    regions.push({ x0, y0, x1, y1, count });
  }
  setSpaces(labels, regions);
}
function setSpaces(labels, regions) {
  state.labels = labels; state.regions = regions;
  for (const m of state.maskCache.values()) m.canvas.width = 0;
  state.maskCache.clear();
}

// Region under a point; if the point is on an outline, use the nearest region.
function regionAt(x, y) {
  x = clamp(x | 0, 0, SIZE - 1); y = clamp(y | 0, 0, SIZE - 1);
  const L = state.labels;
  if (L[y * SIZE + x] > 0) return L[y * SIZE + x];
  for (let r = 1; r < 24; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= SIZE || yy >= SIZE) continue;
      const v = L[yy * SIZE + xx];
      if (v > 0) return v;
    }
  }
  return 0;
}

// Mask canvas (full size, opaque where the region is, grown slightly under the outline).
function regionMask(id) {
  if (state.maskCache.has(id)) return state.maskCache.get(id);
  const r = state.regions[id];
  const x0 = Math.max(0, r.x0 - DILATE), y0 = Math.max(0, r.y0 - DILATE);
  const w = Math.min(SIZE, r.x1 + DILATE + 1) - x0, h = Math.min(SIZE, r.y1 + DILATE + 1) - y0;
  const raw = canvas(w, h), rc = raw.getContext('2d');
  const im = rc.createImageData(w, h), d = im.data, L = state.labels;
  const other = rc.createImageData(w, h), o = other.data;      // neighbors: never paint into them, however thin the outline is
  for (let y = 0; y < h; y++) {
    let p = (y + y0) * SIZE + x0, q = y * w * 4 + 3;
    for (let x = 0; x < w; x++, p++, q += 4) { const l = L[p]; if (l === id) d[q] = 255; else if (l > 0) o[q] = 255; }
  }
  rc.putImageData(im, 0, 0);
  const m = canvas(w, h), mc = m.getContext('2d');
  for (let dy = -DILATE; dy <= DILATE; dy += DILATE) for (let dx = -DILATE; dx <= DILATE; dx += DILATE) mc.drawImage(raw, dx, dy);
  rc.putImageData(other, 0, 0); mc.globalCompositeOperation = 'destination-out'; mc.drawImage(raw, 0, 0);
  raw.width = 0;
  const mask = { canvas: m, x: x0, y: y0, w, h };
  if (state.maskCache.size > 8) for (const [k, old] of state.maskCache) if (!stroke.active || old !== stroke.clip) { state.maskCache.delete(k); old.canvas.width = 0; break; }
  state.maskCache.set(id, mask);
  return mask;
}

// ---------- undo ----------
function pushUndo(x, y, w, h, fromCtx = pctx) {
  x = clamp(Math.floor(x), 0, SIZE); y = clamp(Math.floor(y), 0, SIZE);
  w = clamp(Math.ceil(w), 0, SIZE - x); h = clamp(Math.ceil(h), 0, SIZE - y);
  if (!w || !h) return;
  const img = fromCtx.getImageData(x, y, w, h);
  state.undo.push({ x, y, img });
  state.undoBytes += img.data.length;
  while (state.undo.length > MAX_UNDO || state.undoBytes > MAX_UNDO_BYTES) { const old = state.undo.shift(); state.undoBytes -= old.img ? old.img.data.length : 0; }
  updateUndoBtn();
}
// stickers: how they were before a change, so undo can put them back
function pushStickerUndo(before) { state.undo.push({ stickers: before }); if (state.undo.length > MAX_UNDO) { const old = state.undo.shift(); state.undoBytes -= old.img ? old.img.data.length : 0; } updateUndoBtn(); }
function undo() {
  if (finishFill) finishFill();    // or the rest of the fill would be painted after the undo
  if (stroke.active) endStroke();
  const u = state.undo.pop();
  if (!u) return;
  if (u.img) { state.undoBytes -= u.img.data.length; pctx.putImageData(u.img, u.x, u.y); }
  if (u.stickers) { state.stickers = JSON.parse(u.stickers); renderStickers(); saveStickers(); }
  if (u.step && game.kind === 'learn') { const d = state.pic.drawing; d.step = u.step; keepDrawing(d); showLesson(false); }
  updateUndoBtn(); scheduleSave(); pop(330);
}
function updateUndoBtn() { $('#undoBtn').classList.toggle('off', !state.undo.length); }

// ---------- color styles ----------
function hsl(h) { return `hsl(${h % 360},90%,55%)`; }
function styleFor(ctx, box) {
  if (state.color !== 'rainbow') return state.color;
  const g = ctx.createLinearGradient(box.x, box.y, box.x + box.w, box.y + box.h);
  for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, hsl(i * 60));
  return g;
}
function sparkles(ctx, x, y, w, h, n) {
  for (let i = 0; i < n; i++) {
    const px = x + Math.random() * w, py = y + Math.random() * h, s = rand(2, 6);
    ctx.fillStyle = Math.random() < 0.6 ? 'rgba(255,255,255,.95)' : 'rgba(255,240,150,.95)';
    if (Math.random() < 0.15) { // little star
      ctx.beginPath();
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, rr = k % 2 ? s * 0.6 : s * 2.4; ctx.lineTo(px + Math.cos(a) * rr, py + Math.sin(a) * rr); }
      ctx.fill();
    } else ctx.fillRect(px, py, s * 0.7, s * 0.7);
  }
}

// ---------- fill ----------
let finishFill = null;   // completes a running fill animation immediately
function fillAt(x, y, regionId) {
  if (finishFill) finishFill();
  const id = regionId || regionAt(x, y);
  if (!id) return 0;
  const m = regionMask(id);
  pushUndo(m.x, m.y, m.w, m.h);
  const layer = canvas(m.w, m.h), c = layer.getContext('2d');
  c.drawImage(m.canvas, 0, 0);
  c.globalCompositeOperation = 'source-in';
  c.translate(-m.x, -m.y);
  c.fillStyle = styleFor(c, m);
  c.fillRect(m.x, m.y, m.w, m.h);

  // grow the color out from the finger
  const maxR = Math.hypot(Math.max(x - m.x, m.x + m.w - x), Math.max(y - m.y, m.y + m.h - y));
  const t0 = performance.now(), dur = 260;
  let done = false;
  const draw = r => {
    pctx.save(); pctx.beginPath(); pctx.arc(x, y, Math.max(1, r), 0, Math.PI * 2); pctx.clip();
    pctx.drawImage(layer, m.x, m.y);
    pctx.restore();
  };
  finishFill = () => { if (done) return; done = true; finishFill = null; draw(maxR + 2); layer.width = 0; scheduleSave(); };
  pop(440 + Math.random() * 200);
  const step = now => {
    if (done) return;
    const k = Math.min(1, (now - t0) / dur);
    if (k >= 1) return finishFill();
    draw(maxR * (1 - Math.pow(1 - k, 3)));
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  return id;
}

// ---------- brushes ----------
const stroke = { active: false, pointer: null, last: null, dist: 0, clip: null, box: null };

function beginStroke(x, y, pointerId, opts = {}) {
  stroke.active = true; stroke.pointer = pointerId; stroke.last = { x, y }; stroke.dist = 0;
  stroke.box = { x0: x, y0: y, x1: x, y1: y };
  stroke.tool = opts.tool || state.tool;
  stroke.width = opts.width || BASE_WIDTH[stroke.tool] * SIZES[state.size];
  stroke.clip = null; stroke.color = opts.color;
  if (opts.clip) stroke.clip = opts.clip;
  else if (state.stayInLines && !opts.color) {
    const id = regionAt(x, y);
    if (id) stroke.clip = regionMask(id);
  }
  bctx.clearRect(0, 0, SIZE, SIZE);
  bctx.drawImage(paint, 0, 0);
  strokeTo(x, y, true);
}

function strokeColor() { return stroke.color ? stroke.color : state.color === 'rainbow' ? hsl(stroke.dist * 0.35) : state.color; }
function clearOf(color) { return color.startsWith('hsl(') ? color.replace('hsl(', 'hsla(').replace(')', ',0)') : color + '00'; }

// Draw one segment with the current tool into ctx.
function drawSegment(ctx, a, b, w) {
  const tool = stroke.tool, color = strokeColor();
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (tool === 'marker' || tool === 'eraser' || tool === 'glitter') {
    ctx.strokeStyle = tool === 'eraser' ? '#000' : color; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x + 0.01, b.y); ctx.stroke();
    if (tool === 'glitter') {
      const x = Math.min(a.x, b.x) - w / 2, y = Math.min(a.y, b.y) - w / 2;
      ctx.save(); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x + 0.01, b.y);
      ctx.lineWidth = w; ctx.globalCompositeOperation = 'source-atop';
      sparkles(ctx, x, y, Math.abs(b.x - a.x) + w, Math.abs(b.y - a.y) + w, 3 + len / 3);
      ctx.restore();
    }
  } else if (tool === 'crayon') {
    ctx.fillStyle = color;
    const steps = Math.max(1, len / 3);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, cx = a.x + (b.x - a.x) * t, cy = a.y + (b.y - a.y) * t;
      const dots = 10 + w * 0.9;
      for (let k = 0; k < dots; k++) {
        const ang = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * w / 2;
        ctx.globalAlpha = rand(0.45, 0.95);
        ctx.fillRect(cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr, rand(2, 5), rand(2, 5));
      }
    }
    ctx.globalAlpha = 1;
  } else if (tool === 'brush') {
    const steps = Math.max(1, len / 5);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, cx = a.x + (b.x - a.x) * t, cy = a.y + (b.y - a.y) * t;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, w / 2);
      g.addColorStop(0, color); g.addColorStop(0.6, color); g.addColorStop(1, clearOf(color));
      ctx.globalAlpha = 0.35; ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, w / 2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

function strokeTo(x, y, first = false) {
  const a = first ? { x: x - 0.01, y } : stroke.last, b = { x, y };
  stroke.dist += Math.hypot(b.x - a.x, b.y - a.y);
  strokeSeg(a, b);
  // mirror painting: everything also appears flipped on the other half
  if (mode === 'mirror' && !game.kind) strokeSeg({ x: SIZE - a.x, y: a.y }, { x: SIZE - b.x, y: b.y });
  stroke.last = b;
}
function strokeSeg(a, b) {
  const w = stroke.width;
  const pad = w * 2.5 + 4;
  const bx = Math.floor(Math.min(a.x, b.x) - pad), by = Math.floor(Math.min(a.y, b.y) - pad);
  const bw = Math.ceil(Math.abs(b.x - a.x) + pad * 2), bh = Math.ceil(Math.abs(b.y - a.y) + pad * 2);
  const box = stroke.box;
  box.x0 = Math.min(box.x0, bx); box.y0 = Math.min(box.y0, by); box.x1 = Math.max(box.x1, bx + bw); box.y1 = Math.max(box.y1, by + bh);

  // draw the segment on scratch, clip it to the region, then composite onto the paint layer
  sctx.clearRect(bx, by, bw, bh);
  sctx.globalCompositeOperation = 'source-over';
  drawSegment(sctx, a, b, w);
  if (stroke.clip) {
    const c = stroke.clip;
    sctx.globalCompositeOperation = 'destination-in';
    // area of the box outside the mask must be cleared too
    sctx.save(); sctx.beginPath(); sctx.rect(bx, by, bw, bh); sctx.clip();
    sctx.drawImage(c.canvas, c.x, c.y);
    sctx.globalCompositeOperation = 'destination-out';
    sctx.beginPath();
    sctx.rect(bx, by, bw, bh); sctx.rect(c.x + c.w, c.y, -c.w, c.h); // box minus mask rect (even-odd)
    sctx.fill('evenodd');
    sctx.restore();
    sctx.globalCompositeOperation = 'source-over';
  }
  pctx.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over';
  pctx.drawImage(scratch, bx, by, bw, bh, bx, by, bw, bh);
  pctx.globalCompositeOperation = 'source-over';
}

// Finish what is still going on in the picture: before it is saved, left or covered.
function settle() {
  if (finishFill) finishFill();
  if (!stroke.active) return;
  endStroke();
  if (game.kind === 'number') { numberCheck(true); game.painting = null; if (finishFill) finishFill(); }
}
function endStroke() {
  if (!stroke.active) return;
  stroke.active = false;
  const b = stroke.box, id = stroke.pointer;
  stroke.pointer = null;
  if (id != null && board.hasPointerCapture(id)) board.releasePointerCapture(id);
  pushUndo(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0, bctx);
  scheduleSave();
}

// ---------- pointer input ----------
const board = $('#board');
function toCanvas(e) {
  const r = board.getBoundingClientRect();
  return { x: (e.clientX - r.left) * SIZE / r.width, y: (e.clientY - r.top) * SIZE / r.height };
}
board.addEventListener('pointerdown', e => {
  if (stopDance) { stopDance(); return; }
  if (stroke.active || !state.ready) return;   // ignore a second finger / palm, and taps before the picture is there
  e.preventDefault();
  const p = toCanvas(e);
  if (game.kind === 'number') { numberDown(p, e.pointerId); return; }
  if (game.kind === 'dots') { dotsDown(p, e.pointerId); return; }
  if (game.kind === 'scratch') { scratchDown(p, e.pointerId); return; }
  if (game.kind === 'find') { findDown(p); return; }
  if (game.kind === 'learn') { penDown(p, e.pointerId); return; }
  if (game.kind) return;
  if (state.tool === 'fill') { fillAt(p.x, p.y); return; }
  if (finishFill) finishFill();
  board.setPointerCapture(e.pointerId);
  beginStroke(p.x, p.y, e.pointerId);
});
board.addEventListener('pointermove', e => {
  if (game.kind === 'dots') { if (e.pointerId === game.pointer) dotsMove(toCanvas(e)); return; }
  const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
  if (game.kind === 'scratch') {
    if (e.pointerId === game.pointer) for (const ev of (events.length ? events : [e])) scratchTo(toCanvas(ev));
    return;
  }
  if (!stroke.active || e.pointerId !== stroke.pointer) return;
  for (const ev of (events.length ? events : [e])) { const p = toCanvas(ev); strokeTo(p.x, p.y); }
  if (game.kind === 'number') numberCheck(false);
});
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => board.addEventListener(t, e => {
  if (e.pointerId === game.pointer) { game.pointer = null; game.trail = null; if (game.kind === 'scratch') scratchCheck(true); }
  if (stroke.active && e.pointerId === stroke.pointer) {
    endStroke();
    if (game.kind === 'number') { numberCheck(true); game.painting = null; }
  }
}));
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

// ---------- toolbar ----------
function buildToolbar() {
  const tools = $('#tools');
  for (const t of TOOLS) {
    const b = el('button', 'tool', t.icon);
    b.dataset.tool = t.id; b.setAttribute('aria-label', t.id);
    b.onclick = () => { state.tool = t.id; refreshToolbar(); pop(700); };
    tools.append(b);
  }
  const sizes = el('div', 'sizes');
  SIZES.forEach((s, i) => {
    const b = el('button', 'size', `<i style="width:${8 + i * 7}px;height:${8 + i * 7}px"></i>`);
    b.onclick = () => { state.size = i; refreshToolbar(); };
    sizes.append(b);
  });
  tools.append(sizes);

  buildPalette(COLORS);
  $('#undoBtn').onclick = undo;
  $('#linesBtn').onclick = () => { state.stayInLines = !state.stayInLines; refreshToolbar(); };
  $('#backBtn').onclick = () => {
    settle(); stopGame(); flushSave(); opening++; state.ready = false;
    if (currentPack) openPack(currentPack, true); else if (fromGallery) openGallery(true); else { renderHome(); show('home'); }
  };
  $('#danceBtn').onclick = startDance;
  buildStickerTray();
  $('#trashBtn').onclick = () => $('#confirm').classList.add('show');
  $('#confirmNo').onclick = () => $('#confirm').classList.remove('show');
  $('#confirmYes').onclick = () => {
    $('#confirm').classList.remove('show');
    if (!state.ready) return;
    if (stopDance) stopDance();
    settle();
    if (state.unread.broken) state.unread.paint = false;      // starting over is the way out of a broken picture
    if (game.kind === 'builder') { removeMade(); return; }
    if (game.kind === 'learn') { startDrawingOver(); return; }
    const before = stickerText();
    state.stickers = []; renderStickers(); saveStickers();
    if (GAMES.includes(mode)) { pctx.clearRect(0, 0, SIZE, SIZE); scheduleSave(); flushSave(); db.del('paint', `${saveKey(state.pic.id)}:done`); stopGame(); startGame(); pop(250); return; }
    pushUndo(0, 0, SIZE, SIZE);
    state.undo[state.undo.length - 1].stickers = before;
    pctx.clearRect(0, 0, SIZE, SIZE);
    scheduleSave(); pop(250);
    if (state.pic.made) { state.undo = []; state.undoBytes = 0; updateUndoBtn(); flushSave(); startBuilder(); }   // back to choosing parts
    if (state.pic.drawing) { flushSave(); drawAgain(); }              // back to drawing its lines
  };
  setupHoldToSave();
  refreshToolbar();
}
// Fill the color bar. numbered: what each swatch shows in color by number (a number, a sum's answer or a word).
function buildPalette(list, numbered = false) {
  const colors = $('#colors'); colors.innerHTML = '';
  colors.className = 'bar colors' + (numbered ? ' numbered' : '');
  colors.style.setProperty('--n', list.length);
  list.forEach((c, i) => {
    const b = el('button', 'swatch' + (c === 'rainbow' ? ' rainbow' : '') + (c === '#ffffff' ? ' white' : ''), numbered ? `<b${String(numbered[i]).length > 2 ? ' class="word"' : ''}>${numbered[i]}</b>` : '');
    if (c !== 'rainbow') b.style.background = c;
    if (numbered && lightness(c) > 165) b.classList.add('light');
    b.dataset.color = c; b.setAttribute('aria-label', numbered ? `color ${numbered[i]}` : c);
    b.onclick = () => {
      state.color = c; if (state.tool === 'eraser') state.tool = 'marker';
      refreshToolbar(); pop(600);
      if (game.kind === 'number') { drawNumbers(); if (level.number === 2) say(numbered[i]); }
    };
    colors.append(b);
  });
}
// Which controls the drawing screen shows: 'color' (everything), a game with levels (its level buttons), 'none'.
function setControls(kind) {
  const levels = LEVEL_BUTTONS[kind];
  $('#tools').hidden = kind !== 'color';
  $('#levels').hidden = !levels && kind !== 'builder' && kind !== 'learn';
  $('#stickerBtn').hidden = ['puzzle', 'find', 'builder', 'learn'].includes(kind);
  $('#danceBtn').hidden = kind !== 'color';
  $('#saveBtn').hidden = kind === 'builder' || kind === 'learn';
  $('#trashBtn').hidden = kind === 'find' || kind === 'puzzle';
  $('#colors').hidden = !['color', 'number', 'find', 'builder'].includes(kind);
  $('#undoBtn').hidden = kind !== 'color' && kind !== 'learn';
  $('#linesBtn').hidden = kind !== 'color';
  if (kind === 'color' && $('#colors').className !== 'bar colors') { buildPalette(COLORS); if (!COLORS.includes(state.color)) state.color = COLORS[0]; }
  if (levels) buildLevels(kind);
  refreshToolbar(); layoutBoard();
}
function refreshToolbar() {
  document.querySelectorAll('.tool[data-tool]').forEach(b => b.classList.toggle('sel', b.dataset.tool === state.tool));
  document.querySelectorAll('.swatch').forEach(b => b.classList.toggle('sel', b.dataset.color === state.color));
  document.querySelectorAll('.size').forEach((b, i) => b.classList.toggle('sel', i === state.size));
  $('#linesBtn').classList.toggle('off', !state.stayInLines);
}

// Saving to Photos opens a system sheet, so it needs a 1-second press-and-hold (a light grown-up gate).
// The picture is made while the finger is down and handed over when it lifts: Safari only opens the
// share sheet from a finished touch.
function setupHoldToSave() {
  const btn = $('#saveBtn');
  let t0 = 0, raf = 0, file = null;
  const reset = () => { cancelAnimationFrame(raf); t0 = 0; file = null; btn.style.setProperty('--p', 0); };
  btn.addEventListener('pointerdown', e => {
    e.preventDefault(); if (!state.ready) return;
    reset(); t0 = performance.now();
    const tick = now => {
      const k = (now - t0) / 1000;
      btn.style.setProperty('--p', Math.min(1, k));
      if (k >= 1) { file = pictureFile(); pop(880); } else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  });
  btn.addEventListener('pointerup', () => { const f = file; reset(); if (f) sharePicture(f); });
  ['pointerleave', 'pointercancel'].forEach(t => btn.addEventListener(t, reset));
}

function composite(size = SIZE) {
  const c = canvas(size, size), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, size, size);
  x.drawImage(paint, 0, 0, size, size);
  x.drawImage(lines, 0, 0, size, size);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  for (const st of state.stickers) {
    x.font = `${Math.round(st.s * size / 1000)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    x.fillText(st.e, st.x * size / 1000, st.y * size / 1000 + st.s * size / 1000 * 0.06);
  }
  return c;
}
async function pictureFile() {
  const name = `${state.pic.id}.png`, c = composite(), blob = await new Promise(r => c.toBlob(r, 'image/png'));
  c.width = 0;
  return new File([blob], name, { type: 'image/png' });
}
async function sharePicture(made) {
  const file = await made;
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  const a = el('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ---------- autosave ----------
const saving = new Map();
function scheduleSave() { clearTimeout(state.saveTimer); state.saveTimer = setTimeout(flushSave, 800); }
function flushSave() {
  if (!state.saveTimer || !state.pic) return;
  clearTimeout(state.saveTimer); state.saveTimer = 0;
  const id = saveKey(state.pic.id), slot = state.slot, drawing = state.pic.drawing;
  if (drawing && !drawing.kept) addDrawing(drawing);      // a drawing goes on the shelf with its first line
  const unread = state.unread; let thumb;
  try { const small = composite(320); thumb = small.toDataURL('image/jpeg', 0.8); small.width = 0; } catch (e) { console.warn('thumbnail', e); }   // the picture itself still counts
  if (thumb && !unread.paint) db.put('thumbs', id, thumb);
  // the picture is stored a moment later; whoever opens it before that waits for it (see openPicture)
  const job = new Promise(r => paint.toBlob(r, 'image/png')).then(async b => {
    if (!b) return;
    if (unread.paint) {                // there may be a saved picture that could not be read: never save over it
      const old = await db.read('paint', slot);
      if (!old.ok || old.value) return;
      unread.paint = false; if (thumb) db.put('thumbs', id, thumb);
    }
    await db.put('paint', slot, b);
  }).catch(e => console.warn('save', e)).then(() => { if (saving.get(slot) === job) saving.delete(slot); });
  saving.set(slot, job);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (stopDance) stopDance(); settle(); flushSave(); } });
window.addEventListener('pagehide', () => { settle(); flushSave(); });

// ---------- open a picture ----------
// A saved picture: { bmp }, {} when there is none, { failed } when there is or may be one that cannot be shown now.
async function savedPicture(key) {
  await saving.get(key);
  let broken = false;                // it was read, but it is not a picture
  for (let i = 0; i < 2; i++) {
    const r = await db.read('paint', key);
    if (!r.ok) { broken = false; break; }
    if (!r.value) return {};
    try { return { bmp: await createImageBitmap(r.value) }; } catch (e) { console.warn('saved picture', key, e); broken = true; await new Promise(ok => setTimeout(ok, 150)); }
  }
  return { failed: true, broken };
}
let opening = 0;     // goes up with every picture, so work for a picture that was left behind stops
async function openPicture(pic) {
  const me = ++opening, still = () => me === opening;
  settle(); flushSave();             // whatever was still waiting belongs to the last picture
  const key = saveKey(pic.id), drawing = pic.drawing, drawn = !drawing || drawing.done;      // drawn: there are lines to color in
  state.slot = drawn ? key : `${key}:ink`;
  state.pic = pic; state.undo = []; state.undoBytes = 0; state.ready = false; updateUndoBtn();
  pctx.clearRect(0, 0, SIZE, SIZE); lctx.clearRect(0, 0, SIZE, SIZE);
  const unread = state.unread = {};  // what is saved for this picture but could not be read
  state.stickers = []; renderStickers();
  show('draw');
  stopGame();
  setControls(GAMES.includes(mode) ? 'none' : 'color');
  let inkLost = false;
  try { if (drawing) inkLost = await loadInk(pic, still); else await loadLineArt(pic, still); } catch (e) { console.warn('picture', pic.id, e); if (still()) $('#backBtn').click(); return; }
  if (!still()) return;
  const [{ bmp, failed, broken }, st] = await Promise.all([savedPicture(state.slot), db.read('paint', `${key}:stickers`)]);
  if (!still()) { if (bmp) bmp.close(); return; }
  unread.paint = !!failed || inkLost; unread.broken = !!broken; unread.stickers = !st.ok; state.had = !!(bmp || failed);
  if (bmp) { pctx.drawImage(bmp, 0, 0, SIZE, SIZE); bmp.close(); }
  try { state.stickers = st.value ? JSON.parse(st.value) : []; } catch (e) { state.stickers = []; }
  if (!drawn) state.stickers = [];
  renderStickers();
  if (mode === 'mirror') drawMirrorGuide();
  if (!drawn) startLesson();
  if (GAMES.includes(mode)) await startGame();
  if (still()) state.ready = true;
}

// Keep the board square and as large as the stage allows.
function layoutBoard() {
  const st = $('#stage');
  const s = Math.floor(Math.min(st.clientWidth, st.clientHeight));
  if (s > 0) { board.style.width = board.style.height = s + 'px'; sizeStickers(); }
}
window.addEventListener('resize', () => requestAnimationFrame(layoutBoard));
new ResizeObserver(layoutBoard).observe($('#stage'));


// ---------- games: color by number and connect the dots ----------
const game = { kind: null, pointer: null, raf: 0, run: 0 };   // run: goes up when a game stops, so late timers know
let stopDance = null, endStep = () => {};        // endStep: finishes the lines that are just being shown
const U = SIZE / 1000;                         // art units -> canvas pixels
const cssK = () => SIZE / (board.clientWidth || SIZE);   // canvas pixels per CSS pixel
const BLANK = '#ffffff';

function startGame() {
  cancelAnimationFrame(game.raf); fx.style.opacity = 1;
  fctx.clearRect(0, 0, SIZE, SIZE);
  if (mode === 'number') return startNumbers();
  if (mode === 'dots') return startDots();
  if (mode === 'scratch') return startScratch();
  if (mode === 'puzzle') return startPuzzle();
  if (mode === 'find') return startFind();
}

// Leave whatever game is running and put the board back to normal.
function stopGame() {
  cancelAnimationFrame(game.raf); game.run++;
  if (stopDance) stopDance();
  game.kind = null; game.pointer = null; game.painting = null;
  fctx.clearRect(0, 0, SIZE, SIZE); fx.style.opacity = 1;
  hideCover(); endStep(); endStep = () => {}; game.big = false;
  $('#puzzle').innerHTML = ''; $('#under').innerHTML = '';
  paint.style.opacity = 1; lines.style.opacity = 1;
}

// Distance (in pixels) from each non-outline pixel to the nearest outline or edge.
// wide > 1 finds room for something wider than it is high (a sum or a word).
function distanceMap(wide = 1) {
  const N = SIZE * SIZE, L = state.labels, d = new Float32Array(N), h = 1 / wide, g = Math.hypot(1, h);
  for (let i = 0; i < N; i++) d[i] = L[i] > 0 ? 1e9 : 0;
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const i = y * SIZE + x; if (!d[i]) continue;
    let v = d[i];
    if (x === 0 || y === 0 || x === SIZE - 1 || y === SIZE - 1) v = 1;
    else v = Math.min(v, d[i - 1] + h, d[i - SIZE] + 1, d[i - SIZE - 1] + g, d[i - SIZE + 1] + g);
    d[i] = v;
  }
  for (let y = SIZE - 2; y > 0; y--) for (let x = SIZE - 2; x > 0; x--) {
    const i = y * SIZE + x; if (!d[i]) continue;
    d[i] = Math.min(d[i], d[i + 1] + h, d[i + SIZE] + 1, d[i + SIZE + 1] + g, d[i + SIZE - 1] + g);
  }
  return d;
}

// Regions to color and their target colors: from the picture's hints, or picked automatically.
function numberTargets() {
  const hints = (EXTRAS[state.pic.id] || {}).colors;
  const targets = new Map();
  if (hints && hints.length) {
    for (const [x, y, c] of hints) {
      const id = regionAt(x * U, y * U);
      if (id && !targets.has(id)) targets.set(id, c.toLowerCase());
    }
  } else {
    const auto = ['#4fc3f7', '#fdd835', '#9ccc65', '#f48fb1', '#fb8c00', '#b39ddb'];
    const big = state.regions.map((r, id) => [id, r ? r.count : 0]).filter(([, n]) => n > 2500).sort((a, b) => b[1] - a[1]);
    big.forEach(([id], i) => targets.set(id, auto[i % auto.length]));
  }
  return targets;
}
// Spaces that touch the border: the background.
function edgeRegions() {
  const L = state.labels, ids = new Set(), last = SIZE - 1;
  for (let i = 0; i < SIZE; i++) for (const p of [i, last * SIZE + i, i * SIZE, i * SIZE + last]) if (L[p] > 0) ids.add(L[p]);
  return ids;
}
// The finished picture: every space in its color, with a soft background where the picture has a white one.
function colorIn() {
  const targets = numberTargets(), { bg, back = [] } = EXTRAS[state.pic.id] || {};   // back: places where the background shows through
  if (bg) for (const id of [...edgeRegions(), ...back.map(([x, y]) => regionAt(x * U, y * U))]) if ((targets.get(id) || BLANK) === BLANK) targets.set(id, bg);
  for (const [id, c] of targets) if (c !== BLANK) paintRegion(id, c);
}

// ----- how hard: buttons beside the picture, remembered for each game -----
const level = {};
for (const k of ['number', 'dots', 'find']) { try { level[k] = +localStorage.getItem(`colorfun-level-${k}`) || 0; } catch (e) { level[k] = 0; } }
const LEVEL_BUTTONS = {
  number: { show: ['1 2 3', '2+3', 'the'], names: ['numbers', 'sums', 'words'] },
  dots: { show: ['1 2 3', '2 4 6', '5 10', '10 20'], names: ['count by 1', 'count by 2', 'count by 5', 'count by 10'] },
  find: { show: FIND_LEVELS.map((l, i) => `🔍<sup>${'●'.repeat(i + 1)}</sup>`), names: ['easy', 'harder', 'hardest'] },
  puzzle: { show: [4, 6, 9].map(n => `<i style="grid-template-columns:repeat(${n === 4 ? 2 : 3},1fr)">${'<b></b>'.repeat(n)}</i>`), names: ['4 pieces', '6 pieces', '9 pieces'] },
};
function buildLevels(kind) {
  const bar = $('#levels'), { show, names } = LEVEL_BUTTONS[kind], now = kind === 'puzzle' ? [4, 6, 9].indexOf(pieceCount) : level[kind];
  bar.innerHTML = ''; bar.className = `bar levels ${kind}`;
  show.forEach((html, i) => {
    const b = el('button', 'tool level' + (kind === 'puzzle' ? ' piececount' : '') + (i === now ? ' sel' : ''), html);
    b.setAttribute('aria-label', names[i]);
    b.onclick = () => {
      if (!state.ready) return;
      pop(700);
      if (kind === 'puzzle') { pieceCount = [4, 6, 9][i]; store('colorfun-pieces', pieceCount); game.run++; shufflePuzzle(); }
      else { level[kind] = i; store(`colorfun-level-${kind}`, i); if (finishFill) finishFill(); game.run++; startGame(); }
      buildLevels(kind);
    };
    bar.append(b);
  });
}
const store = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

// The first words children learn to read by sight. No color or number words: those would give it away.
const WORDS = ['the', 'and', 'see', 'you', 'can', 'we', 'like', 'look', 'my', 'go', 'is', 'said', 'big', 'play', 'here', 'come', 'to', 'up', 'me', 'run', 'jump', 'not', 'help', 'was', 'she', 'he', 'they', 'have', 'with', 'this'];
// A normal American voice. The list of an iPad or Mac can start with joke voices (bells, a robot, a whisper).
const JOKE_VOICES = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|deranged|hysterical|fred|junior|kathy|ralph|eddy|flo\b|grandma|grandpa|reed|rocko|sandy|shelley/i;
function pickVoice(voices) {
  const score = v => (JOKE_VOICES.test(v.name) ? 0 : 8) + (/^en[-_]US/i.test(v.lang) ? 4 : 0) + (v.default ? 2 : 0) + (/samantha/i.test(v.name) ? 1 : 0);
  return voices.reduce((a, v) => score(v) > score(a) ? v : a);
}
function say(word) {
  try {
    // only voices that live on the device: nothing is sent anywhere
    const voices = speechSynthesis.getVoices().filter(v => v.localService && v.lang.startsWith('en'));
    if (!voices.length) return;
    const u = new SpeechSynthesisUtterance(word); u.voice = pickVoice(voices); u.lang = u.voice.lang; u.rate = 0.8;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch (e) {}
}
const shuffled = a => a.map(v => [Math.random(), v]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
// What the color buttons show, and what a space of that color shows.
function numberLabels(n) {
  if (level.number === 1) {
    const totals = shuffled(Array.from({ length: Math.max(8, n) }, (_, i) => i + 3)).slice(0, n).sort((a, b) => a - b);
    return { keys: totals, on: i => { const a = 1 + Math.floor(Math.random() * (totals[i] - 1)); return `${a}+${totals[i] - a}`; } };
  }
  if (level.number === 2) { const w = shuffled(WORDS).slice(0, n); return { keys: w, on: i => w[i] }; }
  return { keys: Array.from({ length: n }, (_, i) => i + 1), on: i => String(i + 1) };
}

async function startNumbers() {
  game.kind = 'number';
  const targets = numberTargets(), wide = level.number ? 1.8 : 1;
  const dist = distanceMap(wide);
  // the most inside point of each target region is where its number goes
  const best = new Map([...targets.keys()].map(id => [id, { d: 0, i: 0 }]));
  const L = state.labels;
  for (let i = 0; i < L.length; i++) { const b = best.get(L[i]); if (b && dist[i] > b.d) { b.d = dist[i]; b.i = i; } }
  const palette = [...new Set([...targets.values()].filter(c => c !== BLANK))];
  // how much of each space was colored in earlier
  const paintData = pctx.getImageData(0, 0, SIZE, SIZE).data, tot = new Map(), got = new Map();
  for (let i = 0; i < L.length; i++) {
    const id = L[i]; if (!targets.has(id)) continue;
    tot.set(id, (tot.get(id) || 0) + 1);
    if (paintData[i * 4 + 3] > 40) got.set(id, (got.get(id) || 0) + 1);
  }
  game.items = [];
  for (const [id, color] of targets) {
    const b = best.get(id), x = b.i % SIZE, y = (b.i / SIZE) | 0;
    const item = { id, color, x, y, room: b.d, done: color === BLANK };
    if (!item.done && (got.get(id) || 0) >= NUM_DONE * tot.get(id)) item.done = true;
    game.items.push(item);
  }
  // regions too small to hold a readable number are colored for the child
  const left = game.items.filter(it => !it.done).sort((a, b) => b.room - a.room);
  const minRoom = Math.min(12 * cssK(), left.length ? left[Math.min(left.length, 5) - 1].room : 0);
  for (const it of game.items) if (!it.done && it.room < minRoom) { paintRegion(it.id, it.color); it.done = true; }
  game.palette = palette;
  const labels = numberLabels(palette.length);
  for (const it of game.items) if (!it.done) it.text = labels.on(palette.indexOf(it.color));
  buildPalette(palette, labels.keys);
  state.color = palette.find(c => game.items.some(it => !it.done && it.color === c)) || palette[0];
  setControls('number');
  drawNumbers();
  if (game.items.every(it => it.done)) scheduleSave();
}

function paintRegion(id, color) {
  const m = regionMask(id);
  const layer = canvas(m.w, m.h), c = layer.getContext('2d');
  c.drawImage(m.canvas, 0, 0); c.globalCompositeOperation = 'source-in';
  c.fillStyle = color; c.fillRect(0, 0, m.w, m.h);
  pctx.drawImage(layer, m.x, m.y); layer.width = 0;
}

function drawNumbers() {
  if (game.kind !== 'number') return;
  document.querySelectorAll('.numbered .swatch').forEach(b => b.classList.toggle('finished', !game.items.some(it => !it.done && it.color === b.dataset.color)));
  fctx.clearRect(0, 0, SIZE, SIZE);
  const k = cssK();
  // faint tint shows where the selected color goes (not with sums and words: working it out is the game)
  for (const it of game.items) {
    if (level.number || it.done || it.color !== state.color) continue;
    const m = regionMask(it.id);
    const layer = canvas(m.w, m.h), c = layer.getContext('2d');
    c.drawImage(m.canvas, 0, 0); c.globalCompositeOperation = 'source-in';
    c.fillStyle = it.color; c.globalAlpha = 0.28; c.fillRect(0, 0, m.w, m.h);
    fctx.drawImage(layer, m.x, m.y); layer.width = 0;
  }
  fctx.textAlign = 'center'; fctx.textBaseline = 'middle';
  for (const it of game.items) {
    if (it.done) continue;
    const r = Math.min(it.room * 0.8, 22 * k), sel = !!level.number || it.color === state.color, half = level.number ? r * 1.7 : r;
    fctx.beginPath(); fctx.moveTo(it.x - half + r, it.y - r); fctx.arcTo(it.x + half, it.y - r, it.x + half, it.y, r); fctx.arcTo(it.x + half, it.y + r, it.x, it.y + r, r);
    fctx.arcTo(it.x - half, it.y + r, it.x - half, it.y, r); fctx.arcTo(it.x - half, it.y - r, it.x, it.y - r, r); fctx.closePath();
    fctx.fillStyle = sel ? '#fff' : 'rgba(255,255,255,.85)'; fctx.fill();
    fctx.lineWidth = Math.max(2, r * 0.14); fctx.strokeStyle = level.number ? '#888' : it.color; fctx.stroke();
    fctx.fillStyle = '#333'; fctx.font = `800 ${Math.round(r * 1.15)}px ui-rounded, system-ui, sans-serif`;
    fctx.fillText(it.text, it.x, it.y + r * 0.05, half * 1.75);
  }
}

// Color by number: the child colors each space in with a brush (it stays inside that space).
function numberDown(p, pointerId) {
  const id = regionAt(p.x, p.y);
  const it = game.items.find(x => x.id === id && !x.done);
  if (!it) return;
  if (it.color !== state.color) {
    const sw = document.querySelector(`.swatch[data-color="${state.color}"]`);
    if (sw) { sw.classList.remove('nope'); void sw.offsetWidth; sw.classList.add('nope'); }
    pop(200);
    return;
  }
  const space = state.regions[id];      // a bigger brush for a big space, so it does not get boring
  game.painting = it; game.checked = performance.now();
  board.setPointerCapture(pointerId);
  beginStroke(p.x, p.y, pointerId, { tool: 'marker', width: clamp(Math.sqrt(space.count) * 0.17, NUM_BRUSH, 170), clip: regionMask(id) });
}
// Share of a space that has paint on it.
function coverage(id) {
  const r = state.regions[id], w = r.x1 - r.x0 + 1, h = r.y1 - r.y0 + 1;
  const d = pctx.getImageData(r.x0, r.y0, w, h).data, L = state.labels;
  let n = 0, tot = 0;
  for (let y = 0; y < h; y++) {
    let p = (y + r.y0) * SIZE + r.x0, q = y * w * 4 + 3;
    for (let x = 0; x < w; x++, p++, q += 4) if (L[p] === id) { tot++; if (d[q] > 40) n++; }
  }
  return tot ? n / tot : 1;
}
// Once most of the space is colored, finish it off and move on.
function numberCheck(force) {
  const it = game.painting;
  if (!it || it.done) return;
  const now = performance.now();
  if (!force && now - game.checked < 300) return;
  game.checked = now;
  if (coverage(it.id) < NUM_DONE) return;
  const last = stroke.last;
  if (stroke.active) endStroke();
  game.painting = null;
  numberDone(it, last);
}
function numberDone(it, p) {
  it.done = true;
  fillAt(p.x, p.y, it.id);
  drawNumbers();
  const run = game.run;
  if (game.items.every(x => x.done)) { setTimeout(() => { if (run === game.run) celebrate(); }, 350); return; }
  // when one color is finished, move on to the next one
  if (!game.items.some(x => !x.done && x.color === state.color)) {
    const next = game.palette.find(c => game.items.some(x => !x.done && x.color === c));
    const finished = state.color;
    if (next) setTimeout(() => { if (run !== game.run || state.color !== finished) return; state.color = next; refreshToolbar(); drawNumbers(); }, 400);
  }
}

// ----- connect the dots -----
async function startDots() {
  game.kind = 'dots';
  game.dots = ((EXTRAS[state.pic.id] || {}).dots || []).map(([x, y]) => ({ x: x * U, y: y * U }));
  const run = game.run, done = await db.get('paint', `${saveKey(state.pic.id)}:done`);
  if (run !== game.run) return;
  if (done) return finishDots(false);
  cancelAnimationFrame(game.raf);
  game.next = 1; game.pointer = null; game.trail = null; game.moved = performance.now();
  lines.style.opacity = 0.12;
  setControls('dots');
  const loop = t => { drawDots(t); game.raf = requestAnimationFrame(loop); };
  game.raf = requestAnimationFrame(loop);
}

function drawDots(t = 0) {
  const k = cssK(), d = game.dots, step = [1, 2, 5, 10][level.dots];
  // only the easy level points at the next dot right away; the others wait until the child is stuck
  const hint = !level.dots || game.next === 1 || t - game.moved > 7000;
  fctx.clearRect(0, 0, SIZE, SIZE);
  fctx.lineCap = 'round'; fctx.lineJoin = 'round';
  fctx.strokeStyle = '#222'; fctx.lineWidth = 5 * k;
  fctx.beginPath();
  for (let i = 0; i < game.next && i < d.length; i++) i ? fctx.lineTo(d[i].x, d[i].y) : fctx.moveTo(d[i].x, d[i].y);
  if (game.next > d.length) fctx.closePath();
  fctx.stroke();
  if (game.trail && game.next <= d.length) {   // finger dragging from the last dot
    const a = d[game.next - 1];
    fctx.save(); fctx.setLineDash([4 * k, 6 * k]); fctx.strokeStyle = '#999';
    fctx.beginPath(); fctx.moveTo(a.x, a.y); fctx.lineTo(game.trail.x, game.trail.y); fctx.stroke(); fctx.restore();
  }
  fctx.textAlign = 'center'; fctx.textBaseline = 'middle';
  d.forEach((p, i) => {
    const isNext = i === game.next && hint;
    const r = (isNext ? 11 + Math.sin(t / 180) * 2.5 : 8) * k;
    if (isNext) { fctx.beginPath(); fctx.arc(p.x, p.y, r * 1.9, 0, Math.PI * 2); fctx.fillStyle = 'rgba(124,77,255,.18)'; fctx.fill(); }
    fctx.beginPath(); fctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    fctx.fillStyle = i < game.next ? '#7c4dff' : isNext ? '#ff9800' : '#fff'; fctx.fill();
    fctx.lineWidth = 2.5 * k; fctx.strokeStyle = '#222'; fctx.stroke();
    fctx.font = `800 ${Math.round(15 * k)}px ui-rounded, system-ui, sans-serif`;
    fctx.lineWidth = 4 * k; fctx.strokeStyle = '#fff';
    const lx = p.x + 17 * k, ly = p.y - 15 * k;
    fctx.strokeText((i + 1) * step, lx, ly); fctx.fillStyle = '#222'; fctx.fillText((i + 1) * step, lx, ly);
  });
}

function dotsHit(p) {
  if (game.next >= game.dots.length) return false;
  const q = game.dots[game.next], k = cssK();
  if (Math.hypot(p.x - q.x, p.y - q.y) > 30 * k) return false;
  game.next++; game.moved = performance.now();
  pop(400 + game.next * 30);
  if (game.next >= game.dots.length) { game.next = game.dots.length + 1; const run = game.run; setTimeout(() => { if (run === game.run) finishDots(true); }, 250); }
  return true;
}
function dotsDown(p, pointerId) {
  if (game.next > game.dots.length) return;
  game.pointer = pointerId; board.setPointerCapture(pointerId);
  // touching the first dot (or any dot already reached) just starts a drag
  dotsHit(p);
}
function dotsMove(p) {
  if (game.next > game.dots.length) { game.trail = null; return; }
  game.trail = p;
  dotsHit(p);
}

async function finishDots(animate) {
  const run = game.run;
  game.trail = null;
  db.put('paint', `${saveKey(state.pic.id)}:done`, true);
  cancelAnimationFrame(game.raf);
  game.next = game.dots.length + 1;
  if (animate) {
    drawDots();
    const t0 = performance.now();
    await new Promise(res => {
      const step = now => {
        const k = Math.min(1, (now - t0) / 700);
        if (run !== game.run) { res(); return; }
        lines.style.opacity = 0.12 + 0.88 * k; fx.style.opacity = 1 - k;
        k < 1 ? requestAnimationFrame(step) : res();
      };
      requestAnimationFrame(step);
    });
    if (run !== game.run) return;
    fctx.clearRect(0, 0, SIZE, SIZE); fx.style.opacity = 1;
    celebrate();
  } else { fctx.clearRect(0, 0, SIZE, SIZE); lines.style.opacity = 1; }
  // now it is a normal coloring page
  game.kind = null;
  state.tool = 'fill';
  setControls('color');
}

// ----- scratch and reveal -----
const SCRATCH_DONE = 0.72;
async function startScratch() {
  game.kind = 'scratch';
  const run = game.run, r = await db.read('paint', `${saveKey(state.pic.id)}:done`), done = r.ok ? r.value : state.had;   // only a revealed picture gets saved
  if (run !== game.run) return;
  if (done) { endScratch(); return; }
  pctx.clearRect(0, 0, SIZE, SIZE);
  colorIn();
  drawCover();
  cover.style.display = 'block'; cover.style.opacity = 1;
  game.pointer = null; game.last = null; game.checked = 0;
  setControls('none');
}
function hideCover() { cover.style.display = 'none'; cover.style.opacity = 1; cover.width = cover.height = 1; }
function drawCover() {
  cover.width = cover.height = SIZE;
  cctx.globalCompositeOperation = 'source-over';
  const g = cctx.createLinearGradient(0, 0, SIZE, SIZE);
  g.addColorStop(0, '#2b1055'); g.addColorStop(1, '#1a2a6c');
  cctx.fillStyle = g; cctx.fillRect(0, 0, SIZE, SIZE);
  const cols = ['#ffd54f', '#f48fb1', '#80deea', '#c5e1a5', '#ffffff'];
  for (let i = 0; i < 90; i++) {
    const x = rand(0, SIZE), y = rand(0, SIZE), r = rand(6, 22);
    cctx.globalAlpha = rand(0.35, 0.8); cctx.fillStyle = cols[i % cols.length];
    cctx.beginPath();
    for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r; cctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    cctx.fill();
  }
  cctx.globalAlpha = 1;
}
function scratchDown(p, pointerId) {
  if (game.kind !== 'scratch') return;
  game.pointer = pointerId; board.setPointerCapture(pointerId);
  game.last = p; scratchTo(p);
}
function scratchTo(p) {
  if (game.kind !== 'scratch' || !game.last) return;
  cctx.globalCompositeOperation = 'destination-out';
  cctx.lineCap = 'round'; cctx.lineWidth = 96;
  cctx.beginPath(); cctx.moveTo(game.last.x, game.last.y); cctx.lineTo(p.x + 0.01, p.y); cctx.stroke();
  cctx.globalCompositeOperation = 'source-over';
  if (Math.hypot(p.x - game.last.x, p.y - game.last.y) > 60 && Math.random() < 0.25) pop(rand(700, 1100));
  game.last = p;
  scratchCheck(false);
}
const tiny = canvas(48, 48), tctx = tiny.getContext('2d', { willReadFrequently: true });
function scratchCheck(force) {
  if (game.kind !== 'scratch') return;
  const now = performance.now();
  if (!force && now - game.checked < 300) return;
  game.checked = now;
  tctx.clearRect(0, 0, 48, 48); tctx.drawImage(cover, 0, 0, 48, 48);
  const d = tctx.getImageData(0, 0, 48, 48).data;
  let clear = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 128) clear++;
  if (clear / (48 * 48) >= SCRATCH_DONE) finishScratch();
}
function finishScratch() {
  game.kind = 'revealing'; game.pointer = null;
  const run = game.run, t0 = performance.now();
  const step = now => {
    if (run !== game.run) return;
    const k = Math.min(1, (now - t0) / 700);
    cover.style.opacity = 1 - k;
    if (k < 1) { requestAnimationFrame(step); return; }
    db.put('paint', `${saveKey(state.pic.id)}:done`, true);
    endScratch(); scheduleSave(); celebrate();
  };
  requestAnimationFrame(step);
}
// after the reveal it is a normal coloring page
function endScratch() {
  hideCover();
  game.kind = null; state.tool = 'fill';
  setControls('color');
}

// ----- puzzle -----
const LAYOUTS = { 4: [2, 2], 6: [3, 2], 9: [3, 3] };
let pieceCount = 6;
try { pieceCount = +localStorage.getItem('colorfun-pieces') || 6; } catch (e) {}
if (!LAYOUTS[pieceCount]) pieceCount = 6;
// The puzzle uses the child's own coloring of the picture if there is one, otherwise a colored-in version.
async function startPuzzle() {
  game.kind = 'puzzle';
  const pic = state.pic, run = game.run;
  const { bmp } = await savedPicture(pic.id), ownStickers = await db.get('paint', `${pic.id}:stickers`);
  if (run !== game.run) return;
  pctx.clearRect(0, 0, SIZE, SIZE);
  if (bmp) { pctx.drawImage(bmp, 0, 0, SIZE, SIZE); bmp.close(); } else colorIn();
  try { state.stickers = ownStickers ? JSON.parse(ownStickers) : []; } catch (e) { state.stickers = []; }
  const whole = composite(1024); game.url = whole.toDataURL('image/jpeg', 0.9); whole.width = 0;
  state.stickers = []; renderStickers();
  setControls('puzzle');
  shufflePuzzle();
}
function shufflePuzzle() {
  const [cols, rows] = LAYOUTS[pieceCount], w = 1 / cols, h = 1 / rows;
  const layer = $('#puzzle'); layer.innerHTML = '';
  paint.style.opacity = 0.15; lines.style.opacity = 0.2;
  fctx.clearRect(0, 0, SIZE, SIZE);
  game.pieces = []; game.z = 10;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const pc = el('div', 'piece');
    const pz = { el: pc, tx: c * w, ty: r * h, w, h, x: 0, y: 0, placed: false };
    pc.style.width = w * 100 + '%'; pc.style.height = h * 100 + '%';
    pc.style.backgroundImage = `url(${game.url})`;
    pc.style.backgroundSize = `${cols * 100}% ${rows * 100}%`;
    pc.style.backgroundPosition = `${cols > 1 ? c / (cols - 1) * 100 : 0}% ${rows > 1 ? r / (rows - 1) * 100 : 0}%`;
    for (let tries = 0; tries < 30; tries++) {
      pz.x = rand(0, 1 - w); pz.y = rand(0, 1 - h);
      if (Math.hypot(pz.x - pz.tx, pz.y - pz.ty) > 0.6 * Math.min(w, h)) break;
    }
    placePiece(pz); dragPiece(pz);
    layer.append(pc); game.pieces.push(pz);
  }
}
function placePiece(pz) { pz.el.style.left = pz.x * 100 + '%'; pz.el.style.top = pz.y * 100 + '%'; }
function dragPiece(pz) {
  let grab = null;
  const at = e => { const r = board.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
  pz.el.addEventListener('pointerdown', e => {
    if (pz.placed || grab) return;
    e.preventDefault(); e.stopPropagation();
    pz.el.setPointerCapture(e.pointerId);
    const p = at(e); grab = { id: e.pointerId, dx: p.x - pz.x, dy: p.y - pz.y };
    pz.el.style.zIndex = ++game.z; pz.el.classList.add('lift'); pop(500);
  });
  pz.el.addEventListener('pointermove', e => {
    if (!grab || e.pointerId !== grab.id) return;
    e.stopPropagation();
    const p = at(e);
    pz.x = clamp(p.x - grab.dx, -pz.w * 0.4, 1 - pz.w * 0.6); pz.y = clamp(p.y - grab.dy, -pz.h * 0.4, 1 - pz.h * 0.6);
    placePiece(pz);
  });
  const drop = e => {
    if (!grab || e.pointerId !== grab.id) return;
    grab = null; pz.el.classList.remove('lift');
    if (Math.hypot(pz.x - pz.tx, pz.y - pz.ty) < 0.35 * Math.min(pz.w, pz.h)) {
      pz.x = pz.tx; pz.y = pz.ty; pz.placed = true; placePiece(pz);
      pz.el.classList.add('placed'); pz.el.style.zIndex = 1; pop(880);
      if (game.pieces.every(q => q.placed)) { const run = game.run; setTimeout(() => { if (run === game.run) finishPuzzle(); }, 350); }
    }
  };
  ['pointerup', 'pointercancel'].forEach(t => pz.el.addEventListener(t, drop));
}
function finishPuzzle() {
  if (game.kind !== 'puzzle') return;
  paint.style.opacity = 1; lines.style.opacity = 1;
  $('#puzzle').innerHTML = '';
  celebrate();
}

// ----- look and find: things hide in the picture, painted almost like the place they hide in -----
async function startFind() {
  game.kind = 'find';
  const pic = state.pic, run = game.run;
  const { bmp } = await savedPicture(pic.id);         // the child's own coloring, if there is one
  if (run !== game.run) return;
  pctx.clearRect(0, 0, SIZE, SIZE);
  colorIn();
  if (bmp) { pctx.drawImage(bmp, 0, 0, SIZE, SIZE); bmp.close(); }
  const data = pctx.getImageData(0, 0, SIZE, SIZE).data;
  game.spots = hide({
    dist: distanceMap(), labels: state.labels, edge: edgeRegions(), size: SIZE, level: level.find,
    colorAt: (x, y) => { const j = (y * SIZE + x) * 4, a = data[j + 3] / 255; return [0, 1, 2].map(q => data[j + q] * a + 255 * (1 - a)); },
  });
  game.hint = null;
  setControls('find'); buildFindBar(); drawFind();
}
function buildFindBar() {
  const bar = $('#colors'), wanted = game.spots.filter(s => s.wanted); bar.innerHTML = ''; bar.className = 'bar colors finding';
  bar.style.setProperty('--n', wanted.length > 6 ? Math.ceil(wanted.length / 2) : wanted.length);
  for (const s of wanted) {
    const b = el('button', 'thing' + (s.found ? ' found' : ''), thingSvg(s.name)); b.setAttribute('aria-label', s.name);
    b.onclick = () => { if (!s.found) showHint(s); };     // stuck? tap what you are looking for
    s.button = b; bar.append(b);
  }
}
function drawFind() {
  fctx.clearRect(0, 0, SIZE, SIZE);
  for (const s of game.spots) drawThing(fctx, s, U, FIND_LEVELS[level.find].tone);
  if (game.hint) {
    fctx.save(); fctx.globalAlpha = game.hint.a; fctx.lineWidth = 12; fctx.setLineDash([30, 22]); fctx.strokeStyle = '#7c4dff';
    fctx.beginPath(); fctx.arc(game.hint.x, game.hint.y, 190, 0, Math.PI * 2); fctx.stroke(); fctx.restore();
  }
}
function animate(ms, draw) {      // calls draw(0..1) until done, unless the game stops first
  const run = game.run, t0 = performance.now();
  const step = now => { if (run !== game.run) return; const k = Math.min(1, (now - t0) / ms); draw(k); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
// a wide circle somewhere around it: near, but the child still has to look
function showHint(s) {
  pop(500);
  const a = rand(0, Math.PI * 2), r = rand(40, 120), at = { x: clamp(s.x + Math.cos(a) * r, 0, SIZE), y: clamp(s.y + Math.sin(a) * r, 0, SIZE), a: 0 };
  game.hint = at;
  animate(2600, k => { if (game.hint !== at) return; at.a = Math.min(1, 4 * k, 4 * (1 - k)); if (k === 1) game.hint = null; drawFind(); });
}
function findDown(p) {
  const reach = s => Math.max(s.size * U * 0.62, 26 * cssK());
  const s = game.spots.filter(q => !q.found).map(q => [Math.hypot(q.x - p.x, q.y - p.y) - reach(q), q]).filter(q => q[0] <= 0).sort((a, b) => a[0] - b[0]).map(q => q[1])[0];
  if (!s) return;
  if (!s.wanted) { pop(200); animate(350, k => { s.pop = 1 + 0.25 * Math.sin(k * Math.PI * 3) * (1 - k); drawFind(); }); return; }   // not on the list
  s.found = true; s.button.classList.add('found'); game.hint = null;
  const left = game.spots.filter(q => q.wanted && !q.found).length;
  pop(900 - left * 40);
  animate(450, k => { s.pop = Math.max(1, 34 / s.size * 2) * (1 + 0.7 * Math.sin(k * Math.PI)); drawFind(); if (k === 1 && !left) celebrate(); });
}

// ----- monster and robot maker: choose parts, then color it like any other picture -----
// What the child made is kept in a list, { id, parts, building }, newest first. Robots also carry type: 'robot';
// an entry without a type is a monster, as they have always been saved.
const MAKERS = {
  monster: { title: 'Monster', list: 'monster-list', parts: PARTS, svg: monsterSvg, random: randomMonster, button: (key, i, m) => partSvg(key, i, m.parts.body),
    sample: { body: 0, eyes: 0, mouth: 0, top: 1, arms: 0, legs: 0, tummy: 1 }, none: ['top', 'tummy'], first: 'body' },      // none: choice 0 is "nothing"
  robot: { title: 'Robot', list: 'robot-list', parts: ROBOT_PARTS, svg: robotSvg, random: randomRobot, button: robotPartSvg,
    sample: { head: 0, eyes: 0, mouth: 1, top: 0, body: 0, panel: 2, arms: 1, legs: 0 }, none: [], first: 'head', type: 'robot' },
};
const kindOf = m => MAKERS[m.type] ? m.type : 'monster', makerOf = m => MAKERS[kindOf(m)];
// null when a list could not be read: then it is not saved either
const loadList = async name => { const r = await db.read('paint', name); try { return r.ok ? JSON.parse(r.value || '[]') : null; } catch (e) { return null; } };
let listJob = Promise.resolve();       // changes to the lists wait for each other
const changeList = (name, fn) => listJob = listJob.then(async () => { const list = await loadList(name), next = list && fn(list); if (next) await db.put('paint', name, JSON.stringify(next)); return !!list; });
const listNow = name => listJob.then(() => loadList(name));      // with every change that is still on its way
const keepIn = (name, m, entry) => changeList(name, list => m.gone ? null : list.some(q => q.id === m.id) ? list.map(q => q.id === m.id ? entry : q) : [entry, ...list]);
const madePic = m => ({ id: m.id, title: makerOf(m).title, svg: makerOf(m).svg(m.parts), made: m });
async function renderShelf(grid) {
  const kind = mode, maker = MAKERS[kind], list = await listNow(maker.list) || [];
  if (mode !== kind) return;
  grid.innerHTML = '';
  const add = el('button', 'tile', `<div class="thumb plus">${maker.svg(maker.sample)}<b>+</b></div>`);
  add.setAttribute('aria-label', `New ${kind}`); add.onclick = async () => {
    if (add.disabled) return; add.disabled = true;
    const me = opening, here = () => mode === kind && me === opening, m = { id: `${kind}-${Date.now()}`, parts: maker.random(), building: true };   // this id when the list cannot be read
    if (maker.type) m.type = maker.type;
    await changeList(maker.list, now => { if (!here()) return null; m.id = `${kind}-${1 + now.reduce((n, q) => Math.max(n, +q.id.slice(kind.length + 1)), 0)}`; return [m, ...now]; });
    if (!here()) return;              // the child has already gone somewhere else
    pop(700); openMade(m);
  };
  grid.append(add);
  for (const m of list) {
    const t = el('button', 'tile'), th = el('div', 'thumb', maker.svg(m.parts));
    t.setAttribute('aria-label', maker.title); t.append(th); t.onclick = () => openMade(m); grid.append(t);
    const key = `${kind}:${m.id}`;
    if (!m.building) Promise.resolve(saving.get(key)).then(() => db.get('thumbs', key)).then(url => { if (url) th.innerHTML = `<img src="${url}" alt="">`; });
  }
}
async function openMade(m) {
  currentPack = null;
  await openPicture(madePic(m));
  if (m.building && state.pic.made === m && state.ready) startBuilder();
}
const keepMade = m => { const entry = { id: m.id, parts: m.parts, building: m.building }; if (m.type) entry.type = m.type; return keepIn(makerOf(m).list, m, entry); };
const partTab = Object.fromEntries(Object.entries(MAKERS).map(([kind, q]) => [kind, q.first]));
function startBuilder() {
  const m = state.pic.made;
  game.kind = 'builder'; m.building = true; keepMade(m);
  setControls('builder'); drawBuilder(); showMade();
}
function drawBuilder() {
  const m = state.pic.made, kind = kindOf(m), maker = MAKERS[kind], bar = $('#levels'), choices = $('#colors');
  bar.innerHTML = ''; bar.className = 'bar levels builder'; bar.style.setProperty('--n', maker.parts.length + 2);
  const button = (parent, cls, html, name, fn) => { const b = el('button', cls, html); b.setAttribute('aria-label', name); b.onclick = () => { if (state.ready) fn(); }; parent.append(b); };
  button(bar, 'tool dice', '🎲', 'surprise', () => { m.parts = maker.random(); pop(760); changed(); });
  for (const { key } of maker.parts) button(bar, 'tool part' + (key === partTab[kind] ? ' sel' : ''), maker.button(key, Math.max(maker.none.includes(key) ? 1 : 0, m.parts[key]), m), key, () => { partTab[kind] = key; pop(600); drawBuilder(); });
  button(bar, 'tool go', '🎨', 'color it', async () => {
    const me = opening, key = saveKey(m.id);
    m.building = false; pop(880);
    await saving.get(key); await db.del('thumbs', key);      // the small picture of how it looked before
    await keepMade(m);
    if (me === opening) openPicture(madePic(m));
  });
  const tab = partTab[kind];
  choices.innerHTML = ''; choices.className = 'bar colors choices';
  for (let i = 0; i < maker.parts.find(q => q.key === tab).n; i++) button(choices, 'thing' + (i === m.parts[tab] ? ' sel' : ''), maker.button(tab, i, m), `${tab} ${i + 1}`, () => { m.parts[tab] = i; pop(500 + i * 60); changed(); });
  function changed() { keepMade(m); drawBuilder(); showMade(true); }
  layoutBoard();
}
// while choosing, it is shown as a plain drawing on top of the empty page
function showMade(jump) {
  lctx.clearRect(0, 0, SIZE, SIZE);
  const m = state.pic.made;
  $('#puzzle').innerHTML = `<div class="made${jump ? ' jump' : ''}">${makerOf(m).svg(m.parts)}</div>`;
}
const removeMade = () => removeEntry(state.pic.made, makerOf(state.pic.made).list);
async function removeEntry(m, name) {
  const key = saveKey(m.id), me = opening; m.gone = true; if (tracing && tracing.id === m.id) dropPhoto();
  clearTimeout(state.saveTimer); state.saveTimer = 0;
  if (await changeList(name, list => list.filter(q => q.id !== m.id))) {
    await saving.get(key); await saving.get(state.slot);
    for (const k of name === DRAWINGS ? [key, `${key}:stickers`, `${key}:ink`] : [key, `${key}:stickers`]) await db.del('paint', k);
    await db.del('thumbs', key);
  }
  if (me === opening) { pop(250); $('#backBtn').click(); }
}

// ----- learn to draw: a lesson shows a few lines at a time, the child draws them; or the child traces a photo -----
// The list holds { id, subject or photo: true, step, help, done }. The lines are saved as `learn:<id>:ink`, the colors
// that come later as `learn:<id>`, like any picture. A photo is never saved, it only stays in memory (tracing).
const DRAWINGS = 'drawing-list';
const lessonOf = d => LESSONS.find(l => l.id === d.subject);
const keepDrawing = ({ id, subject, photo, step, help, done, ...d }) => keepIn(DRAWINGS, { id, gone: d.gone }, { id, subject, photo, step, help, done });
// Puts a new drawing on the shelf; when the list cannot be read right now, tries again a little later.
const addDrawing = (d, tries = 5) => { d.kept = true; return keepDrawing(d).then(ok => { if (ok || d.gone) return; d.kept = false; if (tries) setTimeout(() => { if (!d.kept && !d.gone) addDrawing(d, tries - 1); }, 1500); }); };
const dropPhoto = () => { if (tracing) tracing.picture.width = 0; tracing = null; };
const drawingPic = (d, ink) => ({ id: d.id, title: 'Drawing', drawing: d, ink });
let fromGallery = false, tracing = null;
let help = 'trace'; try { if (localStorage.getItem('colorfun-help') === 'copy') help = 'copy'; } catch (e) {}
const ICONS = {
  trace: '<svg viewBox="0 0 100 100" fill="none" stroke-linecap="round"><circle cx="46" cy="54" r="34" stroke="#9575cd" stroke-width="9" stroke-dasharray="2 16"/><path d="M46 20A34 34 0 0 1 80 54" stroke="#ff6d00" stroke-width="10"/><path d="M80 54L84 38L95 27L99 31L94 48Z" fill="#ffca28" stroke="#5d4037" stroke-width="3"/></svg>',
  copy: '<svg viewBox="0 0 100 100" fill="none" stroke-linecap="round"><rect x="36" y="22" width="58" height="70" rx="8" fill="#fff" stroke="#9575cd" stroke-width="7"/><path d="M84 60A19 19 0 1 1 65 41" stroke="#ff6d00" stroke-width="8"/><rect x="5" y="6" width="40" height="40" rx="7" fill="#fff3e0" stroke="#5d4037" stroke-width="5"/><circle cx="25" cy="26" r="11" stroke="#333" stroke-width="6"/></svg>',
  next: '<svg viewBox="0 0 100 100"><path d="M24 50H74M50 22L78 50L50 78" fill="none" stroke="#fff" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  before: '<svg viewBox="0 0 100 100"><path d="M76 50H28M50 24L24 50L50 76" fill="none" stroke="#7c4dff" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  photo: '<svg viewBox="0 0 1000 1000"><rect x="120" y="190" width="760" height="620" rx="60" fill="#fff" stroke="#8d6e63" stroke-width="46"/><rect x="190" y="260" width="620" height="480" rx="20" fill="#b3e5fc"/><circle cx="330" cy="390" r="62" fill="#ffd54f"/><path d="M190 740V650L380 480L520 620L640 520L810 690V740Z" fill="#81c784"/><path d="M600 860L640 730L880 490L970 580L730 820Z" fill="#ffca28" stroke="#5d4037" stroke-width="22" stroke-linejoin="round"/><path d="M600 860L640 730L730 820Z" fill="#ffe0b2" stroke="#5d4037" stroke-width="22" stroke-linejoin="round"/></svg>',
  gallery: '<svg viewBox="0 0 1000 1000"><g fill="#fff" stroke="#b39ddb" stroke-width="26"><rect x="250" y="130" width="600" height="600" rx="40" transform="rotate(9 550 430)"/><rect x="190" y="190" width="600" height="600" rx="40"/></g><path d="M330 610C260 430 420 300 500 420C580 300 740 430 660 610C600 700 400 700 330 610Z" fill="none" stroke="#ec407a" stroke-width="30"/><circle cx="430" cy="520" r="24" fill="#333"/><circle cx="560" cy="520" r="24" fill="#333"/><path d="M430 600Q495 660 560 600" fill="none" stroke="#333" stroke-width="22" stroke-linecap="round"/></svg>',
};
function renderLessons(grid) {
  const own = el('div', 'own-row'); grid.append(own);
  const tile = (html, name, fn, cls = '') => { const t = el('button', `tile ${cls}`, `<div class="thumb">${html}</div>`); t.setAttribute('aria-label', name); t.onclick = fn; (cls === 'own' ? own : grid).append(t); return t; };
  tile(ICONS.photo, 'Draw a photo', () => $('#photoInput').click(), 'own');
  const all = tile(ICONS.gallery, 'My drawings', () => { pop(620); openGallery(); }, 'own'); all.disabled = true;
  listNow(DRAWINGS).then(list => { all.disabled = !(list && list.length); });
  for (const level of [0, 1, 2]) {
    grid.append(el('div', `level-row level-${level}`, '<i></i>'.repeat(level + 1)));
    for (const l of LESSONS) if (levelOf(l) === level) tile(stepSvg(l, l.steps.length, false), l.title, () => newDrawing(l.id), `lesson level-${level}`).append(el('div', 'steps', '<i></i>'.repeat(l.steps.length)));
  }
}
async function openGallery(back = false) {
  const me = ++opening, top = back ? $('#pack').scrollTop : 0, grid = $('#picGrid'), list = await listNow(DRAWINGS) || [];
  if (me !== opening || mode !== 'learn') return;
  currentPack = null; fromGallery = true;
  if (!list.length) { renderHome(); show('home'); return; }
  $('#packTitle').textContent = '✏️'; $('#packMode').textContent = ''; grid.innerHTML = '';
  for (const d of list) {
    const t = el('button', 'tile'), th = el('div', 'thumb'), key = `learn:${d.id}`; t.setAttribute('aria-label', 'Drawing');
    if (!d.done) t.append(el('b', 'badge', '✏️'));
    t.append(th); t.onclick = () => openDrawing({ ...d, kept: true }); grid.append(t);
    Promise.all([saving.get(key), saving.get(`${key}:ink`)]).then(() => db.get('thumbs', key)).then(url => { if (url) th.innerHTML = `<img src="${url}" alt="">`; else if (d.subject && lessonOf(d)) th.innerHTML = stepSvg(lessonOf(d), d.step, false); });
  }
  show('pack'); $('#pack').scrollTop = top;
}
// a name that was never used before, so nothing of an older drawing can turn up in a new one
const newDrawing = (subject, more) => { pop(620); fromGallery = false; return openDrawing({ id: `drawing-${Date.now()}`, subject, step: 1, help, ...more }); };
function openDrawing(d) { currentPack = null; return openPicture(drawingPic(d)); }
// Lines of a finished drawing become its outline. True when they are saved but cannot be read now.
async function loadInk(pic, still) {
  if (!pic.drawing.done) { setSpaces(labelBuf.fill(0), [null]); return false; }
  let ink = pic.ink, lost = false; pic.ink = null;
  if (!ink) { const r = await savedPicture(`${saveKey(pic.id)}:ink`); ink = r.bmp; lost = !!r.failed; }
  if (!ink) ink = canvas(1, 1);
  await loadLineArt(pic, still, ink);
  if (ink.close) ink.close(); else ink.width = 0;
  return lost;
}

function startLesson() {
  game.kind = 'learn'; game.pen = 'pen';
  setControls('learn'); showLesson();
}
function penDown(p, pointerId) {
  if (game.big) { enlarge(false); return; }
  board.setPointerCapture(pointerId);
  beginStroke(p.x, p.y, pointerId, { tool: game.pen === 'pen' ? 'marker' : 'eraser', width: INK[game.pen], color: '#000000' });
}
function showLesson(play = true) {
  const d = state.pic.drawing, lesson = lessonOf(d), photo = tracing && tracing.id === d.id ? tracing.picture : null, last = !lesson || d.step >= lesson.steps.length;
  const bar = $('#levels'), side = $('#colors'), copy = d.help === 'copy' && !!(lesson || photo);
  bar.innerHTML = ''; bar.className = 'bar levels learn';
  const button = (cls, html, name, fn) => { const b = el('button', `tool ${cls}`, html); b.setAttribute('aria-label', name); b.onclick = () => { if (state.ready && state.pic.drawing === d) fn(b); }; bar.append(b); return b; };
  const setHelp = h => { d.help = help = h; store('colorfun-help', h); game.big = false; pop(640); if (d.kept) keepDrawing(d); showLesson(false); };
  if (lesson || photo) {
    button('part' + (copy ? '' : ' sel'), ICONS.trace, 'trace', () => setHelp('trace'));
    button('part' + (copy ? ' sel' : ''), ICONS.copy, 'copy', () => setHelp('copy'));
  }
  for (const [pen, icon] of [['pen', '✏️'], ['eraser', '🧽']]) button('pen' + (pen === 'pen' ? ' apart' : '') + (game.pen === pen ? ' sel' : ''), icon, pen, b => { game.pen = pen; pop(700); bar.querySelectorAll('.pen').forEach(q => q.classList.toggle('sel', q === b)); });
  const go = n => { settle(); d.step = n; if (d.kept) keepDrawing(d); pop(560 + n * 40); showLesson(); };
  if (lesson) {
    button('again apart', '🔁', 'show me again', () => { pop(600); showLesson(); });
    button('before', ICONS.before, 'step back', () => go(d.step - 1)).classList.toggle('off', d.step <= 1);
    if (d.step <= 1) bar.lastChild.disabled = true;
  } else button('again apart', '📷', 'choose a photo', () => $('#photoInput').click());
  if (last) button('go', '🎨', 'color it', finishDrawing); else button('go next', ICONS.next, 'next step', () => go(d.step + 1));

  // where the lines to draw are shown: under the page, in a card beside it, or on a big card over it
  endStep(); endStep = () => {};
  $('#under').innerHTML = ''; $('#puzzle').innerHTML = '';
  side.innerHTML = ''; side.className = 'bar colors example'; side.hidden = !copy;
  let place = $('#under');
  if (copy) {
    const card = el('button', 'card'); card.setAttribute('aria-label', 'bigger'); card.onclick = () => { if (state.ready && state.pic.drawing === d) enlarge(!game.big); }; side.append(card); place = card;
    if (game.big) { place = el('div', 'bigcard'); $('#puzzle').append(place); if (lesson) showStep(card, lesson, d.step, 'example', false); }
  }
  if (photo) { photo.className = copy ? '' : 'faded'; place.append(photo); }
  else if (lesson) endStep = showStep(place, lesson, d.step, copy ? 'example' : 'guide', play);
  layoutBoard();
}
// the example as big as the page, for drawing on real paper
function enlarge(big) { settle(); game.big = big; pop(big ? 760 : 520); showLesson(false); }
// The guide goes away and the child's own lines stay: from here on it is a picture to color.
async function finishDrawing() {
  const d = state.pic.drawing; if (d.done) return;
  settle(); flushSave();
  const ink = canvas(); ink.getContext('2d').drawImage(paint, 0, 0);
  d.done = true; if (d.kept) keepDrawing(d);
  dropPhoto(); state.tool = 'fill'; pop(880);
  const pic = drawingPic(d, ink); await openPicture(pic);
  if (state.pic === pic && state.ready) celebrate();
}
function drawAgain() { const d = state.pic.drawing; d.done = false; keepDrawing(d); openPicture(drawingPic(d)); }
// The trash can while drawing: first an empty page, and on an empty page the drawing goes away.
function startDrawingOver() {
  const d = state.pic.drawing, px = pctx.getImageData(0, 0, SIZE, SIZE).data; let empty = true;
  for (let i = 3; i < px.length; i += 4) if (px[i]) { empty = false; break; }
  if (empty) { removeEntry(d, DRAWINGS); return; }
  pushUndo(0, 0, SIZE, SIZE); state.undo[state.undo.length - 1].step = d.step; pctx.clearRect(0, 0, SIZE, SIZE);
  d.step = 1; keepDrawing(d); scheduleSave(); pop(250); showLesson();
}
$('#photoInput').onchange = e => { const file = e.target.files[0]; e.target.value = ''; if (file) usePhoto(file); };
async function usePhoto(file) {
  const me = opening, pic = game.kind === 'learn' ? state.pic : null; let picture;
  try { picture = await loadPhoto(file); } catch (e) { console.warn('photo', e); pop(200); return; }
  if (me !== opening || mode !== 'learn' || (pic && game.kind !== 'learn')) { picture.width = 0; return; }      // the child has gone somewhere else
  const d = pic ? pic.drawing : { id: `drawing-${Date.now()}`, photo: true, step: 1, help: 'trace' };
  dropPhoto(); tracing = { id: d.id, picture };
  if (pic) { pop(620); showLesson(); } else { pop(620); fromGallery = false; return openDrawing(d); }
}

// ----- the picture dances -----
function startDance() {
  if (!state.ready || game.kind) return;
  if (stopDance) { stopDance(); return; }
  if (finishFill) finishFill();
  if (stroke.active) endStroke();
  flushSave();
  let music = null; try { music = sound(); } catch (e) {}
  const dancing = on => { $('#board').classList.toggle('dancing', on); $('#danceBtn').classList.toggle('sel', on); };
  const onEnd = () => { stopDance = null; dancing(false); if (mode === 'mirror' && !game.kind) drawMirrorGuide(); };
  const made = state.pic.made;
  if (made && made.type === 'robot') {      // moves its arms, head and antenna on their own
    $('#danceBtn').classList.add('sel');
    stopDance = robotDance({ ctx: fctx, size: SIZE, paint, parts: made.parts, stickers: JSON.parse(stickerText()), audio: music, onEnd, onStart: () => dancing(true) });
    return;
  }
  const whole = composite(), edge = edgeRegions(), L = state.labels;
  dancing(true);
  stopDance = dance({
    ctx: fctx, size: SIZE, picture: whole, audio: music,
    isBack: (x, y) => edge.has(L[((y * SIZE) | 0) * SIZE + ((x * SIZE) | 0)]), onEnd,
  });
  whole.width = 0;
}

// ----- mirror painting -----
function drawMirrorGuide() {
  fctx.clearRect(0, 0, SIZE, SIZE);
  fctx.save(); fctx.strokeStyle = 'rgba(124,77,255,.35)'; fctx.lineWidth = 6; fctx.setLineDash([24, 22]);
  fctx.beginPath(); fctx.moveTo(SIZE / 2, 0); fctx.lineTo(SIZE / 2, SIZE); fctx.stroke(); fctx.restore();
}

// ----- stickers (in every mode except puzzle): tap one to put it on, drag to move,
// tap it to change its size, drag it off the picture to take it away -----
const stickerLayer = $('#stickers');
function buildStickerTray() {
  const grid = $('#trayGrid');
  for (const e of STICKERS) {
    const b = el('button', 'traysticker', e); b.setAttribute('aria-label', 'sticker');
    b.onclick = ev => {
      ev.stopPropagation();
      if (!state.ready) return;
      pushStickerUndo(stickerText());
      state.stickers.push({ e, x: Math.round(rand(350, 650)), y: Math.round(rand(350, 650)), s: STICKER_SIZES[1] });
      renderStickers(); saveStickers(); pop(880);
      $('#stickerTray').classList.remove('show');
    };
    grid.append(b);
  }
  $('#stickerBtn').onclick = () => { $('#stickerTray').classList.add('show'); pop(700); };
  $('#stickerTray').onclick = () => $('#stickerTray').classList.remove('show');
}
function renderStickers() {
  stickerLayer.innerHTML = '';
  for (const st of state.stickers) {
    const d = el('div', 'sticker', st.e);
    st.el = d; moveSticker(st); dragSticker(st);
    stickerLayer.append(d);
  }
}
function sizeStickers() { for (const st of state.stickers) if (st.el) moveSticker(st); }
function moveSticker(st) {
  const k = (board.clientWidth || 600) / 1000;
  st.el.style.left = st.x / 10 + '%'; st.el.style.top = st.y / 10 + '%';
  st.el.style.fontSize = Math.round(st.s * k) + 'px';
}
const stickerText = () => JSON.stringify(state.stickers.map(({ e, x, y, s }) => ({ e, x, y, s })));
function saveStickers() {
  if (!state.pic) return;
  const key = `${saveKey(state.pic.id)}:stickers`, unread = state.unread, text = stickerText();
  if (!unread.stickers) db.put('paint', key, text);
  else db.read('paint', key).then(old => { if (old.ok && !old.value) { unread.stickers = false; db.put('paint', key, text); } });
  if (!game.kind) scheduleSave();   // refresh the thumbnail
}
function dragSticker(st) {
  let grab = null;
  const at = e => { const r = board.getBoundingClientRect(); return { x: (e.clientX - r.left) * 1000 / r.width, y: (e.clientY - r.top) * 1000 / r.height }; };
  st.el.addEventListener('pointerdown', e => {
    if (grab || !state.stickers.includes(st)) return;
    e.preventDefault(); e.stopPropagation();
    st.el.setPointerCapture(e.pointerId);
    const before = stickerText(), p = at(e); grab = { before, id: e.pointerId, dx: p.x - st.x, dy: p.y - st.y, sx: e.clientX, sy: e.clientY, moved: false };
    stickerLayer.append(st.el); st.el.classList.add('lift');
    state.stickers.splice(state.stickers.indexOf(st), 1); state.stickers.push(st);   // bring to front
  });
  st.el.addEventListener('pointermove', e => {
    if (!grab || e.pointerId !== grab.id) return;
    e.stopPropagation();
    if (Math.hypot(e.clientX - grab.sx, e.clientY - grab.sy) > 8) grab.moved = true;
    if (!grab.moved) return;
    const p = at(e); st.x = Math.round(p.x - grab.dx); st.y = Math.round(p.y - grab.dy); moveSticker(st);
  });
  const drop = e => {
    if (!grab || e.pointerId !== grab.id) return;
    e.stopPropagation();
    const moved = grab.moved; pushStickerUndo(grab.before); grab = null; st.el.classList.remove('lift');
    if (!moved) {
      st.s = STICKER_SIZES[(STICKER_SIZES.indexOf(st.s) + 1) % STICKER_SIZES.length] || STICKER_SIZES[1];
      moveSticker(st); pop(620);
    } else if (st.x < 0 || st.y < 0 || st.x > 1000 || st.y > 1000) {
      state.stickers.splice(state.stickers.indexOf(st), 1);
      st.el.classList.add('gone'); setTimeout(() => st.el.remove(), 300); pop(300);
    }
    saveStickers();
  };
  ['pointerup', 'pointercancel'].forEach(t => st.el.addEventListener(t, drop));
}

// ----- confetti -----
function celebrate() {
  const k = cssK(), parts = [];
  const cols = ['#e53935', '#fdd835', '#43a047', '#1e88e5', '#8e24aa', '#fb8c00', '#ec407a'];
  for (let i = 0; i < 140; i++) parts.push({
    x: SIZE / 2 + rand(-80, 80) * k, y: SIZE * 0.55, vx: rand(-9, 9) * k, vy: rand(-22, -8) * k,
    s: rand(5, 10) * k, c: cols[i % cols.length], r: rand(0, 6), vr: rand(-0.3, 0.3),
  });
  const t0 = performance.now(), run = game.run;
  [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => { if (run === game.run) pop(f); }, i * 110));
  const step = now => {
    if (run !== game.run) return;
    fctx.clearRect(0, 0, SIZE, SIZE);
    if (game.kind === 'find') drawFind();
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy; p.vy += 0.5 * k; p.r += p.vr;
      fctx.save(); fctx.translate(p.x, p.y); fctx.rotate(p.r); fctx.fillStyle = p.c;
      fctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); fctx.restore();
    }
    if (now - t0 < 2200) requestAnimationFrame(step);
    else { fctx.clearRect(0, 0, SIZE, SIZE); drawNumbers(); if (game.kind === 'find') drawFind(); if (mode === 'mirror') drawMirrorGuide(); }
  };
  requestAnimationFrame(step);
}
window.addEventListener('resize', () => { if (game.kind === 'number') requestAnimationFrame(drawNumbers); });

// ---------- boot ----------
buildToolbar();
renderHome();
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.search.includes('offline'))) navigator.serviceWorker.register('sw.js').catch(() => {});
window.__colorfun = { LESSONS, openDrawing, newDrawing, pickPhoto: f => usePhoto(f), findSpaces, finishFill: () => finishFill && finishFill(), state, game, level, fillAt, openPicture, openMade, composite, colorIn, edgeRegions, flushSave, saving, PACKS, EXTRAS, setMode: m => { mode = m; renderHome(); } }; // for the checks in tools/
