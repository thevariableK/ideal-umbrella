#!/usr/bin/env node
/**
 * The gate on native Windows (amendment 17 §5, D-528, C-69): Jest's results against the Windows baseline,
 * `tests/fixtures/windows-baseline.json` (Appendix A.4), the tests that fail on native Windows on `main` for the
 * platform's reasons.
 *
 *   node scripts/gate-compare.mjs <jest.json> [<jest.json>...] [--baseline <file>]   compare Jest's JSON results
 *   node scripts/gate-compare.mjs --run [--lock <path>] [jest args...]               `pnpm run gate`: run, then compare
 *
 * It exits 0 only when every failure is in the baseline, and prints each new failure (exit 1), and each baseline entry
 * that now passes (to be removed in the same commit). A suite that fails to run is keyed by its file with a null test
 * name, and such an entry covers every failure in that suite. The baseline applies on Windows; elsewhere, unless `--baseline` names one, every failure is new (`mise run test`
 * stays the reference gate there).
 *
 * `--run` takes the gate lock (scripts/gate-lock.mjs), then runs mise.toml's test task's two Jest calls with JSON
 * results into vendor/.gate/: the full parallel run, then the timing NFR tests alone, and compares both. Jest arguments
 * after `--run` replace the first call's paths and skip the second. It doesn't build: run `pnpm build` first.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultLockPath, withGateLock } from './gate-lock.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const BASELINE = path.join(ROOT, 'tests', 'fixtures', 'windows-baseline.json');

/** The timing NFR tests, which the parallel run excludes (jest.config.cjs) and mise's test task runs alone. */
export const NFR_ARGS = [
  '--runInBand',
  '--testPathIgnorePatterns',
  '/node_modules/',
  '--',
  'tests/integration/compilePlanNfr.test.ts',
  'tests/integration/tradeQueryNfr.test.ts',
];

/** A suite's path relative to the repository, with forward slashes. */
export function suiteKey(file, root = ROOT) {
  const rel = path.isAbsolute(file) || /^[A-Za-z]:[\\/]/.test(file) ? path.relative(root, file) : file;
  return rel.split(/[\\/]/).join('/');
}

const key = (suite, test) => `${suite}\u0000${test ?? ''}`;

/**
 * Every outcome in Jest's JSON results: `{ suites: Map<suite, {ran, failedToRun}>, tests: Map<key, status> }`, and the
 * failures, `[{ suite, test, message }]` (test null for a suite that failed to run).
 */
export function readResults(results, root = ROOT) {
  const suites = new Map();
  const tests = new Map();
  const failures = [];
  for (const json of results) {
    for (const s of json.testResults ?? []) {
      const suite = suiteKey(s.name, root);
      const asserts = s.assertionResults ?? [];
      const failedToRun = s.status === 'failed' && (asserts.length === 0 || Boolean(s.testExecError));
      suites.set(suite, { ran: !failedToRun, failedToRun });
      if (failedToRun) {
        failures.push({ suite, test: null, message: firstLine(s.testExecError?.message ?? s.message ?? s.failureMessage) });
      }
      for (const a of asserts) {
        const test = a.fullName ?? [...(a.ancestorTitles ?? []), a.title].join(' ');
        tests.set(key(suite, test), a.status);
        if (a.status === 'failed') failures.push({ suite, test, message: firstLine((a.failureMessages ?? []).join('\n')) });
      }
    }
  }
  return { suites, tests, failures };
}

function firstLine(text) {
  const t = String(text ?? '')
    .replace(/\u001b\[[0-9;]*m/g, '')
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l !== '');
  return t ? (t.length > 200 ? `${t.slice(0, 199)}…` : t) : '';
}

/**
 * The comparison: `{ ok, newFailures, nowPassing, notRun }`. `nowPassing` lists the baseline entries whose test passed
 * (or whose suite, listed whole, ran with no failure); `notRun` those this run didn't reach.
 */
export function compare(results, baseline, root = ROOT) {
  const { suites, tests, failures } = readResults(results, root);
  const entries = baseline?.entries ?? [];
  const listed = new Set(entries.map((e) => key(e.suite, e.test)));
  // A suite listed with a null test fails on Windows as a whole: it covers the suite failing to run and any test in it
  // that fails (Jest's workers report some such suites either way).
  const wholeSuites = new Set(entries.filter((e) => e.test === null).map((e) => e.suite));
  const newFailures = failures.filter((f) => !wholeSuites.has(f.suite) && !listed.has(key(f.suite, f.test)));
  const failingSuites = new Set(failures.map((f) => f.suite));
  const nowPassing = [];
  const notRun = [];
  for (const e of entries) {
    if (e.test === null) {
      const s = suites.get(e.suite);
      if (!s) notRun.push(e);
      else if (!failingSuites.has(e.suite)) nowPassing.push(e);
      continue;
    }
    const status = tests.get(key(e.suite, e.test));
    if (status === undefined) notRun.push(e);
    else if (status === 'passed') nowPassing.push(e);
  }
  return { ok: newFailures.length === 0, newFailures, nowPassing, notRun, failures: failures.length };
}

