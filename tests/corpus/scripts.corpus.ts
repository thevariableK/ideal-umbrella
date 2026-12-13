/**
 * The corpus's script section (amendment 17 §4, D-527): the outputs, on the committed data, of the four scripts §7
 * moves to the export, each run in a child node with an explicit environment, from a temporary cwd:
 * - `league-digest.mjs --reflag <slug>` on a temporary copy of `data/league/`, for each committed digest: its output,
 *   and the digest's text when the re-check wrote it;
 * - `rules-index.mjs candidates --json`: the candidates from the pinned PoB, booted headless;
 * - `check-run.mjs`'s base and unique rules: PoB's item data they read (`pobItemData`: each base's type and hands, each
 *   unique's socket count, the uniques that drop corrupted);
 * - `overlay.mjs`: the pin's rune lines, and the statOrder of every line of the committed sidecars (`statOrderOf`).
 *
 * Since WU-172 (D-530) the scripts read the PoB data export, not PoB's source: the rune lines come from
 * `pinRunesFromExport`. The recorded calls keep their keys (`pinRunesFromVendor`, the fixture `vendor/PathOfBuilding-PoE2`),
 * so the corpus compares the moved readers with the replies captured before the move.
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { afterAll, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { REPO, Recorder } from './harness';

const LEAGUE = path.join(REPO, 'data', 'league');
const DIGEST = path.join(REPO, 'skills', 'game-knowledge', 'scripts', 'league-digest.mjs');
const RULES_INDEX = path.join(REPO, 'skills', 'game-knowledge', 'scripts', 'rules-index.mjs');
const CHECK_RUN = path.join(REPO, 'skills', 'build-guide', 'scripts', 'check-run.mjs');
const OVERLAY = path.join(REPO, 'skills', 'game-knowledge', 'scripts', 'overlay.mjs');
const POB_DATA = path.join(REPO, 'skills', 'game-knowledge', 'scripts', 'pob-data.mjs');

const rec = new Recorder('scripts');
/** The child's environment: the path to node and LuaJIT, the system root, nothing of the user's. */
const ENV: Record<string, string> = {
  PATH: [path.dirname(process.execPath), path.join(REPO, 'tools', 'luajit'), process.env.PATH ?? ''].join(path.delimiter),
  SYSTEMROOT: process.env.SYSTEMROOT ?? '',
  LANG: 'C',
  ...(process.env.POB_CMD ? { POB_CMD: process.env.POB_CMD } : {}),
};

function run(args: string[], cwd: string): { exitCode: number | null; stdout: string; stderr: string } {
  const r = spawnSync(process.execPath, args, { cwd, env: ENV, encoding: 'utf8', timeout: 600_000, maxBuffer: 256 * 1024 * 1024, input: '' });
  if (r.error) throw r.error;
  return { exitCode: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** An ES module body run in a child node; its stdout parsed as JSON. */
function evalModule(code: string, cwd: string): unknown {
  const r = run(['--input-type=module', '-e', code], cwd);
  if (r.exitCode !== 0) throw new Error(`module failed (${r.exitCode}): ${r.stderr}`);
  return JSON.parse(r.stdout) as unknown;
}

const imp = (file: string, names: string) => `import { ${names} } from ${JSON.stringify(pathToFileURL(file).href)};`;

engineDescribe('corpus: the four scripts on the committed data', () => {
  afterAll(() => {
    rec.write();
  });

  const digests = fs
    .readdirSync(LEAGUE)
    .filter((f) => f.endsWith('.md'))
    .sort();
  for (const digest of digests) {
    it(`league-digest.mjs --reflag ${digest}`, () => {
      const out = path.join(rec.tmp('corpus-league-'), 'league');
      fs.cpSync(LEAGUE, out, { recursive: true });
      const slug = digest.replace(/\.md$/, '');
      const args = ['--reflag', slug];
      const r = run([DIGEST, ...args, '--out', out], out);
      const before = fs.readFileSync(path.join(LEAGUE, digest), 'utf8');
      const after = fs.readFileSync(path.join(out, digest), 'utf8');
      rec.add('league-digest', { tool: 'league-digest.mjs', args, fixture: `data/league/${digest}` }, { ...r, written: after !== before, ...(after !== before ? { text: after } : {}) });
    });
  }

  it('rules-index.mjs candidates --json', () => {
    const cwd = rec.tmp('corpus-rules-');
    const args = ['candidates', '--json'];
    const r = run([RULES_INDEX, ...args], cwd);
    let candidates: unknown = null;
    try {
      candidates = JSON.parse(r.stdout) as unknown;
    } catch {
      candidates = null;
    }
    rec.add('rules-index', { tool: 'rules-index.mjs', args, fixture: 'vendor/PathOfBuilding-PoE2' }, { exitCode: r.exitCode, stderr: r.stderr, ...(candidates === null ? { stdout: r.stdout } : { candidates }) });
  });

  it("check-run.mjs's base and unique rules: PoB's item data they read", () => {
    const cwd = rec.tmp('corpus-check-run-');
    const data = evalModule(
      `${imp(CHECK_RUN, 'pobItemData')}
const d = pobItemData();
const sorted = (m) => Object.fromEntries([...m].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
console.log(JSON.stringify({ bases: sorted(d.bases), uniqueSockets: sorted(d.uniqueSockets), alwaysCorrupted: [...d.alwaysCorrupted].sort() }));`,
      cwd,
    );
    rec.add('check-run', { tool: 'check-run.mjs', args: ['pobItemData'], fixture: 'vendor/PathOfBuilding-PoE2' }, data);
  });

  it("overlay.mjs: the pin's rune lines, and the statOrder of every committed sidecar line", () => {
    const cwd = rec.tmp('corpus-overlay-');
    const runes = evalModule(
      `${imp(OVERLAY, 'pinRunesFromExport')}
${imp(POB_DATA, 'openExport')}
const r = pinRunesFromExport(openExport());
console.log(JSON.stringify({ max: r.max, orders: Object.fromEntries([...r.orders].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))), names: [...r.names].sort() }));`,
      cwd,
    );
    rec.add('overlay', { tool: 'overlay.mjs', args: ['pinRunesFromVendor'], fixture: 'vendor/PathOfBuilding-PoE2' }, runes);
    for (const sidecar of fs.readdirSync(LEAGUE).filter((f) => f.endsWith('.overlay.json')).sort()) {
      const orders = evalModule(
        `${imp(OVERLAY, 'pinRunesFromExport, statOrderOf')}
${imp(POB_DATA, 'openExport')}
import fs from 'node:fs';
const pin = pinRunesFromExport(openExport());
const sc = JSON.parse(fs.readFileSync(${JSON.stringify(path.join(LEAGUE, sidecar))}, 'utf8'));
const out = [];
for (const s of sc.socketables ?? []) for (const slot of s.slots ?? []) for (const line of slot.lines ?? []) out.push({ name: s.name, label: slot.label, line, statOrder: statOrderOf(line.replace(/^Bonded: /, ''), pin) });
console.log(JSON.stringify(out));`,
        cwd,
      );
      rec.add('overlay', { tool: 'overlay.mjs', args: ['statOrderOf'], fixture: `data/league/${sidecar}` }, orders);
    }
  });
});
