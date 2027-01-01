// Pictures to look at: robots (every choice of every part, then mixed ones) and drawing lessons (every step).
// Usage: NODE_PATH=... node tools/sheets.js <out folder> robots|lessons [lesson id ...]
const fs = require('fs'), path = require('path');
const { openApp } = require('./lib/app.js');
(async () => {
  const [out, what, ...ids] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  const { page, close, errors } = await openApp();
  const blank = await page.context().newPage();
  const sheet = async (name, cells, size, per) => {
    await blank.setViewportSize({ width: per * (size + 8), height: 800 });
    await blank.evaluate(([cells, size]) => {
      document.body.style.cssText = 'margin:0;background:#fff';
      document.body.innerHTML = cells.map(([label, svg]) => `<div style="float:left;width:${size}px;margin:3px;border:1px solid #ccc;font:13px sans-serif;text-align:center">${svg.replace('<svg', `<svg width="${size}" height="${size}"`)}<br>${label}</div>`).join('');
    }, [cells, size]);
    await blank.screenshot({ path: path.join(out, `${name}.png`), fullPage: true });
  };
  if (what === 'robots') {
    const cells = await page.evaluate(async () => {
      const R = await import('/robot.js'), base = { head: 0, eyes: 0, mouth: 0, top: 0, body: 0, panel: 0, arms: 0, legs: 0 }, a = [], b = [];
      const most = Math.max(...R.ROBOT_PARTS.map(q => q.n));
      for (let i = 0; i < most; i++) a.push([`all ${i}`, R.robotSvg(Object.fromEntries(R.ROBOT_PARTS.map(q => [q.key, i % q.n])))]);
      let seed = 7; const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * n); };
      for (let i = 0; i < 24; i++) { const m = Object.fromEntries(R.ROBOT_PARTS.map(q => [q.key, rnd(q.n)])); b.push([Object.values(m).join(' '), R.robotSvg(m)]); }
      const parts = R.ROBOT_PARTS.flatMap(q => Array.from({ length: most }, (_, i) => [i < q.n ? `${q.key} ${i}` : '-', i < q.n ? R.robotPartSvg(q.key, i) : '<svg></svg>']));
      return { a, b, parts };
    });
    await sheet('robots-each', cells.a, 380, 4); await sheet('robots-mixed', cells.b, 250, 6); await sheet('robots-parts', cells.parts, 120, 7);
    // dancing: each space in its own color, arms, head and antenna as far out as they go
    const poses = await page.evaluate(async () => {
      const R = await import('/robot.js'), D = await import('/robot-dance.js'), C = __colorfun, out = [], cv = document.createElement('canvas'); cv.width = cv.height = 260;
      const show = [{}, { left: 1, right: 1, nod: 9, up: 24, high: 14, top: 9 }, { left: 1, right: 0, nod: -9, top: -9, x: -102, lean: -4 }, { left: 0.5, right: 0.5, wide: 0.55 }];
      for (let n = 0; n < 9; n++) {
        const m = Object.fromEntries(R.ROBOT_PARTS.map((q, j) => [q.key, (n + (n > 6 ? j : 0)) % q.n])); await C.openPicture({ id: `look-${n}`, title: '', svg: R.robotSvg(m) });
        C.state.regions.forEach((r, id) => { if (r && r.count > 200) { C.state.color = `hsl(${id * 47 % 360},80%,70%)`; let i = r.y0 * 1536 + r.x0; while (C.state.labels[i] !== id) i++; C.fillAt(i % 1536, i / 1536 | 0, id); C.finishFill(); } });
        const p = await D.makePuppet({ paint: document.querySelector('#paint'), parts: m, stickers: [{ e: '⭐', x: 500, y: 650, s: 60 }] });
        for (const q of show) { const g = cv.getContext('2d'); g.clearRect(0, 0, 260, 260); p.draw(g, 260, q); out.push([Object.values(m).join(''), `<svg viewBox="0 0 260 260"><image href="${cv.toDataURL()}" width="260" height="260"/></svg>`]); }
        p.free(); C.state.saveTimer = 0;
      }
      return out;
    });
    await sheet('robots-dance', poses, 190, 8);
  }
  if (what === 'lessons') {
    const all = await page.evaluate(async ids => {
      const { LESSONS, stepSvg } = await import('/learn.js'), some = LESSONS.filter(l => !ids.length || ids.includes(l.id));
      return { done: some.map(l => [`${l.id} (${l.steps.length})`, stepSvg(l, l.steps.length, false)]), steps: some.map(l => [l.id, l.steps.map((_, i) => [`${l.id} ${i + 1}`, stepSvg(l, i + 1)])]) };
    }, ids);
    await sheet('lessons', all.done, 250, 6);
    for (let i = 0; i < all.steps.length; i += 8) await sheet(`lessons-steps-${i / 8 + 1}`, all.steps.slice(i, i + 8).flatMap(([, s]) => [...s, ...Array.from({ length: 9 - s.length }, () => ['-', '<svg></svg>'])]), 180, 9);
  }
  errors.forEach(e => console.log('page error:', e)); await close(); console.log('done');
})();
