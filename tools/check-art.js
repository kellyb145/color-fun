// Checks every picture in the app, old and new: spaces are closed, a fill stays inside its space,
// color by number and connect the dots have good data, files and thumbnails exist.
// Usage: NODE_PATH=... node tools/check-art.js [pack id ...]     Fails (exit 1) when something is wrong.
const fs = require('fs'), path = require('path');
const { openApp, root } = require('./lib/app.js');
(async () => {
  const only = process.argv.slice(2), { page, errors, close } = await openApp();
  const packs = await page.evaluate(() => __colorfun.PACKS.map(p => [p.id, p.pictures.map(q => q.id)]));
  const seen = new Set(); let bad = 0, count = 0;
  for (const [pack, ids] of packs) for (const id of ids) {
    if (seen.has(id)) { console.log(`${id}: id is used twice`); bad++; } seen.add(id);
    if (only.length && !only.includes(pack) || pack === 'draw') continue;
    count++;
    const r = await page.evaluate(async id => {
      const C = __colorfun, S = 1536, pic = C.PACKS.flatMap(p => p.pictures).find(p => p.id === id), ex = C.EXTRAS[id] || {}, wrong = [];
      await C.openPicture(pic);
      const L = C.state.labels, R = C.state.regions, look = [], ctx = document.querySelector('#paint').getContext('2d');
      // 1. two different colors in one space: an outline has a gap
      const color = new Map();
      for (const [x, y, c] of ex.colors || []) {
        const at = L[Math.min(S - 1, Math.round(y * 1.536)) * S + Math.min(S - 1, Math.round(x * 1.536))];
        if (at > 0) { if (color.has(at) && color.get(at)[2] !== c) wrong.push(`gap between ${color.get(at)} and ${[x, y, c]}`); else color.set(at, [x, y, c]); }
      }
      // 2. a passage narrower than 7 pixels between two big parts of a space: often two shapes that nearly touch,
      //    sometimes an outline that almost closes. Printed to be looked at, not counted as wrong.
      const d = new Uint8Array(S * S); for (let i = 0; i < d.length; i++) d[i] = L[i] > 0 ? 9 : 0;
      for (let y = 1; y < S; y++) for (let x = 1; x < S; x++) { const i = y * S + x; if (d[i]) d[i] = Math.min(d[i], d[i - 1] + 1, d[i - S] + 1); }
      for (let y = S - 2; y >= 0; y--) for (let x = S - 2; x >= 0; x--) { const i = y * S + x; if (d[i]) d[i] = Math.min(d[i], d[i + 1] + 1, d[i + S] + 1); }
      const part = new Int32Array(S * S), st = new Int32Array(S * S), parts = {}; let n = 0;
      for (let s = 0; s < S * S; s++) {
        if (d[s] <= 3 || part[s]) continue; let sp = 0, size = 0; n++; st[sp++] = s; part[s] = n;
        while (sp) { const p = st[--sp]; size++; for (const q of [p - 1, p + 1, p - S, p + S]) if (q >= 0 && q < S * S && d[q] > 3 && !part[q] && L[q] === L[p]) { part[q] = n; st[sp++] = q; } }
        if (size > 2500) (parts[L[s]] = parts[L[s]] || []).push([Math.round((s % S) / 1.536), Math.round((s / S | 0) / 1.536), size]);
      }
      for (const [k, v] of Object.entries(parts)) if (v.length > 1) look.push(`narrow passage between ${v.map(q => `${q[0]},${q[1]}`).join(' and ')}`);
      // 3. fill every space like a child would and look for paint in any other space
      let leaks = 0;
      for (let id2 = 1; id2 < R.length; id2++) {
        const r = R[id2]; if (r.count < 150) continue;
        let i = r.y0 * S + r.x0; while (L[i] !== id2) i++;
        C.fillAt(i % S, (i / S) | 0, id2); C.finishFill();
        const x = Math.max(0, r.x0 - 12), y = Math.max(0, r.y0 - 12), w = Math.min(S, r.x1 + 13) - x, h = Math.min(S, r.y1 + 13) - y;
        const im = ctx.getImageData(x, y, w, h).data; let out = 0, inn = 0;
        for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) { const l = L[(v + y) * S + u + x]; if (im[(v * w + u) * 4 + 3] > 60) { if (l === id2) inn++; else if (l > 0) out++; } }
        if (out > 40) leaks++; if (inn < r.count * 0.98) wrong.push(`space ${id2} is not filled completely`);
        ctx.clearRect(0, 0, S, S);
      }
      if (leaks) wrong.push(`paint from ${leaks} spaces shows across a thin outline`);
      const spaces = R.filter(r => r && r.count > 2500).length, used = new Set((ex.colors || []).map(c => c[2]).filter(c => c !== '#ffffff'));
      // 4. data for the games
      if (spaces < 4) look.push(`only ${spaces} spaces to color`);
      if (!used.size) wrong.push('no color by number data'); else if (used.size > 12) wrong.push(`${used.size} different numbers`);
      const dots = ex.dots || []; if (dots.length < 8 || dots.length > 45) wrong.push(`${dots.length} dots`);
      if (dots.some(p => p.some(v => v < 0 || v > 1000))) wrong.push('a dot is outside the picture');
      C.state.saveTimer = 0;
      return { wrong, look, spaces, colors: used.size, dots: dots.length, src: pic.src, thumb: pic.thumb };
    }, id);
    for (const f of [r.src, r.thumb]) if (f && !fs.existsSync(path.join(root, f))) r.wrong.push(`missing file ${f}`);
    if (r.src && !r.thumb) r.wrong.push('no thumbnail');
    if (r.look.length) console.log(`  (look) ${id}: ${r.look.join('; ')}`);
    if (r.wrong.length) { bad++; console.log(`${id}: ${r.wrong.join('; ')}`); }
  }
  errors.forEach(e => { bad++; console.log('page error:', e); });
  console.log(`${count} pictures checked, ${bad} with something wrong`);
  await close(); process.exitCode = bad ? 1 : 0;
})();
