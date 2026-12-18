/**
 * AC-W198 (WU-195, amendment 17 §21, D-544, C-75): the canary's parts that need no engine, on every platform.
 *
 * `scripts/pob-canary.mjs` runs the upgrade's checks on PoB's `beta` from the server's state folder. Here: its checks
 * and their order; its command line (a branch or tag, GitHub or a file:// fixture only, the repository's test files);
 * its folder, the server's state folder's `canary/`, refused inside the checkout; the environment its children get,
 * spawnServer's safe one; the pin's sha1 scheme, against the pin's recorded values; the report's `firstSeen`, carried
 * from the last report, and report.md newest first; the refusal while the gate lock is held, before anything is written;
 * and CLAUDE.md's read note. The whole run on a fixture ref is tests/integration/pobCanary.test.ts. The script is an ES
 * module, run in a child node from a temporary cwd.
 */
import { describe, it, expect, afterAll } from '@jest/globals';
import { spawn, spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';
import { spawnServerEnv } from '../helpers/spawnServer';
import { entryDefaults } from '../../src/index';

const REPO = path.resolve(__dirname, '..', '..');
const SCRIPT = path.join(REPO, 'scripts', 'pob-canary.mjs');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pob-canary-unit-'));

afterAll(() => fs.rmSync(TMP, { recursive: true, force: true }));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

/** Run `code` with the script's module as `m`; its stdout as JSON. */
function evalModule(code: string): Json {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `import * as m from ${JSON.stringify(pathToFileURL(SCRIPT).href)};\n${code}`], {
    cwd: TMP,
    env: { PATH: process.env.PATH ?? '', LANG: 'C', SYSTEMROOT: process.env.SYSTEMROOT ?? '' },
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error(`module failed (${r.status}): ${r.stderr}`);
  return JSON.parse(r.stdout);
}

/** `m.<fn>(...args)`, its result as JSON; a thrown error as { error }. */
function call(fn: string, ...args: unknown[]): Json {
  return evalModule(
    `let r; try { r = await m.${fn}(...${JSON.stringify(args)}); } catch (e) { r = { error: e.message }; } process.stdout.write(JSON.stringify(r === undefined ? null : r));`,
  );
}

const pin = JSON.parse(fs.readFileSync(path.join(REPO, 'pob-pin.json'), 'utf8'));

describe('AC-W198: the canary\'s checks and its command line (D-544)', () => {
  it('runs the clone, the export, the probes, the fingerprints, the compatibility check and the contract tests, in that order', () => {
    expect(evalModule('process.stdout.write(JSON.stringify(m.CHECKS));')).toEqual(['clone', 'export', 'probe', 'fingerprints', 'compat', 'contract']);
  });

  it('takes `beta` of the pin\'s repository by default, and the contract tests (D-534) as its Jest run', () => {
    expect(call('parseArgs', [], { pinRepo: pin.repo })).toEqual({ ref: 'beta', repo: pin.repo, tests: [], lock: null });
    const contract = fs
      .readdirSync(path.join(REPO, 'tests', 'integration'))
      .filter((f) => /^contract(\..+)?\.test\.ts$/.test(f))
      .sort()
      .map((f) => `tests/integration/${f}`);
    expect(contract.length).toBeGreaterThan(0);
    expect(call('contractTests')).toEqual(contract);
  });

  it('fetches only from GitHub (or a file:// fixture), takes a branch or tag name only, and contract test files only', () => {
    const lock = path.join(TMP, 'a.lock');
    expect(call('parseArgs', ['v0.27.0', '--repo', 'file:///tmp/fixture', '--tests', 'tests/integration/contract.test.ts', '--lock', lock], { pinRepo: pin.repo })).toEqual({
      ref: 'v0.27.0',
      repo: 'file:///tmp/fixture',
      tests: ['tests/integration/contract.test.ts'],
      lock,
    });
    for (const argv of [
      ['--repo', 'https://example.com/PathOfBuilding-PoE2.git'],
      ['--repo', 'git@github.com:PathOfBuildingCommunity/PathOfBuilding-PoE2.git'],
      ['-x'],
      ['a..b'],
      ['beta', 'dev'],
      ['--tests', '/abs/contract.test.ts'],
      ['--tests', '../other/contract.test.ts'],
      ['--tests', 'tests/integration/contract.ts'],
      // Another test may write the pin's export folder from the clone (pin-compat's re-saves), which POB_EXPORT_DIR
      // doesn't redirect: contract files only.
      ['--tests', 'tests/integration/pinCompat.test.ts'],
      ['--tests', 'tests/unit/pobCanary.test.ts'],
      ['--lock', 'relative.lock'],
    ]) {
      expect({ argv, r: call('parseArgs', argv, { pinRepo: pin.repo }) }).toEqual({ argv, r: { error: expect.any(String) } });
    }
    expect(evalModule(`process.stdout.write(JSON.stringify(m.allowedRepo(${JSON.stringify(pin.repo)})));`)).toBe(true);
  });
});

describe('AC-W198: its folder and its children\'s environment (D-544)', () => {
  it('writes under the server\'s state folder, <stateDir>/canary, as src/index.ts resolves it, always absolute', () => {
    const home = path.join(TMP, 'home');
    for (const env of [{ XDG_STATE_HOME: path.join(TMP, 'state') }, {}]) {
      expect(call('canaryDir', env, home)).toBe(path.join(entryDefaults(env, home).stateDir, 'canary'));
    }
    // A relative XDG_STATE_HOME is resolved where the canary starts (evalModule's cwd), never left for a child's cwd.
    expect(call('canaryDir', { XDG_STATE_HOME: 'rel-state' }, home)).toBe(path.join(evalModule('process.stdout.write(JSON.stringify(process.cwd()));'), 'rel-state', 'ideal-umbrella', 'canary'));
  });

  it('refuses a folder inside the checkout, before writing anything', () => {
    const inside = path.join(REPO, 'vendor', `.canary-refusal-${process.pid}`);
    expect(call('isInside', path.join(inside, 'ideal-umbrella', 'canary'), REPO)).toBe(true);
    expect(call('isInside', path.join(path.dirname(REPO), 'elsewhere'), REPO)).toBe(false);
    expect(call('isInside', 'C:\\Code\\Repo\\x', 'c:\\code\\repo', 'win32')).toBe(true);
    const r = spawnSync(process.execPath, [SCRIPT, 'beta'], { cwd: TMP, env: { ...process.env, XDG_STATE_HOME: inside }, encoding: 'utf8', timeout: 60000 });
    expect({ status: r.status, stdout: r.stdout }).toEqual({ status: 2, stdout: '' });
    expect(r.stderr).toContain('is inside the checkout');
    expect(fs.existsSync(inside)).toBe(false);
  });

  it('gives every child spawnServer\'s safe settings and temporary folders, without the cookie or another tree\'s switches', () => {
    const base = { PATH: '/bin', POESESSID: 'secret', POE_SESSION_ID: 'secret', POB_SKIP_ENGINE: '1', POB_FORK_PATH: '/other', POB_EXPORT_DIR: '/other-export', POB_ALLOW_UNPINNED: 'true', POE_TRADE_DISABLED: 'false' };
    const temp = { POB_DIRECTORY: '/t/builds', XDG_STATE_HOME: '/t/state', POB_GUIDES_DIRECTORY: '/t/guides', TMPDIR: '/t/tmp' };
    const env = call('childEnv', base, temp, { POB_FORK_PATH: '/clone/src' });
    for (const k of ['POESESSID', 'POE_SESSION_ID', 'POB_SKIP_ENGINE', 'POB_EXPORT_DIR', 'POB_ALLOW_UNPINNED']) expect(env).not.toHaveProperty(k);
    expect(env).toMatchObject({ PATH: '/bin', POB_FORK_PATH: '/clone/src', ...temp });
    // spawnServer's own values, so the two can't drift apart.
    const safe = spawnServerEnv();
    for (const k of ['POE_TRADE_DISABLED', 'POE_NINJA_DISABLED', 'POE_TRADE_BASE', 'POB_TEST_TRADE_PACE']) expect({ k, v: env[k] }).toEqual({ k, v: safe[k] });
  });

  it('starts no child outside childEnv: the script reads process.env only to scrub the cookie and to resolve its folder', () => {
    const text = fs.readFileSync(SCRIPT, 'utf8');
    const uses = text.split('\n').filter((l) => l.includes('process.env') && !l.trim().startsWith('//') && !l.trim().startsWith('*'));
    expect(uses).toEqual([
      'export function canaryDir(env = process.env, home = os.homedir()) {',
      "export async function canary({ ref, repo, tests, dir, base = process.env, now = () => new Date() }) {",
      'export async function main(argv, { env = process.env } = {}) {',
      "  for (const k of ['POESESSID', 'POE_SESSION_ID']) delete process.env[k];",
    ]);
    // Every spawn goes through run(), and every run() is given an env built by childEnv().
    const runs = text.split('\n').filter((l) => /\brun\(/.test(l) && !/function run\(/.test(l));
    expect(runs.length).toBeGreaterThanOrEqual(4);
    // run()'s two, and the clone check's read of vendor/'s HEAD; it and the clone's git get the clone check's env and cwd.
    expect(text.match(/spawnSync\(/g)?.length).toBe(3);
    expect(text).toContain("spawnSync('git', ['-C', VENDOR, 'rev-parse', 'HEAD'], { cwd: t.cwd, encoding: 'utf8', env, windowsHide: true })");
    expect(text).toContain('cloneRef({ repo, ref, dir: ctx.pob, env, cwd: t.cwd })');
    expect(text.match(/= childEnv\(base, /g)?.length).toBe(runs.length + 1);
  });
});

describe('AC-W198: the pin\'s sha1s, the report and its firstSeen (Appendix A.9)', () => {
  it('hashes HeadlessWrapper.lua and _SimpleGraphic.def.lua as the pin records them (pinCheck\'s manifestSha1)', () => {
    const src = path.join(REPO, 'vendor', 'PathOfBuilding-PoE2', 'src');
    if (!fs.existsSync(path.join(src, 'HeadlessWrapper.lua'))) return; // no pinned checkout (POB_SKIP_ENGINE runs)
    const sha = (f: string) => evalModule(`import fs from 'node:fs'; process.stdout.write(JSON.stringify(m.manifestSha1(fs.readFileSync(${JSON.stringify(path.join(src, f))}))));`);
    expect(sha('HeadlessWrapper.lua')).toBe(pin.headlessWrapperSha1);
    expect(sha('_SimpleGraphic.def.lua')).toBe(pin.simpleGraphicDefSha1);
    expect(call('manifestVersion', path.join(REPO, 'vendor', 'PathOfBuilding-PoE2', 'manifest.xml'))).toBe(pin.version);
  });

  it('keeps a finding\'s firstSeen across runs, a failed one included, dates a new one this run, and lists report.md newest first', () => {
    const old = '2026-12-01T09:00:00.000Z';
    const failedRun = '2026-12-04T09:00:00.000Z';
    const now = '2026-12-08T09:00:00.000Z';
    const a = { kind: 'symbol', symbol: 'calcs.perform', change: 'body' };
    const b = { kind: 'compat', fixture: 'grenadator', field: 'groups' };
    const first = call('carryFirstSeen', { probe: { status: 'findings', items: [a] } }, {}, old);
    expect(first.checks.probe.items).toEqual([{ ...a, firstSeen: old }]);
    // A run whose checks failed reports nothing, and forgets nothing.
    const failed = call('carryFirstSeen', { clone: { status: 'failed', items: [] }, probe: { status: 'skipped', items: [] } }, first.seen, failedRun);
    expect(failed.seen).toEqual(first.seen);
    const checks = { clone: { status: 'ok', items: [] }, probe: { status: 'findings', items: [a] }, compat: { status: 'findings', items: [b] } };
    const carried = call('carryFirstSeen', checks, failed.seen, now).checks;
    expect(carried.probe.items).toEqual([{ ...a, firstSeen: old }]);
    expect(carried.compat.items).toEqual([{ ...b, firstSeen: now }]);
    // The identity is the check and the fields: the same fields under another check are another finding.
    expect(call('itemKey', 'probe', a)).toBe(call('itemKey', 'probe', { ...a, firstSeen: old }));
    expect(call('itemKey', 'probe', a)).not.toBe(call('itemKey', 'fingerprints', a));
    // Text that moves with our own files is no part of it: a test failure's message, a mirror's cited lines.
    const t = { kind: 'contractTest', suite: 'tests/integration/contract.test.ts', test: 'x' };
    expect(call('itemKey', 'contract', { ...t, message: 'at contract.test.ts:10' })).toBe(call('itemKey', 'contract', { ...t, message: 'at contract.test.ts:12' }));
    expect(call('itemKey', 'fingerprints', { kind: 'reread', file: 'pob-api/API/Trade.lua', cited: '640' })).toBe(call('itemKey', 'fingerprints', { kind: 'reread', file: 'pob-api/API/Trade.lua', cited: '652' }));
    const report = { ref: 'beta', commit: 'f'.repeat(40), version: '0.27.0', ranAt: now, pin: { tag: pin.tag, commit: pin.commit, version: pin.version }, checks: { ...carried, contract: { status: 'failed', items: [], error: 'Jest exited 1 with no results' } } };
    const md: string = call('reportMarkdown', report);
    expect(md).toContain("# The canary on PoB's `beta`");
    expect(md).toContain('2 findings, 1 new in this run');
    expect(md).toContain('| contract | failed | 0 |');
    expect(md).toContain('- **contract** (failed): Jest exited 1 with no results');
    const newer = md.indexOf(`### First seen ${now} (new in this run)`);
    const older = md.indexOf(`### First seen ${old}`);
    expect(newer).toBeGreaterThan(0);
    expect(older).toBeGreaterThan(newer);
    expect(md.indexOf('**compat** compat: fixture grenadator')).toBeGreaterThan(newer);
    expect(md.indexOf('**probe** symbol: symbol calcs.perform')).toBeGreaterThan(older);
  });
});

describe('AC-W198: the gate lock and the read note (D-528, D-544)', () => {
  const home = path.join(TMP, 'lock-home');
  const local = path.join(home, 'AppData', 'Local');
  const lockPath = process.platform === 'win32' ? path.join(local, 'ideal-umbrella', 'gate.lock') : path.join(home, '.local', 'state', 'ideal-umbrella', 'gate.lock');
  const env: NodeJS.ProcessEnv = (() => {
    const e: NodeJS.ProcessEnv = { ...process.env, HOME: home, LOCALAPPDATA: local, XDG_STATE_HOME: path.join(TMP, 'lock-state') };
    delete e.IDEAL_UMBRELLA_GATE_LOCK;
    return e;
  })();

  it('refuses to start while another holder has the gate lock, naming it, and writes nothing', async () => {
    fs.mkdirSync(path.dirname(lockPath), { recursive: true });
    const folder = path.join(TMP, 'other-checkout');
    fs.mkdirSync(folder, { recursive: true });
    const held = spawn(process.execPath, [path.join(REPO, 'scripts', 'gate-lock.mjs'), '--lock', lockPath, '--', 'node', '-e', 'setTimeout(() => {}, 30000)'], { cwd: folder, env, stdio: 'ignore' });
    try {
      const deadline = Date.now() + 15000;
      for (;;) {
        try {
          if (JSON.parse(fs.readFileSync(lockPath, 'utf8')).pid === held.pid) break;
        } catch {
          // not yet written
        }
        if (Date.now() > deadline) throw new Error('the holder never took the lock');
        await new Promise((r) => setTimeout(r, 50));
      }
      const r = spawnSync(process.execPath, [SCRIPT, 'beta'], { cwd: TMP, env, encoding: 'utf8', timeout: 60000 });
      expect({ status: r.status, stdout: r.stdout }).toEqual({ status: 2, stdout: '' });
      expect(r.stderr).toContain(`pob-canary: refused: the gate lock ${lockPath} is held by process ${held.pid}`);
      expect(r.stderr).not.toContain('[pob-canary] check');
      expect(fs.existsSync(path.join(TMP, 'lock-state'))).toBe(false);
      expect(JSON.parse(fs.readFileSync(lockPath, 'utf8')).pid).toBe(held.pid);
    } finally {
      await new Promise<void>((resolve) => {
        if (held.exitCode !== null || held.signalCode !== null) return resolve();
        held.on('exit', () => resolve());
        held.kill();
      });
    }
  }, 60000);

  it('CLAUDE.md tells a coordinator session to read the report when it is newer than the last upgrade record', () => {
    const text = fs.readFileSync(path.join(REPO, 'CLAUDE.md'), 'utf8');
    expect(text).toContain('node scripts/pob-canary.mjs');
    expect(text).toContain('canary/report.md');
    expect(text).toMatch(/newer than the last upgrade record/);
  });
});
