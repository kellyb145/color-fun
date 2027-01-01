// Helpers for the drawing lessons. A line is a list of points. Shapes drawn earlier are in front: whatever is wrapped
// in b() is hidden where an earlier closed shape covers it, so a child never has to erase anything.
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

// circle or ellipse (or a part of one: from and to in degrees, 0 is right, 90 is down), turned by rot degrees
const E = (x, y, rx, ry = rx, { from = -90, to = from + 360, rot = 0 } = {}) => {
  const n = Math.max(8, Math.ceil(Math.abs(to - from) / 360 * 120)), q = rot * Math.PI / 180, pts = [];
  for (let i = 0; i <= n; i++) { const a = (from + (to - from) * i / n) * Math.PI / 180, u = rx * Math.cos(a), v = ry * Math.sin(a); pts.push([x + u * Math.cos(q) - v * Math.sin(q), y + u * Math.sin(q) + v * Math.cos(q)]); }
  return { pts, closed: Math.abs(to - from) >= 360 };
};
// smooth curve through points
const S = (list, closed = false) => {
  const n = list.length, at = i => closed ? list[(i + n) % n] : list[Math.max(0, Math.min(n - 1, i))], pts = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)], steps = Math.max(4, Math.ceil(dist(p1, p2) / 10));
    const d = [dist(p0, p1), dist(p1, p2), dist(p2, p3)].map(v => Math.sqrt(v) || 1e-3);
    const m = (k, a, b, c, da, db) => ((b[k] - a[k]) / da - (c[k] - a[k]) / (da + db) + (c[k] - b[k]) / db) * d[1];
    for (let j = 0; j < steps; j++) {
      const t = j / steps, h = [2 * t ** 3 - 3 * t ** 2 + 1, t ** 3 - 2 * t ** 2 + t, -2 * t ** 3 + 3 * t ** 2, t ** 3 - t ** 2];
      pts.push([0, 1].map(k => { const m1 = dist(p0, p1) ? m(k, p0, p1, p2, d[0], d[1]) : p2[k] - p1[k], m2 = dist(p2, p3) ? m(k, p1, p2, p3, d[1], d[2]) : p2[k] - p1[k]; return h[0] * p1[k] + h[1] * m1 + h[2] * p2[k] + h[3] * m2; }));
    }
  }
  pts.push(closed ? [...list[0]] : [...list[n - 1]]);
  return { pts, closed };
};
// corners, rounded by r
const P = (list, closed = false, r = 0) => {
  const n = list.length, pts = [];
  list.forEach((p, i) => {
    if (!r || (!closed && (i === 0 || i === n - 1))) { pts.push([...p]); return; }
    const a = list[(i - 1 + n) % n], b = list[(i + 1) % n], q = Math.min(r, dist(p, a) / 2.05, dist(p, b) / 2.05), u = mix(p, a, q / dist(p, a)), v = mix(p, b, q / dist(p, b));
    for (let t = 0; t <= 1.001; t += 0.125) pts.push(mix(mix(u, p, t), mix(p, v, t), t));
  });
  if (closed) pts.push([...pts[0]]);
  return { pts, closed };
};
const R = (x, y, w, h, r = 0) => P([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], true, r);      // box
const L = (...q) => { const pts = []; for (let i = 0; i < q.length; i += 2) pts.push([q[i], q[i + 1]]); return { pts, closed: false }; };
const D = (x, y, r = 18) => ({ dot: [x, y, r] });          // a dot to fill in
const join = (...parts) => ({ pts: parts.flatMap(q => q.pts), closed: false });
const close = q => ({ pts: dist(q.pts[0], q.pts.at(-1)) > 1 ? [...q.pts, [...q.pts[0]]] : q.pts, closed: true });
const flip = (q, x = 500) => q.dot ? { ...q, dot: [2 * x - q.dot[0], q.dot[1], q.dot[2]] } : { ...q, pts: q.pts.map(([u, v]) => [2 * x - u, v]) };
const two = (q, x) => [q, flip(q, x)];
// a leaf or petal from a to b, this fat
const leaf = (a, b, fat) => { const m = mix(a, b, 0.5), n = [(b[1] - a[1]) / dist(a, b) * fat, (a[0] - b[0]) / dist(a, b) * fat], q = s => S([a, [m[0] + n[0] * s, m[1] + n[1] * s], b]).pts; return { pts: [...q(1), ...q(-1).reverse()], closed: true }; };
// a sausage along a curve, w wide, round at the end (and at the start)
const tube = (list, w) => {
  const mid = S(list).pts, side = s => mid.map((p, i) => { const a = mid[Math.max(0, i - 1)], b = mid[Math.min(mid.length - 1, i + 1)], l = dist(a, b) || 1; return [p[0] - (b[1] - a[1]) / l * w / 2 * s, p[1] + (b[0] - a[0]) / l * w / 2 * s]; });
  const cap = (c, a, b) => { const from = Math.atan2(a[1] - c[1], a[0] - c[0]); return Array.from({ length: 9 }, (_, i) => { const q = from - (i + 1) * Math.PI / 10; return [c[0] + w / 2 * Math.cos(q), c[1] + w / 2 * Math.sin(q)]; }); };
  const l = side(1), r = side(-1).reverse(), z = mid.at(-1);
  return close({ pts: [...l, ...cap(z, l.at(-1)), ...r, ...cap(mid[0], r.at(-1))] });
};
const star = (x, y, r, q = r * 0.45, rot = 0) => P(Array.from({ length: 10 }, (_, i) => { const a = (-90 + rot + i * 36) * Math.PI / 180, d = i % 2 ? q : r; return [x + d * Math.cos(a), y + d * Math.sin(a)]; }), true);
const smile = (x, y, w, d) => S([[x - w, y], [x - w * 0.55, y + d * 0.75], [x, y + d], [x + w * 0.55, y + d * 0.75], [x + w, y]]);

