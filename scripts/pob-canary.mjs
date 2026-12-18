#!/usr/bin/env node
// scripts/pob-canary.mjs: the canary on PoB's `beta` (amendment 17 §21, D-544, C-75, Appendix A.9).
//
//   node scripts/pob-canary.mjs [<ref>] [--repo <url>] [--tests <contract test file>]... [--lock <path>]
//
// It runs the upgrade's checks against a PoB tree that isn't released yet, so a release's work is listed before the
// release lands. <ref> is a branch or a tag of the pin's repository (pob-pin.json's `repo`), `beta` by default, which
// PoB's maintainers push weekly. It is a second, read-only entry point beside scripts/pin-upgrade.mjs (it amends D-508):
// the upgrade itself still takes tagged releases only.
//
// The canary's folder is <stateDir>/canary/, the server's state folder (`$XDG_STATE_HOME/ideal-umbrella`, else
// `~/.local/state/ideal-umbrella`, as src/index.ts resolves it), outside the checkout. A folder inside the checkout is
// refused. It holds:
//   pob/                 the ref's sparse clone (scripts/fetch-pob.mjs's cloneRef), made afresh each run, at the commit
//                        the ref names when it runs (recorded in the report)
//   export-pin/          the pin's PoB data export (scripts/pob-export.mjs --out), regenerated only when stale
//   export/              the clone's export (POB_FORK_PATH at the clone), regenerated each run
//   probe-pin.json, probe.json   the internals probe on each tree (scripts/pob-internals.lua)
//   export-diff.txt, compat.json, compat.txt, contract.json, contract.log   each check's own output
//   report.json, report.md       the report (Appendix A.9)
//   first-seen.json      when each finding was first reported, by ref: { <ref>: { <item key>: <ranAt> } }, kept across
//                        runs, so a run whose checks failed, or a one-off run on another ref, loses no date
//
// The checks, in order, each a section of the report (`checks.<name>`: status `ok`, `findings`, `failed` or
// `skipped`, its items, its summary and its elapsed time):
//   clone        vendor/ checked to be the pin (it is never fetched here); the ref's clone; its manifest version, and HeadlessWrapper.lua and _SimpleGraphic.def.lua against the
//                pin's sha1s (a changed one is a finding: the engine's pin check refuses it, K-27)
//   export       both exports, their shape checks, the profiles' diff, the vocabulary diff and the renames, as
//                pin-upgrade.mjs's export step reads them (exportFindings, renamesOf)
//   probe        the symbol probe and the shape probes on both trees (D-533), and PoB's stderr lines per phase
//   fingerprints the bridge patches', the mirrors' and pin-compat.lua's fingerprints on the clone, and the PoB files the
//                bridge mirrors that differ (pin-upgrade.mjs's fingerprintFindings)
//   compat       the compatibility check, the pin against the clone, by fixture and loadout (scripts/pin-compat.mjs
//                check; D-535). The re-saves aren't made: they are written beside the pin's export, in vendor/.
//   contract     the contract tests (D-534, tests/integration/contract*.test.ts, or the --tests files) on the clone: Jest
//                with POB_FORK_PATH at the clone, POB_ALLOW_UNPINNED=true and POB_EXPORT_DIR at the clone's export, so
//                its setup reads and writes that export, never vendor/.pob-export. On Windows a failure the Windows
//                baseline lists isn't a finding (D-528). --tests takes contract files only: another test may write
//                the pin's export folder, which only POB_EXPORT_DIR's readers leave alone.
// Each finding carries `firstSeen`, the run that first reported it on this ref (first-seen.json), and report.md lists
// the findings newest first, so a weekly reader sees this week's first. A finding's identity is its check and its
// fields, but for the text that moves with our own files (a test failure's message, a mirror's cited lines).
//
// Safety (D-544): every child runs from a temporary cwd, but the probe, which PoB's module loading needs at the tree's
// src/; with spawnServer's safe env (tests/helpers/spawnServer.ts): the trade cookie removed, trade and poe.ninja off,
// trade requests pointed at a dead address, and temporary POB_DIRECTORY, XDG_STATE_HOME, POB_GUIDES_DIRECTORY and
// TMPDIR. It never writes vendor/, pob-pin.json or any file in the checkout. It fetches only from GitHub (--repo takes
// an https://github.com/ URL, or a file:// URL for the tests' fixture ref), read-only, with no cookie. It takes the gate
// lock (scripts/gate-lock.mjs, D-528), so it never runs beside a gate, an upgrade or the corpus; --lock names another
// lock file, for the tests only. The clone's git, too, gets the safe environment and a temporary cwd.
//
// Its findings are a pre-triaged work list, not code on `main`: code lands when a change ships in a release, or on the
// user's say-so. A coordinator session reads report.md when it is newer than the last upgrade record (CLAUDE.md).
//
// Exit 0 when every check ran (findings or none); 1 when a check failed; 2 a usage error, a canary folder inside the
// checkout, or the gate lock held (nothing written).

