// Plays the app like a child would, with real touches, and checks what happens. Four checks at a time, each in its own
// browser; about two minutes. AT_ONCE=1 runs them one by one, for a slow computer.
// Usage: NODE_PATH=... node tools/check-app.js [part of a check's name]
const { openApp } = require('./lib/app.js');
const only = process.argv[2]; let bad = 0;
const ok = (c, what) => { if (!c) throw new Error(what); };
const wait = ms => new Promise(r => setTimeout(r, ms));

const queue = [];
const check = (name, fn, options) => { if (!only || name.includes(only)) queue.push([name, fn, options]); };
async function run([name, fn, options]) {
  const app = await openApp(options), { page } = app, t0 = Date.now(); page.setDefaultTimeout(15000);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  const h = {
    page,
    tap: s => page.locator(s).first().tap(),
    open: async (mode, id) => { await page.evaluate(([m, id]) => { const C = __colorfun; C.setMode(m); return C.openPicture(C.PACKS.flatMap(p => p.pictures).find(p => p.id === id)); }, [mode, id]); },
    // position in the picture (0..1000) to position on the screen
    at: async (x, y) => { const b = await page.locator('#board').boundingBox(); return [b.x + x * b.width / 1000, b.y + y * b.height / 1000]; },
    drag: async pts => { const b = await page.locator('#board').boundingBox(), q = pts.map(([x, y]) => [b.x + x * b.width / 1000, b.y + y * b.height / 1000]); await touch('touchStart', ...q[0]); for (const p of q.slice(1)) { await wait(20); await touch('touchMove', ...p); } for (const d of [1, 2]) { await wait(45); await touch('touchMove', q.at(-1)[0] + d % 2, q.at(-1)[1]); } await touch('touchEnd'); },   // slows down like a finger: after a flick Chrome ignores the next tap
    tapAt: async (x, y) => { const [u, v] = await h.at(x, y); await touch('touchStart', u, v); await touch('touchEnd'); },
    painted: () => page.evaluate(() => { const d = document.querySelector('#paint').getContext('2d').getImageData(0, 0, 1536, 1536).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; return n; }),
    lesson: async (id, step = 1) => { await page.evaluate(([id, step]) => { __colorfun.setMode('learn'); return __colorfun.newDrawing(id, { step }); }, [id, step]); },
    // draws the new lines of this step like a child: wobbly, and circles do not quite close
    trace: async () => {
      const lines = await page.evaluate(() => { const C = __colorfun, d = C.state.pic.drawing, s = C.LESSONS.find(l => l.id === d.subject).steps[d.step - 1]; return [...s.lines.map(l => l.split(' ').map(p => p.split(',').map(Number))), ...s.dots.map(([x, y]) => [[x - 6, y], [x + 6, y + 5], [x, y - 5]])]; });
      for (const l of lines) { const every = Math.max(1, Math.floor(l.length / 14)), p = l.filter((_, i) => i % every === 0 || i === l.length - 1), shut = Math.hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]) < 3 && p.length > 6; if (shut) { const [a, z] = [p.at(-2), p.at(-1)], d = Math.hypot(z[0] - a[0], z[1] - a[1]), k = Math.max(0, 1 - 18 / d); p[p.length - 1] = [a[0] + (z[0] - a[0]) * k, a[1] + (z[1] - a[1]) * k]; } await h.drag(p.map(([x, y], i) => [x + Math.sin(i * 1.7) * 4, y + Math.cos(i * 2.3) * 4])); await wait(30); }
    },
    ready: () => page.waitForFunction(() => __colorfun.state.ready, null, { timeout: 15000 }),
    until: (fn, arg) => page.waitForFunction(fn, arg, { timeout: 15000 }),
  };
  try { await fn(h); if (app.errors.length) throw new Error(app.errors.join(' | ')); console.log(`ok    ${name} (${((Date.now() - t0) / 1000).toFixed(1)} s)`); }
  catch (e) { bad++; console.log(`WRONG ${name}: ${e.message.split('\n').slice(0, 2).join(' ')} ${(e.stack.match(/check-app\.js:\d+:\d+/g) || []).slice(0, 3).join(' ')}`); }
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
    await h.page.evaluate(() => __colorfun.openMade({ id: 'monster-1', parts: { body: 1, eyes: 1, mouth: 1, top: 1, arms: 1, legs: 1, tummy: 1 }, building: true })); await wait(300);
    for (let i = 1; i <= 7; i++) { await h.page.locator('#levels .part').nth(i - 1).tap(); await sizes(`monster part ${i}`); }
    await h.page.evaluate(() => { __colorfun.setMode('robot'); return __colorfun.openMade({ id: 'robot-1', type: 'robot', parts: { head: 2, eyes: 1, mouth: 1, top: 4, body: 1, panel: 1, arms: 1, legs: 2 }, building: true }); }); await wait(300);
    for (let i = 1; i <= 8; i++) { await h.page.locator('#levels .part').nth(i - 1).tap(); await sizes(`robot part ${i}`); }
    await h.lesson('train'); await sizes('draw, trace'); await h.tap('[aria-label=copy]'); await wait(200);
    const r = await h.page.evaluate(() => [...document.querySelectorAll('#levels button, .card')].map(b => b.getBoundingClientRect()).filter(r => r.width < 43.5 || r.height < 43.5 || r.x < 0 || r.y < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1).length); ok(!r, `draw, copy: ${r} buttons are too small or off the screen`);
    const b = await h.page.locator('#board').boundingBox(); ok(b.width >= Math.min(w, hgt) * 0.7, `draw, copy: the page is only ${b.width | 0} wide`);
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

  await check('robot: build, color, dance, come back, change, remove', async h => {
    await h.page.evaluate(() => __colorfun.setMode('robot')); await h.tap('button[aria-label="New robot"]'); await wait(700);
    for (const [part, choice] of [[0, 2], [3, 4], [6, 2], [7, 1]]) { await h.page.locator('#levels .part').nth(part).tap(); await h.page.locator('#colors .thing').nth(choice).tap(); }
    const parts = await h.page.evaluate(() => __colorfun.state.pic.made.parts); ok(parts.head === 2 && parts.top === 4 && parts.arms === 2 && parts.legs === 1, 'the chosen parts are not used');
    await h.tap('.go'); await wait(900); ok(await h.page.locator('#tools:visible').count() === 1, 'no coloring'); await h.tapAt(500, 535); await wait(400); const n = await h.painted(); ok(n > 1000, 'cannot be colored');
    await h.tap('#danceBtn'); await h.until(() => document.querySelector('#board.dancing')); await wait(500); ok(await h.page.evaluate(() => { const d = document.querySelector('#fx').getContext('2d').getImageData(700, 700, 100, 100).data; return d.some(v => v); }), 'does not dance'); await h.tapAt(500, 500); ok(await h.page.locator('#board.dancing').count() === 0, 'does not stop'); ok(await h.painted() === n, 'dancing changed the robot');
    await h.page.evaluate(() => { const b = document.querySelector('#danceBtn'); b.click(); b.click(); }); await wait(700); ok(await h.page.locator('#board.dancing').count() === 0 && await h.page.locator('#danceBtn.sel').count() === 0, 'dances although it was stopped at once');
    await h.page.evaluate(() => { document.querySelector('#danceBtn').click(); document.querySelector('#backBtn').click(); }); await wait(700); ok(await h.page.locator('#board.dancing').count() === 0, 'dances after leaving');
    ok(await h.page.locator('#packGrid .tile img').count() === 1, 'no colored thumbnail'); await h.page.locator('#packGrid .tile').nth(1).tap(); await wait(800); ok(await h.painted() === n, 'the colors are gone');
    await h.tap('#trashBtn'); await h.tap('#confirmYes'); await wait(300); ok(await h.page.locator('.go:visible').count() === 1, 'does not go back to choosing parts'); await h.tap('#trashBtn'); await h.tap('#confirmYes'); await wait(500); ok(await h.page.locator('#packGrid .tile').count() === 1, 'was not removed');
  });
  await check('robot: dances to the end', async h => {
    await h.page.evaluate(() => { __colorfun.setMode('robot'); return __colorfun.openMade({ id: 'robot-1', type: 'robot', parts: { head: 0, eyes: 0, mouth: 0, top: 0, body: 0, panel: 0, arms: 0, legs: 0 } }); }); await h.tap('#danceBtn'); await h.until(() => document.querySelector('#board.dancing')); await wait(12000); ok(await h.page.locator('#board.dancing').count() === 1, 'stops too early'); await wait(2500); ok(await h.page.locator('#board.dancing').count() === 0, 'goes on for ever');
  });
  await check('robot: monsters and robots stay apart', async h => {
    for (const kind of ['monster', 'robot', 'robot']) { await h.page.evaluate(k => __colorfun.setMode(k), kind); await wait(200); await h.tap(`button[aria-label="New ${kind}"]`); await wait(600); await h.tap('.go'); await wait(600); await h.tap('#backBtn'); await wait(300); }
    for (const [kind, n] of [['monster', 2], ['robot', 3]]) { await h.page.evaluate(k => __colorfun.setMode(k), kind); await wait(300); ok(await h.page.locator('#packGrid .tile').count() === n, `${kind}: wrong number on the shelf`); }
  });

  // ----- learn to draw -----
  const ink = h => h.painted();
  await check('draw: a whole lesson, then color, sticker, dance, come back', async h => {
    await h.page.evaluate(() => __colorfun.setMode('learn')); await h.tap('[aria-label="Fish"]'); await h.ready();
    for (let i = 0; i < 4; i++) { await wait(300); await h.trace(); ok(await h.page.evaluate(() => __colorfun.state.pic.drawing.step) === i + 1, 'the step is wrong'); await h.tap(i < 3 ? '.next' : '[aria-label="color it"]'); }
    await h.until(() => __colorfun.state.ready && __colorfun.state.pic.drawing.done); await wait(400);
    ok(await h.page.evaluate(() => !document.querySelector('#under').innerHTML), 'the guide is still there'); ok(await h.painted() === 0, 'the page is not clean for coloring');
    await h.tap('.tool[data-tool=fill]'); await h.tapAt(450, 620); await wait(450); const body = await h.painted(); ok(body > 150000 && body < 600000, `the body of the fish does not fill well (${body})`);
    await h.tapAt(850, 510); await wait(450); const tail = await h.painted() - body; ok(tail > 20000 && tail < 200000, `the tail does not fill well (${tail})`);
    await h.tap('#stickerBtn'); await h.tap('.traysticker'); await h.tap('#danceBtn'); await wait(600); ok(await h.page.locator('#board.dancing').count() === 1, 'does not dance'); await h.tapAt(500, 500);
    await h.tap('#backBtn'); await wait(700); await h.tap('[aria-label="My drawings"]'); await wait(600); ok(await h.page.locator('#picGrid .tile img').count() === 1, 'the drawing is not on the shelf');
    await h.page.reload(); await h.until(() => window.__colorfun); await h.page.evaluate(() => __colorfun.setMode('learn')); await wait(300); await h.tap('[aria-label="My drawings"]'); await wait(300); await h.tap('#picGrid .tile'); await h.ready();
    ok(await h.painted() === body + tail, 'the colors are gone'); ok(await h.page.locator('.sticker').count() === 1, 'the sticker is gone'); ok(await h.page.evaluate(() => { const d = document.querySelector('#lines').getContext('2d').getImageData(0, 0, 1536, 1536).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; return n; }) > 20000, 'the lines are gone');
    await h.tap('#backBtn'); await wait(400); ok(await h.page.evaluate(() => document.querySelector('.screen.active').id) === 'pack', 'does not go back to the shelf');
    await h.tap('#picGrid .tile'); await h.ready(); await h.tap('#trashBtn'); await h.tap('#confirmYes'); await wait(600); await h.ready(); ok(await ink(h) > 20000 && await h.page.evaluate(() => __colorfun.game.kind) === 'learn', 'does not go back to drawing');
    await h.tap('#trashBtn'); await h.tap('#confirmYes'); await wait(200); ok(await ink(h) === 0, 'the page is not empty'); await h.tap('#trashBtn'); await h.tap('#confirmYes'); await wait(700); ok(await h.page.locator('[aria-label="My drawings"]:disabled').count() === 1, 'was not removed');
  });
  await check('draw: leave in the middle, come back, turn the iPad, go on', async h => {
    await h.lesson('cat'); await h.trace(); await h.tap('.next'); await h.trace(); await h.tap('#undoBtn'); const n = await ink(h); ok(n > 5000, 'no line'); await h.tap('#backBtn'); await wait(700);
    await h.tap('[aria-label="My drawings"]'); await wait(400); await h.tap('#picGrid .tile'); await h.ready(); ok(await ink(h) === n, 'the lines are gone'); ok(await h.page.evaluate(() => __colorfun.state.pic.drawing.step) === 2, 'the step is gone');
    await h.page.setViewportSize({ width: 810, height: 1080 }); await wait(300); ok(await ink(h) === n, 'turning changed the drawing'); await h.trace(); ok(await ink(h) > n, 'cannot draw after turning'); await h.tap('[aria-label="step back"]'); ok(await h.page.evaluate(() => __colorfun.state.pic.drawing.step) === 1, 'no step back'); ok(await ink(h) > n, 'going back removed lines');
    await h.tap('[aria-label=copy]'); await h.page.setViewportSize({ width: 1080, height: 810 }); await wait(300); ok(await h.page.locator('.card svg').count() === 1, 'no example'); ok(await h.page.locator('#under svg').count() === 0, 'the guide shows although it should be copied');
    await h.tap('.card'); await wait(200); ok(await h.page.locator('.bigcard svg').count() === 1, 'the example does not get big'); const m = await ink(h); await h.tapAt(300, 300); await wait(100); ok(await h.page.locator('.bigcard').count() === 0 && await ink(h) === m, 'closing the big example draws');
    await h.tap('.pen[aria-label=eraser]'); await h.drag([[290, 330], [400, 330], [700, 330], [720, 330]]); ok(await ink(h) < m, 'the eraser does nothing');
  });
  await check('draw: next always works, with an empty page too', async h => {
    await h.lesson('sun'); for (let i = 0; i < 2; i++) await h.tap('.next'); await h.tap('[aria-label="color it"]'); await h.until(() => __colorfun.state.ready && __colorfun.game.kind === null); await h.tapAt(500, 500); await wait(400); ok(await h.painted() > 2e6, 'an empty page cannot be filled');
  });
  await check('draw: quick double taps', async h => {
    await h.page.evaluate(() => { __colorfun.setMode('learn'); const t = document.querySelector('[aria-label="Cat"]'); t.click(); t.click(); document.querySelector('[aria-label="Dog"]').click(); }); await h.ready(); await wait(300); ok(await h.page.evaluate(() => __colorfun.state.pic.drawing.subject) === 'dog', 'the wrong lesson opened');
    await h.trace(); await h.page.evaluate(() => { for (let i = 0; i < 12; i++) { const b = document.querySelector('.next') || document.querySelector('[aria-label="color it"]'); b.click(); } }); await h.until(() => __colorfun.state.ready && __colorfun.game.kind === null); await wait(900);
    ok(await h.page.evaluate(() => __colorfun.state.pic.drawing.step) === 6, 'the steps got mixed up'); await h.tap('#backBtn'); await wait(600); await h.tap('[aria-label="My drawings"]'); await wait(400); ok(await h.page.locator('#picGrid .tile').count() === 1, 'more than one drawing was made');
    await h.page.evaluate(() => { const t = document.querySelector('#picGrid .tile'); t.click(); document.querySelector('#backBtn').click(); }); await wait(700); ok(await h.page.evaluate(() => document.querySelector('.screen.active').id) === 'pack', 'a picture opens after leaving');
  });
  await check('draw: undo after starting over, and back goes where the child came from', async h => {
    await h.lesson('cat', 3); await h.trace(); const n = await ink(h); await h.tap('#trashBtn'); await h.tap('#confirmYes'); await wait(200); ok(await h.page.evaluate(() => __colorfun.state.pic.drawing.step) === 1 && await ink(h) === 0, 'does not start over');
    await h.tap('#undoBtn'); await wait(200); ok(await ink(h) === n && await h.page.evaluate(() => __colorfun.state.pic.drawing.step) === 3, 'undo does not bring back the lines with their step'); await h.tap('#backBtn'); await wait(700);
    await h.tap('[aria-label="My drawings"]'); await wait(300); await h.tap('#pack [data-go=home]'); await wait(300); await h.tap('[aria-label="Apple"]'); await h.ready(); await h.tap('#backBtn'); await wait(400); ok(await h.page.evaluate(() => document.querySelector('.screen.active').id) === 'home', 'back goes to the shelf instead of the lessons');
  });
  await check('draw: works on the first iPadOS of the oldest iPad', async h => {      // no Array.at before iPadOS 15.4
    await h.page.evaluate(() => { delete Array.prototype.at; delete String.prototype.at; delete Object.hasOwn; delete Array.prototype.findLast; window.structuredClone = undefined; });
    await h.page.evaluate(() => { __colorfun.setMode('learn'); return __colorfun.newDrawing('apple'); }); ok(await h.page.evaluate(() => __colorfun.state.ready), 'a lesson does not open'); await h.trace(); await h.tap('.next'); await h.tap('.next'); await h.tap('[aria-label="color it"]'); await h.ready(); await h.tapAt(500, 700); await wait(400); ok(await h.painted() > 1e5, 'cannot be colored');
    await h.page.evaluate(() => { __colorfun.setMode('robot'); return __colorfun.openMade({ id: 'robot-1', type: 'robot', parts: { head: 0, eyes: 0, mouth: 0, top: 0, body: 0, panel: 0, arms: 0, legs: 0 } }); }); await h.tap('#danceBtn'); await h.until(() => document.querySelector('#board.dancing'));
    await h.tap('#trashBtn'); await h.tap('#confirmYes'); await wait(300); ok(await h.page.locator('.go:visible').count() === 1 && await h.page.locator('#board.dancing').count() === 0, 'the robot dances on in the builder');
  });
  await check('draw: put away during a line', async h => {
    await h.lesson('apple'); const cdp = await h.page.context().newCDPSession(h.page), [x, y] = await h.at(300, 300), t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    await t('touchStart', x, y); await t('touchMove', x + 60, y + 20); await wait(60); await h.page.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await wait(900); await h.page.reload(); await h.until(() => window.__colorfun);
    await h.page.evaluate(() => __colorfun.setMode('learn')); await wait(300); await h.tap('[aria-label="My drawings"]'); await wait(300); await h.tap('#picGrid .tile'); await h.ready(); ok(await ink(h) > 300, 'the line is gone');
  });
  // a photo from a phone: big, lying on its side, with a note that says how to turn it
  const photo = (h, w = 4000, hgt = 3000) => h.page.evaluate(async ([w, hgt]) => {
    const c = document.createElement('canvas'); c.width = w; c.height = hgt; const g = c.getContext('2d'); g.fillStyle = '#2e7d32'; g.fillRect(0, 0, w, hgt); g.fillStyle = '#e53935'; g.fillRect(0, 0, w / 4, hgt);      // red on the left: on top once it is turned
    const b = new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/jpeg', 0.8))).arrayBuffer()), exif = [0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0];
    window.photoFile = new File([b.slice(0, 2), new Uint8Array(exif), b.slice(2)], 'photo.jpg', { type: 'image/jpeg' });
  }, [w, hgt]);
  await check('photo: trace it, nothing of it is kept', async h => {
    await photo(h); await h.page.evaluate(() => { __colorfun.setMode('learn'); return __colorfun.pickPhoto(photoFile); }); await h.ready();
    const p = await h.page.evaluate(() => { const c = document.querySelector('#under canvas'), d = (x, y) => [...c.getContext('2d').getImageData(x, y, 1, 1).data]; return { w: c.width, h: c.height, top: d(c.width / 2, 20), low: d(c.width / 2, c.height - 20), faint: getComputedStyle(c).opacity }; });
    ok(p.h === 1100 && p.w === 825, `not small and upright: ${p.w} x ${p.h}`); ok(p.top[0] > 180 && p.low[1] > p.low[0], 'the photo is not turned the right way'); ok(+p.faint < 0.6, 'the photo is not faint');
    await h.drag([[300, 300], [500, 250], [700, 300], [700, 700], [300, 700], [300, 315]]); const n = await ink(h); await h.tap('[aria-label=copy]'); ok(await h.page.locator('.card canvas').count() === 1, 'the photo is not beside the page'); await h.tap('[aria-label=trace]'); await wait(1200);
    // everything that is stored, looked at pixel by pixel: no red and no green
    const colors = () => h.page.evaluate(async () => { const d = await new Promise(r => { const q = indexedDB.open('colorfun'); q.onsuccess = () => r(q.result); }), seen = []; for (const s of ['paint', 'thumbs']) { const t = d.transaction(s).objectStore(s), all = q => new Promise(r => { q.onsuccess = () => r(q.result); }), [keys, vals] = [await all(t.getAllKeys()), await all(d.transaction(s).objectStore(s).getAll())]; for (const [i, v] of vals.entries()) { const b = v instanceof Blob ? v : typeof v === 'string' && v.startsWith('data:') ? await (await fetch(v)).blob() : null; if (!b) { seen.push([keys[i], 0]); continue; } const m = await createImageBitmap(b), c = document.createElement('canvas'); c.width = m.width; c.height = m.height; const g = c.getContext('2d'); g.drawImage(m, 0, 0); const px = g.getImageData(0, 0, c.width, c.height).data; let bad = 0; for (let j = 0; j < px.length; j += 4) if (px[j + 3] > 30 && Math.max(px[j], px[j + 1], px[j + 2]) - Math.min(px[j], px[j + 1], px[j + 2]) > 40) bad++; seen.push([keys[i], bad]); } } d.close(); return seen; });
    let c = await colors(); ok(c.length >= 3 && c.every(q => !q[1]), `something of the photo is stored: ${c}`);
    await h.page.reload(); await h.until(() => window.__colorfun); await h.page.evaluate(() => __colorfun.setMode('learn')); await wait(300); await h.tap('[aria-label="My drawings"]'); await wait(300); await h.tap('#picGrid .tile'); await h.ready();
    ok(await ink(h) === n, 'the drawing is gone with the photo'); ok(await h.page.locator('#under canvas').count() === 0, 'the photo is still there'); await h.drag([[400, 400], [450, 420], [500, 400]]); ok(await ink(h) > n, 'cannot go on without the photo');
    await photo(h, 800, 600); await h.page.evaluate(() => __colorfun.pickPhoto(photoFile)); ok(await h.page.locator('#under canvas').count() === 1, 'the photo cannot be chosen again');
    await h.tap('[aria-label="color it"]'); await h.until(() => __colorfun.state.ready && __colorfun.game.kind === null); ok(await h.page.locator('#under canvas').count() === 0, 'the photo stays at the end'); await h.tapAt(600, 600); await wait(400); const f = await h.painted(); ok(f > 200000 && f < 600000, `does not fill well (${f})`);
    await h.tap('#undoBtn'); await wait(1100); c = await colors(); ok(c.every(q => !q[1]), `something of the photo is stored: ${c}`);
  });
  await check('photo: a file that is not a picture, and leaving while it loads', async h => {
    await h.page.evaluate(async () => { const warn = console.warn; console.warn = () => {}; __colorfun.setMode('learn'); await __colorfun.pickPhoto(new File(['hello'], 'x.jpg', { type: 'image/jpeg' })); console.warn = warn; }); ok(await h.page.evaluate(() => document.querySelector('.screen.active').id) === 'home', 'opens something');
    await photo(h); await h.page.evaluate(() => { __colorfun.pickPhoto(photoFile); document.querySelector('[aria-label="Cat"]').click(); }); await wait(1500); ok(await h.page.evaluate(() => __colorfun.state.pic.drawing.subject) === 'cat', 'the photo opens over another drawing');
  });

  // ----- when saving or reading goes wrong. The faults are put into the browser's own storage functions. -----
  const faults = h => h.page.evaluate(() => {
    const D = IDBDatabase.prototype, S = IDBObjectStore.prototype, real = { tx: D.transaction, get: S.get, put: S.put };
    window.fault = {};
    D.transaction = function (...a) {
      window.lastDb = this; return real.tx.apply(this, a);
    };
    S.put = function (...a) { const q = real.put.apply(this, a); if (fault.full) q.addEventListener('success', () => this.transaction.abort()); return q; };   // what a full device does: abort, no error
    S.get = function (k) { if (fault.read > 0 && (!fault.key || fault.key === k)) { fault.read--; throw new Error('read fails'); } return real.get.call(this, k); };
    window.stored = async k => { const d = await new Promise(r => { const q = indexedDB.open('colorfun'); q.onsuccess = () => r(q.result); }); const v = await new Promise(r => { const q = real.get.call(real.tx.call(d, 'paint', 'readonly').objectStore('paint'), k); q.onsuccess = () => r(q.result); }); d.close(); return v && (v.size || v); };
  });
  const leave = async h => { await h.tap('#backBtn'); await wait(500); };
  await check('storage: a full device', async h => {
    await faults(h); await h.open('color', 'food-donut'); await h.page.evaluate(() => { fault.full = true; });
    await h.tapAt(500, 180); await wait(1300); const n = await h.painted(); await leave(h);
    await Promise.race([h.open('color', 'food-donut'), wait(8000)]);
    ok(await h.page.evaluate(() => __colorfun.state.ready), 'the picture never opens again'); ok(await h.painted() === n, 'the coloring is gone while the app is still open');
    await h.tapAt(20, 20); await wait(400); ok(await h.painted() > n, 'cannot be colored');
    await h.page.evaluate(() => { fault.full = false; }); await h.tap('#backBtn'); await wait(900); ok(await h.page.evaluate(() => stored('food-donut')) > 1000, 'not saved once there is room again');
  });
  await check('storage: a retried save never replaces a newer one', async h => {
    await faults(h); await h.open('color', 'food-donut'); await h.page.evaluate(() => { fault.full = true; });
    await h.tapAt(500, 180); await wait(1300); const n = await h.painted(); await h.page.evaluate(() => { fault.full = false; });
    await h.tapAt(20, 20); await wait(400); const m = await h.painted(); ok(m > n, 'cannot be colored'); await leave(h); await wait(1200);
    await h.page.reload(); await h.until(() => window.__colorfun); await h.open('color', 'food-donut'); ok(await h.painted() === m, 'the older picture came back');
  });
  await check('storage: leaving works when the small picture cannot be made', async h => {
    await h.open('color', 'food-donut'); await h.tapAt(500, 180); await wait(400); const n = await h.painted();
    await h.page.evaluate(() => { const o = HTMLCanvasElement.prototype.toDataURL; HTMLCanvasElement.prototype.toDataURL = function (...a) { HTMLCanvasElement.prototype.toDataURL = o; throw new Error('no memory'); }; });
    await h.tap('#backBtn'); await wait(600); ok(await h.page.evaluate(() => document.querySelector('.screen.active').id) !== 'draw', 'the back button does nothing');
    await h.open('color', 'food-donut'); ok(await h.painted() === n, 'the coloring is lost');
  });
  await check('storage: reading fails once, and always', async h => {
    await faults(h); await h.open('color', 'food-donut'); await h.tapAt(500, 180); await wait(400); const n = await h.painted(); await leave(h);
    await h.page.evaluate(() => { fault.key = 'food-donut'; fault.read = 1; }); await h.open('color', 'food-donut'); ok(await h.painted() === n, 'one failed read shows an empty page'); await leave(h);
    const size = await h.page.evaluate(() => stored('food-donut'));
    await h.page.evaluate(() => { fault.read = 1e9; }); await h.open('color', 'food-donut'); await h.tapAt(20, 20); await wait(400); ok(await h.painted() > 1000, 'cannot be colored'); await wait(1000); await leave(h);
    ok(await h.page.evaluate(() => stored('food-donut')) === size, 'the saved picture was overwritten');
    await h.page.evaluate(() => { fault.read = 0; }); await h.open('color', 'food-donut'); ok(await h.painted() === n, 'the saved picture is gone');
  });
  await check('storage: the saved picture cannot be shown', async h => {
    await faults(h); await h.open('color', 'food-donut'); await h.tapAt(500, 180); await wait(400); const n = await h.painted(); await leave(h); const size = await h.page.evaluate(() => stored('food-donut'));
    await h.page.evaluate(() => { window.realBitmap = createImageBitmap; window.createImageBitmap = () => Promise.reject(new Error('x')); });
    await h.open('color', 'food-donut'); await h.tapAt(20, 20); await wait(1400); await leave(h); ok(await h.page.evaluate(() => stored('food-donut')) === size, 'the saved picture was overwritten');
    await h.page.evaluate(() => { window.createImageBitmap = realBitmap; }); await h.open('color', 'food-donut'); ok(await h.painted() === n, 'the saved picture is gone'); await leave(h);
    await h.page.evaluate(() => { window.createImageBitmap = () => Promise.reject(new Error('x')); }); await h.open('color', 'food-donut'); await h.tap('#trashBtn'); await h.tap('#confirmYes'); await h.tapAt(20, 20); await wait(1400); await leave(h);
    await h.page.evaluate(() => { window.createImageBitmap = realBitmap; }); await h.open('color', 'food-donut'); ok(await h.painted() > 1000 && await h.painted() !== n, 'a broken picture cannot be started over');
  });
  await check('storage: stickers and the reveal survive a failed read', async h => {
    await faults(h); await h.open('color', 'food-donut'); await h.tap('#stickerBtn'); await h.tap('.traysticker'); await wait(300); await leave(h);
    await h.page.evaluate(() => { fault.key = 'food-donut:stickers'; fault.read = 1e9; }); await h.open('color', 'food-donut'); await h.tap('#stickerBtn'); await h.tap('.traysticker'); await h.tap('#stickerBtn'); await h.tap('.traysticker'); await wait(300); await leave(h);
    await h.page.evaluate(() => { fault.read = 0; }); await h.open('color', 'food-donut'); ok(await h.page.locator('.sticker').count() === 1, 'the saved stickers were overwritten');
    await h.open('scratch', 'food-cake'); const rows = []; for (let y = 30; y < 1000; y += 55) rows.push([10, y], [350, y], [700, y], [990, y]); await h.drag(rows); await h.until(() => __colorfun.game.kind === null); await wait(1300); await leave(h);
    await h.page.evaluate(() => { fault.key = 'scratch:food-cake:done'; fault.read = 1e9; }); await h.open('scratch', 'food-cake'); ok(await h.page.evaluate(() => __colorfun.game.kind) === null, 'the colored picture is covered again');
  });
  await check('storage: the connection is lost', async h => {
    await faults(h); await h.open('color', 'food-donut'); await h.tapAt(500, 180); await wait(1300); await h.page.evaluate(() => lastDb.close());
    await h.tapAt(20, 20); await wait(1300); const n = await h.painted(); await leave(h); await h.open('color', 'food-donut'); ok(await h.painted() === n, 'later coloring is not saved');
  });
  await check('storage: the list of monsters survives a failed read', async h => {
    await faults(h); await h.page.evaluate(() => __colorfun.setMode('monster')); await h.tap('button[aria-label="New monster"]'); await wait(700); await h.tap('.go'); await wait(700); await leave(h);
    const list = await h.page.evaluate(() => stored('monster-list')); await h.page.evaluate(() => { fault.key = 'monster-list'; fault.read = 1e9; __colorfun.setMode('monster'); }); await wait(300);
    await h.tap('button[aria-label="New monster"]'); await wait(900); ok(await h.page.locator('.go:visible').count() === 1, 'no new monster can be made'); await h.tap('.dice'); await wait(300);
    ok(await h.page.evaluate(() => stored('monster-list')) === list, 'the list was overwritten');
    await h.page.evaluate(() => { fault.read = 0; }); await h.tap('.dice'); await wait(300); await h.tap('#backBtn'); await wait(500); ok(await h.page.locator('#packGrid .tile').count() === 3, 'not both monsters are on the shelf');
  });
  await check('storage: a full device while drawing', async h => {
    await faults(h); await h.lesson('apple'); await h.page.evaluate(() => { fault.full = true; }); await h.trace(); await wait(1300); const n = await ink(h); await h.tap('#backBtn'); await wait(800);
    await h.page.evaluate(() => { fault.full = false; }); await h.lesson('sun'); await h.trace(); await wait(1500); await h.page.reload(); await h.until(() => window.__colorfun); await h.page.evaluate(() => __colorfun.setMode('learn')); await wait(300); await h.tap('[aria-label="My drawings"]'); await wait(400);
    ok(await h.page.locator('#picGrid .tile').count() === 2, 'not both drawings are on the shelf'); await h.page.locator('#picGrid .tile').nth(1).tap(); await h.ready(); ok(await ink(h) === n, 'the lines were not saved once there was room again');
  });
  await check('storage: finishing a drawing on a full device', async h => {
    await faults(h); await h.lesson('apple', 3); await h.page.evaluate(() => { fault.full = true; }); await h.drag([[250, 300], [750, 300], [750, 750], [250, 750], [250, 320]]); await h.tap('[aria-label="color it"]'); await h.until(() => __colorfun.state.ready && __colorfun.game.kind === null);
    await h.tapAt(400, 650); await wait(400); const f = await h.painted(); ok(f > 200000 && f < 800000, `does not fill well (${f})`);
  });
  await check('storage: the list of drawings cannot be read for a moment', async h => {
    await faults(h); await h.page.evaluate(() => { fault.key = 'drawing-list'; fault.read = 1e9; }); await h.lesson('apple'); await h.trace(); await wait(1300); await h.page.evaluate(() => { fault.read = 0; }); await wait(2000); await h.tap('#backBtn'); await wait(700);
    await h.tap('[aria-label="My drawings"]'); await wait(400); ok(await h.page.locator('#picGrid .tile').count() === 1, 'the drawing is not on the shelf');
  });
  await check('storage: damaged lines, and starting over', async h => {
    await h.lesson('apple'); await h.trace(); await wait(1300); await h.tap('#backBtn'); await wait(600);
    await h.page.evaluate(async () => { const d = await new Promise(r => { const q = indexedDB.open('colorfun'); q.onsuccess = () => r(q.result); }), s = d.transaction('paint', 'readwrite').objectStore('paint'), k = await new Promise(r => { const q = s.getAllKeys(); q.onsuccess = () => r(q.result.find(k => /:ink$/.test(k))); }); await new Promise(r => { const q = s.put(new Blob(['no picture']), k); q.onsuccess = r; }); d.close(); });
    await h.tap('[aria-label="My drawings"]'); await wait(300); await h.tap('#picGrid .tile'); await h.ready(); await h.trace(); await h.tap('#trashBtn'); await h.tap('#confirmYes'); await wait(200); await h.trace(); const n = await ink(h); ok(n > 1000, 'no line'); await wait(1300); await h.tap('#backBtn'); await wait(700);
    await h.tap('#picGrid .tile'); await h.ready(); ok(await ink(h) === n, 'the new lines are gone');
  });
  await check('storage: lines that cannot be read are not saved over', async h => {
    await faults(h); await h.lesson('apple'); await h.trace(); await wait(1300); const n = await ink(h), key = await h.page.evaluate(() => `learn:${__colorfun.state.pic.id}:ink`); await h.tap('#backBtn'); await wait(500); const size = await h.page.evaluate(k => stored(k), key); ok(size > 500, 'not saved');
    await h.page.evaluate(k => { fault.key = k; fault.read = 1e9; }, key); await h.tap('[aria-label="My drawings"]'); await wait(300); await h.tap('#picGrid .tile'); await h.ready(); await h.drag([[100, 100], [200, 150], [300, 100]]); await wait(1300); await h.tap('#backBtn'); await wait(500); ok(await h.page.evaluate(k => stored(k), key) === size, 'the saved lines were overwritten');
    await h.page.evaluate(() => { fault.read = 0; }); await h.tap('#picGrid .tile'); await h.ready(); ok(await ink(h) === n, 'the saved lines are gone');
  });
  await check('storage: nothing works at all', async h => {
    await h.page.evaluate(() => { IDBDatabase.prototype.transaction = function () { return { objectStore: () => ({ get: () => ({}), put: () => ({}), delete: () => ({}) }), abort() {} }; }; });   // never answers
    await Promise.race([h.open('color', 'food-donut'), wait(14000)]); ok(await h.page.evaluate(() => __colorfun.state.ready), 'waits forever'); await h.tapAt(500, 180); await wait(400); ok(await h.painted() > 1000, 'cannot be colored');
  });

  // ----- quick fingers -----
  await check('monster: a changed monster gets a new tile', async h => {
    await h.page.evaluate(() => __colorfun.setMode('monster')); await h.tap('button[aria-label="New monster"]'); await wait(700); await h.page.locator('#colors .thing').nth(0).tap(); await h.tap('.go'); await wait(800);
    await h.tapAt(500, 700); await wait(1300); await h.tap('#trashBtn'); await h.tap('#confirmYes'); await wait(500); await h.page.locator('#colors .thing').nth(5).tap(); await h.tap('.go'); await wait(800); await h.tap('#backBtn'); await wait(600);
    const old = await h.page.evaluate(() => { const i = document.querySelectorAll('#packGrid .tile')[1].querySelector('img'); return !!i; }); ok(!old, 'the tile still shows the old monster');
  });
  await check('color: the app is put away during a fill and during a stroke', async h => {
    const hide = () => h.page.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; });
    const saved = id => h.page.evaluate(async id => { await __colorfun.saving.get(id); const d = await new Promise(r => { const q = indexedDB.open('colorfun'); q.onsuccess = () => r(q.result); }); const b = await new Promise(r => { const q = d.transaction('paint').objectStore('paint').get(id); q.onsuccess = () => r(q.result); }); d.close(); if (!b) return 0; const m = await createImageBitmap(b), c = document.createElement('canvas'); c.width = c.height = 1536; const x = c.getContext('2d'); x.drawImage(m, 0, 0); const p = x.getImageData(0, 0, 1536, 1536).data; let n = 0; for (let i = 3; i < p.length; i += 4) if (p[i] > 40) n++; return n; }, id);
    await h.open('color', 'food-donut'); await h.page.evaluate(() => { __colorfun.fillAt(768, 276); }); await hide(); ok(await saved('food-donut') > 50000, 'the fill was not saved');
    await h.open('color', 'food-cake'); await h.tap('.tool[data-tool=marker]'); const cdp = await h.page.context().newCDPSession(h.page), [x, y] = await h.at(300, 300), t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    await t('touchStart', x, y); await t('touchMove', x + 40, y + 20); await wait(100); await hide(); ok(await saved('food-cake') > 300, 'the stroke was not saved'); await t('touchEnd');
    await h.tapAt(500, 500); await wait(100); ok(await h.painted() > 300, 'cannot go on');
  });
  await check('puzzle: another piece count right after the last piece', async h => {
    await h.open('puzzle', 'food-cake'); await h.page.locator('#levels .level').nth(0).tap(); await wait(200);
    for (let i = 0; i < 4; i++) { const p = await h.page.evaluate(i => { const q = __colorfun.game.pieces[i]; q.el.style.zIndex = 999; return [q.x + q.w / 2, q.y + q.h / 2, q.tx + q.w / 2, q.ty + q.h / 2].map(v => v * 1000); }, i); await h.drag([[p[0], p[1]], [p[2], p[3]]]); }
    await h.page.evaluate(() => document.querySelectorAll('#levels .level')[2].click()); await wait(700); ok(await h.page.locator('.piece').count() === 9, 'the new puzzle is gone');
  });
  await check('dots: another level while the picture appears', async h => {
    await h.open('dots', 'food-taco'); const dots = await h.page.evaluate(() => __colorfun.game.dots.map(d => [d.x / 1.536, d.y / 1.536])); await h.drag([...dots, dots[0]]);
    await h.until(() => +document.querySelector('#fx').style.opacity < 0.8); await h.page.evaluate(() => document.querySelectorAll('#levels .level')[1].click()); await wait(1200);
    ok(await h.page.evaluate(() => getComputedStyle(document.querySelector('#fx')).opacity) === '1', 'the top layer stays faint'); ok(await h.page.evaluate(() => getComputedStyle(document.querySelector('#lines')).opacity) === (await h.page.evaluate(() => __colorfun.game.kind) === 'dots' ? '0.12' : '1'), 'the outline stays faint');
  });
  await check('monster: another mode right after +', async h => {
    await h.page.evaluate(() => __colorfun.setMode('monster')); await wait(300);
    await h.page.evaluate(() => { document.querySelector('[aria-label="New monster"]').click(); document.querySelector('.mode').click(); }); await wait(1000);
    ok(await h.page.evaluate(() => document.querySelector('.screen.active').id) === 'home', 'the monster opens in another mode');
  });
  await check('monster: a tap while it is being removed', async h => {
    await h.page.evaluate(() => __colorfun.setMode('monster')); await wait(300); await h.tap('[aria-label="New monster"]'); await wait(900);
    await h.page.evaluate(() => { document.querySelector('#confirmYes').click(); document.querySelector('#colors .thing').click(); }); await wait(1000);
    await h.page.reload(); await h.until(() => window.__colorfun); await h.page.evaluate(() => __colorfun.setMode('monster')); await wait(600);
    ok(await h.page.locator('[aria-label="Monster"]').count() === 0, 'the removed monster is back');
  });
  await check('number: leaving right after the last space', async h => {
    await h.open('number', 'food-donut'); await h.page.evaluate(() => { window.sounds = 0; const o = AudioContext.prototype.createOscillator; AudioContext.prototype.createOscillator = function () { sounds++; return o.call(this); }; });
    for (let round = 0; round < 60; round++) {
      const it = await h.page.evaluate(() => { const C = __colorfun, left = C.game.items.filter(t => !t.done); if (left.length < 2 && !left.length) return null; const t = left[0], r = C.state.regions[t.id], L = C.state.labels, rows = []; for (let y = r.y0 + 8; y < r.y1; y += 36) { let a = -1, b = -1; for (let x = r.x0; x <= r.x1; x++) if (L[y * 1536 + x] === t.id) { if (a < 0) a = x; b = x; } if (a >= 0) rows.push([a / 1.536, y / 1.536], [b / 1.536, y / 1.536]); } document.querySelector(`.swatch[data-color="${t.color}"]`).click(); return [[t.x / 1.536, t.y / 1.536], ...rows]; });
      if (!it) break; await h.drag(it);
    }
    await h.page.evaluate(() => { document.querySelector('#backBtn').click(); window.sounds = 0; }); ok(await h.page.evaluate(() => __colorfun.game.items.every(t => t.done)), 'not finished'); await wait(900); ok(await h.page.evaluate(() => sounds) === 0, 'the celebration still plays');
  });
  const worker = async () => { while (queue.length) await run(queue.shift()); };
  await Promise.all(Array.from({ length: +process.env.AT_ONCE || 4 }, worker));
  console.log(bad ? `${bad} checks went wrong` : 'all checks passed'); process.exitCode = bad ? 1 : 0;
})();
