// Writes the list of files that must work offline into sw.js, with a cache name made from their contents.
// Run it before every commit that changes the app: a new name is what makes devices fetch the new version.
// Usage: node tools/build-sw.js            node tools/build-sw.js --check   (fails if sw.js is out of date)
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..'), at = f => path.join(root, f);
const walk = d => fs.readdirSync(at(d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]);
const files = ['index.html', 'style.css', ...fs.readdirSync(root).filter(f => /\.js$/.test(f) && f !== 'sw.js'), 'manifest.json', 'icon-180.png', 'icon-192.png', 'icon-512.png', ...walk('art')].sort();
const hash = crypto.createHash('sha256');
// line endings differ between computers; the name must not
for (const f of files) { const b = fs.readFileSync(at(f)); hash.update(f).update(/\.png$/.test(f) ? b : b.toString('utf8').replace(/\r\n/g, '\n')); }
const old = fs.readFileSync(at('sw.js'), 'utf8').replace(/\r\n/g, '\n');
const made = old.replace(/const CACHE = .*;/, `const CACHE = 'colorfun-${hash.digest('hex').slice(0, 12)}';`)
  .replace(/const FILES = \[[\s\S]*?\n\];/, `const FILES = [\n  './',\n${files.map(f => `  '${f}',`).join('\n')}\n];`);
const size = files.reduce((n, f) => n + fs.statSync(at(f)).size, 0);
if (process.argv.includes('--check')) { const ok = made === old; console.log(ok ? `sw.js is up to date (${files.length} files, ${(size / 1e6).toFixed(1)} MB)` : 'sw.js is OUT OF DATE: run node tools/build-sw.js'); process.exitCode = ok ? 0 : 1; }
else { fs.writeFileSync(at('sw.js'), made); console.log(`${files.length} files, ${(size / 1e6).toFixed(1)} MB`); }