import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { cloneRef } from './fetch-pob.mjs';
import { LOCK_ENV, acquire, defaultLockPath } from './gate-lock.mjs';
import { resolveLuajit } from './pob-export.mjs';
import { readExport, buildProfile, diffProfiles, collectInventory } from './pob-export-profile.mjs';
import {
  symbolList,
  shapeIds,
  diffProbe,
  failedShapes,
  stderrFindings,
  exportFindings,
  renamesOf,
  renameLines,
  compatFindings,
  fingerprintFindings,
  readJestResults,
  applyBaseline,
  baselineFor,
  luaEnv,
  exportDirOf,
  treeList,
} from './pin-upgrade.mjs';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VENDOR = path.join(REPO, 'vendor', 'PathOfBuilding-PoE2');

/** The checks, in the order they run (and the report's order). */
export const CHECKS = ['clone', 'export', 'probe', 'fingerprints', 'compat', 'contract'];

/** The ref by default: PoB's weekly pre-release branch. */
export const DEFAULT_REF = 'beta';

/** The contract tests (D-534, C-72): the files the canary's Jest run takes by default. */
export function contractTests(repo = REPO) {
  const dir = path.join(repo, 'tests', 'integration');
  return fs
    .readdirSync(dir)
    .filter((f) => /^contract(\..+)?\.test\.ts$/.test(f))
    .sort()
    .map((f) => path.join('tests', 'integration', f).split(path.sep).join('/'));
}

/** The variables a child never sees: the trade cookie, and the switches that would point it at another tree or export. */
export const DROPPED_VARS = ['POESESSID', 'POE_SESSION_ID', 'POB_SKIP_ENGINE', 'POB_FORK_PATH', 'POB_EXPORT_DIR', 'POB_ALLOW_UNPINNED', 'JEST_WORKER_ID'];

/** spawnServer's safe settings (tests/helpers/spawnServer.ts): trade and poe.ninja off, trade requests to a dead address. */
export const SAFE_VARS = {
  POE_TRADE_DISABLED: 'true',
  POE_NINJA_DISABLED: 'true',
  POE_TRADE_BASE: 'http://127.0.0.1:9/api/trade2',
  POB_TEST_TRADE_PACE: 'off',
};

/**
 * A child's environment: `base` without DROPPED_VARS, with SAFE_VARS, the temporary folders `temp` (POB_DIRECTORY,
 * XDG_STATE_HOME, POB_GUIDES_DIRECTORY, TMPDIR) and then `extra`.
 */
export function childEnv(base, temp, extra = {}) {
  const env = { ...base };
  for (const k of DROPPED_VARS) delete env[k];
  return { ...env, ...SAFE_VARS, ...temp, ...extra };
}

/** The canary's folder: <stateDir>/canary, the server's state folder as src/index.ts resolves it. */
export function canaryDir(env = process.env, home = os.homedir()) {
  const stateHome = env.XDG_STATE_HOME ? env.XDG_STATE_HOME : path.join(home, '.local', 'state');
  // Absolute, always: a child runs from a temporary cwd, where a relative folder would name another place.
  return path.resolve(stateHome, 'ideal-umbrella', 'canary');
}

/** Whether `p` is `root` or inside it (case-insensitively on Windows). */
export function isInside(p, root, platform = process.platform) {
  const fold = (x) => (platform === 'win32' ? path.resolve(x).toLowerCase() : path.resolve(x));
  const r = path.relative(fold(root), fold(p));
  return r === '' || (!r.startsWith('..') && !path.isAbsolute(r));
}

