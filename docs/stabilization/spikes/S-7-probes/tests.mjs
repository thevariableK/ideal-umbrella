// Read-only: test weight per tool class (S-7 §2.5).
// Usage: node tests.mjs <repo-root> <classes.json> <drop-classes, e.g. legacy,unused> <out.json>
import fs from 'node:fs';
import path from 'node:path';
const root = process.argv[2];
const cls = JSON.parse(fs.readFileSync(process.argv[3], 'utf8')); // {tool: class}
const router = fs.readFileSync(path.join(root, 'src/server/toolRouter.ts'), 'utf8').split('\n');
const toolHandler = {};
let cur = null;
for (const l of router) {
  const c = l.match(/case ["'](\w+)["']:/); if (c) cur = c[1];
  const h = l.match(/\b(handle[A-Z]\w+)\(/); if (h && cur && !toolHandler[cur]) toolHandler[cur] = h[1];
}
function walk(d, out = []) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== 'fixtures') walk(p, out); } else if (/\.test\.ts$/.test(p)) out.push(p); } return out; }
const files = walk(path.join(root, 'tests'));
const rows = [];
for (const f of files) {
  const txt = fs.readFileSync(f, 'utf8').replaceAll('mcp__ideal-umbrella__', 'mcp ');
  const lines = txt.split('\n').length;
  const hit = new Set();
  for (const [t, c] of Object.entries(cls)) {
    const re = new RegExp(`(?<![A-Za-z0-9_])(${t}${toolHandler[t] ? '|' + toolHandler[t] : ''})(?![A-Za-z0-9_])`);
    if (re.test(txt)) hit.add(t);
  }
  rows.push({ f: path.relative(root, f).replaceAll('\\', '/'), lines, tools: [...hit] });
}
const classes = [...new Set(Object.values(cls))];
const summary = {};
for (const c of classes) {
  const any = rows.filter((r) => r.tools.some((t) => cls[t] === c));
  summary[c] = { filesAny: any.length, linesAny: any.reduce((s, r) => s + r.lines, 0) };
}
const dropClasses = new Set(process.argv[4].split(','));
const only = rows.filter((r) => r.tools.length && r.tools.every((t) => dropClasses.has(cls[t])));
const mixed = rows.filter((r) => r.tools.some((t) => dropClasses.has(cls[t])) && !r.tools.every((t) => dropClasses.has(cls[t])));
const none = rows.filter((r) => !r.tools.length);
console.log('total test files', rows.length, 'lines', rows.reduce((s, r) => s + r.lines, 0));
console.log(JSON.stringify(summary, null, 1));
console.log('exclusively-dropped files', only.length, only.reduce((s, r) => s + r.lines, 0));
for (const r of only) console.log('  ONLY', r.f, r.lines, r.tools.join(','));
console.log('mixed files', mixed.length, mixed.reduce((s, r) => s + r.lines, 0));
for (const r of mixed) console.log('  MIX', r.f, r.lines, 'drop:', r.tools.filter((t) => dropClasses.has(cls[t])).join(','));
console.log('no-tool files', none.length, none.reduce((s, r) => s + r.lines, 0));
// per tool file counts
const per = {};
for (const t of Object.keys(cls)) { const fs_ = rows.filter((r) => r.tools.includes(t)); per[t] = { files: fs_.length, lines: fs_.reduce((s, r) => s + r.lines, 0), handler: toolHandler[t] }; }
fs.writeFileSync(process.argv[5], JSON.stringify({ per, rows }, null, 1));
