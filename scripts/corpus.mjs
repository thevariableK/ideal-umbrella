#!/usr/bin/env node
/**
 * The characterization corpus (amendment 17 §4, D-527, C-68): what every tool and four scripts answer over the
 * fixtures, recorded on one pin, so a refactor or a pin upgrade is read as a diff, call by call.
 *
 *   node scripts/corpus.mjs capture [--out <dir>]            run the corpus, write its entries (default tests/fixtures/corpus)
 *   node scripts/corpus.mjs diff [--against <dir>] [--raw <dir>] [--json <file>]
 *                                                             run it again and compare with the committed entries
 *
 * Both take the gate lock (`scripts/gate-lock.mjs`; `--lock <path>` names another, for tests) and run the corpus's
 * own Jest project (`jest.corpus.config.cjs`, outside the default run) in band, from a temporary cwd, with the raw
 * replies written to a temporary folder. `--raw <dir>` reads raw replies an earlier run kept (`--keep-raw` prints
 * where) instead of running, and `--only <file pattern>` runs some corpus files (a partial capture writes to `--out`
 * only). The Jest project failing (a request missing from the fixtures among the causes, AC-W165) writes nothing.
 *
 * An entry (Appendix A.1) is `<out>/<tool or script>/<n>.json`: `{ call: {tool, args, fixture}, reply, normalized:
 * [rule], pin }`, the reply normalized by the named rules of `scripts/corpus-normalize.mjs`, which it lists; node
 * power's entries keep `timingMs` beside the reply, outside the diff. Entries are numbered per folder in the run's
 * order (the sections in SECTIONS' order, each in its calls' order).
 *
 * `diff` matches entries by their call and prints each call whose reply differs (its changed members, a text's lines
 * removed and added), each committed call the run didn't make, and each call it made that isn't committed. It exits 0
 * when there is no difference but a recorded PG-116 one: a difference confined to PG-116's figures (pob-gaps.md, the
 * fifteen-stage plan's layout-dependent Earthquake Aftershock area figure) is printed labeled "PG-116" and doesn't
 * count (§4: "an empty diff means empty but for a recorded PG-116 difference").
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultLockPath, withGateLock } from './gate-lock.mjs';
import { contextOf, decodeBuildCode, normalize, reorderOnly } from './corpus-normalize.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CORPUS_DIR = path.join(ROOT, 'tests', 'fixtures', 'corpus');
export const JEST_CONFIG = path.join(ROOT, 'jest.corpus.config.cjs');
/** The raw sections, in the order their entries are numbered. Each is a corpus file's `Recorder` section. */
export const SECTIONS = ['tool-calls', 'builds', 'compile', 'listed', 'scripts'];

/** The pin's tag, as every entry records it. */
export function pinTag(root = ROOT) {
  return JSON.parse(fs.readFileSync(path.join(root, 'pob-pin.json'), 'utf8')).tag;
}

/** JSON with every object's keys sorted: a call's identity. */
export function stableStringify(v) {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify(v[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v);
}

export const callKey = (call) => stableStringify(call);

/**
 * The entries of raw sections (`[{section, startedAt, finishedAt, tmpRoots, entries}]`), normalized and numbered:
 * `[{ file: '<folder>/<n>.json', entry }]`.
 */
export function entriesOf(raws, { pin, tmpDir = os.tmpdir() } = {}) {
  const ordered = [...raws].sort((a, b) => SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section));
  const counters = new Map();
  const keys = new Set();
  const out = [];
  for (const raw of ordered) {
    const ctx = contextOf(raw, tmpDir);
    for (const e of raw.entries) {
      // The diff matches entries by their call, so no call is made twice.
      const key = callKey(e.call);
      if (keys.has(key)) throw new Error(`the call ${key} is recorded twice; each call of the corpus is made once`);
      keys.add(key);
      const n = (counters.get(e.folder) ?? 0) + 1;
      counters.set(e.folder, n);
      const { value, applied } = normalize(e.reply, ctx);
      const entry = { call: e.call, reply: value, normalized: applied, pin };
      if (e.timingMs !== undefined) entry.timingMs = e.timingMs;
      out.push({ file: `${e.folder}/${n}.json`, entry });
    }
  }
  return out;
}

/** The raw sections in a folder (`<section>.json` each). */
export function readRaw(dir) {
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
}

/** Write entries under `out`, replacing what was there. */
export function writeEntries(out, entries) {
  fs.rmSync(out, { recursive: true, force: true });
  for (const { file, entry } of entries) {
    const p = path.join(out, ...file.split('/'));
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, `${JSON.stringify(entry, null, 2)}\n`);
  }
}