/** A ref the canary clones: a branch or tag name, never an option or a path. */
const REF = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;

/** A repository the canary fetches from: GitHub over https only, or a local file:// fixture (the tests'). */
export function allowedRepo(url) {
  return /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+?(\.git)?\/?$/.test(url) || /^file:\/\//.test(url);
}

class Usage extends Error {}

/** A contract test file (D-534), the only tests the canary runs on another tree. */
const CONTRACT_TEST = /^tests\/integration\/contract(\.[\w.-]+)?\.test\.ts$/;

/** The command line: { ref, repo, tests, lock }. Throws Usage. */
export function parseArgs(argv, { pinRepo = null } = {}) {
  let ref = null;
  let repo = pinRepo;
  let lock = null;
  const tests = [];
  const rest = [...argv];
  while (rest.length > 0) {
    const a = rest.shift();
    if (a === '--repo') {
      if (rest.length === 0) throw new Usage('--repo needs a URL');
      repo = rest.shift();
    } else if (a === '--tests') {
      if (rest.length === 0) throw new Usage('--tests needs a test file');
      tests.push(rest.shift());
    } else if (a === '--lock') {
      if (rest.length === 0) throw new Usage('--lock needs a path');
      lock = rest.shift();
      if (!path.isAbsolute(lock)) throw new Usage(`--lock takes an absolute path, not "${lock}"`);
    } else if (a.startsWith('-')) throw new Usage(`unknown option ${a}`);
    else if (ref === null) ref = a;
    else throw new Usage(`one ref only, not "${a}"`);
  }
  ref ??= DEFAULT_REF;
  if (!REF.test(ref) || ref.includes('..')) throw new Usage(`"${ref}" isn't a branch or tag name`);
  if (!repo) throw new Usage('no repository: pob-pin.json names none, and --repo was not given');
  if (!allowedRepo(repo)) throw new Usage(`"${repo}" isn't a GitHub repository (https://github.com/<owner>/<name>): the canary fetches only from GitHub`);
  for (const t of tests) {
    if (!CONTRACT_TEST.test(t)) throw new Usage(`"${t}" isn't a contract test file (tests/integration/contract*.test.ts)`);
  }
  return { ref, repo, tests, lock };
}

// ------------------------------------------------------------------------------------------------------------
// The report

