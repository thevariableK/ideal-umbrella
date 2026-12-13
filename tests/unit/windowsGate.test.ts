/**
 * AC-W163 (WU-169, amendment 17 §5, D-528, C-69): the Windows gate and the gate lock.
 *
 * `scripts/gate-compare.mjs` on invented Jest results against an invented baseline; the committed baseline's form;
 * `scripts/gate-lock.mjs` on a temporary lock path only (never the machine's real one): a second holder refused, a
 * holder's child let through, a stale lock replaced, and the default path outside the checkout and XDG_STATE_HOME.
 * The scripts are ES modules, run in a child node.
 */
import { describe, it, expect, afterAll } from '@jest/globals';
import { spawn, spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';

const REPO = path.resolve(__dirname, '..', '..');
const COMPARE = path.join(REPO, 'scripts', 'gate-compare.mjs');
const LOCK = path.join(REPO, 'scripts', 'gate-lock.mjs');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'windows-gate-test-'));
const ENV = { PATH: path.dirname(process.execPath), LANG: 'C', SYSTEMROOT: process.env.SYSTEMROOT ?? '' };

afterAll(() => fs.rmSync(TMP, { recursive: true, force: true }));

/** Evaluate an ES module body in a child node; returns its stdout parsed as JSON. */
function evalModule(code: string, env: Record<string, string> = {}) {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: TMP, env: { ...ENV, ...env }, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`module failed (${r.status}): ${r.stderr}`);
  return JSON.parse(r.stdout);
}

const imp = (file: string, names: string) => `import { ${names} } from ${JSON.stringify(pathToFileURL(file).href)};`;

