// Writes the drawing lessons (tools/lessons/subjects.js) to art/lessons.js, from few steps to many.
// Usage: node tools/build-lessons.js     Fails when a lesson has something wrong, such as a shape on top of an earlier line.
const fs = require('fs'), path = require('path');
const { build } = require('./lessons/draw.js'), all = require('./lessons/subjects.js');
let bad = 0;
const made = all.map(({ id, title, steps }) => { const { out, wrong } = build(id, steps); wrong.forEach(w => { bad++; console.log(w); }); return { id, title, steps: out }; });
const level = s => s.steps.length <= 4 ? 0 : s.steps.length <= 6 ? 1 : 2;
made.sort((a, b) => level(a) - level(b) || a.steps.length - b.steps.length);
const text = `// Made by tools/build-lessons.js. lines: points 'x,y x,y ...'; dots: [x, y, radius].\nexport default [\n${made.map(s => `  { id: '${s.id}', title: '${s.title}', steps: [\n${s.steps.map(q => `    ${JSON.stringify(q)},`).join('\n')}\n  ] },`).join('\n')}\n];\n`;
fs.writeFileSync(path.join(__dirname, '..', 'art', 'lessons.js'), text);
console.log(`${made.length} lessons, ${[0, 1, 2].map(l => made.filter(s => level(s) === l).length).join(' + ')}, ${(text.length / 1024).toFixed(0)} KB, ${bad} with something wrong`);
process.exitCode = bad ? 1 : 0;
