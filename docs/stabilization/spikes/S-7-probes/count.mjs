// Read-only counter (S-7 §2.1): per tool, mentions in agent-facing text, src and tests.
// Usage: node count.mjs <repo-root> <out.json>
import fs from 'node:fs';
import path from 'node:path';
const root = process.argv[2];
const meta = fs.readFileSync(path.join(root, 'src/server/toolMeta.ts'), 'utf8');
const tools = [...meta.matchAll(/^\s{2}(\w+): (?:core\(|trade|ninja|\{)/gm)].map((m) => m[1]);
function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  const st = fs.statSync(dir);
  if (st.isFile()) { out.push(dir); return out; }
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git'].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
const groups = {
  skills: walk(path.join(root, 'skills')).filter((f) => !f.includes(`${path.sep}scripts${path.sep}`)),
  skillScripts: walk(path.join(root, 'skills')).filter((f) => f.includes(`${path.sep}scripts${path.sep}`)),
  agents: walk(path.join(root, 'agents')),
  binHooks: [...walk(path.join(root, 'bin')), ...walk(path.join(root, 'hooks')), ...walk(path.join(root, '.claude-plugin'))],
  runSettings: [path.join(root, 'docs/build-guide/run-settings.example.json')],
  src: walk(path.join(root, 'src')),
  tests: walk(path.join(root, 'tests')).filter((f) => /\.(ts|lua|mjs|js)$/.test(f)),
  testFixtures: walk(path.join(root, 'tests/fixtures')).filter((f) => /\.json$/.test(f)),
};
const cache = new Map();
const read = (f) => { if (!cache.has(f)) cache.set(f, fs.readFileSync(f, 'utf8').replaceAll('mcp__ideal-umbrella__', 'mcp ideal-umbrella ')); return cache.get(f); };
const rows = [];
for (const t of tools) {
  const re = new RegExp(`(?<![A-Za-z0-9_])${t}(?![A-Za-z0-9_])`, 'g');
  const row = { tool: t };
  for (const [g, files] of Object.entries(groups)) {
    let fileCount = 0, hits = 0; const where = [];
    for (const f of files) {
      const txt = read(f);
      const lines = txt.split('\n');
      let fh = 0;
      lines.forEach((l, i) => { if (l.match(re)) { fh++; if (where.length < 6) where.push(`${path.relative(root, f).replaceAll('\\', '/')}:${i + 1}`); } });
      if (fh) { fileCount++; hits += fh; }
    }
    row[g] = { files: fileCount, hits, where };
  }
  rows.push(row);
}
fs.writeFileSync(process.argv[3], JSON.stringify(rows, null, 1));
for (const r of rows) {
  console.log([r.tool, ...Object.keys(groups).map((g) => `${g}=${r[g].files}/${r[g].hits}`)].join('\t'));
}