function write(file: string, content: string): string {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

// ------------------------------------------------------------------------------------------------------------
// gate-compare.mjs

/** Jest's JSON results for invented suites: `[file, [[fullName, status], ...]]`, or a suite that failed to run. */
function jestJson(suites: Array<[string, Array<[string, string]> | 'failed-to-run']>) {
  return {
    success: suites.every(([, t]) => t !== 'failed-to-run' && t.every(([, s]) => s !== 'failed')),
    testResults: suites.map(([file, tests]) =>
      tests === 'failed-to-run'
        ? { name: path.join(REPO, file), status: 'failed', message: '  ● Test suite failed to run\n\n    Cannot find module', assertionResults: [] }
        : {
            name: path.join(REPO, file),
            status: tests.some(([, s]) => s === 'failed') ? 'failed' : 'passed',
            message: '',
            assertionResults: tests.map(([fullName, status]) => ({
              fullName,
              title: fullName,
              ancestorTitles: [],
              status,
              failureMessages: status === 'failed' ? [`Error: expect(received).toBe(expected) in ${fullName}`] : [],
            })),
          },
    ),
  };
}

const BASELINE = {
  about: 'invented',
  entries: [
    { suite: 'tests/static/readme.test.ts', test: 'AC-G4: scripts are executable', reason: 'no executable bit on Windows' },
    { suite: 'tests/unit/shebang.test.ts', test: null, reason: 'a shebang fake cannot run on Windows' },
    { suite: 'tests/unit/fixed.test.ts', test: 'now works', reason: 'fixed since' },
  ],
};
const baselineFile = write(path.join(TMP, 'baseline.json'), JSON.stringify(BASELINE));

const RUN = jestJson([
  ['tests/static/readme.test.ts', [['AC-G4: scripts are executable', 'failed'], ['AC-G1: lists the tools', 'passed']]],
  ['tests/unit/shebang.test.ts', 'failed-to-run'],
  ['tests/unit/fixed.test.ts', [['now works', 'passed']]],
]);

function compareCli(results: unknown[], ...extra: string[]) {
  const files = results.map((r, i) => write(path.join(TMP, `results-${i}-${Math.random().toString(36).slice(2)}.json`), JSON.stringify(r)));
  const r = spawnSync(process.execPath, [COMPARE, ...files, '--baseline', baselineFile, ...extra], { cwd: TMP, env: ENV, encoding: 'utf8' });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

describe('AC-W163: gate-compare.mjs, Jest results against the Windows baseline', () => {
  it('exits 0 when every failure is in the baseline, and lists the baseline entry that now passes', () => {
    const r = compareCli([RUN]);
    expect({ status: r.status, stderr: r.stderr }).toEqual({ status: 0, stderr: '' });
    expect(r.stdout).toContain("Baseline entries that now pass (1); remove them from tests/fixtures/windows-baseline.json:\n  ✓ tests/unit/fixed.test.ts › now works");
    expect(r.stdout).toContain('gate-compare: pass: 2 failure(s), each in the baseline.');
    expect(r.stdout).not.toContain('New failures');
  });

  it('exits 1 naming a failure not in the baseline, a failed test or a suite that failed to run', () => {
    const added = jestJson([
      ['tests/static/readme.test.ts', [['AC-G4: scripts are executable', 'failed']]],
      ['tests/unit/shebang.test.ts', 'failed-to-run'],
      ['tests/unit/fixed.test.ts', [['now works', 'failed'], ['a new case', 'failed']]],
      ['tests/unit/broken.test.ts', 'failed-to-run'],
    ]);
    const r = compareCli([added]);
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('New failures, not in the Windows baseline (2):');
    expect(r.stdout).toContain('  ✕ tests/unit/fixed.test.ts › a new case\n      Error: expect(received).toBe(expected) in a new case');
    expect(r.stdout).toContain('  ✕ tests/unit/broken.test.ts (the suite failed to run)');
    expect(r.stdout).toContain('gate-compare: FAIL: 2 failure(s) outside the baseline.');
  });

  it('reads several results files as one run (the parallel run and the NFR run), and lists entries no run reached', () => {
    const nfr = jestJson([['tests/integration/compilePlanNfr.test.ts', [['AC-P37', 'passed']]]]);
    const partial = jestJson([['tests/static/readme.test.ts', [['AC-G4: scripts are executable', 'failed']]]]);
    const r = compareCli([partial, nfr]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("Baseline entries this run didn't reach (2):\n  - tests/unit/shebang.test.ts (the suite failed to run)\n  - tests/unit/fixed.test.ts › now works");
  });

  it('a suite listed whole (a null test) covers any failing test in it, and is listed as passing once it runs clean', () => {
    const ran = jestJson([['tests/unit/shebang.test.ts', [['a case', 'failed'], ['another', 'passed']]]]);
    const covered = compareCli([ran]);
    expect(covered.status).toBe(0);
    expect(covered.stdout).not.toContain('✓ tests/unit/shebang.test.ts');
    const clean = compareCli([jestJson([['tests/unit/shebang.test.ts', [['a case', 'passed']]]])]);
    expect(clean.status).toBe(0);
    expect(clean.stdout).toContain('  ✓ tests/unit/shebang.test.ts (the suite failed to run)');
  });

  it('exits 2 on unreadable results or an unknown option, without comparing', () => {
    const missing = spawnSync(process.execPath, [COMPARE, path.join(TMP, 'absent.json'), '--baseline', baselineFile], { cwd: TMP, env: ENV, encoding: 'utf8' });
    expect(missing.status).toBe(2);
    expect(missing.stderr).toContain("gate-compare: can't read Jest's results");
    const unknown = spawnSync(process.execPath, [COMPARE, '--frobnicate'], { cwd: TMP, env: ENV, encoding: 'utf8' });
    expect(unknown.status).toBe(2);
  });

  it("keys suites by their path from the repository root, whatever the platform's separators", () => {
    const out = evalModule(
      `${imp(COMPARE, 'suiteKey')} process.stdout.write(JSON.stringify([suiteKey(${JSON.stringify(path.join(REPO, 'tests', 'unit', 'a.test.ts'))}), suiteKey('tests\\\\static\\\\b.test.ts')]));`,
    );
    expect(out).toEqual(['tests/unit/a.test.ts', 'tests/static/b.test.ts']);
  });
});

describe("AC-W163: the committed Windows baseline (Appendix A.4)", () => {
  const baseline = JSON.parse(fs.readFileSync(path.join(REPO, 'tests', 'fixtures', 'windows-baseline.json'), 'utf8')) as {
    about: string;
    entries: Array<{ suite: string; test: string | null; reason: string }>;
  };

  it('has the form { about, entries: [{ suite, test | null, reason }] }, each suite a test file that exists', () => {
    expect(typeof baseline.about).toBe('string');
    expect(baseline.entries.length).toBeGreaterThan(0);
    for (const e of baseline.entries) {
      expect(Object.keys(e).sort()).toEqual(['reason', 'suite', 'test']);
      expect(e.test === null || (typeof e.test === 'string' && e.test !== '')).toBe(true);
      expect(e.reason.trim()).not.toBe('');
      expect(e.reason).not.toContain('\n');
      expect(fs.existsSync(path.join(REPO, e.suite))).toBe(true);
    }
  });

  it('lists each entry once, sorted by suite then test', () => {
    const keys = baseline.entries.map((e) => `${e.suite}\u0000${e.test ?? ''}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual([...keys].sort());
  });

  it("doesn't list testSpawnEnv: Phase 0 fixed it (AC-W164)", () => {
    expect(baseline.entries.filter((e) => e.suite === 'tests/static/testSpawnEnv.test.ts')).toEqual([]);
  });
});

// ------------------------------------------------------------------------------------------------------------
// gate-lock.mjs

/** Start a holder: gate-lock.mjs running a node that waits, from `folder`. Resolves once the lock file names it. */
async function startHolder(lockPath: string, folder: string) {
  fs.mkdirSync(folder, { recursive: true });
  const child = spawn(process.execPath, [LOCK, '--lock', lockPath, '--', 'node', '-e', 'setTimeout(() => {}, 20000)'], {
    cwd: folder,
    env: ENV,
    stdio: 'ignore',
  });
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (fs.existsSync(lockPath)) {
      try {
        const h = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
        if (h.pid === child.pid) return child;
      } catch {
        // half-written
      }
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  child.kill();
  throw new Error('the holder never took the lock');
}

function stop(child: ReturnType<typeof spawn>): Promise<void> {
  return new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) return resolve();
    child.on('exit', () => resolve());
    child.kill();
  });
}

function lockCli(lockPath: string, folder: string, env: Record<string, string> = {}) {
  fs.mkdirSync(folder, { recursive: true });
  const marker = path.join(TMP, `ran-${Math.random().toString(36).slice(2)}`);
  const r = spawnSync(process.execPath, [LOCK, '--lock', lockPath, '--', 'node', '-e', `require('fs').writeFileSync(${JSON.stringify(marker)}, process.env.IDEAL_UMBRELLA_GATE_LOCK ?? '')`], {
    cwd: folder,
    env: { ...ENV, ...env },
    encoding: 'utf8',
  });
  return { status: r.status, stderr: r.stderr, ran: fs.existsSync(marker), lockEnv: fs.existsSync(marker) ? fs.readFileSync(marker, 'utf8') : null };
}

describe('AC-W163: gate-lock.mjs, one lock per machine (on a temporary lock path)', () => {
  it('runs a command under the lock, passes the holder to it in IDEAL_UMBRELLA_GATE_LOCK, and releases the lock', () => {
    const lockPath = path.join(TMP, 'free', 'gate.lock');
    const r = lockCli(lockPath, path.join(TMP, 'checkout-a'));
    expect({ status: r.status, ran: r.ran, stderr: r.stderr }).toEqual({ status: 0, ran: true, stderr: '' });
    expect(Number(r.lockEnv)).toBeGreaterThan(0);
    expect(fs.existsSync(lockPath)).toBe(false);
  });

  it('refuses a second holder from another folder while a live lock is held, naming its process and folder', async () => {
    const lockPath = path.join(TMP, 'held', 'gate.lock');
    const folderA = path.join(TMP, 'checkout-a');
    const holder = await startHolder(lockPath, folderA);
    try {
      const r = lockCli(lockPath, path.join(TMP, 'checkout-b'));
      expect({ status: r.status, ran: r.ran }).toEqual({ status: 75, ran: false });
      expect(r.stderr).toContain(`gate-lock: refused: the gate lock ${lockPath} is held by process ${holder.pid} in ${folderA}`);
      // The refused attempt left the holder's lock alone.
      expect(JSON.parse(fs.readFileSync(lockPath, 'utf8')).pid).toBe(holder.pid);
    } finally {
      await stop(holder);
    }
  });

  it("lets a child whose IDEAL_UMBRELLA_GATE_LOCK names the live holder proceed, and leaves the holder's lock", async () => {
    const lockPath = path.join(TMP, 'reentry', 'gate.lock');
    const holder = await startHolder(lockPath, path.join(TMP, 'checkout-a'));
    try {
      const child = lockCli(lockPath, path.join(TMP, 'checkout-a', 'sub'), { IDEAL_UMBRELLA_GATE_LOCK: String(holder.pid) });
      expect({ status: child.status, ran: child.ran, lockEnv: child.lockEnv }).toEqual({ status: 0, ran: true, lockEnv: String(holder.pid) });
      expect(JSON.parse(fs.readFileSync(lockPath, 'utf8')).pid).toBe(holder.pid);
      // A variable naming another process is no pass.
      const stranger = lockCli(lockPath, path.join(TMP, 'checkout-b'), { IDEAL_UMBRELLA_GATE_LOCK: String((holder.pid ?? 0) + 1) });
      expect({ status: stranger.status, ran: stranger.ran }).toEqual({ status: 75, ran: false });
    } finally {
      await stop(holder);
    }
  });

  it('replaces a lock whose process is dead', () => {
    const lockPath = path.join(TMP, 'stale', 'gate.lock');
    const dead = spawnSync(process.execPath, ['-e', 'process.stdout.write(String(process.pid))'], { env: ENV, encoding: 'utf8' });
    const deadPid = Number(dead.stdout);
    write(lockPath, `${JSON.stringify({ pid: deadPid, folder: '/gone', since: '2026-12-01T00:00:00.000Z' })}\n`);
    const r = lockCli(lockPath, path.join(TMP, 'checkout-b'));
    expect({ status: r.status, ran: r.ran }).toEqual({ status: 0, ran: true });
    expect(Number(r.lockEnv)).not.toBe(deadPid);
    expect(fs.existsSync(lockPath)).toBe(false);
  });

  it("its default path is the machine's one, outside the checkout, and never follows XDG_STATE_HOME", () => {
    const out = evalModule(
      `${imp(LOCK, 'defaultLockPath')} process.stdout.write(JSON.stringify([` +
        `defaultLockPath({ platform: 'win32', env: { LOCALAPPDATA: 'C:\\\\Users\\\\u\\\\AppData\\\\Local', XDG_STATE_HOME: 'C:\\\\tmp\\\\x' }, home: 'C:\\\\Users\\\\u' }),` +
        `defaultLockPath({ platform: 'win32', env: { XDG_STATE_HOME: 'C:\\\\tmp\\\\x' }, home: 'C:\\\\Users\\\\u' }),` +
        `defaultLockPath({ platform: 'linux', env: { XDG_STATE_HOME: '/tmp/x' }, home: '/home/u' }),` +
        `defaultLockPath()]));`,
      { XDG_STATE_HOME: path.join(TMP, 'xdg') },
    );
    expect(out.slice(0, 3)).toEqual([
      'C:\\Users\\u\\AppData\\Local\\ideal-umbrella\\gate.lock',
      'C:\\Users\\u\\AppData\\Local\\ideal-umbrella\\gate.lock',
      '/home/u/.local/state/ideal-umbrella/gate.lock',
    ]);
    const real = out[3] as string;
    expect(path.isAbsolute(real)).toBe(true);
    // Outside the checkout: above it, or on another drive.
    const fromRepo = path.relative(REPO, real);
    expect(fromRepo.startsWith('..') || path.isAbsolute(fromRepo)).toBe(true);
    expect(real.startsWith(path.join(TMP, 'xdg'))).toBe(false);
    expect(real.endsWith(path.join('ideal-umbrella', 'gate.lock'))).toBe(true);
  });

  it("CLAUDE.md's gate note names `pnpm run gate` and the gate lock", () => {
    const claude = fs.readFileSync(path.join(REPO, 'CLAUDE.md'), 'utf8');
    const gate = claude.slice(claude.indexOf('## The gate'), claude.indexOf('## Cautions'));
    expect(gate).toContain('pnpm run gate');
    expect(gate).toContain('gate-compare.mjs');
    expect(gate).toContain('windows-baseline.json');
    expect(gate).toContain('gate lock');
    expect(gate).toContain('IDEAL_UMBRELLA_GATE_LOCK');
  });

  it('`pnpm run gate` runs gate-compare.mjs --run', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(pkg.scripts.gate).toBe('node scripts/gate-compare.mjs --run');
  });
});