/** The committed entries under `dir`: `[{ file, entry }]`, in folder and number order. */
export function readEntries(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const folder of fs.readdirSync(dir).sort()) {
    const fdir = path.join(dir, folder);
    if (!fs.statSync(fdir).isDirectory()) continue;
    const files = fs
      .readdirSync(fdir)
      .filter((f) => /^\d+\.json$/.test(f))
      .sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
    for (const f of files) out.push({ file: `${folder}/${f}`, entry: JSON.parse(fs.readFileSync(path.join(fdir, f), 'utf8')) });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// The diff

const show = (v) => {
  const s = typeof v === 'string' ? JSON.stringify(v) : stableStringify(v);
  return s === undefined ? 'undefined' : s.length > 160 ? `${s.slice(0, 159)}…` : s;
};

/** The lines of `a` not in `b` and of `b` not in `a`, by their longest common subsequence (positional past 4M cells). */
export function lineDiff(a, b) {
  const x = a.split('\n');
  const y = b.split('\n');
  if (x.length * y.length > 4_000_000) {
    const removed = [];
    const added = [];
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      if (x[i] === y[i]) continue;
      if (i < x.length) removed.push(x[i]);
      if (i < y.length) added.push(y[i]);
    }
    return { removed, added };
  }
  const m = x.length;
  const n = y.length;
  const dp = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const removed = [];
  const added = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (x[i] === y[j]) {
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) removed.push(x[i++]);
    else added.push(y[j++]);
  }
  while (i < m) removed.push(x[i++]);
  while (j < n) added.push(y[j++]);
  return { removed, added };
}

/**
 * The differences between two values: `[{ path, old, new }]` for a changed leaf (a member only one side has among
 * them), `[{ path, removed, added }]` for a multi-line text.
 */
export function valueDiff(a, b, at = '') {
  if (a === b) return [];
  if (typeof a === 'string' && typeof b === 'string') {
    // A build code is shown as its XML's lines.
    const xa = decodeBuildCode(a);
    const xb = decodeBuildCode(b);
    if (xa !== null && xb !== null) return [{ path: `${at} (decoded)`, ...lineDiff(xa, xb) }];
  }
  if (typeof a === 'string' && typeof b === 'string' && (a.includes('\n') || b.includes('\n'))) {
    return [{ path: at, ...lineDiff(a, b) }];
  }
  const isObj = (v) => v !== null && typeof v === 'object';
  if (Array.isArray(a) && Array.isArray(b)) {
    const out = [];
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (i >= a.length) out.push({ path: `${at}[${i}]`, old: undefined, new: b[i] });
      else if (i >= b.length) out.push({ path: `${at}[${i}]`, old: a[i], new: undefined });
      else out.push(...valueDiff(a[i], b[i], `${at}[${i}]`));
    }
    return out;
  }
  if (isObj(a) && isObj(b) && !Array.isArray(a) && !Array.isArray(b)) {
    const out = [];
    for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
      const p = at === '' ? k : `${at}.${k}`;
      if (!(k in a)) out.push({ path: p, old: undefined, new: b[k] });
      else if (!(k in b)) out.push({ path: p, old: a[k], new: undefined });
      else out.push(...valueDiff(a[k], b[k], p));
    }
    return out;
  }
  return stableStringify(a) === stableStringify(b) ? [] : [{ path: at, old: a, new: b }];
}

/** PoB-gap PG-116: the plan whose compile shows it, and its figure (pob-gaps.md). */
export const PG116 = {
  fixture: 'plans/fifteen-stage/plan.json',
  tool: 'compile_plan',
  figure: /AreaOfEffectRadius/,
};

/**
 * Whether a difference of one entry is confined to PG-116's figures: the call is the fifteen-stage plan's compile, and
 * every changed member is an area-of-effect radius figure (its member's name), every changed text line names one, and
 * a changed build code differs, decoded, only in lines that name one.
 */
