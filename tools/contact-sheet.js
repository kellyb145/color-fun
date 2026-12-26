// Draws every picture of a pack three ways, to check by eye: line art, colored in with the
// color-by-number hints, and the connect-the-dots path. Opens the real app, so it shows what the app does.
// Usage: NODE_PATH=... node tools/contact-sheet.js <out folder> <pack id> [pack id ...]
const fs = require('fs'), path = require('path');
const { openApp } = require('./lib/app.js');
(async () => {
  const [out, ...ids] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  const { page, close } = await openApp();
  for (const id of ids) for (const kind of ['lines', 'colored', 'dots']) {
    const url = await page.evaluate(async ([id, kind]) => {
      const C = window.__colorfun, pack = C.PACKS.find(p => p.id === id), T = 400, per = 4;
      const cv = document.createElement('canvas'); cv.width = T * per; cv.height = (T + 26) * Math.ceil(pack.pictures.length / per);
      const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.font = '18px sans-serif';
      for (const [i, pic] of pack.pictures.entries()) {
        await C.openPicture(pic); const x = (i % per) * T, y = ((i / per) | 0) * (T + 26);
        if (kind === 'colored') C.colorIn();
        g.drawImage(C.composite(), x, y, T, T);
        const dots = (C.EXTRAS[pic.id] || {}).dots || [];
        if (kind === 'dots') { g.strokeStyle = g.fillStyle = 'red'; g.beginPath(); dots.forEach(([u, v]) => g.lineTo(x + u * T / 1000, y + v * T / 1000)); g.closePath(); g.stroke(); g.font = '13px sans-serif'; dots.forEach(([u, v], n) => g.fillText(n + 1, x + u * T / 1000 + 3, y + v * T / 1000 - 3)); g.font = '18px sans-serif'; }
        g.strokeStyle = '#bbb'; g.strokeRect(x, y, T, T); g.fillStyle = '#333'; g.fillText(pic.id, x + 8, y + T + 19);
      }
      return cv.toDataURL('image/png');
    }, [id, kind]);
    fs.writeFileSync(path.join(out, `${id}-${kind}.png`), Buffer.from(url.split(',')[1], 'base64'));
  }
  await close(); console.log('done', ids.join(' '));
})();