const b = (q, ...also) => ({ ...q, behind: true, also });       // behind everything closed that came before (and behind also)
const inside = (room, q, behind = false) => ({ ...q, room, behind, also: [] });      // only where it is inside room
const solid = q => ({ ...q, hidden: true, closed: true });      // not drawn, but it covers what comes later

const isIn = (pts, [x, y]) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [u, v] = pts[i], [w, z] = pts[j]; if ((v > y) !== (z > y) && x < (w - u) * (y - v) / (z - v) + u) c = !c; } return c; };
const fine = pts => pts.flatMap((p, i) => { if (!i) return [p]; const a = pts[i - 1], n = Math.max(1, Math.ceil(dist(a, p) / 5)); return Array.from({ length: n }, (_, k) => mix(a, p, (k + 1) / n)); });
// the pieces of a line where ok(point) holds
const keep = (pts, ok, closed) => {
  const q = fine(pts), runs = []; let run = null;
  const edge = (a, z) => { for (let i = 0; i < 12; i++) { const m = mix(a, z, 0.5); if (ok(m)) a = m; else z = m; } return a; };   // a is visible, z is not
  q.forEach((p, i) => {
    const on = ok(p);
    if (on && !run) { run = i && !ok(q[i - 1]) ? [edge(p, q[i - 1])] : []; runs.push(run); }
    if (on) run.push(p); else if (run) { run.push(edge(q[i - 1], p)); run = null; }
  });
  if (closed && runs.length > 1 && ok(q[0]) && ok(q.at(-1))) runs[0] = [...runs.pop(), ...runs[0].slice(1)];
  return runs.filter(r => r.reduce((n, p, i) => n + (i ? dist(p, r[i - 1]) : 0), 0) > 14);
};
const thin = (pts, eps) => {       // fewer points, same curve
  if (pts.length < 3) return pts;
  const a = pts[0], z = pts.at(-1), l = dist(a, z); let far = 0, at = 0;
  for (let i = 1; i < pts.length - 1; i++) { const d = l < 1e-6 ? dist(pts[i], a) : Math.abs((z[0] - a[0]) * (a[1] - pts[i][1]) - (a[0] - pts[i][0]) * (z[1] - a[1])) / l; if (d > far) { far = d; at = i; } }
  return far > eps ? [...thin(pts.slice(0, at + 1), eps).slice(0, -1), ...thin(pts.slice(at), eps)] : [a, z];
};
// steps of shapes -> steps of { lines: ['x,y x,y ...'], dots: [[x, y, r]] }, and a list of things that look wrong
const build = (id, steps) => {
  const solids = [], drawn = [], wrong = [];
  const out = steps.map((shapes, n) => {
    const lines = [], dots = [];
    for (const q of shapes.flat()) {
      if (q.dot) { dots.push(q.dot.map(Math.round)); continue; }
      if (!q.hidden) {
        const cover = q.behind ? [...solids, ...q.also.map(a => a.pts)].filter(s => !q.room || s !== q.room.pts) : [];
        for (const r of q.room || cover.length ? keep(q.pts, p => !cover.some(s => isIn(s, p)) && (!q.room || isIn(q.room.pts, p)), q.closed) : [q.pts]) {
          const line = thin(r, 0.2).map(p => p.map(v => Math.round(v * 5) / 5)); lines.push(line);
          if (line.some(p => p.some(v => v < 30 || v > 970))) wrong.push(`${id} step ${n + 1}: too close to the edge`);
        }
        if (q.closed && !q.behind) { const under = drawn.filter(d => fine(d.pts).filter(p => isIn(q.pts, p)).length > 6); if (under.length) wrong.push(`${id} step ${n + 1}: a shape lies on top of an earlier line`); }
      }
      if (q.closed) solids.push(q.pts);
      if (!q.hidden) for (const l of lines.slice(-1)) drawn.push({ pts: l });
    }
    if (!lines.length && !dots.length) wrong.push(`${id} step ${n + 1}: empty`);
    return { lines: lines.map(l => l.map(p => p.join(',')).join(' ')), dots };
  });
  return { out, wrong };
};
module.exports = { E, S, P, R, L, D, join, close, flip, two, leaf, tube, star, smile, b, inside, solid, build };