export function isPg116Only(call, diffs) {
  if (call.tool !== PG116.tool || call.fixture !== PG116.fixture || diffs.length === 0) return false;
  const lineOk = (l) => PG116.figure.test(l);
  const lastKey = (d) => d.path.split(/[.[\]]/).filter((s) => s !== '').pop() ?? '';
  // A hash of the compiled build (the record's `buildSha1`) follows the build's bytes, so it moves with the figure: it
  // is PG-116's only beside a figure of PG-116's, and never alone.
  const derived = (d) => !('removed' in d) && /Sha1$/.test(lastKey(d)) && lastKey(d) !== 'planSha1';
  const own = diffs.filter((d) => !derived(d));
  if (own.length === 0) return false;
  return own.every((d) => {
    if ('removed' in d) return [...d.removed, ...d.added].every(lineOk);
    const last = lastKey(d);
    if (PG116.figure.test(last)) return typeof d.old === 'number' || typeof d.new === 'number' || typeof d.old === 'string';
    const oldXml = decodeBuildCode(d.old);
    const newXml = decodeBuildCode(d.new);
    if (oldXml !== null && newXml !== null) {
      const ld = lineDiff(oldXml, newXml);
      return [...ld.removed, ...ld.added].every(lineOk);
    }
    return false;
  });
}

/**
 * The diff of two entry lists: `{ differing: [{file, call, diffs, pg116}], missing: [{file, call}], added: [{file,
 * call}], same }`. Entries match by their call; `timingMs` stays out.
 */
export function diffEntries(committed, current) {
  const byKey = new Map(committed.map((c) => [callKey(c.entry.call), c]));
  const seen = new Set();
  const differing = [];
  const added = [];
  let same = 0;
  for (const cur of current) {
    const key = callKey(cur.entry.call);
    const old = byKey.get(key);
    if (!old) {
      added.push({ file: cur.file, call: cur.entry.call });
      continue;
    }
    seen.add(key);
    // The reorder-only rule on both sides: a committed entry may predate a reordering the rule gained.
    const diffs = [...valueDiff(reorderOnly(old.entry.reply), reorderOnly(cur.entry.reply), 'reply'), ...valueDiff(old.entry.pin, cur.entry.pin, 'pin')];
    if (diffs.length === 0) same += 1;
    else differing.push({ file: old.file, call: cur.entry.call, diffs, pg116: isPg116Only(cur.entry.call, diffs.filter((d) => d.path !== 'pin')) });
  }
  const missing = committed.filter((c) => !seen.has(callKey(c.entry.call))).map((c) => ({ file: c.file, call: c.entry.call }));
  return { differing, missing, added, same };
}

/** Whether a diff is empty, but for recorded PG-116 differences. */
export const isEmptyDiff = (d) => d.missing.length === 0 && d.added.length === 0 && d.differing.every((x) => x.pg116);

const callLine = (call) => `${call.tool} on ${call.fixture} ${show(call.args)}`;

/** The diff as text, one block per differing call. */
export function renderDiff(d, { maxLines = 12 } = {}) {
  const out = [];
  const pg = d.differing.filter((x) => x.pg116).length;
  out.push(
    `corpus diff: ${d.same + d.differing.length} calls matched, ${d.differing.length} differ` +
      `${pg > 0 ? ` (${pg} PG-116)` : ''}, ${d.missing.length} missing, ${d.added.length} new`,
  );
  for (const x of d.differing) {
    out.push(`${x.pg116 ? 'PG-116' : 'differs'}: ${x.file}: ${callLine(x.call)}`);
    if (x.pg116) out.push("  only PG-116's figures: the layout-dependent Earthquake Aftershock area (pob-gaps.md, PG-116)");
    let shown = 0;
    for (const df of x.diffs) {
      if (shown >= maxLines) {
        out.push(`  … ${x.diffs.length - shown} more`);
        break;
      }
      if ('removed' in df) {
        out.push(`  ${df.path}:`);
        for (const l of df.removed.slice(0, maxLines)) out.push(`    - ${l.length > 200 ? `${l.slice(0, 199)}…` : l}`);
        for (const l of df.added.slice(0, maxLines)) out.push(`    + ${l.length > 200 ? `${l.slice(0, 199)}…` : l}`);
      } else out.push(`  ${df.path}: ${show(df.old)} → ${show(df.new)}`);
      shown += 1;
    }
  }
  for (const x of d.missing) out.push(`missing: ${x.file}: ${callLine(x.call)} (committed, not made by this run)`);
  for (const x of d.added) out.push(`new: ${x.file}: ${callLine(x.call)} (made by this run, not committed)`);
  out.push(isEmptyDiff(d) ? `corpus diff: empty${pg > 0 ? ' but for PG-116' : ''}` : 'corpus diff: not empty');
  return out.join('\n');
}

// ---------------------------------------------------------------------------------------------------------------
// The run

