/**
 * AC-W198 (WU-195, amendment 17 §21, D-544, C-75): the canary on a fixture ref, every check, and nothing of the
 * checkout touched.
 *
 * The fixture ref is a fresh repository holding the pinned checkout's files (vendor/PathOfBuilding-PoE2, its .git left
 * out) on a branch named `beta`, fetched over file:// so no test reaches the network. A file:// clone of vendor/ itself
 * can't serve: vendor/ is a blob-less partial clone, and git would fetch the blobs it lacks from GitHub. One change
 * makes a finding: a comment appended to HeadlessWrapper.lua, whose sha1 the pin records (K-27), so the clone check
 * reports it and every other check, on the same PoB, finds nothing. The contract run takes one file,
 * contract.testops.test.ts, to keep the test short; the canary's default run takes every contract file.
 *
 * Before and after: `git status` of the checkout, vendor/'s HEAD and status, and vendor/.pob-export's files (the
 * re-saves left out: the compatibility tests beside this one write them there) are the same. The canary's folder is
 * <XDG_STATE_HOME>/ideal-umbrella/canary under a temporary XDG_STATE_HOME, and its lock a temporary file (--lock), so
 * a gate elsewhere on the machine neither refuses this test nor is refused by it. Engine-required. The safe environment
 * and the gate lock's refusal are tests/unit/pobCanary.test.ts's.
 */
import { it, expect, afterAll } from '@jest/globals';
import { spawnSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';
import { engineDescribe } from '../helpers/engine';

const REPO = path.resolve(__dirname, '..', '..');
const VENDOR = path.join(REPO, 'vendor', 'PathOfBuilding-PoE2');
const EXPORT = path.join(REPO, 'vendor', '.pob-export');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pob-canary-it-'));
const CHECKS = ['clone', 'export', 'probe', 'fingerprints', 'compat', 'contract'];

afterAll(() => fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

function git(cwd: string, ...args: string[]): string {
  const r = spawnSync('git', ['-c', 'core.autocrlf=false', '-c', 'user.name=fixture', '-c', 'user.email=fixture@invalid', '-c', 'commit.gpgsign=false', ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout;
}

/** Each file under `dir` with its sha1, the re-saves' folders left out. */
function hashes(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) {
        if (e.name !== 'resaves') walk(p);
      } else out.push(`${path.relative(dir, p)} ${crypto.createHash('sha1').update(fs.readFileSync(p)).digest('hex')}`);
    }
  };
  walk(dir);
  return out.sort();
}

function state() {
  return {
    checkout: git(REPO, 'status', '--porcelain', '--untracked-files=all'),
    vendorHead: git(VENDOR, 'rev-parse', 'HEAD').trim(),
    vendorStatus: git(VENDOR, 'status', '--porcelain'),
    exportFiles: hashes(EXPORT),
  };
}

engineDescribe('AC-W198: the canary on a fixture ref (D-544, C-75)', () => {
  it('runs every check, writes report.json and report.md under the state folder, reports the one change, and leaves the checkout unchanged', () => {
    // The fixture ref: the pin's files, HeadlessWrapper.lua with a comment appended, on `beta`.
    const fixture = path.join(TMP, 'origin');
    fs.cpSync(VENDOR, fixture, { recursive: true, filter: (src) => path.basename(src) !== '.git' });
    fs.appendFileSync(path.join(fixture, 'src', 'HeadlessWrapper.lua'), '\n-- the canary\'s fixture ref\n');
    git(fixture, 'init', '--quiet');
    git(fixture, 'add', '-A');
    git(fixture, 'commit', '--quiet', '-m', 'fixture');
    git(fixture, 'branch', 'beta');
    const commit = git(fixture, 'rev-parse', 'HEAD').trim();

    const before = state();
    const stateHome = path.join(TMP, 'state');
    const cwd = path.join(TMP, 'cwd');
    fs.mkdirSync(cwd);
    const r = spawnSync(
      process.execPath,
      [path.join(REPO, 'scripts', 'pob-canary.mjs'), 'beta', '--repo', pathToFileURL(fixture).href, '--tests', 'tests/integration/contract.testops.test.ts', '--lock', path.join(TMP, 'gate.lock')],
      { cwd, env: { ...process.env, XDG_STATE_HOME: stateHome }, encoding: 'utf8', timeout: 1_500_000, maxBuffer: 64 * 1024 * 1024 },
    );
    const dir = path.join(stateHome, 'ideal-umbrella', 'canary');
    expect({ status: r.status, error: r.status === 0 ? '' : `${r.stdout}\n${r.stderr.slice(-4000)}` }).toEqual({ status: 0, error: '' });

    const pin = JSON.parse(fs.readFileSync(path.join(REPO, 'pob-pin.json'), 'utf8'));
    const report = JSON.parse(fs.readFileSync(path.join(dir, 'report.json'), 'utf8'));
    expect(report).toMatchObject({ ref: 'beta', commit, version: pin.version, pin: { tag: pin.tag, commit: pin.commit } });
    expect(Object.keys(report.checks)).toEqual(CHECKS);
    expect(report.checks.clone.items).toEqual([
      expect.objectContaining({ kind: 'headlessFile', file: 'src/HeadlessWrapper.lua', pin: pin.headlessWrapperSha1, firstSeen: report.ranAt }),
    ]);
    for (const name of CHECKS.slice(1)) {
      expect({ name, status: report.checks[name].status, items: report.checks[name].items, error: report.checks[name].error }).toEqual({ name, status: 'ok', items: [], error: undefined });
    }
    // The contract tests ran on the clone, with the clone's export.
    expect(report.checks.contract.summary).toMatchObject({ files: 1, failed: 0 });
    expect(report.checks.contract.summary.passed).toBeGreaterThan(0);
    expect(fs.existsSync(path.join(dir, 'export', 'current.json'))).toBe(true);

    const md = fs.readFileSync(path.join(dir, 'report.md'), 'utf8');
    expect(md).toContain("# The canary on PoB's `beta`");
    expect(md).toContain('1 finding, 1 new in this run');
    expect(md).toContain('**clone** headlessFile: file src/HeadlessWrapper.lua');
    // The finding's date is kept for the ref in first-seen.json, beside the report.
    const ledger = JSON.parse(fs.readFileSync(path.join(dir, 'first-seen.json'), 'utf8'));
    expect(Object.values(ledger.beta)).toEqual([report.ranAt]);
    expect(fs.existsSync(path.join(TMP, 'gate.lock'))).toBe(false);

    expect(state()).toEqual(before);
  }, 1_600_000);
});
