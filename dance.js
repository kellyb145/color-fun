// Makes the child's own picture dance. The thing in the picture is lifted off its background
// (everything that touches the border) and moved in thin slices, to a little tune made on the spot.
const T = 768, STEP = 4;
const BEAT = 0.42;
const TUNE = [0, 4, 7, 4, 9, 7, 4, 2, 0, 4, 7, 12, 11, 7, 4, 7, 5, 9, 12, 9, 7, 4, 7, 12, 11, 7, 5, 2, 0, 7, 0, null];
const BASS = [0, 0, -3, -3, 5, 5, -5, -5];
export const SECONDS = TUNE.length * BEAT / 2 * 2;

function music(audio) {
  const out = audio.createGain(); out.gain.value = 0.16; out.connect(audio.destination);
  const note = (semi, t, len, type, vol) => {
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = 261.6 * 2 ** (semi / 12);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
  };
  const t0 = audio.currentTime + 0.05;
  for (let round = 0; round < 2; round++) {
    const t = t0 + round * TUNE.length * BEAT / 2;
    TUNE.forEach((n, i) => { if (n != null) note(n + (round ? 12 : 0), t + i * BEAT / 2, BEAT * 0.48, 'triangle', 0.9); });
    BASS.forEach((n, i) => { for (const half of [0, 1]) note(n - 12, t + (i * 2 + half) * BEAT, BEAT * 0.7, 'sine', 1); });
  }
  return () => { out.gain.setTargetAtTime(0, audio.currentTime, 0.04); setTimeout(() => out.disconnect(), 300); };
}

// picture: canvas with the whole picture (at least T wide); isBack(x, y): true where the background is (0..1 coordinates)
export function dance({ ctx, size, picture, isBack, audio, onEnd }) {
  const make = () => { const c = document.createElement('canvas'); c.width = c.height = T; return c; };
  const hero = make(), back = make(), hc = hero.getContext('2d'), bc = back.getContext('2d');
  hc.drawImage(picture, 0, 0, T, T); bc.drawImage(hero, 0, 0);
  const h = hc.getImageData(0, 0, T, T), b = bc.getImageData(0, 0, T, T), sum = [0, 0, 0]; let n = 0, x0 = T, x1 = 0, y0 = T, y1 = 0;
  const mask = new Uint8Array(T * T);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const i = y * T + x, j = i * 4;
    if (isBack((x + 0.5) / T, (y + 0.5) / T)) { mask[i] = 1; n++; sum[0] += b.data[j]; sum[1] += b.data[j + 1]; sum[2] += b.data[j + 2]; }
    else { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  const whole = n === 0 || n > T * T * 0.985;         // a blank page: the whole drawing dances
  if (whole) { x0 = y0 = 0; x1 = y1 = T - 1; bc.fillStyle = '#d1c4e9'; bc.fillRect(0, 0, T, T); }
  else {
    // behind the dancer the background carries on: every row takes the background color beside it,
    // from a few pixels away, because right next to an outline the color is mixed with black
    const avg = sum.map(v => v / n), SOFT = 4;
    const nearHero = (x, y) => { for (let d = 1; d <= SOFT; d++) if ((x >= d && !mask[y * T + x - d]) || (x + d < T && !mask[y * T + x + d]) || (y >= d && !mask[(y - d) * T + x]) || (y + d < T && !mask[(y + d) * T + x])) return true; return false; };
    const clean = new Uint8Array(T * T);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) clean[y * T + x] = mask[y * T + x] && !nearHero(x, y) ? 1 : 0;
    for (let y = 0; y < T; y++) {
      let last = null;
      for (let x = 0; x < T; x++) {
        const i = y * T + x, j = i * 4;
        if (mask[i]) h.data[j + 3] = 0;
        if (clean[i]) last = [b.data[j], b.data[j + 1], b.data[j + 2]];
        else [b.data[j], b.data[j + 1], b.data[j + 2]] = last || avg;
      }
    }
    hc.putImageData(h, 0, 0); bc.putImageData(b, 0, 0);
  }
  const quiet = audio ? music(audio) : () => {}, t0 = performance.now(), k = size / T, cx = (x0 + x1) / 2, tall = Math.max(1, y1 - y0);
  let raf = 0, over = false;
  const stop = () => { if (over) return; over = true; cancelAnimationFrame(raf); quiet(); ctx.clearRect(0, 0, size, size); hero.width = back.width = 0; onEnd(); };
  const frame = now => {
    const t = (now - t0) / 1000, beat = t / BEAT;
    if (t > SECONDS) { stop(); return; }
    const move = Math.floor(beat / 8) % 4, s = Math.sin(beat * Math.PI), hop = Math.abs(s);
    let up = hop * 34, squash = 1 - 0.07 * Math.abs(Math.cos(beat * Math.PI)) + 0.05 * hop, wide = 1, lean = 0, wave = 0;
    if (move === 0) lean = Math.sin(beat * Math.PI / 2) * 60;
    if (move === 1) { wave = 16; up = hop * 14; }
    if (move === 2) { wide = Math.cos(beat * Math.PI / 2); if (Math.abs(wide) < 0.08) wide = 0.08 * (Math.sign(wide) || 1); }
    if (move === 3) { up = hop * 78; lean = Math.sin(beat * Math.PI) * 22; }
    const small = whole ? 0.82 : 0.9, sx = small * wide * (2 - squash), sy = small * squash, foot = y1 - (whole ? 60 : 8);
    ctx.save(); ctx.scale(k, k); ctx.drawImage(back, 0, 0);
    for (let y = y0; y <= y1; y += STEP) {
      const hgt = Math.min(STEP, y1 + 1 - y), high = (y1 - y) / tall;
      const dx = lean * high ** 1.4 + wave * Math.sin(y / 46 + t * 11);
      ctx.save(); ctx.translate(cx + dx, foot - (y1 - y) * sy - up); ctx.scale(sx, sy);
      ctx.drawImage(hero, x0, y, x1 - x0 + 1, hgt, x0 - cx, 0, x1 - x0 + 1, hgt + 0.8); ctx.restore();
    }
    ctx.restore();
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return stop;
}
