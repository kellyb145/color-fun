// Checks robots so that every two parts meet at least once: the parts fit on the page, the spaces are closed and big enough
// to tap, and in every pose of the dance nothing is missing, left behind or cut off.
// Usage: NODE_PATH=... node tools/check-robots.js [out folder for a sheet]     Fails (exit 1) when something is wrong.
const fs = require('fs'), path = require('path');
const { openApp } = require('./lib/app.js');
(async () => {
  const out = process.argv[2], { page, close, errors } = await openApp(); let bad = 0, slow = 0, frame = 0;
  const sizes = await page.evaluate(async () => (await import('/robot.js')).ROBOT_PARTS.map(p => [p.key, p.n]));
  // every pair of choices of two different parts, in as few robots as a simple search finds
  const keys = sizes.map(s => s[0]), N = sizes.map(s => s[1]), open = new Set(), name = (i, a, j, b) => `${i}.${a}.${j}.${b}`, robots = [];
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) for (let a = 0; a < N[i]; a++) for (let b = 0; b < N[j]; b++) open.add(name(i, a, j, b));
  const pairs = open.size;
  while (open.size) {
    const [i, a, j, b] = [...open][0].split('.').map(Number), r = Array(8).fill(-1); r[i] = a; r[j] = b;
    for (let k = 0; k < 8; k++) if (r[k] < 0) { let best = -1; for (let c = 0; c < N[k]; c++) { const q = (c + robots.length) % N[k]; let n = 0; for (let m = 0; m < 8; m++) if (r[m] >= 0 && m !== k) n += open.has(m < k ? name(m, r[m], k, q) : name(k, q, m, r[m])); if (n > best) { best = n; r[k] = q; } } }
    for (let p = 0; p < 8; p++) for (let q = p + 1; q < 8; q++) open.delete(name(p, r[p], q, r[q]));
    robots.push(Object.fromEntries(keys.map((k, n) => [k, r[n]])));
  }
  const shots = [], todo = robots.map((parts, n) => [n, parts]);
  const work = async page => { for (let job; (job = todo.shift());) {
    const [n, parts] = job, r = await page.evaluate(async ([n, parts]) => {
      const C = __colorfun, S = 1536, wrong = [], look = [], { makePuppet, poseAt } = await import('/robot-dance.js');
      C.setMode('robot'); await C.openMade({ id: `robot-${1000 + n}`, type: 'robot', parts });
      const L = C.state.labels, R = C.state.regions, back = L[4 * S + 4];
      // 1. on the page, closed, and big enough for a small finger
      for (let i = 0; i < S; i++) for (const p of [6 * S + i, (S - 7) * S + i, i * S + 6, i * S + S - 7]) if (L[p] !== back) { wrong.push('touches the edge of the page'); i = S; break; }
      const spaces = R.map((r, id) => [id, r]).filter(([id, r]) => r && id !== back), big = spaces.filter(([, r]) => r.count > 2500).length;
      if (big < 10) wrong.push(`only ${big} spaces to color`);
      const tiny = spaces.filter(([, r]) => r.count > 150 && r.count < 1100); if (tiny.length) look.push(`small spaces at ${tiny.map(([, r]) => `${((r.x0 + r.x1) / 2 / 1.536) | 0},${((r.y0 + r.y1) / 2 / 1.536) | 0} (${r.count})`).join(' ')}`);
      // 2. color the robot pink and green and the background blue, then look at every pose: white is a hole, blue inside or
      //    pink in the background means that something is missing or left behind
      const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = c.height = S;
      const im = g.createImageData(S, S), at = new Map(spaces.map(([id], i) => [id, i % 2 ? [244, 143, 177] : [129, 199, 132]])); at.set(back, [100, 181, 246]);
      for (let i = 0; i < L.length; i++) { const q = L[i] > 0 && at.get(L[i]); if (q) { im.data[i * 4] = q[0]; im.data[i * 4 + 1] = q[1]; im.data[i * 4 + 2] = q[2]; im.data[i * 4 + 3] = 255; } }
      // like the app's own fill, a little under the outline
      const src = new Uint8ClampedArray(im.data); for (let k = 0; k < 4; k++) { const was = new Uint8ClampedArray(src); for (let i = S + 1; i < L.length - S - 1; i++) if (!was[i * 4 + 3]) for (const q of [i - 1, i + 1, i - S, i + S]) if (was[q * 4 + 3]) { for (let m = 0; m < 4; m++) src[i * 4 + m] = was[q * 4 + m]; break; } }
      im.data.set(src); g.putImageData(im, 0, 0);
      const t0 = performance.now(), p = await makePuppet({ paint: c, parts }), ms = performance.now() - t0;
      const F = 500, f = document.createElement('canvas'), fg = f.getContext('2d', { willReadFrequently: true }); f.width = f.height = F;
      const count = test => { const d = fg.getImageData(0, 0, F, F).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (test(d[i], d[i + 1], d[i + 2], d[i + 3], (i / 4) % F, (i / 4 / F) | 0)) n++; return n; };
      const white = (r, g, b) => r > 235 && g > 235 && b > 235, all = p.layers.splice(0);
      p.draw(fg, F, {}); const ghost = count((r, g, b, a) => a < 250 || Math.abs(r - 100) + Math.abs(g - 181) + Math.abs(b - 246) > 40); if (ghost > 20) wrong.push(`${ghost} pixels of the robot are left behind in the background`);
      p.layers.push(...all); if (all.length !== 7) look.push(`${all.length} layers`);
      let hole = 0, cutoff = 0; const url = [];
      for (let s = 0; s < 64; s++) {
        fg.clearRect(0, 0, F, F); p.draw(fg, F, poseAt(s)); hole = Math.max(hole, count(white)); cutoff = Math.max(cutoff, count((r, g, b, a, x, y) => (x < 2 || y < 2 || x > F - 3 || y > F - 3) && Math.abs(r - 100) + Math.abs(g - 181) + Math.abs(b - 246) > 60));
        if ([2, 20, 36, 63].includes(s)) url.push(f.toDataURL('image/jpeg', 0.8));
      }
      if (hole > 30) wrong.push(`${hole} white pixels while dancing`); if (cutoff > 4) wrong.push(`dances off the page (${cutoff})`);
      const big2 = document.createElement('canvas'), bg = big2.getContext('2d'); big2.width = big2.height = S; const t1 = performance.now(); for (let s = 0; s < 20; s++) p.draw(bg, S, poseAt(s * 3)); bg.getImageData(0, 0, 1, 1); const each = (performance.now() - t1) / 20;
      p.free(); for (const q of [c, f, big2]) q.width = 0;
      return { wrong, look, url, ms, each };
    }, [n, parts]);
    slow = Math.max(slow, r.ms); frame = Math.max(frame, r.each); shots.push(...r.url); const who = Object.values(parts).join(' ');
    if (r.look.length) console.log(`  (look) robot ${who}: ${r.look.join('; ')}`); if (r.wrong.length) { bad++; console.log(`robot ${who}: ${r.wrong.join('; ')}`); }
  } };
  const pages = [page]; for (let i = 1; i < 3; i++) { const p = await page.context().newPage(); await p.goto(page.url()); await p.waitForFunction(() => window.__colorfun); pages.push(p); }
  await Promise.all(pages.map(work));
  if (out) { fs.mkdirSync(out, { recursive: true }); const sheet = await page.context().newPage(); await sheet.setViewportSize({ width: 1880, height: 900 }); for (let k = 0; k * 60 < shots.length; k++) { await sheet.setContent(shots.slice(k * 60, k * 60 + 60).map(u => `<img src="${u}" width="150" style="float:left;margin:1px">`).join('')); await sheet.screenshot({ path: path.join(out, `robots-dance-${k + 1}.png`), fullPage: true }); } }
  errors.forEach(e => { bad++; console.log('page error:', e); });
  console.log(`${robots.length} robots with all ${pairs} pairs of parts, ${bad} with something wrong; taking a robot apart took at most ${slow | 0} ms, one frame ${frame.toFixed(1)} ms`);
  await close(); process.exitCode = bad ? 1 : 0;
})();
