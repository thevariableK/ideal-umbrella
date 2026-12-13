/**
 * AC-W170 (WU-172, amendment 17 §7, D-530): the plugin's scripts on the PoB data export.
 *
 * - On the export, `league-digest.mjs --reflag`, `overlay.mjs`'s rune lines and `check-run.mjs`'s item data give what
 *   the corpus recorded from PoB's source (`tests/fixtures/corpus/`), but for the differences D-530 decided: the 13
 *   trap bases PoB never loads (`Data/Bases/traptool.lua` isn't in its list) leave `check-run.mjs`'s bases.
 *   `rules-index.mjs candidates` still boots the engine (the corpus project runs it).
 * - With no export (`POB_EXPORT_DIR` at an empty folder), `check-run.mjs` skips its base and unique rules with its
 *   stated line, and `league-digest.mjs` and `overlay.mjs` stop naming the missing export: none reads PoB's source.
 *
 * Each script runs in a child node with an explicit environment, from a temporary cwd.
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';
import { afterAll, describe, expect, it } from '@jest/globals';
import { exportDescribe } from '../helpers/export';

const REPO = path.resolve(__dirname, '..', '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pob-data-scripts-'));
const EMPTY = path.join(TMP, 'no-export');
fs.mkdirSync(EMPTY);
const SCRIPTS = path.join(REPO, 'skills', 'game-knowledge', 'scripts');
const CHECK_RUN = path.join(REPO, 'skills', 'build-guide', 'scripts', 'check-run.mjs');
const LEAGUE = path.join(REPO, 'data', 'league');
const CORPUS = path.join(REPO, 'tests', 'fixtures', 'corpus');

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

afterAll(() => {
  fs.rmSync(TMP, { recursive: true, force: true });
});

function run(args: string[], extra: Record<string, string> = {}) {
  const cwd = fs.mkdtempSync(path.join(TMP, 'cwd-'));
  const r = spawnSync(process.execPath, args, {
    cwd,
    env: { PATH: path.dirname(process.execPath), SYSTEMROOT: process.env.SYSTEMROOT ?? '', LANG: 'C', ...extra },
    encoding: 'utf8',
    input: '',
    timeout: 120_000,
  });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, cwd };
}

const imp = (file: string, names: string) => `import { ${names} } from ${JSON.stringify(pathToFileURL(file).href)};`;

function evalModule(code: string, extra: Record<string, string> = {}): Json {
  const r = run(['--input-type=module', '-e', code], extra);
  if (r.status !== 0) throw new Error(`module failed (${r.status}): ${r.stderr}`);
  return JSON.parse(r.stdout) as Json;
}

const corpus = (kind: string): Json[] =>
  fs
    .readdirSync(path.join(CORPUS, kind))
    .sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(CORPUS, kind, f), 'utf8')) as Json);

const MISSING = /the PoB data export is missing \(no .*current\.json\): run `node scripts\/pob-export\.mjs` in the plugin root to make it/;

describe('AC-W170 (WU-172, D-530): with no PoB data export, the scripts stop or skip, naming it', () => {
  it('league-digest.mjs --reflag stops, naming the missing export, and writes nothing', () => {
    const out = path.join(TMP, 'reflag', 'league');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.cpSync(LEAGUE, out, { recursive: true });
    const before = fs.readFileSync(path.join(out, 'forbidden-rites.md'), 'utf8');
    const r = run([path.join(SCRIPTS, 'league-digest.mjs'), '--reflag', 'forbidden-rites', '--out', out], { POB_EXPORT_DIR: EMPTY });
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(new RegExp(`^league-digest: refused: ${MISSING.source}`));
    expect(fs.readFileSync(path.join(out, 'forbidden-rites.md'), 'utf8')).toBe(before);
  });

  it("overlay.mjs's rune lines stop, naming the missing export", () => {
    const r = run(
      [
        '--input-type=module',
        '-e',
        `${imp(path.join(SCRIPTS, 'overlay.mjs'), 'pinRunesFromExport')}
${imp(path.join(SCRIPTS, 'pob-data.mjs'), 'openExport, ExportMissing')}
try { pinRunesFromExport(openExport()); console.log('read'); } catch (e) { console.log(JSON.stringify({ missing: e instanceof ExportMissing, message: e.message })); }`,
      ],
      { POB_EXPORT_DIR: EMPTY },
    );
    const out = JSON.parse(r.stdout) as { missing: boolean; message: string };
    expect(out.missing).toBe(true);
    expect(out.message).toMatch(MISSING);
  });

  it("check-run.mjs's base and unique rules are skipped, with its stated line", () => {
    const out = evalModule(
      `${imp(CHECK_RUN, 'pobItemData, itemDataWarning')}
const d = pobItemData();
console.log(JSON.stringify({ bases: d.bases.size, sockets: d.uniqueSockets.size, corrupted: d.alwaysCorrupted.size, missing: d.missing, warning: itemDataWarning() }));`,
      { POB_EXPORT_DIR: EMPTY },
    );
    expect(out).toMatchObject({ bases: 0, sockets: 0, corrupted: 0 });
    expect(out.missing).toMatch(MISSING);
    expect(out.warning).toMatch(
      /^PoB's item data isn't there \(the PoB data export is missing .*\), so the corruption rule's base and unique checks \(D-484: a unique that drops corrupted, one bought with the extra socket\) are skipped$/,
    );
  });
});

exportDescribe('AC-W170 (WU-172, D-530): on the export, the scripts give what the corpus recorded from the source', () => {
  it.each(corpus('league-digest').map((e) => [e.call.args[1] as string, e] as const))('league-digest.mjs --reflag %s', (slug, entry) => {
    const out = path.join(fs.mkdtempSync(path.join(TMP, 'league-')), 'league');
    fs.cpSync(LEAGUE, out, { recursive: true });
    const before = fs.readFileSync(path.join(LEAGUE, `${slug}.md`), 'utf8');
    const r = run([path.join(SCRIPTS, 'league-digest.mjs'), '--reflag', slug, '--out', out]);
    const after = fs.readFileSync(path.join(out, `${slug}.md`), 'utf8');
    const slash = (s: string) => s.split(path.dirname(out)).join('<tmp>').replace(/\\/g, '/');
    expect({ exitCode: r.status, stdout: slash(r.stdout), stderr: r.stderr, written: after !== before }).toEqual({
      exitCode: entry.reply.exitCode,
      stdout: slash(entry.reply.stdout),
      stderr: entry.reply.stderr,
      written: entry.reply.written,
    });
  });

  it("overlay.mjs's rune lines and the committed sidecars' statOrders", () => {
    const [runes, ...sidecars] = corpus('overlay');
    expect(runes.call.args).toEqual(['pinRunesFromVendor']);
    const got = evalModule(
      `${imp(path.join(SCRIPTS, 'overlay.mjs'), 'pinRunesFromExport, statOrderOf')}
${imp(path.join(SCRIPTS, 'pob-data.mjs'), 'openExport')}
import fs from 'node:fs';
const r = pinRunesFromExport(openExport());
const sorted = Object.fromEntries([...r.orders].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
const sidecars = {};
for (const file of ${JSON.stringify(sidecars.map((s) => path.join(REPO, s.call.fixture as string)))}) {
  const sc = JSON.parse(fs.readFileSync(file, 'utf8'));
  const out = [];
  for (const s of sc.socketables ?? []) for (const slot of s.slots ?? []) for (const line of slot.lines ?? []) out.push({ name: s.name, label: slot.label, line, statOrder: statOrderOf(line.replace(/^Bonded: /, ''), r) });
  sidecars[file] = out;
}
console.log(JSON.stringify({ runes: { max: r.max, orders: sorted, names: [...r.names].sort() }, sidecars }));`,
    );
    expect(got.runes).toEqual(runes.reply);
    for (const s of sidecars) expect(got.sidecars[path.join(REPO, s.call.fixture as string)]).toEqual(s.reply);
  });

  it("check-run.mjs's item data: the corpus's, less the 13 trap bases PoB doesn't load", () => {
    const [entry] = corpus('check-run');
    const got = evalModule(
      `${imp(CHECK_RUN, 'pobItemData, itemDataWarning')}
const d = pobItemData();
const sorted = (m) => Object.fromEntries([...m].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
console.log(JSON.stringify({ bases: sorted(d.bases), uniqueSockets: sorted(d.uniqueSockets), alwaysCorrupted: [...d.alwaysCorrupted].sort(), missing: d.missing, warning: itemDataWarning() }));`,
    );
    expect(got.missing).toBeNull();
    expect(got.warning).toBeNull();
    expect(got.uniqueSockets).toEqual(entry.reply.uniqueSockets);
    expect(got.alwaysCorrupted).toEqual(entry.reply.alwaysCorrupted);
    const old = entry.reply.bases as Record<string, { type: string }>;
    const gone = Object.keys(old).filter((n) => !(n in got.bases));
    expect(gone.map((n) => old[n].type)).toEqual(Array(13).fill('TrapTool'));
    expect(Object.keys(got.bases).filter((n) => !(n in old))).toEqual([]);
    for (const n of gone) delete old[n];
    expect(got.bases).toEqual(old);
  });
});
