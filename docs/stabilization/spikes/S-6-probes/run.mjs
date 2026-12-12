// Read-only engine probe runner for spike S-6 (S1).
//   node run.mjs <repo> <pob-root> <probe.lua>...
// <repo> is an ideal-umbrella checkout (its pob-api/ is the bridge); <pob-root> is a scratch copy of a PoB2 checkout
// (the folder holding src/ and runtime/). Boots <repo>/pob-api/bootstrap.lua with cwd = <pob-root>/src and temp
// POB_DIRECTORY, XDG_STATE_HOME and TEMP; each probe runs through __test_eval and its result is printed as JSON.
// Env: LUAJIT (default <repo>/tools/luajit/luajit.exe if present, else luajit on PATH); PROBE_LIB (default lib.lua beside
// this file); every other PROBE_* variable (PROBE_FILES, PROBE_TREE, PROBE_N, ...) passes through to the probes.
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const [repoArg, pobArg, ...probes] = process.argv.slice(2);
if (!repoArg || !pobArg || probes.length === 0) {
  console.error('usage: node run.mjs <repo> <pob-root> <probe.lua>...');
  process.exit(2);
}
const REPO = path.resolve(repoArg);
const root = path.resolve(pobArg);
const here = path.dirname(fileURLToPath(import.meta.url));
const api = path.join(REPO, 'pob-api');
const src = path.join(root, 'src');
const runtime = path.join(root, 'runtime');
const bundled = path.join(REPO, 'tools', 'luajit', 'luajit.exe');
const luajit = process.env.LUAJIT || (fs.existsSync(bundled) ? bundled : 'luajit');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 's6probe-'));
for (const d of ['builds', 'state', 'temp']) fs.mkdirSync(path.join(tmp, d));
const env = { ...process.env };
delete env.POESESSID; delete env.POE_SESSION_ID;
env.POB_DIRECTORY = path.join(tmp, 'builds');
env.XDG_STATE_HOME = path.join(tmp, 'state');
env.TEMP = path.join(tmp, 'temp'); env.TMP = env.TEMP;
env.POB_API_TEST_ACTIONS = '1';
env.PROBE_LIB = process.env.PROBE_LIB || path.join(here, 'lib.lua');
env.LUA_PATH = [`${api}/?.lua`, `${api}/?/init.lua`, `${runtime}/lua/?.lua`, `${runtime}/lua/?/init.lua`, ''].join(';') + ';';
env.LUA_CPATH = [`${runtime}/?.dll`, `${runtime}/?.so`, ''].join(';') + ';';
const t0 = Date.now();
const child = spawn(luajit, [path.join(api, 'bootstrap.lua')], { cwd: src, env, stdio: ['pipe', 'pipe', 'pipe'] });
let buf = '';
const waiters = [];
const lines = [];
child.stdout.on('data', (d) => {
  buf += d.toString();
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const l = buf.slice(0, i); buf = buf.slice(i + 1);
    if (waiters.length) waiters.shift()(l); else lines.push(l);
  }
});
let stderr = '';
child.stderr.on('data', (d) => { stderr += d.toString(); });
const next = () => new Promise((r) => (lines.length ? r(lines.shift()) : waiters.push(r)));
await next(); // the ready banner
const out = { pob: root, tree: process.env.PROBE_TREE, bootMs: Date.now() - t0, results: {} };
let id = 1;
for (const f of probes) {
  const code = fs.readFileSync(f, 'utf8');
  const ts = Date.now();
  child.stdin.write(JSON.stringify({ id: id++, action: '__test_eval', params: { code } }) + '\n');
  const r = JSON.parse(await next());
  out.results[path.basename(f)] = { ok: r.ok, ms: Date.now() - ts, error: r.ok ? undefined : r.error, result: r.result };
}
console.log(JSON.stringify(out, null, 1));
child.stdin.end();
child.on('exit', () => {
  if (process.env.SHOW_STDERR) console.error(stderr.slice(-4000));
  fs.rmSync(tmp, { recursive: true, force: true });
});
