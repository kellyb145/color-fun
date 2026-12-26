// Plays the app like a child would, with real touches, and checks what happens. About a minute.
// Usage: NODE_PATH=... node tools/check-app.js [part of a check's name]
const { openApp } = require('./lib/app.js');
const only = process.argv[2]; let bad = 0;
const ok = (c, what) => { if (!c) throw new Error(what); };
const wait = ms => new Promise(r => setTimeout(r, ms));

async function check(name, fn, options) {
  if (only && !name.includes(only)) return;
  const app = await openApp(options), { page } = app, t0 = Date.now();
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  const h = {
    page,
    tap: s => page.locator(s).first().tap(),
    open: async (mode, id) => { await page.evaluate(([m, id]) => { const C = __colorfun; C.setMode(m); return C.openPicture(C.PACKS.flatMap(p => p.pictures).find(p => p.id === id)); }, [mode, id]); },
    // position in the picture (0..1000) to position on the screen
    at: async (x, y) => { const b = await page.locator('#board').boundingBox(); return [b.x + x * b.width / 1000, b.y + y * b.height / 1000]; },
    drag: async pts => { const b = await page.locator('#board').boundingBox(), q = pts.map(([x, y]) => [b.x + x * b.width / 1000, b.y + y * b.height / 1000]); await touch('touchStart', ...q[0]); for (const p of q.slice(1)) await touch('touchMove', ...p); await touch('touchEnd'); },
    tapAt: async (x, y) => { const [u, v] = await h.at(x, y); await touch('touchStart', u, v); await touch('touchEnd'); },
    painted: () => page.evaluate(() => { const d = document.querySelector('#paint').getContext('2d').getImageData(0, 0, 1536, 1536).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; return n; }),
    until: (fn, arg) => page.waitForFunction(fn, arg, { timeout: 15000 }),
  };
  try { await fn(h); if (app.errors.length) throw new Error(app.errors.join(' | ')); console.log(`ok    ${name} (${((Date.now() - t0) / 1000).toFixed(1)} s)`); }
  catch (e) { bad++; console.log(`WRONG ${name}: ${e.message.split('\n')[0]}`); }
  await app.close();
}