/** A JSON text with every object's keys sorted: an item's identity. */
function canonical(v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

/** The fields left out of an item's identity: its date, and text that moves with our own files, not PoB's. */
export const UNKEYED = ['firstSeen', 'message', 'cited'];

/** An item's identity across runs: its check and its fields, without UNKEYED's. */
export function itemKey(check, item) {
  const rest = Object.fromEntries(Object.entries(item).filter(([k]) => !UNKEYED.includes(k)));
  return crypto.createHash('sha1').update(`${check}\n${canonical(rest)}`).digest('hex');
}

/**
 * Each check's items with `firstSeen`: the date `seen` (first-seen.json's entry for the ref, { <item key>: <date> })
 * holds for it, else this run's `ranAt`. Returns { checks, seen }: the checks, new objects, and `seen` with this run's
 * items added. A key is never dropped, so a finding a failed run didn't report keeps its date.
 */
export function carryFirstSeen(checks, seen, ranAt) {
  const next = { ...(seen ?? {}) };
  const out = {};
  for (const [name, c] of Object.entries(checks)) {
    out[name] = {
      ...c,
      items: (c.items ?? []).map((item) => {
        const key = itemKey(name, item);
        next[key] ??= ranAt;
        return { ...item, firstSeen: next[key] };
      }),
    };
  }
  return { checks: out, seen: next };
}

/** An item as one line: its kind and fields. */
export function itemLine(item) {
  const { kind, firstSeen, ...rest } = item;
  const value = (v) => (typeof v === 'string' ? v.split('\n')[0] : JSON.stringify(v));
  return `${kind ?? 'finding'}: ${Object.entries(rest).map(([k, v]) => `${k} ${value(v)}`).join('; ')}`;
}

/** report.md: the run, each check's status, then every finding newest first (Appendix A.9). */
export function reportMarkdown(report) {
  const short = (c) => (c ? c.slice(0, 12) : '?');
  const checks = Object.entries(report.checks);
  const items = checks.flatMap(([name, c]) => (c.items ?? []).map((item, i) => ({ name, item, order: CHECKS.indexOf(name) * 1e6 + i })));
  items.sort((a, b) => (a.item.firstSeen < b.item.firstSeen ? 1 : a.item.firstSeen > b.item.firstSeen ? -1 : a.order - b.order));
  const fresh = items.filter((x) => x.item.firstSeen === report.ranAt).length;
  const out = [];
  out.push(`# The canary on PoB's \`${report.ref}\``);
  out.push('');
  out.push(
    `\`${report.ref}\` at ${short(report.commit)}${report.version ? ` (version ${report.version})` : ''}, run ${report.ranAt}, against the pin ` +
      `${report.pin.tag} (${short(report.pin.commit)}). ${items.length} finding${items.length === 1 ? '' : 's'}, ${fresh} new in this run. ` +
      'A pre-triaged work list (D-544): code lands when a change ships in a release, or on the user\'s say-so.',
  );
  out.push('');
  out.push('| Check | Status | Findings | Seconds |');
  out.push('|---|---|---|---|');
  for (const [name, c] of checks) out.push(`| ${name} | ${c.status} | ${(c.items ?? []).length} | ${((c.elapsedMs ?? 0) / 1000).toFixed(1)} |`);
  const failed = checks.filter(([, c]) => c.status === 'failed' || c.status === 'skipped');
  if (failed.length > 0) {
    out.push('');
    out.push('## Checks that did not run');
    out.push('');
    for (const [name, c] of failed) out.push(`- **${name}** (${c.status}): ${String(c.error ?? '').split('\n')[0]}`);
  }
  out.push('');
  out.push('## Findings, newest first');
  out.push('');
  if (items.length === 0) out.push('None.');
  let day = null;
  for (const { name, item } of items) {
    const d = item.firstSeen === report.ranAt ? `${item.firstSeen} (new in this run)` : item.firstSeen;
    if (d !== day) {
      if (day !== null) out.push('');
      out.push(`### First seen ${d}`);
      out.push('');
      day = d;
    }
    out.push(`- **${name}** ${itemLine(item).replace(/\|/g, '\\|')}`);
  }
  return `${out.join('\n')}\n`;
}

// ------------------------------------------------------------------------------------------------------------
// Running things

const log = (msg) => process.stderr.write(`[pob-canary] ${msg}\n`);

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function stripAnsi(text) {
  // eslint-disable-next-line no-control-regex
  return String(text ?? '').replace(/\u001b\[[0-9;]*[A-Za-z]/g, '');
}

function tail(text, n = 8) {
  return stripAnsi(text).trim().split('\n').slice(-n).join('\n');
}

/** A short message: the first lines of a failure, colours removed. */
function brief(text, max = 400) {
  const t = stripAnsi(text).trim().split('\n').map((l) => l.trimEnd()).filter((l) => l.trim() !== '').slice(0, 6).join('\n');
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/** Temporary folders for a child: { cwd, env (POB_DIRECTORY, XDG_STATE_HOME, POB_GUIDES_DIRECTORY, TMPDIR), remove }. */
function tempFolders(label) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `pob-canary-${label}-`));
  const sub = (n) => {
    const p = path.join(dir, n);
    fs.mkdirSync(p);
    return p;
  };
  const tmp = sub('tmp');
  // Node's os.tmpdir() reads TMPDIR on Linux and TEMP, then TMP, on Windows.
  const env = { POB_DIRECTORY: sub('builds'), XDG_STATE_HOME: sub('state'), POB_GUIDES_DIRECTORY: sub('guides'), TMPDIR: tmp, TEMP: tmp, TMP: tmp };
  const remove = () => {
    try {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch (error) {
      // A file a child still holds (Windows): left in the system's temp folder, never a failed check.
      log(`could not remove ${dir}: ${error.message}`);
    }
  };
  return { cwd: sub('cwd'), env, remove };
}

/** Run a command; { status, stdout, stderr }. Throws when it can't start. */
function run(cmd, args, { cwd, env, timeout = 0, logFile = null }) {
  log(`$ ${[cmd, ...args].join(' ')}   (cwd ${cwd})${logFile ? `   (output to ${logFile})` : ''}`);
  if (logFile) {
    const fd = fs.openSync(logFile, 'w');
    let r;
    try {
      r = spawnSync(cmd, args, { cwd, env, stdio: ['ignore', fd, fd], timeout: timeout || undefined, windowsHide: true });
    } finally {
      fs.closeSync(fd);
    }
    if (r.error) throw new Error(`${cmd} could not run: ${r.error.message}`);
    const text = fs.readFileSync(logFile, 'utf8');
    return { status: r.status, stdout: '', stderr: text.slice(-64 * 1024) };
  }
  const r = spawnSync(cmd, args, { cwd, env, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, timeout: timeout || undefined, windowsHide: true });
  if (r.error) throw new Error(`${cmd} could not run: ${r.error.message}`);
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

/**
 * The sha1 the pin records for a file: PoB's manifest scheme, as src/engine/pinCheck.ts's manifestSha1 computes it (line
 * endings normalized to CRLF, unless the file has a NUL byte or no line ending, when its raw bytes are hashed). Ported
 * here, as the canary doesn't build; tests/unit/pobCanary.test.ts checks it against the pin's recorded values.
 */
export function manifestSha1(buf) {
  const hash = crypto.createHash('sha1');
  if (buf.indexOf(0) !== -1 || (buf.indexOf(10) === -1 && buf.indexOf(13) === -1)) return hash.update(buf).digest('hex');
  const text = buf.toString('latin1').replace(/\r\n?|\n/g, '\r\n');
  return hash.update(Buffer.from(text, 'latin1')).digest('hex');
}

/** manifest.xml's <Version number> (pinCheck's parseManifest reads the same attribute). */
export function manifestVersion(file) {
  try {
    const tag = /<Version\b[^>]*>/.exec(fs.readFileSync(file, 'utf8'))?.[0] ?? '';
    return /\bnumber\s*=\s*"([^"]*)"/.exec(tag)?.[1] ?? null;
  } catch {
    return null;
  }
}

