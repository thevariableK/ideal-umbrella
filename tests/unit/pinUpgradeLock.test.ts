/**
 * AC-W181 (WU-178, amendment 17 §14, D-537; D-528): the upgrade script refuses while the gate lock is held.
 *
 * `scripts/pin-upgrade.mjs` takes the machine's gate lock (scripts/gate-lock.mjs) before any step. Here it runs from a
 * temporary repository (the script and the scripts it imports, a committed pob-pin.json) whose lock path is a temporary
 * home's, never the machine's: LOCALAPPDATA on Windows, HOME elsewhere. A holder from another folder takes that lock;
 * the upgrade then exits 2, naming the holder, before any step: no staging folder, no report, the repository unchanged.
 * Once the holder ends, the same command takes the lock and stops at its first step, offline (the temporary repository
 * has no fetch script). Runs on every platform.
 */
import { describe, it, expect, afterAll } from '@jest/globals';
import { spawn, spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const LANE = path.resolve(__dirname, '..', '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pin-upgrade-lock-'));
const REPO = path.join(TMP, 'repo');
const HOME = path.join(TMP, 'home');
const LOCAL = path.join(HOME, 'AppData', 'Local');
const LOCK_PATH = process.platform === 'win32' ? path.join(LOCAL, 'ideal-umbrella', 'gate.lock') : path.join(HOME, '.local', 'state', 'ideal-umbrella', 'gate.lock');

afterAll(() => fs.rmSync(TMP, { recursive: true, force: true }));

/** The child's environment: the temporary home, no lock inherited from a gate this test may run inside. */
const ENV: NodeJS.ProcessEnv = (() => {
  const env: NodeJS.ProcessEnv = { ...process.env, HOME, LOCALAPPDATA: LOCAL, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };
  delete env.IDEAL_UMBRELLA_GATE_LOCK;
  return env;
})();

function git(...args: string[]): void {
  const r = spawnSync('git', ['-c', 'user.name=fixture', '-c', 'user.email=fixture@invalid', '-c', 'commit.gpgsign=false', ...args], { cwd: REPO, env: ENV, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
}

function setUp(): void {
  for (const rel of ['pin-upgrade.mjs', 'gate-lock.mjs', 'patch-fingerprints.mjs', 'pob-export-profile.mjs', 'pin-compat.mjs', 'pob-export.mjs', 'gate-compare.mjs']) {
    fs.mkdirSync(path.join(REPO, 'scripts'), { recursive: true });
    fs.copyFileSync(path.join(LANE, 'scripts', rel), path.join(REPO, 'scripts', rel));
  }
  const pin = { repo: `file://${path.join(TMP, 'no-such-origin').split(path.sep).join('/')}`, tag: 'v0.0.1', commit: '0'.repeat(40), version: '0.0.1', headlessWrapperSha1: '0'.repeat(40), simpleGraphicDefSha1: '0'.repeat(40) };
  fs.writeFileSync(path.join(REPO, 'pob-pin.json'), `${JSON.stringify(pin, null, 2)}\n`);
  fs.writeFileSync(path.join(REPO, '.gitignore'), '/vendor/\n');
  fs.mkdirSync(HOME, { recursive: true });
  git('init', '--quiet');
  git('add', '-A');
  git('commit', '--quiet', '-m', 'fixture');
}

/** A holder of the lock: gate-lock.mjs running a node that waits, from another folder; resolves once it holds the lock. */
async function holder(): Promise<ReturnType<typeof spawn>> {
  const folder = path.join(TMP, 'other-checkout');
  fs.mkdirSync(folder, { recursive: true });
  const child = spawn(process.execPath, [path.join(LANE, 'scripts', 'gate-lock.mjs'), '--lock', LOCK_PATH, '--', 'node', '-e', 'setTimeout(() => {}, 30000)'], { cwd: folder, env: ENV, stdio: 'ignore' });
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    try {
      if (JSON.parse(fs.readFileSync(LOCK_PATH, 'utf8')).pid === child.pid) return child;
    } catch {
      // not yet written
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

function upgrade() {
  const r = spawnSync(process.execPath, [path.join(REPO, 'scripts', 'pin-upgrade.mjs'), 'v0.0.2'], { cwd: TMP, env: ENV, encoding: 'utf8', timeout: 60000 });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

describe('AC-W181: pin-upgrade.mjs refuses while the gate lock is held (D-528, D-537)', () => {
  it('exits 2 naming the holder, before any step, and writes nothing; once the lock is free it passes it', async () => {
    setUp();
    const held = await holder();
    try {
      const r = upgrade();
      expect({ status: r.status, stdout: r.stdout }).toEqual({ status: 2, stdout: '' });
      expect(r.stderr).toContain(`pin-upgrade: refused: the gate lock ${LOCK_PATH} is held by process ${held.pid}`);
      expect(r.stderr).not.toContain('[pin-upgrade] step');
      expect(fs.existsSync(path.join(REPO, 'vendor'))).toBe(false);
      const status = spawnSync('git', ['status', '--porcelain'], { cwd: REPO, env: ENV, encoding: 'utf8' });
      expect(status.stdout).toBe('');
      // The refused run left the holder's lock alone.
      expect(JSON.parse(fs.readFileSync(LOCK_PATH, 'utf8')).pid).toBe(held.pid);
    } finally {
      await stop(held);
    }
    // The holder gone, the lock is taken and the first step runs: it fails offline, as this repository has no fetch script.
    const free = upgrade();
    expect(free.stderr).not.toContain('pin-upgrade: refused');
    expect(free.stderr).toContain('[pin-upgrade] step stage');
    expect(free.status).toBe(1);
  }, 60000);
});
