// Run the repository's internals probe (scripts/pob-internals.lua) on a scratch copy of a PoB tree (S-7 §1.5).
// Usage: node runprobe.mjs <repo-root> <pob-tree-copy> <scratch-env-dir> <out.json> [luajit]
// The tree is a copy (its src/ becomes the cwd); every state folder points into <scratch-env-dir>; no cookie is passed.
// luajit defaults to `luajit` on PATH. Run it from a temp cwd, never the repository root.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
const [repo, tree, envdir, out, luajit = 'luajit'] = process.argv.slice(2);
if (!out) { console.error('usage: node runprobe.mjs <repo-root> <pob-tree-copy> <scratch-env-dir> <out.json> [luajit]'); process.exit(2); }
const runtime = path.join(tree, 'runtime');
const env = {
  ...process.env,
  POB_DIRECTORY: path.join(envdir, 'builds'), XDG_STATE_HOME: path.join(envdir, 'state'), POB_GUIDES_DIRECTORY: path.join(envdir, 'guides'),
  TMPDIR: path.join(envdir, 'tmp'), TEMP: path.join(envdir, 'tmp'), TMP: path.join(envdir, 'tmp'),
  LUA_PATH: [path.join(repo, 'pob-api', '?.lua'), path.join(repo, 'pob-api', '?', 'init.lua'), path.join(runtime, 'lua', '?.lua'), path.join(runtime, 'lua', '?', 'init.lua'), ''].join(';') + ';',
  LUA_CPATH: [path.join(runtime, '?.dll'), path.join(runtime, '?.so'), ''].join(';') + ';',
};
delete env.POESESSID; delete env.POE_SESSION_ID;
const r = spawnSync(luajit, [path.join(repo, 'scripts', 'pob-internals.lua'), path.join(repo, 'scripts', 'pob-internals.symbols.json'), out, path.join(repo, 'tests', 'fixtures', 'builds', 'grenadator.xml')], { cwd: path.join(tree, 'src'), env, encoding: 'utf8', timeout: 600000 });
console.log('status', r.status, (r.stdout || '').slice(-500));
console.error((r.stderr || '').split('\n').slice(-15).join('\n'));
process.exit(r.status ?? 1);
