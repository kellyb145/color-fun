// Runs inside the browser page (see import-colored.js). Turns a flat colored cartoon with black
// outlines into line art, color-by-number hints and a connect-the-dots path.
window.traceArt = async function (dataUrl, opt) {
  const S = 1536, N = S * S, WALL = 140;
  const img = new Image(); img.src = dataUrl; await img.decode();
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const read = c => c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data;

  // ----- crop to the drawing and center it with a small margin -----
  const a = cv(img.naturalWidth, img.naturalHeight); a.getContext('2d').drawImage(img, 0, 0);
  const ad = read(a); let x0 = a.width, y0 = a.height, x1 = 0, y1 = 0;
  for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) {
    const j = (y * a.width + x) * 4;
    if (Math.max(ad[j], ad[j + 1], ad[j + 2]) < 90) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  const keep = opt.keepFrame, side = keep ? a.width : Math.max(x1 - x0, y1 - y0) / 0.92;
  const c = cv(S, S), g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); g.imageSmoothingQuality = 'high';
  const k = S / side, ox = keep ? 0 : (x0 + x1) / 2 - side / 2, oy = keep ? 0 : (y0 + y1) / 2 - side / 2;
  if (opt.smooth) g.filter = `blur(${opt.smooth}px)`;
  g.drawImage(a, -ox * k, -oy * k, a.width * k, a.height * k);
  g.filter = 'none';
  for (const [u, v, w, z] of opt.seal || []) { g.lineWidth = 20; g.lineCap = 'round'; g.beginPath(); g.moveTo(u, v); g.lineTo(w, z); g.stroke(); }   // close a gap by hand
  const px = read(c);

  // ----- outlines: the dark pixels (brightest channel is low, so strong colors are not mistaken for ink) -----
  let ink = new Uint8Array(N);
  for (let i = 0, j = 0; i < N; i++, j += 4) ink[i] = Math.max(px[j], px[j + 1], px[j + 2]) < (opt.ink || 112) ? 1 : 0;
  const flood = (mask, val) => {           // 4-connected areas of mask === val
    const L = new Int32Array(N), st = new Int32Array(N), list = [null];
    for (let s = 0; s < N; s++) {
      if (mask[s] !== val || L[s]) continue;
      const id = list.length, r = { n: 0, edge: false, at: s }; let sp = 0; st[sp++] = s; L[s] = id;
      const go = q => { if (mask[q] === val && !L[q]) { L[q] = id; st[sp++] = q; } };
      while (sp) {
        const p = st[--sp], x = p % S; r.n++;
        if (x === 0 || x === S - 1 || p < S || p >= N - S) r.edge = true;
        if (x > 0) go(p - 1); if (x < S - 1) go(p + 1); if (p >= S) go(p - S); if (p < N - S) go(p + S);
      }
      list.push(r);
    }
    return { L, list };
  };
  const distTo = (mask, val) => {          // distance to the nearest pixel where mask === val
    const d = new Float32Array(N);
    for (let i = 0; i < N; i++) d[i] = mask[i] === val ? 0 : 1e6;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x; let v = d[i]; if (!v) continue;
      if (x) v = Math.min(v, d[i - 1] + 1); if (y) v = Math.min(v, d[i - S] + 1);
      if (x && y) v = Math.min(v, d[i - S - 1] + 1.414); if (y && x < S - 1) v = Math.min(v, d[i - S + 1] + 1.414);
      d[i] = v;
    }
    for (let y = S - 1; y >= 0; y--) for (let x = S - 1; x >= 0; x--) {
      const i = y * S + x; let v = d[i]; if (!v) continue;
      if (x < S - 1) v = Math.min(v, d[i + 1] + 1); if (y < S - 1) v = Math.min(v, d[i + S] + 1);
      if (x < S - 1 && y < S - 1) v = Math.min(v, d[i + S + 1] + 1.414); if (y < S - 1 && x) v = Math.min(v, d[i + S - 1] + 1.414);
      d[i] = v;
    }
    return d;
  };
  // specks go away, outlines get at least 12 px wide (this also seals hairline gaps)
  let f = flood(ink, 1);
  for (let i = 0; i < N; i++) if (ink[i] && f.list[f.L[i]].n < 120) ink[i] = 0;
  const inside = distTo(ink, 0), widths = [];
  for (let i = S + 1; i < N - S - 1; i++) {     // middle of a stroke: local maximum of the inside distance
    const v = inside[i]; if (v < 1.5 || v > 14) continue;
    if (v >= inside[i - 1] && v >= inside[i + 1] && v >= inside[i - S] && v >= inside[i + S]) widths.push(v * 2);
  }
  widths.sort((p, q) => p - q);
  const width = widths[widths.length >> 1] || 12, grow = opt.grow != null ? opt.grow : Math.max(0, Math.min(3, (12 - width) / 2));
  const far = distTo(ink, 1);
  // tiny holes are closed so that no space is too small to tap
  const solid = new Uint8Array(N); for (let i = 0; i < N; i++) solid[i] = far[i] <= grow ? 1 : 0;
  f = flood(solid, 0);
  const TINY = 260;
  for (let i = 0; i < N; i++) if (!solid[i] && f.list[f.L[i]].n < TINY) solid[i] = 1;
  // smooth edges: blur the black and white mask a little, keep it steep
  const m = cv(S, S), mg = m.getContext('2d'), im = mg.createImageData(S, S);
  for (let i = 0; i < N; i++) { const v = solid[i] ? 0 : 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
  mg.putImageData(im, 0, 0);
  const b = cv(S, S), bg = b.getContext('2d'); bg.filter = 'blur(2px)'; bg.drawImage(m, 0, 0);
  const bd = read(b), gray = new Uint8Array(N);
  for (let i = 0; i < N; i++) gray[i] = Math.round(Math.max(0, Math.min(1, (bd[i * 4] / 255 - 0.28) / 0.44)) * 15) * 17;

  // ----- areas, exactly as the app will find them -----
  const wall = new Uint8Array(N); for (let i = 0; i < N; i++) wall[i] = gray[i] < WALL ? 1 : 0;
  f = flood(wall, 0);
  const depth = distTo(wall, 1), areas = f.list.map(r => r && { ...r, best: 0, px: [] });
  for (let i = 0; i < N; i++) {
    const r = areas[f.L[i]]; if (!r) continue;
    if (depth[i] > r.best) { r.best = depth[i]; r.at = i; }
    if (depth[i] > Math.min(5, 3) && (i * 7919) % Math.max(1, Math.ceil(r.n / 3000)) === 0) r.px.push(i);
  }
  const mid = v => { v.sort((p, q) => p - q); return v[v.length >> 1]; };
  const out = [], mixed = [];
  areas.forEach((r, id) => {
    if (!r || r.n < 150) return;
    if (!r.px.length) r.px.push(r.at);
    const rgb = [0, 1, 2].map(q => mid(r.px.map(i => px[i * 4 + q])));
    const off = r.px.filter(i => Math.hypot(px[i * 4] - rgb[0], px[i * 4 + 1] - rgb[1], px[i * 4 + 2] - rgb[2]) > 70).length / r.px.length;
    const at = [Math.round((r.at % S) * 1000 / S), Math.round(((r.at / S) | 0) * 1000 / S)];
    if (off > 0.06) mixed.push({ at, share: +off.toFixed(2), n: r.n });
    out.push({ id, at, rgb, n: r.n, edge: r.edge });
  });

  // ----- connect the dots: around the biggest thing in the picture -----
  const body = new Uint8Array(N); for (let i = 0; i < N; i++) body[i] = !wall[i] && areas[f.L[i]].edge ? 0 : 1;
  const open = opt.open == null ? 9 : opt.open;       // thin strings and whiskers are left out
  const e = distTo(body, 0), core = new Uint8Array(N); for (let i = 0; i < N; i++) core[i] = e[i] > open ? 1 : 0;
  const cf = flood(core, 1); let big = 1; cf.list.forEach((r, i) => { if (r && r.n > cf.list[big].n) big = i; });
  const only = new Uint8Array(N); for (let i = 0; i < N; i++) only[i] = cf.L[i] === big ? 1 : 0;
  const back = distTo(only, 1), shape = new Uint8Array(N); for (let i = 0; i < N; i++) shape[i] = back[i] <= open - 5 ? 1 : 0;
  let start = shape.indexOf(1);
  const dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const path = []; let x = start % S, y = (start / S) | 0, d = 0; const sx = x, sy = y;
  const on = (u, v) => u >= 0 && v >= 0 && u < S && v < S && shape[v * S + u];
  do {
    path.push([x, y]); let t = (d + 6) % 8, q = 0;
    for (; q < 8; q++, t = (t + 1) % 8) if (on(x + dirs[t][0], y + dirs[t][1])) break;
    x += dirs[t][0]; y += dirs[t][1]; d = t;
  } while ((x !== sx || y !== sy) && path.length < 40000);
  const simplify = (pts, eps) => {
    if (pts.length < 3) return pts;
    const [p, q] = [pts[0], pts[pts.length - 1]], len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; let far2 = 0, at = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const v = p[0] === q[0] && p[1] === q[1] ? Math.hypot(pts[i][0] - p[0], pts[i][1] - p[1]) : Math.abs((q[0] - p[0]) * (p[1] - pts[i][1]) - (p[0] - pts[i][0]) * (q[1] - p[1])) / len;
      if (v > far2) { far2 = v; at = i; }
    }
    return far2 > eps ? [...simplify(pts.slice(0, at + 1), eps).slice(0, -1), ...simplify(pts.slice(at), eps)] : [p, q];
  };
  const max = opt.dots || 30; let eps = 8, dots;
  do {
    dots = simplify([...path, path[0]], eps).slice(0, -1).map(([u, v]) => [Math.round(u * 1000 / S), Math.round(v * 1000 / S)]);
    for (let i = 1; i < dots.length;) {          // dots that crowd each other are hard to hit
      const p = dots[i - 1], q = dots[i]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 50) dots.splice(i, 1); else i++;
    }
    const z = dots[dots.length - 1]; if (dots.length > 3 && Math.hypot(z[0] - dots[0][0], z[1] - dots[0][1]) < 50) dots.pop();
    eps *= 1.2;
  } while (dots.length > max);

  const small = cv(320, 320), sg = small.getContext('2d'), full = cv(S, S), fg = full.getContext('2d'), fi = fg.createImageData(S, S);
  for (let i = 0; i < N; i++) { fi.data[i * 4] = fi.data[i * 4 + 1] = fi.data[i * 4 + 2] = gray[i]; fi.data[i * 4 + 3] = 255; }
  fg.putImageData(fi, 0, 0); sg.imageSmoothingQuality = 'high'; sg.drawImage(full, 0, 0, 320, 320);
  const sd = read(small), thumb = new Uint8Array(320 * 320); for (let i = 0; i < thumb.length; i++) thumb[i] = sd[i * 4];
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
  return { gray: b64(gray), thumb: b64(thumb), areas: out, mixed, dots, width, grow };
};