(async () => {
  for (const [w, hgt] of [[1080, 810], [810, 1080], [1180, 820], [820, 1180]]) await check(`screens ${w}x${hgt}`, async h => {
    const sizes = async where => {
      const r = await h.page.evaluate(() => [...document.querySelectorAll('.screen.active button')].filter(b => b.offsetParent).map(b => { const r = b.getBoundingClientRect(); return { n: b.getAttribute('aria-label') || b.textContent, x: r.x, y: r.y, w: r.width, h: r.height, X: r.right, Y: r.bottom }; }));
      for (const b of r) { ok(b.w >= 43.5 && b.h >= 43.5, `${where}: "${b.n}" is only ${b.w | 0}x${b.h | 0}`); if (where !== 'home') ok(b.x >= 0 && b.y >= 0 && b.X <= w + 1 && b.Y <= hgt + 1, `${where}: "${b.n}" is off the screen`); }
      for (const a of r) for (const b of r) if (a !== b && Math.min(a.X, b.X) - Math.max(a.x, b.x) > 6 && Math.min(a.Y, b.Y) - Math.max(a.y, b.y) > 6) ok(false, `${where}: "${a.n}" covers "${b.n}"`);
      if (where !== 'home') { const s = await h.page.locator('#board').boundingBox(); ok(s.width >= Math.min(w, hgt) * 0.72, `${where}: the picture is only ${s.width | 0} wide`); }
    };
    await sizes('home');
    for (const m of ['color', 'number', 'dots', 'find', 'scratch', 'puzzle']) {
      await h.open(m, 'creatures-dragon'); await sizes(m);
      const n = await h.page.locator('#levels:visible .level').count();
      for (let i = 0; i < n; i++) { await h.page.locator('#levels .level').nth(i).tap(); await wait(400); await sizes(`${m} level ${i + 1}`); }
    }
    await h.open('mirror', 'draw-1'); await sizes('mirror');
    await h.page.evaluate(() => __colorfun.openMonster({ id: 'monster-1', parts: { body: 1, eyes: 1, mouth: 1, top: 1, arms: 1, legs: 1, tummy: 1 }, building: true })); await wait(300);
    for (let i = 1; i <= 7; i++) { await h.page.locator('#levels .part').nth(i - 1).tap(); await sizes(`monster part ${i}`); }
  }, { viewport: { width: w, height: hgt } });

  await check('color: fill, undo during the fill, keep the picture when leaving fast', async h => {
    await h.open('color', 'food-donut'); await h.tapAt(500, 180); await h.tap('#undoBtn'); await wait(500);
    ok(await h.painted() === 0, 'the fill came back after undo');
    await h.tapAt(500, 180); await h.tap('#backBtn');                      // leaves while the color is still growing
    await h.open('color', 'food-donut'); ok(await h.painted() > 50000, 'the picture was not kept');
    await h.tap('.tool[data-tool=marker]'); await h.drag([[300, 560], [350, 560], [400, 570]]); await h.tap('#undoBtn');
    await h.tap('.tool[data-tool=crayon]'); await h.drag([[300, 560], [350, 560], [400, 570]]);
    const n = await h.painted(); await h.tap('#trashBtn'); await h.tap('#confirmYes'); ok(await h.painted() === 0, 'start over'); await h.tap('#undoBtn'); ok(Math.abs(await h.painted() - n) < 50, 'undo after start over');
  });
  await check('color: opening another picture before the first is loaded', async h => {
    await h.page.evaluate(async () => { const C = __colorfun, all = C.PACKS.flatMap(p => p.pictures), a = C.openPicture(all.find(p => p.id === 'gem-mermaid')), b = C.openPicture(all.find(p => p.id === 'food-donut')); await Promise.all([a, b]); });
    const r = await h.page.evaluate(() => [__colorfun.state.pic.id, __colorfun.state.regions.length]); await h.open('color', 'food-donut');
    ok(r[0] === 'food-donut' && r[1] === await h.page.evaluate(() => __colorfun.state.regions.length), 'the pictures got mixed up');
  });
  await check('color: stickers can be undone, dance ends', async h => {
    await h.open('color', 'food-donut'); await h.tap('#stickerBtn'); await h.tap('.traysticker'); ok(await h.page.locator('.sticker').count() === 1, 'sticker'); await h.tap('#undoBtn'); ok(await h.page.locator('.sticker').count() === 0, 'sticker undo');
    await h.tapAt(500, 180); await wait(400); const before = await h.painted();
    await h.tap('#danceBtn'); await wait(900); ok(await h.page.locator('#board.dancing').count() === 1, 'does not dance'); await h.tapAt(500, 500); ok(await h.page.locator('#board.dancing').count() === 0, 'does not stop'); ok(await h.painted() === before, 'dancing changed the picture');
    await h.tap('#danceBtn'); await h.tap('#backBtn'); await h.open('dots', 'food-donut'); await wait(300); ok(await h.page.evaluate(() => __colorfun.game.kind) === 'dots', 'dance goes on in the next game');
  });
  await check('color: hold the camera to share', async h => {
    await h.page.evaluate(() => { window.shared = []; navigator.canShare = () => true; navigator.share = async d => { shared.push(d.files[0].size, navigator.userActivation.isActive); }; });
    await h.open('color', 'food-donut'); const b = await h.page.locator('#saveBtn').boundingBox(), x = b.x + 30, y = b.y + 30;
    await h.page.touchscreen.tap(x, y); await wait(200); ok((await h.page.evaluate(() => shared.length)) === 0, 'a short tap shares');
    await h.page.mouse.move(x, y); await h.page.mouse.down(); await wait(1400); await h.page.mouse.up(); await wait(500);
    const s = await h.page.evaluate(() => shared); ok(s[0] > 5000 && s[1], `not shared (${s})`);
  });
  for (const [i, name] of ['numbers', 'sums', 'words'].entries()) await check(`number: finish a picture with ${name}`, async h => {
    await h.open('number', 'creatures-lemon'); await h.page.locator('#levels .level').nth(i).tap(); await wait(500);
    const items = () => h.page.evaluate(() => { const C = __colorfun, S = 1536, L = C.state.labels; return C.game.items.filter(t => !t.done).map(t => { const r = C.state.regions[t.id], rows = []; for (let y = r.y0 + 8; y < r.y1; y += 40) { let a = -1, b = -1; for (let x = r.x0; x <= r.x1; x++) if (L[y * S + x] === t.id) { if (a < 0) a = x; b = x; } if (a >= 0) rows.push([a / 1.536, y / 1.536], [b / 1.536, y / 1.536]); } return { id: t.id, text: t.text, color: t.color, x: t.x / 1.536, y: t.y / 1.536, rows }; }); });
    let list = await items(); ok(list.length >= 4, `only ${list.length} spaces left to color`);
    if (i === 1) { const keys = await h.page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.numbered .swatch')].map(b => [b.dataset.color, +b.textContent]))); for (const t of list) { const [a, b] = t.text.split('+').map(Number); ok(a + b === keys[t.color], `${t.text} is not ${keys[t.color]}`); } }
    const wrong = list.find(t => t.color !== list[0].color); await h.tap(`.swatch[data-color="${list[0].color}"]`); const n = await h.painted(); await h.tapAt(wrong.x, wrong.y); ok(await h.painted() === n, 'a wrong color paints');
    for (let round = 0; round < 3 && list.length; round++) {               // like a child: go over what is still white
      for (const t of list) { await h.tap(`.swatch[data-color="${t.color}"]`); await h.drag([[t.x, t.y], ...t.rows]); await wait(60); }
      await wait(500); list = await items();
    }
    ok(!list.length, `not finished: ${list.map(t => `${t.text} at ${t.x | 0},${t.y | 0}`)}`);
  });
  for (const lv of [0, 2]) await check(`dots: join them all, level ${lv + 1}`, async h => {
    await h.open('dots', 'food-taco'); await h.page.locator('#levels .level').nth(lv).tap(); await wait(300);
    const dots = await h.page.evaluate(() => __colorfun.game.dots.map(d => [d.x / 1.536, d.y / 1.536])); await h.drag([...dots, dots[0]]);
    await h.until(() => __colorfun.game.kind === null); ok(await h.page.locator('#tools:visible').count() === 1, 'no coloring afterwards');
  });
  for (const lv of [0, 1, 2]) await check(`find: find everything, level ${lv + 1}`, async h => {
    for (const id of ['creatures-lemon', 'winter-snowflake']) {
      await h.open('find', id); await h.page.locator('#levels .level').nth(lv).tap(); await wait(500);
      const spots = await h.page.evaluate(() => __colorfun.game.spots.map(s => [s.x / 1.536, s.y / 1.536, s.wanted])), want = spots.filter(s => s[2]);
      ok(want.length === [5, 8, 12][lv], `${id}: only ${want.length} things hidden`);
      await h.tap('.thing'); await wait(100);                               // a hint
      for (const s of spots) { await h.tapAt(s[0], s[1]); await wait(30); }
      ok(await h.page.locator('.thing.found').count() === want.length, 'not all are found');
    }
  });
  await check('scratch: reveal, then it is a coloring page', async h => {
    await h.open('scratch', 'food-cake'); const rows = []; for (let y = 30; y < 1000; y += 55) rows.push([10, y], [350, y], [700, y], [990, y]);
    await h.drag(rows); await h.until(() => __colorfun.game.kind === null); ok(await h.painted() > 1e6, 'nothing behind the cover'); await wait(1200);
    await h.open('scratch', 'food-cake'); ok(await h.page.evaluate(() => __colorfun.game.kind) === null, 'has to be scratched again'); ok(await h.painted() > 1e6, 'the picture was not kept');
  });
  await check('puzzle: put all pieces in place', async h => {
    await h.open('puzzle', 'food-cake'); await h.page.locator('#levels .level').nth(2).tap(); await wait(300);
    for (let i = 0; i < 9; i++) { const p = await h.page.evaluate(i => { const q = __colorfun.game.pieces[i]; q.el.style.zIndex = 999; return [q.x + q.w / 2, q.y + q.h / 2, q.tx + q.w / 2, q.ty + q.h / 2].map(v => v * 1000); }, i); await h.drag([[p[0], p[1]], [p[2], p[3]]]); }
    await h.until(() => !document.querySelector('.piece'));
  });
  await check('mirror: both halves are painted', async h => {
    await h.open('mirror', 'draw-1'); await h.tap('.tool[data-tool=marker]'); await h.drag([[200, 300], [250, 350], [300, 300]]);
    ok(await h.page.evaluate(() => { const c = document.querySelector('#paint').getContext('2d'); return c.getImageData(1536 - 384, 538, 1, 1).data[3] > 0; }), 'the other half is empty');
  });
  await check('monster: build, color, come back, change, remove', async h => {
    await h.page.evaluate(() => __colorfun.setMode('monster')); await h.tap('button[aria-label="New monster"]'); await wait(700);
    await h.page.locator('#levels .part').nth(1).tap(); await h.page.locator('#colors .thing').nth(2).tap(); await h.tap('.dice'); await h.tap('.go'); await wait(900);
    ok(await h.page.locator('#tools:visible').count() === 1, 'no coloring'); await h.tapAt(500, 700); await wait(400); const n = await h.painted(); ok(n > 1000, 'cannot be colored');
    await h.tap('#backBtn'); await wait(400); ok(await h.page.locator('#packGrid .tile').count() === 2, 'the monster is not on the shelf'); ok(await h.page.locator('#packGrid .tile img').count() === 1, 'no colored thumbnail');
    await h.page.locator('#packGrid .tile').nth(1).tap(); await wait(800); ok(await h.painted() === n, 'the colors are gone');
    await h.tap('#trashBtn'); await h.tap('#confirmYes'); await wait(300); ok(await h.page.locator('.go:visible').count() === 1, 'does not go back to choosing parts');
    await h.tap('#trashBtn'); await h.tap('#confirmYes'); await wait(500); ok(await h.page.locator('#packGrid .tile').count() === 1, 'was not removed');
  });
  console.log(bad ? `${bad} checks went wrong` : 'all checks passed'); process.exitCode = bad ? 1 : 0;
})();
