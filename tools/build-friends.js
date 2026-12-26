// The "New Friends" pack is line art without colors. This makes its thumbnails, color-by-number hints and
// connect-the-dots paths from the PNGs in art/gemini/ and the color lists below.
// Usage: NODE_PATH=... node tools/build-friends.js [folder with the PNGs to clean up]
// With a folder, the pictures are read from there, their bumpy edges are smoothed and they are written to art/gemini/.
const fs = require('fs'), path = require('path');
const { launch } = require('./lib/browser.js'), { grayPng } = require('./lib/png.js');
const root = path.join(__dirname, '..');
const [Y, O, R, P, H, V, L, G, D, S, B, T, N, W, A, K] = ['#fdd835', '#fb8c00', '#e53935', '#f48fb1', '#ec407a', '#7e57c2', '#9ccc65', '#43a047', '#26a69a', '#4fc3f7', '#1e88e5', '#d7a86e', '#a1693f', '#ffffff', '#bdbdbd', '#ffccbc'];
// base: color of every space not named; the rest: [x, y, color] with a point inside the space
const PICTURES = {
  lion: { base: Y, at: [[420, 142, O], [301, 214, O], [745, 214, O], [320, 256, P], [732, 262, P], [420, 428, G], [628, 428, G], [146, 678, O]] },
  elephant: { base: S, at: [[384, 723, B], [135, 367, S], [740, 624, S]] },
  giraffe: { base: Y, at: [[281, 148, Y], [326, 320, N], [454, 348, N], [453, 474, N], [394, 539, N], [536, 624, N], [411, 650, N], [635, 650, N], [484, 691, N], [582, 691, N]] },
  monkey: { base: N, at: [[640, 84, G], [773, 162, G], [213, 176, G], [436, 163, N], [548, 392, K], [363, 339, P], [732, 467, P], [559, 494, R], [520, 501, P], [498, 605, K], [331, 653, N], [266, 758, K], [484, 887, K], [559, 494, R]] },
  kitty: { base: O, at: [[215, 150, P], [606, 150, P], [262, 342, L], [507, 343, L]], seal: [[845, 1232, 900, 1240]] },
  puppy: { base: T, at: [[594, 555, R], [526, 619, Y]] },
  piggy: { base: P, at: [[496, 126, Y], [222, 125, Y], [577, 232, H], [134, 230, H], [331, 363, H], [419, 531, B]] },
  'cow-pig': { base: W, at: [[160, 255, Y], [304, 257, Y], [214, 314, W], [311, 589, W], [231, 456, P], [537, 460, N], [413, 562, N], [548, 581, N], [283, 290, N], [834, 639, P], [723, 606, H], [624, 507, H], [887, 507, H], [824, 750, P], [699, 751, P], [272, 734, W], [555, 685, W], [286, 688, W]] },
  teddy: { base: N, at: [[209, 135, K], [617, 140, K], [808, 327, Y], [473, 389, K], [408, 630, K], [473, 743, Y], [225, 836, K], [609, 836, K]] },
  unicorn: { base: P, at: [[386, 124, Y], [393, 171, O], [418, 208, Y], [369, 268, V], [464, 254, S], [622, 319, V], [593, 556, S], [309, 518, H], [765, 669, V], [592, 837, B], [585, 893, B], [392, 914, B], [663, 913, B], [331, 864, B]] },
  dragon: { base: L, at: [[299, 107, O], [400, 122, O], [204, 156, O], [230, 191, O], [524, 254, O], [534, 344, O], [567, 396, V], [754, 433, V], [699, 493, V], [513, 428, O], [627, 512, V], [497, 499, O], [331, 562, Y], [279, 628, Y], [325, 697, Y], [366, 814, Y], [543, 821, Y], [592, 824, Y], [133, 301, W], [278, 352, W]] },
  triceratops: { base: S, at: [[362, 135, O], [195, 176, O], [548, 203, O], [77, 311, O], [645, 363, O], [204, 358, Y], [403, 380, Y], [201, 613, Y]] },
  'whale-shark': { base: B, at: [[752, 163, Y], [245, 497, R], [304, 511, P], [100, 579, G], [858, 717, H], [140, 715, O], [585, 689, Y], [220, 792, V], [698, 809, G], [523, 758, L], [165, 788, Y]] },
  mermaid: { base: G, at: [[749, 134, S], [324, 374, Y], [549, 225, K], [618, 340, O], [536, 357, K], [510, 402, H], [569, 401, H], [542, 455, K], [378, 559, Y], [153, 628, S], [622, 480, H], [412, 490, H], [527, 544, D], [515, 633, D], [857, 490, G], [232, 695, V], [150, 719, V], [415, 725, P], [180, 763, P], [219, 754, V], [245, 800, P], [635, 826, O], [736, 589, R], [910, 632, V], [80, 697, H]] },
  alien: { base: L, at: [[456, 147, S], [370, 404, W], [628, 392, W], [568, 386, W], [607, 577, O], [349, 656, V], [654, 658, V], [483, 766, V], [501, 675, Y], [306, 727, L], [697, 729, L], [598, 827, V], [404, 827, V], [389, 869, O], [542, 870, O], [313, 684, O], [691, 684, O], [428, 910, R], [572, 910, R]] },
  rocket: { base: Y, at: [[498, 135, R], [461, 495, B], [499, 402, S], [256, 739, R], [743, 739, R], [499, 736, R], [432, 829, O], [592, 826, O]] },
  car: { base: R, at: [[477, 322, S], [468, 492, O], [685, 707, A], [262, 774, V], [742, 774, V], [259, 546, A], [743, 544, A], [211, 566, Y], [791, 566, Y], [239, 376, R]] },
  'fire-truck': { base: R, at: [[427, 201, Y], [581, 319, Y], [274, 294, S], [230, 450, S], [420, 428, S], [564, 445, A], [563, 471, W], [562, 497, A], [562, 523, W], [574, 549, A], [563, 575, W], [564, 600, A], [533, 358, O], [687, 372, O], [109, 638, Y], [262, 688, B], [788, 811, B], [286, 749, Y], [766, 749, Y], [92, 742, A], [409, 742, A], [887, 742, A], [333, 309, Y]] },
  ghost: { base: '#b39ddb', at: [] },
  pumpkin: { base: O, at: [[505, 179, G], [134, 540, Y], [865, 533, Y]] },
};
(async () => {
  const from = process.argv[2], browser = await launch(), page = await browser.newPage(), extras = {};
  await page.addScriptTag({ path: path.join(__dirname, 'lib/trace.js') });
  for (const [name, p] of Object.entries(PICTURES)) {
    const file = path.join(root, 'art/gemini', name + '.png');
    const url = 'data:image/png;base64,' + fs.readFileSync(from ? path.join(from, name + '.png') : file).toString('base64');
    const thin = ['mermaid', 'whale-shark', 'fire-truck', 'cow-pig', 'car'].includes(name);
    const r = await page.evaluate(([u, o]) => window.traceArt(u, o), [url, { keepFrame: true, grow: from && ['mermaid', 'whale-shark'].includes(name) ? 1.5 : 0, smooth: from ? (thin ? 1.5 : 4) : 0, seal: p.seal, dots: 28 }]);
    if (from) fs.writeFileSync(file, grayPng(Buffer.from(r.gray, 'base64'), 1536, 1536));
    fs.writeFileSync(path.join(root, 'art/thumbs', `gem-${name}.png`), grayPng(Buffer.from(r.thumb, 'base64'), 320, 320));
    const color = new Map(), lost = [];
    for (const [x, y, c] of p.at) {
      const near = r.areas.filter(a => !a.edge).map(a => [Math.hypot(a.at[0] - x, a.at[1] - y), a]).sort((a, b) => a[0] - b[0])[0];
      if (near[0] > 120) lost.push([x, y, Math.round(near[0])]); else color.set(near[1].id, c);
    }
    extras[`gem-${name}`] = { bg: '#c5cae9', colors: r.areas.map(a => [...a.at, a.edge ? W : color.get(a.id) || (a.n > 3500 ? p.base : name === 'whale-shark' && a.n > 300 ? Y : W)]), dots: r.dots };
    console.log(`${name}: ${r.areas.length} spaces, ${r.dots.length} dots${lost.length ? '  NOT FOUND ' + JSON.stringify(lost) : ''}`);
  }
  fs.writeFileSync(path.join(root, 'art/extras/gemini.js'), '// Made by tools/build-friends.js.\nexport default {\n' + Object.entries(extras).map(([id, e]) => `  '${id}': ${JSON.stringify(e)},`).join('\n') + '\n};\n');
  await browser.close();
})();