export function report(c) {
  const lines = [];
  const name = (e) => (e.test === null ? `${e.suite} (the suite failed to run)` : `${e.suite} › ${e.test}`);
  if (c.newFailures.length > 0) {
    lines.push(`New failures, not in the Windows baseline (${c.newFailures.length}):`);
    for (const f of c.newFailures) lines.push(`  ✕ ${name(f)}${f.message ? `\n      ${f.message}` : ''}`);
  }
  if (c.nowPassing.length > 0) {
    lines.push(`Baseline entries that now pass (${c.nowPassing.length}); remove them from tests/fixtures/windows-baseline.json:`);
    for (const e of c.nowPassing) lines.push(`  ✓ ${name(e)}`);
  }
  if (c.notRun.length > 0) {
    lines.push(`Baseline entries this run didn't reach (${c.notRun.length}):`);
    for (const e of c.notRun) lines.push(`  - ${name(e)}`);
  }
  lines.push(
    c.ok
      ? `gate-compare: pass: ${c.failures} failure(s), each in the baseline.`
      : `gate-compare: FAIL: ${c.newFailures.length} failure(s) outside the baseline.`,
  );
  return lines.join('\n');
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function runJest(args, outputFile, env) {
  fs.rmSync(outputFile, { force: true });
  const jest = path.join(ROOT, 'node_modules', 'jest', 'bin', 'jest.js');
  const sep = args.indexOf('--');
  const json = ['--json', `--outputFile=${outputFile}`];
  const full = sep < 0 ? [...args, ...json] : [...args.slice(0, sep), ...json, ...args.slice(sep)];
  console.error(`[gate] jest ${full.join(' ')}`);
  const r = spawnSync(process.execPath, [jest, ...full], { cwd: ROOT, env, stdio: 'inherit' });
  if (r.error) throw new Error(`jest could not run: ${r.error.message}`);
  if (!fs.existsSync(outputFile)) throw new Error(`jest exited ${r.status} without writing ${outputFile}`);
  return readJson(outputFile);
}

export async function main(argv) {
  const args = [...argv];
  let baselineFile = null;
  let lockPath = defaultLockPath();
  let run = false;
  const files = [];
  const jestArgs = [];
  while (args.length > 0) {
    const a = args.shift();
    if (run) {
      if (a === '--lock' && args.length > 0 && jestArgs.length === 0) lockPath = path.resolve(args.shift());
      else jestArgs.push(a);
    } else if (a === '--run') run = true;
    else if (a === '--baseline' && args.length > 0) baselineFile = path.resolve(args.shift());
    else if (a.startsWith('--')) {
      console.error(`gate-compare: unknown option ${a}`);
      return 2;
    } else files.push(path.resolve(a));
  }
  if (!run && files.length === 0) {
    console.error('usage: gate-compare.mjs <jest.json>... [--baseline <file>] | --run [--lock <path>] [jest args...]');
    return 2;
  }
  const baseline = baselineFile ? readJson(baselineFile) : process.platform === 'win32' ? readJson(BASELINE) : { entries: [] };

  let results;
  if (run) {
    const out = path.join(ROOT, 'vendor', '.gate');
    fs.mkdirSync(out, { recursive: true });
    try {
      results = await withGateLock(
        (env) => {
          const first = runJest(jestArgs, path.join(out, 'jest-results.json'), env);
          if (jestArgs.length > 0) return [first];
          return [first, runJest(NFR_ARGS, path.join(out, 'jest-results-nfr.json'), env)];
        },
        { lockPath },
      );
    } catch (e) {
      console.error(`gate-compare: ${e.code === 'GATE_LOCK_HELD' ? 'refused: ' : ''}${e.message}`);
      return e.code === 'GATE_LOCK_HELD' ? 75 : 2;
    }
  } else {
    try {
      results = files.map(readJson);
    } catch (e) {
      console.error(`gate-compare: can't read Jest's results: ${e.message}`);
      return 2;
    }
  }
  const c = compare(results, baseline);
  console.log(report(c));
  return c.ok ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