/** A PoB tree's data export into `out` (scripts/pob-export.mjs, a one-shot child): the export's problems. Throws on exit 1. */
function exportInto({ src, out, force, base }) {
  const t = tempFolders('export');
  try {
    const env = childEnv(base, t.env, src ? { POB_FORK_PATH: src } : {});
    if (!env.POB_CMD) env.POB_CMD = resolveLuajit(env, REPO);
    const r = run(process.execPath, [path.join(REPO, 'scripts', 'pob-export.mjs'), '--json', '--out', out, ...(force ? ['--force'] : [])], { cwd: t.cwd, env, timeout: 900000 });
    if (r.status !== 0 && r.status !== 2) throw new Error(`node scripts/pob-export.mjs${src ? ` (POB_FORK_PATH ${src})` : ''} exited ${r.status}: ${tail(r.stderr || r.stdout)}`);
    try {
      return JSON.parse(r.stdout.trim().split('\n').pop()).problems ?? [];
    } catch {
      return r.status === 2 ? [tail(r.stdout)] : [];
    }
  } finally {
    t.remove();
  }
}

// ------------------------------------------------------------------------------------------------------------
// The checks

/**
 * The canary's run: every check on `ref`'s clone, the report written to `dir`. `previous` is the last report.json (for
 * firstSeen), `base` the environment children start from. Returns the report.
 */
