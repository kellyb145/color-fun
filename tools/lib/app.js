// Opens the real app in Chrome for the checks: serves the folder on a free port and returns the page.
const http = require('http'), fs = require('fs'), path = require('path');
const { launch } = require('./browser.js');
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.png': 'image/png' };
exports.root = path.join(__dirname, '..', '..');
exports.openApp = async (options = {}) => {
  const errors = [], server = http.createServer((q, a) => {
    const f = path.join(exports.root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
    fs.readFile(f, (e, b) => { a.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(f)] || 'text/plain' }); a.end(b || ''); });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await launch(), context = await browser.newContext({ viewport: { width: 1080, height: 810 }, hasTouch: true, ...options }), page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${server.address().port}/`); await page.waitForFunction(() => window.__colorfun);
  return { page, browser, errors, close: async () => { await browser.close(); server.close(); } };
};
