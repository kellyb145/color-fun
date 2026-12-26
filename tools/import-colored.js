// Turns flat colored cartoons (black closed outlines, one flat color per space, white background)
// into a picture pack: line art PNG, small thumbnail, color-by-number hints and connect-the-dots path.
// The colors come from the colored picture itself, so nothing has to be typed in by hand.
// Usage: NODE_PATH=... node tools/import-colored.js <folder with pictures> [pack id ...]
// Which pictures go in which pack: tools/packs.json. Per picture, to correct what the program cannot know:
//   swap {color: color}   fix [[x, y, color]]   back [[x, y]] background seen between things   dots [[x, y]]
//   opt {seal: [[x, y, x, y]]} closes a gap in an outline (in pixels of the 1536 px line art)
const fs = require('fs'), path = require('path');
const { launch } = require('./lib/browser.js'), { grayPng } = require('./lib/png.js');
const root = path.join(__dirname, '..'), packs = JSON.parse(fs.readFileSync(path.join(__dirname, 'packs.json'), 'utf8'));

// The colors a child can be asked to use: far enough apart to tell from each other.
const COLORS = ['#ffffff', '#e53935', '#fb8c00', '#fdd835', '#9ccc65', '#43a047', '#26a69a', '#4fc3f7', '#1e88e5', '#7e57c2',
  '#b39ddb', '#f48fb1', '#ec407a', '#ffccbc', '#ffe0b2', '#d7a86e', '#a1693f', '#bdbdbd', '#b3e5fc', '#fff59d'];
const lab = hex => {
  const [r, g, b] = (typeof hex === 'string' ? [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) : hex).map(v => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; });
  const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};
const gap = (p, q) => { const a = lab(p), b = lab(q); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };
const nearest = (c, list) => list.reduce((m, x) => gap(c, x) < gap(c, m) ? x : m, list[0]);

function colorsFor(areas, max, swap = {}) {
  const col = areas.map(a => { const c = a.edge ? '#ffffff' : nearest(a.rgb, COLORS); return swap[c] || c; });
  for (;;) {                                  // too many numbers: join the rarest color with its nearest neighbor
    const n = {}; col.forEach((c, i) => { if (c !== '#ffffff') n[c] = (n[c] || 0) + areas[i].n; });
    const used = Object.keys(n).sort((a, b) => n[a] - n[b]);
    if (used.length <= max) return col;
    let best = null;
    for (const a of used) for (const b of used) if (n[a] <= n[b] && a !== b) { const s = gap(a, b) * (1 + 10 * n[a] / 2359296); if (!best || s < best[0]) best = [s, a, b]; }
    col.forEach((c, i) => { if (c === best[1]) col[i] = best[2]; });
  }
}

(async () => {
  const [dir, ...only] = process.argv.slice(2);
  const browser = await launch(), page = await browser.newPage();
  await page.addScriptTag({ path: path.join(__dirname, 'lib/trace.js') });
  let bad = 0;
  for (const pack of packs) {
    if (only.length && !only.includes(pack.id)) continue;
    const extras = {};
    fs.mkdirSync(path.join(root, 'art', pack.id), { recursive: true }); fs.mkdirSync(path.join(root, 'art/thumbs'), { recursive: true });
    for (const p of pack.pictures) {
      const file = ['.jpg', '.png', '.webp'].map(x => path.join(dir, p.from + x)).find(f => fs.existsSync(f));
      if (!file) { console.log(`MISSING ${p.id} (${p.from})`); bad++; continue; }
      const url = `data:image/${path.extname(file) === '.png' ? 'png' : 'jpeg'};base64,` + fs.readFileSync(file).toString('base64');
      const r = await page.evaluate(([u, o]) => window.traceArt(u, o), [url, p.opt || {}]);
      const name = p.id.slice(pack.id.length + 1);
      const png = grayPng(Buffer.from(r.gray, 'base64'), 1536, 1536);
      fs.writeFileSync(path.join(root, 'art', pack.id, name + '.png'), png);
      fs.writeFileSync(path.join(root, 'art/thumbs', p.id + '.png'), grayPng(Buffer.from(r.thumb, 'base64'), 320, 320));
      const col = colorsFor(r.areas, p.max || 9, p.swap);
      const at = {}; for (const [x, y, c] of p.fix || []) at[[x, y]] = c;
      extras[p.id] = { bg: pack.bg, colors: r.areas.map((a, i) => [...a.at, at[a.at] || col[i]]), dots: p.dots || r.dots, ...(p.back && { back: p.back }) };
      const n = new Set(col.filter(c => c !== '#ffffff')).size;
      console.log(`${p.id}: ${r.areas.length} spaces, ${n} colors, ${r.dots.length} dots, line ${r.width.toFixed(1)}+${(2 * r.grow).toFixed(1)}, ${(png.length / 1024) | 0} KB` +
        (r.mixed.length ? `  MIXED ${JSON.stringify(r.mixed)}` : ''));
    }
    const meta = `id: '${pack.id}', title: ${JSON.stringify(pack.title)}, icon: '${pack.icon}',` + (pack.season ? ` season: ${JSON.stringify(pack.season)},` : '');
    fs.writeFileSync(path.join(root, 'art', pack.id + '.js'), `// Made by tools/import-colored.js from tools/packs.json. Edit that file and run the tool again.\nexport default {\n  ${meta}\n  pictures: [\n` +
      pack.pictures.filter(p => extras[p.id]).map(p => `    { id: '${p.id}', title: ${JSON.stringify(p.title)}, src: 'art/${pack.id}/${p.id.slice(pack.id.length + 1)}.png', thumb: 'art/thumbs/${p.id}.png' },`).join('\n') + '\n  ],\n};\n');
    fs.writeFileSync(path.join(root, 'art/extras', pack.id + '.js'), `// Made by tools/import-colored.js.\nexport default {\n` +
      Object.entries(extras).map(([id, e]) => `  '${id}': ${JSON.stringify(e)},`).join('\n') + '\n};\n');
  }
  await browser.close();
  process.exitCode = bad ? 1 : 0;
})();
