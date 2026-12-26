// Bundles the app into one self-contained HTML file (dist/color-fun.html), pictures included.
// Usage: node tools/build-single.js
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const done = new Map(), parts = [];
// every module becomes a function that returns what it exports; the ones it imports come first
function add(file) {
  if (done.has(file)) return done.get(file);
  const name = `m${done.size}`; done.set(file, name);
  const names = [];
  const code = read(file).replace(/^import (?:(\w+)|\{([^}]*)\}) from '([^']+)';$/gm, (_, whole, some, from) => {
    const dep = add(path.posix.join(path.posix.dirname(file), from));
    return whole ? `const ${whole} = ${dep}.default;` : `const {${some.replace(/ as /g, ': ')}} = ${dep};`;
  }).replace(/^export default /gm, () => { names.push('default: _default'); return 'const _default = '; })
    .replace(/^export (const|function) (\w+)/gm, (_, kind, n) => { names.push(n); return `${kind} ${n}`; });
  parts.push(`const ${name} = (() => {\n${code}\nreturn { ${names.join(', ')} };\n})();`);
  return name;
}
add('app.js');
const walk = d => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]);
const files = Object.fromEntries(walk('art').filter(f => f.endsWith('.png')).map(f => [f, 'data:image/png;base64,' + fs.readFileSync(path.join(root, f)).toString('base64')]));
const last = parts.pop();
const js = [...parts, `const FILES = ${JSON.stringify(files)};`,
  `for (const pack of ${done.get('art/index.js')}.default) for (const p of pack.pictures) { if (p.src) p.src = FILES[p.src]; if (p.thumb) p.thumb = FILES[p.thumb]; }`, last].join('\n');
const html = read('index.html')
  .replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${read('style.css')}\n</style>`)
  .replace('<script type="module" src="app.js"></script>', () => `<script type="module">\n${js}\n</script>`)
  .replace(/<link rel="(apple-touch-icon|manifest|icon)"[^>]*>\n/g, '');
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/color-fun.html'), html);
console.log('wrote dist/color-fun.html', (html.length / 1024).toFixed(0), 'KB');