export async function canary({ ref, repo, tests, dir, base = process.env, now = () => new Date() }) {
  const started = performance.now();
  const pin = readJson(path.join(REPO, 'pob-pin.json'));
  const ranAt = now().toISOString();
  if (!path.isAbsolute(dir)) throw new Error(`the canary's folder must be an absolute path, not ${dir}`);
  const ledgerFile = path.join(dir, 'first-seen.json');
  let ledger = {};
  try {
    ledger = readJson(ledgerFile);
  } catch {
    ledger = {};
  }
  fs.mkdirSync(dir, { recursive: true });
  const ctx = { pob: path.join(dir, 'pob'), exports: {}, commit: null, version: null };
  const checks = {};

  const steps = {
    // The ref's clone, afresh; its version and the files the engine's pin check hashes beside the manifest.
    async clone() {
      // Every comparison is against vendor/: it must be the pin (the canary never fetches it, D-544).
      const t = tempFolders('clone');
      try {
        const env = childEnv(base, t.env);
        const head = spawnSync('git', ['-C', VENDOR, 'rev-parse', 'HEAD'], { cwd: t.cwd, encoding: 'utf8', env, windowsHide: true }).stdout?.trim();
        if (head !== pin.commit) throw new Error(`vendor/PathOfBuilding-PoE2 is at ${head || 'no commit'}, not the pin's ${pin.commit}: run the pin's fetch (pnpm run pob:fetch) first`);
        fs.rmSync(ctx.pob, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
        log(`$ git clone --branch ${ref} ${repo.startsWith('file://') ? '(a file:// fixture)' : repo} (cwd ${t.cwd})`);
        ctx.commit = cloneRef({ repo, ref, dir: ctx.pob, env, cwd: t.cwd });
      } finally {
        t.remove();
      }
      ctx.version = manifestVersion(path.join(ctx.pob, 'manifest.xml'));
      const items = [];
      const files = [
        ['HeadlessWrapper.lua', 'headlessWrapperSha1'],
        ['_SimpleGraphic.def.lua', 'simpleGraphicDefSha1'],
      ];
      const sha1s = {};
      for (const [file, field] of files) {
        const p = path.join(ctx.pob, 'src', file);
        sha1s[file] = fs.existsSync(p) ? manifestSha1(fs.readFileSync(p)) : null;
        if (sha1s[file] !== pin[field]) items.push({ kind: 'headlessFile', file: `src/${file}`, pin: pin[field] ?? null, ref: sha1s[file] ?? 'missing', field });
      }
      return { items, summary: { commit: ctx.commit, version: ctx.version, pinVersion: pin.version, sha1s } };
    },

    // Both exports, their shape checks and their profiles' diff, the vocabulary and the renames (pin-upgrade's reading).
    async export() {
      const pinRoot = path.join(dir, 'export-pin');
      const refRoot = path.join(dir, 'export');
      const pinProblems = exportInto({ src: null, out: pinRoot, force: false, base });
      fs.rmSync(refRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      const refProblems = exportInto({ src: path.join(ctx.pob, 'src'), out: refRoot, force: true, base });
      ctx.exports = { pin: pinRoot, ref: refRoot };
      const at = (root) => {
        const d = exportDirOf(root);
        if (!d) throw new Error(`no export at ${root} (its current.json is missing)`);
        return readExport(d);
      };
      const oldExport = at(pinRoot);
      const newExport = at(refRoot);
      const inv = collectInventory(REPO);
      const diff = diffProfiles(buildProfile(oldExport, inv, REPO), buildProfile(newExport, inv, REPO), inv);
      const renames = renamesOf(oldExport.sections, newExport.sections);
      const { section, judgment } = exportFindings({ diff, problems: { old: pinProblems, new: refProblems }, trees: { old: treeList(pinRoot), new: treeList(refRoot) }, renames });
      const lines = [...diff.lines, ...renameLines(renames)];
      fs.writeFileSync(path.join(dir, 'export-diff.txt'), lines.length > 0 ? `${lines.join('\n')}\n` : 'no differences\n');
      return { items: judgment, summary: { trees: section.trees, checks: section.checks, sectionsDiffer: section.gameData.length, vocabulary: section.vocabulary, differences: section.differences } };
    },

    // The symbol probe and the shape probes on both trees (D-533); PoB's stderr lines per phase.
    async probe() {
      const list = readJson(path.join(REPO, 'scripts', 'pob-internals.symbols.json'));
      const probeTree = (tree, out) => {
        const t = tempFolders('probe');
        try {
          fs.rmSync(out, { force: true });
          const env = childEnv(base, t.env, luaEnv(tree));
          // PoB loads its modules relative to its src/, as the engine's cwd is: the probe's one cwd outside a temp folder.
          const r = run(resolveLuajit(env, REPO), [path.join(REPO, 'scripts', 'pob-internals.lua'), path.join(REPO, 'scripts', 'pob-internals.symbols.json'), out, path.join(REPO, list.build)], {
            cwd: path.join(tree, 'src'),
            env,
            timeout: 600000,
          });
          if (r.status !== 0 || !fs.existsSync(out)) throw new Error(`the internals probe on ${tree} exited ${r.status}: ${tail(r.stderr || r.stdout)}`);
          return { out: readJson(out), stderr: r.stderr };
        } finally {
          t.remove();
        }
      };
      const oldRun = probeTree(VENDOR, path.join(dir, 'probe-pin.json'));
      const newRun = probeTree(ctx.pob, path.join(dir, 'probe.json'));
      const symbols = symbolList(list);
      const changes = diffProbe(oldRun.out, newRun.out, symbols).map((c) => ({ kind: 'symbol', ...c }));
      const shapes = shapeIds(list);
      const failed = failedShapes(oldRun.out, newRun.out, shapes).map((s) => ({ kind: 'shape', ...s }));
      const printed = stderrFindings({ oldOut: oldRun.out, newOut: newRun.out, oldText: oldRun.stderr, newText: newRun.stderr });
      return { items: [...changes, ...failed, ...printed.judgment], summary: { symbols: symbols.length, changed: changes.length, shapes: shapes.length, shapesFailed: failed.length, stderr: printed.section } };
    },

    // The bridge patches', the mirrors' and pin-compat.lua's fingerprints on the clone; the mirrored PoB files.
    async fingerprints() {
      const { section, judgment } = fingerprintFindings({ oldTree: VENDOR, newTree: ctx.pob });
      return { items: judgment, summary: section };
    },

    // The compatibility check (D-535), the pin against the clone, by fixture and loadout.
    async compat() {
      const t = tempFolders('compat');
      try {
        const out = path.join(dir, 'compat.json');
        fs.rmSync(out, { force: true });
        const env = childEnv(base, t.env);
        if (!env.POB_CMD) env.POB_CMD = resolveLuajit(env, REPO);
        const r = run(process.execPath, [path.join(REPO, 'scripts', 'pin-compat.mjs'), 'check', '--old', VENDOR, '--new', ctx.pob, '--json', '--out', out], { cwd: t.cwd, env, timeout: 1800000 });
        if ((r.status !== 0 && r.status !== 1) || !fs.existsSync(out)) throw new Error(`node scripts/pin-compat.mjs check exited ${r.status}: ${tail(r.stderr || r.stdout)}`);
        const { section, judgment } = compatFindings(readJson(out));
        return { items: judgment, summary: { fixtures: section.fixtures, items: section.items, old: section.old, new: section.new } };
      } finally {
        t.remove();
      }
    },

    // The contract tests (D-534) on the clone, with its own export.
    async contract() {
      const t = tempFolders('contract');
      try {
        const out = path.join(dir, 'contract.json');
        const logFile = path.join(dir, 'contract.log');
        fs.rmSync(out, { force: true });
        const files = (tests.length > 0 ? tests : contractTests()).map((f) => path.join(REPO, f));
        const env = childEnv(base, t.env, { POB_FORK_PATH: path.join(ctx.pob, 'src'), POB_ALLOW_UNPINNED: 'true', POB_EXPORT_DIR: ctx.exports.ref ?? path.join(dir, 'export') });
        const jest = path.join(REPO, 'node_modules', 'jest', 'bin', 'jest.js');
        const r = run(process.execPath, [jest, '--config', path.join(REPO, 'jest.config.cjs'), '--ci', '--json', `--outputFile=${out}`, '--runTestsByPath', ...files], { cwd: t.cwd, env, timeout: 3600000, logFile });
        if (!fs.existsSync(out)) throw new Error(`Jest exited ${r.status} with no results: ${tail(r.stderr)} (its output: ${logFile})`);
        const { suites, baselined } = applyBaseline(readJestResults(readJson(out)), baselineFor());
        const items = [];
        for (const s of suites) {
          const failed = s.tests.filter((x) => x.status === 'failed');
          for (const x of failed) items.push({ kind: 'contractTest', suite: s.file, test: x.fullName, message: brief(x.message) });
          if (failed.length === 0 && s.status === 'failed') items.push({ kind: 'contractSuite', suite: s.file, message: brief(s.message) });
        }
        const count = (status) => suites.reduce((n, s) => n + s.tests.filter((x) => x.status === status).length, 0);
        return { items, summary: { files: files.length, tests: suites.reduce((n, s) => n + s.tests.length, 0), passed: count('passed'), failed: count('failed'), baselined: baselined.length, exit: r.status, log: logFile } };
      } finally {
        t.remove();
      }
    },
  };

  for (const name of CHECKS) {
    const t0 = performance.now();
    if (name !== 'clone' && checks.clone?.status === 'failed') {
      checks[name] = { status: 'skipped', items: [], error: 'the clone failed', elapsedMs: 0 };
      continue;
    }
    log(`check ${name}`);
    try {
      const { items, summary } = await steps[name]();
      checks[name] = { status: items.length > 0 ? 'findings' : 'ok', items, summary, elapsedMs: Math.round(performance.now() - t0) };
    } catch (error) {
      checks[name] = { status: 'failed', items: [], error: brief(error?.stack ?? String(error), 2000), elapsedMs: Math.round(performance.now() - t0) };
      log(`${name} failed: ${error?.message ?? error}`);
    }
  }

  const carried = carryFirstSeen(checks, ledger[ref], ranAt);
  fs.writeFileSync(ledgerFile, `${JSON.stringify({ ...ledger, [ref]: carried.seen }, null, 1)}\n`);
  const report = {
    ref,
    repo: repo.startsWith('file://') ? 'a local fixture (file://)' : repo,
    commit: ctx.commit,
    version: ctx.version,
    ranAt,
    pin: { tag: pin.tag, commit: pin.commit, version: pin.version },
    elapsedMs: Math.round(performance.now() - started),
    checks: carried.checks,
  };
  fs.writeFileSync(path.join(dir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(path.join(dir, 'report.md'), reportMarkdown(report));
  return report;
}

/** The lines printed when the run ends. */
export function summary(report, dir) {
  const out = [`pob-canary: ${report.ref} at ${report.commit ? report.commit.slice(0, 12) : '?'}${report.version ? ` (version ${report.version})` : ''} against the pin ${report.pin.tag}`];
  for (const name of CHECKS) {
    const c = report.checks[name];
    out.push(`  ${name.padEnd(13)} ${c.status.padEnd(8)} ${String(c.items.length).padStart(4)} finding(s) ${((c.elapsedMs ?? 0) / 1000).toFixed(1).padStart(7)} s${c.error ? `  ${String(c.error).split('\n')[0]}` : ''}`);
  }
  const fresh = Object.values(report.checks).reduce((n, c) => n + c.items.filter((i) => i.firstSeen === report.ranAt).length, 0);
  out.push(`Findings: ${Object.values(report.checks).reduce((n, c) => n + c.items.length, 0)}, ${fresh} new in this run. Elapsed ${(report.elapsedMs / 1000).toFixed(1)} s.`);
  out.push(`Report: ${path.join(dir, 'report.md')}`);
  return `${out.join('\n')}\n`;
}

export async function main(argv, { env = process.env } = {}) {
  let opts;
  let dir;
  try {
    const pin = readJson(path.join(REPO, 'pob-pin.json'));
    opts = parseArgs(argv, { pinRepo: pin.repo });
    dir = canaryDir(env);
    if (isInside(dir, REPO)) throw new Usage(`the canary's folder ${dir} is inside the checkout ${REPO}: point XDG_STATE_HOME outside it`);
  } catch (e) {
    if (!(e instanceof Usage)) throw e;
    process.stderr.write(`pob-canary: refused: ${e.message}\nusage: node scripts/pob-canary.mjs [<ref>] [--repo <https://github.com/...>] [--tests <contract test file>]... [--lock <path>]\n`);
    return 2;
  }
  // The gate lock (D-528): never beside a gate, an upgrade or the corpus. Its children inherit it.
  const lock = acquire(opts.lock ?? defaultLockPath({ env }), { env });
  if (lock.status === 'held') {
    process.stderr.write(`pob-canary: refused: ${lock.message}\n`);
    return 2;
  }
  const base = { ...env, [LOCK_ENV]: String(lock.status === 'reentrant' ? lock.holder.pid : process.pid) };
  try {
    const report = await canary({ ref: opts.ref, repo: opts.repo, tests: opts.tests, dir, base });
    process.stdout.write(summary(report, dir));
    return Object.values(report.checks).some((c) => c.status === 'failed' || c.status === 'skipped') ? 1 : 0;
  } finally {
    lock.release();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // The trade cookie never reaches a child, the clone's git included (it inherits this process's environment).
  for (const k of ['POESESSID', 'POE_SESSION_ID']) delete process.env[k];
  process.exitCode = await main(process.argv.slice(2));
}
