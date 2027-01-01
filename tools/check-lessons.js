// Draws every lesson the way a small child would (wobbly lines that stop too early or too late and circles that do not
// close) and checks the spaces to color: a tap inside fills that space, not the whole page or its neighbors.
// Usage: NODE_PATH=... node tools/check-lessons.js [out folder for pictures]     Fails (exit 1) when something is wrong.
const fs = require('fs'), path = require('path');
const { openApp } = require('./lib/app.js');
(async () => {
  const out = process.argv[2], { page, close, errors } = await openApp(); let bad = 0, spaces = 0, splits = 0, slow = 0;
  const ids = await page.evaluate(() => __colorfun.LESSONS.map(l => l.id)), shots = [];
  const go = async (round, page) => { for (const id of ids) {
    const r = await page.evaluate(([id, round, want]) => {
      const S = 1536, U = S / 1000, C = __colorfun, lesson = C.LESSONS.find(l => l.id === id), c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = c.height = S;
      let seed = [...id].reduce((n, q) => n * 31 + q.charCodeAt(0) | 0, 7) + round * 977; const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; }, pm = v => (rnd() * 2 - 1) * v;
      const queue = new Int32Array(S * S);
      const map = wobbly => {
        g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); g.strokeStyle = g.fillStyle = '#000'; g.lineWidth = 21; g.lineCap = g.lineJoin = 'round';
        for (const step of lesson.steps) {
          for (const l of step.lines) {
            let p = l.split(' ').map(q => q.split(',').map(Number)); const fine = [p[0]];
            for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6)); for (let k = 1; k <= n; k++) fine.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
            p = fine; const len = p.length * 6;
            if (wobbly) {
              // a small line is drawn with smaller mistakes
              const big = Math.min(1, len / 500), dx = pm(5 * big), dy = pm(5 * big), w = [0, 1, 2].map(() => [pm(5 * big), pm(5 * big), rnd() * 6, 60 + rnd() * 160]);
              const closed = Math.hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]) < 3, cut = Math.round((closed ? 8 + rnd() * 22 : pm(20)) * big / 6);
              if (cut > 0) p = p.slice(0, -cut); else if (cut < 0 && p.length > 3) { const [a, b] = [p.at(-3), p.at(-1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; p.push([b[0] - (b[0] - a[0]) / d * cut * 6, b[1] - (b[1] - a[1]) / d * cut * 6]); }
              p = p.map(([x, y], i) => [x + dx + w.reduce((s, q) => s + q[0] * Math.sin(q[2] + i * 6 / q[3] * 3), 0), y + dy + w.reduce((s, q) => s + q[1] * Math.cos(q[2] + i * 6 / q[3] * 3), 0)]);
            }
            g.beginPath(); p.forEach(([x, y]) => g.lineTo(x * U, y * U)); g.stroke();
          }
          for (const [x, y, q] of step.dots) { g.beginPath(); g.arc(x * U, y * U, q * U, 0, 7); g.fill(); }
        }
        const d = g.getImageData(0, 0, S, S).data, L = new Int16Array(S * S); for (let i = 0; i < L.length; i++) L[i] = d[i * 4] < 140 ? -1 : 0;
        return L;
      };
      // the true spaces, from the lines exactly as they are in the lesson
      const T = map(false), truth = [null]; let n = 0;
      for (let s = 0; s < T.length; s++) { if (T[s]) continue; n++; let h = 0, t = 0; queue[t++] = s; T[s] = n; while (h < t) { const p = queue[h++], x = p % S; for (const q of [x ? p - 1 : -1, x < S - 1 ? p + 1 : -1, p - S, p + S]) if (q >= 0 && q < T.length && !T[q]) { T[q] = n; queue[t++] = q; } } truth.push(t); }
      const deep = truth.map(() => [0, 0]), d = new Float32Array(S * S);      // the middle of each
      for (let y = 1; y < S; y++) for (let x = 1; x < S - 1; x++) { const i = y * S + x; d[i] = T[i] < 0 ? 0 : Math.min(d[i - 1], d[i - S], d[i - S - 1], d[i - S + 1]) + 1; if (y === 1) d[i] = T[i] < 0 ? 0 : 1e4; }
      for (let y = S - 2; y > 0; y--) for (let x = S - 2; x > 0; x--) { const i = y * S + x; if (T[i] < 0) continue; d[i] = Math.min(d[i], d[i + 1] + 1, d[i + S] + 1, d[i + S + 1] + 1, d[i + S - 1] + 1); if (d[i] > deep[T[i]][0]) deep[T[i]] = [d[i], i]; }
      const L = map(true), t0 = performance.now(), R = C.findSpaces(L, S, queue), ms = performance.now() - t0, wrong = [], split = [], back = L[4 * S + 4];
      let seen = 0;
      truth.forEach((size, k) => {
        if (!k || deep[k][0] < 16 || k === T[4 * S + 4]) return; seen++;       // too small to hit, or the background
        const at = deep[k][1], where = `${(at % S / U) | 0},${(at / S / U) | 0}`, id2 = L[at];
        if (id2 < 1) return;                                 // a line wobbled over this very pixel
        if (id2 === back) { wrong.push(`${where} floods the page`); return; }
        let both = 0; for (let i = 0; i < L.length; i++) if (L[i] === id2 && T[i] === k) both++;
        if (both < size * 0.5) split.push(`${where} fills only ${(both / size * 100) | 0} %`);
        if (R[id2].count > size * 1.9 + 3000) split.push(`${where} spills into its neighbors`);
      });
      let url = null;
      if (want) { const im = g.getImageData(0, 0, S, S); for (let i = 0; i < L.length; i++) if (L[i] > 0) { const h = L[i] === back ? [235, 240, 250] : [[255, 205, 210], [200, 230, 201], [255, 224, 130], [179, 229, 252], [209, 196, 233], [255, 204, 128], [178, 223, 219]][L[i] % 7]; im.data[i * 4] = h[0]; im.data[i * 4 + 1] = h[1]; im.data[i * 4 + 2] = h[2]; } g.putImageData(im, 0, 0); const s = document.createElement('canvas'); s.width = s.height = 300; s.getContext('2d').drawImage(c, 0, 0, 300, 300); url = s.toDataURL('image/png'); }
      return { wrong, split, seen, ms, url };
    }, [id, round, !!out && round < 1]);
    spaces += r.seen; slow = Math.max(slow, r.ms); if (r.split.length) { splits += r.split.length; console.log(`  (look) ${id} (${round + 1}): ${r.split.join('; ')}`); } if (r.url) shots.push([id, r.url]);
    if (r.wrong.length) { bad += r.wrong.length; console.log(`${id} (${round + 1}): ${r.wrong.join('; ')}`); }
  } };
  const pages = [page]; for (let i = 1; i < 3; i++) { const p = await page.context().newPage(); await p.goto(page.url()); await p.waitForFunction(() => window.__colorfun); pages.push(p); }
  await Promise.all(pages.map((p, round) => go(round, p)));
  if (out) { fs.mkdirSync(out, { recursive: true }); const p = await page.context().newPage(); await p.setViewportSize({ width: 1860, height: 800 }); await p.setContent(shots.map(([id, u]) => `<img src="${u}" style="float:left;margin:3px;border:1px solid #999" title="${id}">`).join('')); await p.screenshot({ path: path.join(out, 'lessons-wobbly.png'), fullPage: true }); }
  errors.forEach(e => { bad++; console.log('page error:', e); });
  console.log(`${ids.length} lessons drawn 3 times, ${spaces} spaces tapped, ${bad} wrong, ${splits} are split or spill into a neighbor; finding the spaces took at most ${slow | 0} ms`); if (splits > spaces * 0.03) { bad++; console.log('too many spaces are split'); }; await close(); process.exitCode = bad ? 1 : 0;
})();