/** Run the corpus's Jest project from a temporary cwd; resolves with Jest's exit code. */
function runJest({ env, raw, only }) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'corpus-cwd-'));
  const args = [path.join(ROOT, 'node_modules', 'jest', 'bin', 'jest.js'), '--config', JEST_CONFIG, '--runInBand', '--silent'];
  if (only) args.push('--testPathPattern', only);
  const childEnv = { ...env, CORPUS_RAW_DIR: raw };
  delete childEnv.POESESSID;
  delete childEnv.POE_SESSION_ID;
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, { cwd, env: childEnv, stdio: ['ignore', 'inherit', 'inherit'] });
    child.on('error', (e) => {
      console.error(`corpus: jest could not run: ${e.message}`);
      resolve(1);
    });
    child.on('exit', (code, signal) => {
      fs.rmSync(cwd, { recursive: true, force: true });
      resolve(code ?? (signal ? 1 : 0));
    });
  });
}

function parseArgs(argv) {
  const opts = { command: argv[0], out: CORPUS_DIR, against: CORPUS_DIR, raw: null, json: null, only: null, keepRaw: false, lockPath: defaultLockPath() };
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`${a} takes a value`);
      return argv[++i];
    };
    if (a === '--out') opts.out = path.resolve(next());
    else if (a === '--against') opts.against = path.resolve(next());
    else if (a === '--raw') opts.raw = path.resolve(next());
    else if (a === '--json') opts.json = path.resolve(next());
    else if (a === '--only') opts.only = next();
    else if (a === '--keep-raw') opts.keepRaw = true;
    else if (a === '--lock') opts.lockPath = path.resolve(next());
    else throw new Error(`unknown argument ${a}`);
  }
  if (opts.command !== 'capture' && opts.command !== 'diff') throw new Error('the command is capture or diff');
  if (opts.only && opts.command === 'capture' && opts.out === CORPUS_DIR) throw new Error('a partial capture (--only) writes to --out <dir>, never the committed corpus');
  return opts;
}

/** The raw sections: read from `--raw`, or a run of the corpus's Jest project. Throws when the run fails. */
async function rawSections(opts, env) {
  if (opts.raw) return readRaw(opts.raw);
  if (env.POB_SKIP_ENGINE === '1') throw new Error('POB_SKIP_ENGINE=1: the corpus needs the engine');
  const raw = fs.mkdtempSync(path.join(os.tmpdir(), 'corpus-raw-'));
  const code = await runJest({ env, raw, only: opts.only });
  if (code !== 0) throw new Error(`the corpus's Jest project failed (exit ${code}); nothing written${opts.keepRaw ? `; raw replies in ${raw}` : ''}`);
  const sections = readRaw(raw);
  if (opts.keepRaw) console.log(`corpus: raw replies kept in ${raw}`);
  else fs.rmSync(raw, { recursive: true, force: true });
  if (!opts.only) {
    const got = new Set(sections.map((s) => s.section));
    const lacking = SECTIONS.filter((s) => !got.has(s));
    if (lacking.length > 0) throw new Error(`the run wrote no ${lacking.join(', ')} section (did the engine run?)`);
  }
  return sections;
}

export async function main(argv) {
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (e) {
    console.error(`corpus: ${e.message}\nusage: corpus.mjs capture [--out <dir>] [--only <pattern>] [--keep-raw] [--raw <dir>]\n       corpus.mjs diff [--against <dir>] [--only <pattern>] [--raw <dir>] [--json <file>]`);
    return 2;
  }
  try {
    return await withGateLock(
      async (env) => {
        const entries = entriesOf(await rawSections(opts, env), { pin: pinTag() });
        if (opts.command === 'capture') {
          writeEntries(opts.out, entries);
          const per = new Map();
          for (const { file } of entries) per.set(file.split('/')[0], (per.get(file.split('/')[0]) ?? 0) + 1);
          console.log(`corpus: captured ${entries.length} calls on ${pinTag()} into ${path.relative(ROOT, opts.out) || opts.out}`);
          console.log([...per].sort().map(([f, n]) => `  ${f}: ${n}`).join('\n'));
          return 0;
        }
        let committed = readEntries(opts.against);
        if (opts.only) {
          const keys = new Set(entries.map((e) => callKey(e.entry.call)));
          committed = committed.filter((c) => keys.has(callKey(c.entry.call)));
        }
        const d = diffEntries(committed, entries);
        console.log(renderDiff(d));
        if (opts.json) fs.writeFileSync(opts.json, `${JSON.stringify(d, null, 1)}\n`);
        return isEmptyDiff(d) ? 0 : 1;
      },
      { lockPath: opts.lockPath },
    );
  } catch (e) {
    console.error(`corpus: ${e.message}`);
    return e.code === 'GATE_LOCK_HELD' ? 75 : 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
