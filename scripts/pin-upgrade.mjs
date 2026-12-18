#!/usr/bin/env node
// scripts/pin-upgrade.mjs: the scripted part of CLAUDE.md's "Upgrading the PoB2 pin" (amendment 16 §4, D-508,
// Appendix A.4). It does the mechanical steps on this repository's working tree, commits nothing, and stops with a
// list of what needs judgment. Upgrading the pin stays the user's decision each time (HG-11): run it on a branch, after
// the user decides, never as a plugin user.
//
//   node scripts/pin-upgrade.mjs <tag>
//
// <tag> is a tag of pob-pin.json's repository named v<n>.<n>.<n>: a branch, a commit or any other ref is refused
// (a dev commit carries regressions; POB_ALLOW_UNPINNED stays the development escape). The staging folder,
// vendor/.pin-upgrade/<tag> (gitignored with vendor/), holds the new tree, every step's outputs and the report,
// pin-upgrade-report.json.
//
// It starts only from a tree whose upgrade files are as HEAD has them (GUARDED: pob-pin.json, the pin's literal test
// files, the patch modules and their retirement tests, data/league/, the export's profile and the ignored-attribute
// list), so a half-written upgrade is never read as the current pin; when a step fails, it prints the files it changed
// and how to restore them (`git checkout HEAD -- <paths>`, then the pin's fetch: `mise run pob:fetch`, or
// `node scripts/fetch-pob.mjs` without mise).
//
// The steps, in order (each recorded in the report's `steps` with its result and elapsed time; amendment 17 §14, D-537,
// added export, compat, dialect and anchors, and the Windows baseline in the gate):
//   stage            pob:fetch makes sure vendor/ is the current pin; `pnpm build`; the tag's commit from
//                    `git ls-remote --tags`; scripts/fetch-pob.sh's tag-and-destination mode clones it into
//                    <stage>/pob; its manifest version (pinCheck's parseManifest) and the sha1s of HeadlessWrapper.lua and
//                    _SimpleGraphic.def.lua (K-27)
//                    (manifestSha1), from the compiled build/; the newest tree of each tree, from its PoB data export
//                    (scripts/pob-export.mjs, D-530): the pin's at vendor/.pob-export, the new tree's into
//                    <stage>/export (POB_FORK_PATH), each the last of its meta's treeVersionList. A newest tree that
//                    differs from the pin's, or from scripts/check-construct.lua's literal, is judgment (`treeVersion`).
//   export           D-537: the two exports' shape checks (a problem the new tree's export has and the pin's hasn't is
//                    judgment, `exportCheck`); each export's profile (scripts/pob-export-profile.mjs, Appendix A.3,
//                    the same inventory for both) and their diff, the report's game-data part (<stage>/export-diff.txt):
//                    a section or a field gone (`exportSection`, `exportFields`), each consumed name gone, with where
//                    we use it (`vocabulary`), and the jewel sockets moved (`jewelSockets`) are judgment; each tree
//                    version list and count. The new profile is <stage>/export-profile.json. The renames (U-20 of the
//                    v0.26.0 upgrade, `renamesOf`): a gem whose game id names another gem now, the old name gone, is a
//                    rename (`rename`, with where we use the old name; under a new key too, `renameReworked`), and a
//                    base PoB's Data/RenamedBases_*.lua maps (the export's bases.renamed) one that the repository uses
//                    (`rename`); neither is a name gone plus a name added.
//   probe            scripts/pob-internals.lua on both trees (scripts/pob-internals.symbols.json): every symbol that
//                    is missing, changed type or changed body; every shape probe (D-533) that fails on the new tree
//                    (`shape`); the lines PoB printed to stderr in each of the probe's phases (boot, load, symbols,
//                    shapes) on both trees, a jump judgment (`stderrJump`, U-20); and the current pin's rule-index
//                    candidates.
//   fingerprints     every bridge patch's fingerprints on the new tree (scripts/patch-fingerprints.mjs), and every
//                    entry's of scripts/pob-mirrors.json, the mirrors, upvalue reads and override (D-533,
//                    `mirrorFingerprint`), and scripts/pin-compat.lua's own PoB reads (D-535, `compatFingerprint`);
//                    the PoB files pob-api/API/Trade.lua and construct()'s check mirror, compared between the trees.
//   compat           D-535: the compatibility check, `scripts/pin-compat.mjs check` on the pin and the new tree, each
//                    difference by fixture and loadout judgment (`compat`, <stage>/compat.json and .txt); and the
//                    pin's re-saves (`resave`), which fixtures its PoB refuses.
//   pin              pob-pin.json, the pin's literal values in the tests (PIN_LITERAL_FILES), and, when the pin
//                    moves, the new export's profile into data/pob/export-profile.json (the profile's diff is what
//                    gets committed).
//   fetch            the pin's fetch (`mise run pob:fetch`, without mise `node scripts/fetch-pob.mjs`): vendor/ becomes
//                    the new tree.
//   dialect          D-535: the new pin's re-saves (a fixture its PoB refuses that the old pin took is judgment,
//                    `resaveRefused`) and its ignored-attribute list, whose difference from the committed list (the
//                    old pin's) is judgment (`ignoredAttribute`), written into data/pob/ignored-attributes.json when
//                    the pin moves. The dialect test itself, tests/integration/pinCompat.test.ts, runs in the gate;
//                    its cases' outcome is added to this step's section after the gate.
//   anchors          D-532: `scripts/pob-anchors.mjs render --write`, then `check` on the new tree: the rendered lines
//                    rewritten are listed, and each anchor that no longer resolves (or resolves twice) is judgment
//                    (`anchor`).
//   skillSlotMethod  SkillsTabClass:UpdateGlobalGemCountAssignments and PoB's skill-slot warning, still in the tree.
//   rulesIndex       the new pin's candidates (written for the agents who rewrite changed entries, amendment 8 §3),
//                    the entries that differ from the old pin's, and `rules-index.mjs check --text` on them.
//   reflag           the new pin's PoB data export (scripts/pob-export.mjs: league-digest.mjs reads it, D-530), then
//                    league-digest.mjs --reflag on each digest in data/league/, offline; a digest is written only
//                    when a flag or the pin's label changes. From M-30 (D-523) the overlay entries of its sidecar the
//                    new pin now defines, which retire, are listed as judgment (`overlayRetired`); the sidecar's lines
//                    take the new pin's statOrders (written when one moved, its count as `overlayRestat`; U-15).
//   gate             mise.toml's test task (GATE_TASK), with Jest's JSON results, at nice 19 under mise, last: it checks
//                    what every step before it wrote, the re-flagged digests included (U-20). A patch retires only when
//                    its retirement test fails on its "bug still present" case: its entry and that case are removed
//                    and the failed suites re-run once. Any other failure of a retirement test is judgment; a golden
//                    test's failure lists each figure, old and new; any other failure is listed as it is. On Windows
//                    (D-528) the failures go through scripts/gate-compare.mjs first: a failure the Windows baseline
//                    (tests/fixtures/windows-baseline.json) lists is counted in the section, not judgment, and the
//                    section carries gate-compare's line and the baseline entries that now pass.
// The probe, the candidates, the exports and pin-compat boot PoB: each runs with POB_DIRECTORY, XDG_STATE_HOME, TMPDIR
// and POB_GUIDES_DIRECTORY at temporary folders, the candidates, pin-compat and the anchors from a temporary cwd, the
// probe from the tree's src/ (PoB loads its modules relative to it, as the engine's cwd is), never the repository root.
// The report records when the run started and ended, each step's elapsed time and the whole run's.
//
// It runs under the gate lock (scripts/gate-lock.mjs, D-528), refused while another gate or upgrade on this machine
// holds it; its children inherit the lock through IDEAL_UMBRELLA_GATE_LOCK.
//
// Exit 0 when every step ran (the gate's failures listed as judgment); 1 when a step failed, the report naming it
// (`failed`) and the restore (`restore`); 2 a usage error, a ref that isn't a release tag, upgrade files that differ
// from HEAD, or the gate lock held (no report).

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { MODULES, readEntries, checkPatches, checkMirrors } from './patch-fingerprints.mjs';
import { LOCK_ENV, acquire, defaultLockPath } from './gate-lock.mjs';
import { readExport, buildProfile, diffProfiles, collectInventory, profileText, PROFILE } from './pob-export-profile.mjs';
import { diffIgnored, itemLine, checkFingerprints as checkCompatReads } from './pin-compat.mjs';
import { compare as compareWithBaseline, report as gateCompareReport, BASELINE as WINDOWS_BASELINE } from './gate-compare.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VENDOR = path.join('vendor', 'PathOfBuilding-PoE2');

/** D-523: the overlay entries `league-digest.mjs --reflag` printed as retired (its RETIRED_LINE). */
export function overlayRetiredOf(stdout) {
  const m = /^Overlay entries the pin now defines, retired \(\d+\): (.*)\.$/m.exec(String(stdout ?? ''));
  return m ? m[1].split(', ').filter((x) => x !== '') : [];
}

/**
 * The steps, in the order they run. The gate runs last (the v0.26.0 upgrade's U-20), after the digests' re-flag, so the
 * tests that read data/league/ (static/runningLeagueReaders among them) see the digests the upgrade leaves.
 */
export const STEPS = ['stage', 'export', 'probe', 'fingerprints', 'compat', 'pin', 'fetch', 'dialect', 'anchors', 'skillSlotMethod', 'rulesIndex', 'reflag', 'gate'];

/** D-537: the steps amendment 17 added, each a section of the report. */
export const NEW_STEPS = ['export', 'compat', 'dialect', 'anchors'];

/** D-535: the committed ignored-attribute list, the pin's (scripts/pin-compat.mjs ignored --write). */
export const IGNORED_LIST = 'data/pob/ignored-attributes.json';

/** A release tag: the only ref the upgrade takes (a proceed-on on the pattern, amendment 16 §4). */
export const RELEASE_TAG = /^v\d+\.\d+\.\d+$/;

/** mise.toml's `[tasks.test]` run list, which the gate step runs with Jest's JSON results (a static test keeps it equal). */
export const GATE_TASK = [
  'pnpm build',
  'pnpm test',
  'pnpm exec jest --runInBand --testPathIgnorePatterns /node_modules/ -- tests/integration/compilePlanNfr.test.ts tests/integration/tradeQueryNfr.test.ts',
];

/** The tests that state the pin's values as literals (amendment 16 §4, step 4). */
export const PIN_LITERAL_FILES = ['tests/unit/pobPin.test.ts', 'tests/integration/protocol.lua.test.ts'];

/** The bridge files that mirror PoB code, each listed for a re-read only when a file it mirrors changed. */
export const MIRRORS = [
  // `lines`: the mirrored range of Appendix A.4, always listed; the lines citing a changed file are added as `cited`.
  { file: 'pob-api/API/Trade.lua', lines: '640-669', mirrors: ['Classes/TradeQuery.lua', 'Classes/TradeQueryGenerator.lua', 'Classes/TradeQueryRequests.lua'] },
  { file: 'scripts/check-construct.lua', check: "pob-api/API/Util.lua's construct()", mirrors: ['Modules/Common.lua'] },
];

/** The skill-slot refresh's method (D-428) and PoB's warning, which the skill-slot tests find by its text. */
export const SKILL_SLOT_METHOD = { file: 'Classes/SkillsTab.lua', line: 'function SkillsTabClass:UpdateGlobalGemCountAssignments(' };
export const SKILL_SLOT_WARNING = { file: 'Modules/Build.lua', text: 'You have too many gem groups allocated' };

const COOKIE_VARS = ['POESESSID', 'POE_SESSION_ID'];
/** Never passed on: the cookie, and the switch that would skip the gate's engine tests. */
const DROPPED_VARS = [...COOKIE_VARS, 'POB_SKIP_ENGINE'];

class Usage extends Error {}

const rel = (p) => path.relative(REPO, p).split(path.sep).join('/');
const log = (msg) => process.stderr.write(`[pin-upgrade] ${msg}\n`);

/** The environment every child gets: this one, without the trade cookie and without POB_SKIP_ENGINE. */
function baseEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  for (const k of DROPPED_VARS) delete env[k];
  return env;
}

/**
 * The environment of a child that boots a PoB tree by itself (the exporter, pin-compat): the base one, without
 * POB_FORK_PATH (the pin's tree, unless the step names another) and with POB_CMD at the probe's LuaJIT.
 */
function pobEnv(extra = {}) {
  const env = baseEnv(extra);
  delete env.POB_FORK_PATH;
  if (!env.POB_CMD) env.POB_CMD = luajit();
  return env;
}

/** Run a command; returns {status, stdout, stderr}. Throws when it can't start. */
function run(cmd, args, { cwd = REPO, env = baseEnv(), input = '', timeout = 0, shell = false } = {}) {
  log(`$ ${[cmd, ...args].join(' ')}${cwd !== REPO ? `   (cwd ${cwd})` : ''}`);
  const r = spawnSync(cmd, args, { cwd, env, input, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, timeout: timeout || undefined, shell });
  if (r.error) throw new Error(`${cmd} could not run: ${r.error.message}`);
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

/**
 * Run a command with its output written to `logFile`, not held in memory: a gate's Jest output has no bound (PoB 0.26's
 * debug print in CalcPerform wrote 3.2 GB through the bridge's stderr), past Node's largest string. Returns {status,
 * stdout: '', stderr: the log's last 64 KB}. Throws when it can't start.
 */
function runToLog(cmd, args, logFile, { cwd = REPO, env = baseEnv(), timeout = 0, shell = false } = {}) {
  log(`$ ${[cmd, ...args].join(' ')}${cwd !== REPO ? `   (cwd ${cwd})` : ''}   (output to ${logFile})`);
  const fd = fs.openSync(logFile, 'w');
  let r;
  try {
    r = spawnSync(cmd, args, { cwd, env, stdio: ['ignore', fd, fd], timeout: timeout || undefined, shell });
  } finally {
    fs.closeSync(fd);
  }
  if (r.error) throw new Error(`${cmd} could not run: ${r.error.message}`);
  const size = fs.statSync(logFile).size;
  const n = Math.min(size, 64 * 1024);
  const buf = Buffer.alloc(n);
  const rd = fs.openSync(logFile, 'r');
  try {
    fs.readSync(rd, buf, 0, n, size - n);
  } finally {
    fs.closeSync(rd);
  }
  return { status: r.status, stdout: '', stderr: buf.toString('utf8') };
}

function runOk(cmd, args, opts) {
  const r = run(cmd, args, opts);
  if (r.status !== 0) throw new Error(`${[cmd, ...args].join(' ')} exited ${r.status}: ${tail(r.stderr || r.stdout)}`);
  return r;
}

function tail(text, n = 8) {
  return stripAnsi(text).trim().split('\n').slice(-n).join('\n');
}

function stripAnsi(text) {
  // eslint-disable-next-line no-control-regex
  return String(text ?? '').replace(/\u001b\[[0-9;]*[A-Za-z]/g, '');
}

/** A short message: the first lines of a failure, colours removed. */
function brief(text, max = 400) {
  const t = stripAnsi(text).trim().split('\n').map((l) => l.trimEnd()).filter((l) => l.trim() !== '').slice(0, 6).join('\n');
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/** An executable on PATH, or null. */
function onPath(name, env = process.env) {
  for (const dir of String(env.PATH ?? '').split(path.delimiter)) {
    if (!dir) continue;
    const p = path.join(dir, name);
    try {
      fs.accessSync(p, fs.constants.X_OK);
      if (fs.statSync(p).isFile()) return p;
    } catch {
      // not here
    }
  }
  return null;
}

/** luajit, from PATH or from mise (resolved with the normal environment: a temporary XDG_STATE_HOME hides mise's trust). */
let luajitPath = null;
function luajit() {
  if (luajitPath) return luajitPath;
  const built = path.join(REPO, 'tools', 'luajit', 'luajit.exe');
  luajitPath = process.platform === 'win32' && fs.existsSync(built) ? built : onPath('luajit');
  if (!luajitPath) {
    const r = runOk('mise', ['which', 'luajit']);
    luajitPath = r.stdout.trim();
  }
  if (!luajitPath) throw new Error('luajit not found (on PATH or through `mise which luajit`)');
  return luajitPath;
}

/**
 * Without mise (native Windows, the README's setup) the steps run mise's commands themselves: the pin's fetch is
 * `node scripts/fetch-pob.mjs` (package.json's pob:fetch), a tool runs from PATH (pnpm through a shell, since Windows
 * runs its .cmd shim only so), and the gate runs at normal priority, as there is no `nice`.
 */
/** Whether mise is on the PATH of `env`. */
export function miseOnPath(env = process.env, platform = process.platform) {
  return onPath(platform === 'win32' ? 'mise.exe' : 'mise', env) !== null;
}

/** The pin's fetch: `mise run pob:fetch`, or without mise package.json's pob:fetch, `node scripts/fetch-pob.mjs`. */
export function fetchPinCommand({ mise, execPath = process.execPath, repo = REPO }) {
  return mise
    ? { cmd: 'mise', args: ['run', 'pob:fetch'], shown: 'mise run pob:fetch' }
    : { cmd: execPath, args: [path.join(repo, 'scripts', 'fetch-pob.mjs')], shown: 'node scripts/fetch-pob.mjs' };
}

/** One argument on cmd.exe's command line. */
const cmdQuote = (a) => (/^[\w@%+=:,./\\-]+$/.test(a) ? a : `"${a.replace(/"/g, '""')}"`);

/**
 * A tool's command line: under `mise exec` (and `nice -n 19` for the gate) when mise is there; otherwise from PATH,
 * on Windows as one command line through a shell, since Windows runs a .cmd shim (pnpm's) only so.
 */
export function toolCommand(args, { nice = false, mise, platform = process.platform }) {
  if (mise) return nice ? { cmd: 'nice', args: ['-n', '19', 'mise', 'exec', '--', ...args], shell: false } : { cmd: 'mise', args: ['exec', '--', ...args], shell: false };
  if (platform === 'win32') return { cmd: args.map(cmdQuote).join(' '), args: [], shell: true };
  return { cmd: args[0], args: args.slice(1), shell: false };
}

let miseFound = null;
const hasMise = () => (miseFound ??= miseOnPath());
const FETCH_PIN = () => fetchPinCommand({ mise: hasMise() }).shown;
function fetchPin() {
  const f = fetchPinCommand({ mise: hasMise() });
  return runOk(f.cmd, f.args);
}
const tool = (args, { nice = false } = {}) => toolCommand(args, { nice, mise: hasMise() });

/** A temporary folder set for a step that boots PoB: its builds, state, guides and temp folders, none in the repository. */
function tempFolders(label) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `pin-upgrade-${label}-`));
  const sub = (n) => {
    const p = path.join(dir, n);
    fs.mkdirSync(p);
    return p;
  };
  const env = { POB_DIRECTORY: sub('builds'), XDG_STATE_HOME: sub('state'), POB_GUIDES_DIRECTORY: sub('guides'), TMPDIR: sub('tmp') };
  return { dir, cwd: sub('cwd'), env, remove: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

/** LUA_PATH and LUA_CPATH for a PoB tree's runtime, the bridge's list (src/pobLuaBridge.ts, childEnv). */
export function luaEnv(tree) {
  const api = path.join(REPO, 'pob-api');
  const runtime = path.join(tree, 'runtime');
  const runtimeLua = path.join(runtime, 'lua');
  const rocks = path.join(os.homedir(), '.luarocks', 'lib', 'lua', '5.1');
  const ext = process.platform === 'win32' ? 'dll' : 'so';
  // Lua's search paths are ';'-separated on every OS; a trailing ';;' appends Lua's defaults.
  return {
    LUA_PATH: [path.join(api, '?.lua'), path.join(api, '?', 'init.lua'), path.join(runtimeLua, '?.lua'), path.join(runtimeLua, '?', 'init.lua'), ''].join(';') + ';',
    LUA_CPATH: [path.join(runtime, `?.${ext}`), path.join(rocks, `?.${ext}`), ''].join(';') + ';',
  };
}

// ------------------------------------------------------------------------------------------------------------
// The tag

/** The tags of a repository: name -> commit (an annotated tag's peeled commit). */
export function parseLsRemote(text) {
  const tags = new Map();
  const peeled = new Map();
  for (const line of text.split('\n')) {
    const m = /^([0-9a-f]{40})\trefs\/tags\/(.+?)(\^\{\})?$/.exec(line.trim());
    if (!m) continue;
    if (m[3]) peeled.set(m[2], m[1]);
    else tags.set(m[2], m[1]);
  }
  for (const [name, commit] of peeled) tags.set(name, commit);
  return tags;
}

// ------------------------------------------------------------------------------------------------------------
// The probe and the candidates: what differs

/** Each symbol whose probe result differs between the trees: [{symbol, change, old, new}]. */
export function diffProbe(oldOut, newOut, symbols) {
  const changes = [];
  const where = (r) => (r && r.file ? `${r.file}:${r.line}` : null);
  for (const symbol of symbols) {
    const o = oldOut.symbols?.[symbol] ?? { type: 'nil' };
    const n = newOut.symbols?.[symbol] ?? { type: 'nil' };
    const absent = (r) => r.type === 'nil' || r.type === 'error';
    if (absent(o)) continue; // not on the current pin either: nothing the bridge can rely on
    if (absent(n)) changes.push({ symbol, change: 'missing', old: where(o) ?? o.type });
    else if (o.type !== n.type) changes.push({ symbol, change: 'type', old: o.type, new: n.type });
    else if (o.type === 'function' && o.sha1 !== n.sha1) changes.push({ symbol, change: 'body', old: where(o), new: where(n) });
  }
  return changes;
}

/** The list's symbols, in order. */
export function symbolList(list) {
  return Object.values(list.groups ?? {}).flat();
}

/** D-533: the shape probes' ids the list asks for, in the probe's order (scripts/pob-internals.lua). */
export function shapeIds(list) {
  const s = list.shapes ?? {};
  const ids = ['itemBasesByName', 'configOptions', 'runeFields'].filter((id) => s[id] && typeof s[id] === 'object');
  for (const read of s.upvalues?.reads ?? []) ids.push(`upvalue.${read.id}`);
  if (s.finishQuery && typeof s.finishQuery === 'object') ids.push('finishQuery');
  return ids;
}

/**
 * D-533: each shape probe that fails on the new tree, or that the probe didn't report: [{id, detail, oldPin}], `oldPin`
 * its result on the current pin ('passed', 'failed' or 'not run'). Every one is a judgment item.
 */
export function failedShapes(oldOut, newOut, ids) {
  const out = [];
  const oldResult = (id) => {
    const o = oldOut?.shapes?.[id];
    return !o ? 'not run' : o.ok === true ? 'passed' : 'failed';
  };
  for (const id of ids) {
    const n = newOut?.shapes?.[id];
    if (!n) out.push({ id, detail: 'the probe reported nothing for it', oldPin: oldResult(id) });
    else if (n.ok !== true) out.push({ id, detail: String(n.detail ?? ''), oldPin: oldResult(id) });
  }
  return out;
}

/** A candidates dump's entries by kind and key, with PoB's raw item text left out (its variant lines' order varies). */
function candidateEntries(c) {
  const out = new Map();
  const put = (kind, key, entry) => {
    const { raw, ...rest } = entry ?? {};
    out.set(`${kind}\u0000${key}`, { kind, key, text: canonical(rest) });
  };
  for (const n of c.nodes ?? []) put('node', String(n.id), n);
  for (const n of c.keystones ?? []) put('keystone', String(n.id), n);
  for (const u of c.uniques ?? []) put('unique', `${u.name} (${u.base})`, u);
  for (const g of c.gems ?? []) put('gem', String(g.id ?? g.name), g);
  for (const name of c.legacyGems ?? []) put('legacyGem', name, {});
  for (const name of c.unobtainableUniques ?? []) put('unobtainableUnique', name, {});
  return out;
}

function canonical(v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

/** The candidates that differ between two dumps: [{kind, key, change: added|removed|changed}]. */
export function diffCandidates(oldC, newC) {
  const a = candidateEntries(oldC);
  const b = candidateEntries(newC);
  const out = [];
  for (const [id, e] of b) {
    if (!a.has(id)) out.push({ kind: e.kind, key: e.key, change: 'added' });
    else if (a.get(id).text !== e.text) out.push({ kind: e.kind, key: e.key, change: 'changed' });
  }
  for (const [id, e] of a) if (!b.has(id)) out.push({ kind: e.kind, key: e.key, change: 'removed' });
  return out;
}

// ------------------------------------------------------------------------------------------------------------
// Retiring a patch: its entry and its retirement case

/** Lua text with string contents and comments blanked (newlines kept), so braces and fields are read from code only. */
function luaMask(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  const blank = (s) => s.replace(/[^\n]/g, ' ');
  const longBracket = (at) => {
    const m = /^\[(=*)\[/.exec(src.slice(at, at + 64));
    return m ? m[1].length : -1;
  };
  while (i < n) {
    const c = src[i];
    if (c === '-' && src[i + 1] === '-') {
      const level = src[i + 2] === '[' ? longBracket(i + 2) : -1;
      let end;
      if (level >= 0) {
        const close = `]${'='.repeat(level)}]`;
        const at = src.indexOf(close, i + 2);
        end = at < 0 ? n : at + close.length;
      } else {
        const at = src.indexOf('\n', i);
        end = at < 0 ? n : at;
      }
      out += blank(src.slice(i, end));
      i = end;
    } else if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < n && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
      out += c + blank(src.slice(i + 1, j)) + (j < n ? src[j] : '');
      i = j + 1;
    } else if (c === '[' && longBracket(i) >= 0) {
      const level = longBracket(i);
      const close = `]${'='.repeat(level)}]`;
      const at = src.indexOf(close, i);
      const end = at < 0 ? n : at + close.length;
      out += blank(src.slice(i, end));
      i = end;
    } else {
      out += c;
      i += 1;
    }
  }
  return out;
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const lineStart = (text, at) => text.lastIndexOf('\n', at - 1) + 1;
const lineEnd = (text, at) => {
  const e = text.indexOf('\n', at);
  return e < 0 ? text.length : e + 1;
};

/**
 * A patch module's text without the entry of `pg`: a `local <NAME> = { pg = … }` table (Patches.lua), with the comment
 * block and `local restore<NAME>` right above it and its name in the list (`M.PATCHES = { … }`); or an element of the
 * list (`M.FIXES = { { pg = … }, … }`, ParseFixes.lua). Throws when it can't find exactly one.
 */
export function removeLuaEntry(text, pg) {
  const mask = luaMask(text);
  const field = new RegExp(String.raw`(?<![.\w])pg\s*=\s*(['"])${escapeRe(pg)}\1`, 'g');
  // The pg literal's contents are blanked in the mask: find the field in the text at a position the mask keeps as code.
  const hits = [...text.matchAll(field)].filter((m) => mask.slice(m.index, m.index + 2) === 'pg');
  if (hits.length !== 1) throw new Error(`${hits.length} entries with pg = '${pg}'`);
  const at = hits[0].index;
  let depth = 0;
  let open = -1;
  for (let i = at; i >= 0; i--) {
    if (mask[i] === '}') depth += 1;
    else if (mask[i] === '{') {
      if (depth === 0) {
        open = i;
        break;
      }
      depth -= 1;
    }
  }
  if (open < 0) throw new Error(`no table encloses pg = '${pg}'`);
  depth = 0;
  let close = -1;
  for (let i = open; i < mask.length; i++) {
    if (mask[i] === '{') depth += 1;
    else if (mask[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        close = i;
        break;
      }
    }
  }
  if (close < 0) throw new Error(`the entry of ${pg} has no closing brace`);
  const before = mask.slice(lineStart(mask, open), open);
  const named = /^\s*local\s+([A-Za-z_]\w*)\s*=\s*$/.exec(before);
  let from = lineStart(text, open);
  let to = lineEnd(text, close);
  if (to < text.length && text.slice(to, lineEnd(text, to)).trim() === ',') to = lineEnd(text, to);
  // The comment lines (and, for a named entry, its `local restore<NAME>`) right above it go with it.
  for (;;) {
    if (from === 0) break;
    const prevStart = lineStart(text, from - 1);
    const prev = text.slice(prevStart, from).trim();
    if (prev.startsWith('--') || (named && new RegExp(`^local\\s+restore${escapeRe(named[1])}\\s*$`).test(prev))) from = prevStart;
    else break;
  }
  let out = cut(text, from, to);
  if (named) {
    // Its name leaves the list of applied patches.
    const name = named[1];
    const list = /(M\.PATCHES\s*=\s*\{)([^}]*)(\})/.exec(luaMask(out));
    if (list) {
      const items = out.slice(list.index + list[1].length, list.index + list[0].length - 1).split(',').map((s) => s.trim()).filter((s) => s !== '' && s !== name);
      const replaced = items.length > 0 ? `${list[1]} ${items.join(', ')} }` : `${list[1]}}`;
      out = out.slice(0, list.index) + replaced + out.slice(list.index + list[0].length);
    }
  }
  if (readEntries(out, 'module').some((e) => e.pg === pg)) throw new Error(`${pg}'s entry is still read after its removal`);
  return out;
}

/** `text` without [from, to), one blank line left where two would meet (none before a closing line or the end). */
function cut(text, from, to) {
  let before = text.slice(0, from);
  const after = text.slice(to);
  while (before.endsWith('\n\n') && (after === '' || after.startsWith('\n') || /^[ \t]*[)}\]]/.test(after))) before = before.slice(0, -1);
  return before + after;
}

/** The test file's text without the case titled `title` (`it(` or `test(`, either quote style). Throws when not found. */
export function removeTestCase(text, title) {
  const literals = [
    `"${title.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`,
    `'${title.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`,
    `\`${title.replace(/\\/g, '\\\\').replace(/`/g, '\\`')}\``,
  ];
  const found = literals.flatMap((lit) => {
    const hits = [];
    for (let i = text.indexOf(lit); i >= 0; i = text.indexOf(lit, i + 1)) hits.push(i);
    return hits;
  });
  if (found.length !== 1) throw new Error(`${found.length} cases titled "${title}"`);
  const call = /\b(?:it|test)\s*\(\s*$/.exec(text.slice(0, found[0]));
  if (!call) throw new Error(`the title "${title}" isn't an it( or test( call's first argument`);
  const from = lineStart(text, call.index);
  const indent = /^[ \t]*/.exec(text.slice(from))[0];
  // The call ends at the first later line at the same indent that closes it (`);`, `});`, `}, TIMEOUT);`).
  const lines = text.slice(from).split('\n');
  let end = -1;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const sameIndent = l.startsWith(indent) && !/^[ \t]/.test(l.slice(indent.length));
    if (i === 0) {
      if (/\);\s*$/.test(l) && balanced(l)) {
        end = 0;
        break;
      }
      continue;
    }
    if (sameIndent && /^[)}]/.test(l.slice(indent.length)) && /\);\s*$/.test(l)) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error(`the case "${title}" has no closing line at its indent`);
  const chunk = lines.slice(0, end + 1).join('\n');
  if (!balanced(chunk)) throw new Error(`the case "${title}" doesn't close where its indent says`);
  return cut(text, from, Math.min(from + chunk.length + 1, text.length));
}

/** Whether the parentheses and braces of a piece of TypeScript balance, strings, templates and comments skipped. */
function balanced(src) {
  let depth = 0;
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') {
      const e = src.indexOf('\n', i);
      i = e < 0 ? n : e;
    } else if (c === '/' && src[i + 1] === '*') {
      const e = src.indexOf('*/', i + 2);
      i = e < 0 ? n : e + 2;
    } else if (c === "'" || c === '"' || c === '`') {
      let j = i + 1;
      while (j < n && src[j] !== c) j += src[j] === '\\' ? 2 : 1;
      i = j + 1;
    } else {
      if (c === '(' || c === '{' || c === '[') depth += 1;
      else if (c === ')' || c === '}' || c === ']') depth -= 1;
      if (depth < 0) return false;
      i += 1;
    }
  }
  return depth === 0;
}

// ------------------------------------------------------------------------------------------------------------
// The gate's results

/** Jest's JSON results as [{file (root-relative), status, message, tests: [{title, fullName, status, message}]}]. */
export function readJestResults(json) {
  return (json.testResults ?? []).map((s) => ({
    file: rel(path.resolve(REPO, s.name)),
    status: s.status,
    message: s.message ?? '',
    tests: (s.assertionResults ?? []).map((t) => ({
      title: t.title,
      fullName: t.fullName ?? [...(t.ancestorTitles ?? []), t.title].join(' '),
      status: t.status,
      message: (t.failureMessages ?? []).join('\n'),
      // An expect() failure carries its matcher's result; a thrown error or a failed hook doesn't (Jest 29).
      assertion: (t.failureDetails ?? []).some((d) => d !== null && typeof d === 'object' && 'matcherResult' in d),
    })),
  }));
}

/** The failures of a suite: its failed tests, or the suite itself when it failed to run. */
function failuresOf(suite) {
  const failed = suite.tests.filter((t) => t.status === 'failed');
  if (failed.length > 0) return failed;
  if (suite.status === 'failed') return [{ title: null, fullName: '(the suite)', status: 'failed', message: suite.message }];
  return [];
}

/** A golden test's figures from a toEqual diff of `stat=value` lines: [{stat, old, new}] (old is the recorded value). */
export function goldenFigures(message) {
  const old = new Map();
  const now = new Map();
  for (const line of stripAnsi(message).split('\n')) {
    const m = /^\s*([-+])\s+"([^"=]+)=([^"]*)",?\s*$/.exec(line);
    if (!m) continue;
    (m[1] === '-' ? old : now).set(m[2], m[3]);
  }
  const num = (v) => (v === undefined ? null : Number.isFinite(Number(v)) ? Number(v) : v);
  const stats = [...new Set([...old.keys(), ...now.keys()])];
  return stats.filter((s) => old.get(s) !== now.get(s)).map((stat) => ({ stat, old: num(old.get(stat)), new: num(now.get(stat)) }));
}

/**
 * The gate's failures sorted (amendment 16 §4, step 7): `retire`, the entries whose retirement case failed on its
 * assertion, the only failure in its test file; and the judgment items: a retirement test's other failures (an error, a hook that threw, a fixture that
 * won't load), its case when it neither passed nor failed (skipped, not run), a golden test's figures, any other
 * failure as it is.
 */
export function sortFailures(suites, entries) {
  const byFile = new Map();
  for (const e of entries) if (e.test?.file) byFile.set(e.test.file, [...(byFile.get(e.test.file) ?? []), e]);
  const retire = [];
  const judgment = [];
  for (const e of entries) {
    if (!e.test?.file || !e.test?.case) continue;
    const suite = suites.find((s) => s.file === e.test.file);
    const result = suite?.tests.find((t) => t.title === e.test.case);
    // A fix upstream fails this case alone, on its assertion; a hook's failed expect() fails every case of the file.
    if (result && result.status === 'failed' && result.assertion && failuresOf(suite).length === 1) retire.push(e);
    else if (!result || (result.status !== 'passed' && result.status !== 'failed')) {
      // A suite that failed to run is listed below, as itself.
      if (suite && suite.status === 'failed' && suite.tests.length === 0) continue;
      const status = result ? result.status : suite ? 'not in its suite' : 'not run';
      judgment.push({ kind: 'retirementTest', pg: e.pg, test: e.test.file, name: e.test.case, message: `the retirement case was ${status}, so it shows nothing: re-run it` });
    }
  }
  for (const suite of suites) {
    const owners = byFile.get(suite.file) ?? [];
    for (const f of failuresOf(suite)) {
      if (owners.some((e) => e.test.case === f.title && retire.includes(e))) continue;
      if (owners.length > 0) {
        judgment.push({ kind: 'retirementTest', pg: owners.map((e) => e.pg).join(', '), test: suite.file, name: f.fullName, message: brief(f.message) });
      } else if (/golden/i.test(path.basename(suite.file))) {
        const figures = goldenFigures(f.message);
        if (figures.length === 0) judgment.push({ kind: 'golden', test: suite.file, name: f.fullName, message: brief(f.message) });
        for (const g of figures) judgment.push({ kind: 'golden', test: suite.file, stat: g.stat, old: g.old, new: g.new });
      } else {
        judgment.push({ kind: 'test', test: suite.file, name: f.fullName, message: brief(f.message) });
      }
    }
  }
  return { retire, judgment };
}

// ------------------------------------------------------------------------------------------------------------
// D-537: the new steps' findings, each a section of the report and its judgment items (pure, for the unit tests)

/**
 * The export step: the two trees' profiles' difference (scripts/pob-export-profile.mjs `diffProfiles`), their exports'
 * problems (failed sections and shape checks) and their tree version lists. Returns { section, judgment }: a problem
 * only the new tree's export has, a section or a field gone, a consumed name gone (with where we use it) and the jewel
 * sockets moved are judgment; the section counts, schemas and added names are the game-data part, listed only.
 */
export function exportFindings({ diff, problems = {}, trees = {}, renames = null }) {
  const oldProblems = problems.old ?? [];
  const had = new Set(oldProblems);
  const newOnly = (problems.new ?? []).filter((p) => !had.has(p));
  const judgment = newOnly.map((problem) => ({ kind: 'exportCheck', problem }));
  for (const s of diff.sections ?? []) {
    if (s.change === 'removed') judgment.push({ kind: 'exportSection', section: s.section, change: 'removed' });
    else if ((s.removedKeys ?? []).length > 0) judgment.push({ kind: 'exportFields', section: s.section, removed: s.removedKeys });
  }
  // U-20: a renamed name is a rename, never a name gone plus one added (renamesOf).
  const r = { gems: renames?.gems ?? [], reworked: renames?.reworked ?? [], bases: renames?.bases ?? [] };
  const pairs = { gemNames: [...r.gems, ...r.reworked], baseNames: r.bases };
  const usedIn = {};
  const vocabulary = {};
  for (const [list, d] of Object.entries(diff.vocabulary ?? {})) {
    const olds = new Set((pairs[list] ?? []).map((p) => p.old));
    const news = new Set((pairs[list] ?? []).map((p) => p.new));
    usedIn[list] = new Map((d.removed ?? []).filter((x) => olds.has(x.name)).map((x) => [x.name, x.usedIn ?? []]));
    const removed = (d.removed ?? []).filter((x) => !olds.has(x.name));
    vocabulary[list] = { removed: removed.length, added: (d.added ?? []).filter((x) => !news.has(x)).length };
    for (const x of removed) judgment.push({ kind: 'vocabulary', list, name: x.name, usedIn: x.usedIn });
  }
  const where = (list, name) => usedIn[list]?.get(name) ?? [];
  // Every gem rename is judgment: the bridge refuses an old name naming the new one (pob-api/API/Util.lua's
  // RENAMED_GEMS), as PoB keeps no gem rename map. A base rename only where we use the old name: PoB's own map resolves
  // the rest, as the file reader and the export read it.
  for (const g of r.gems) judgment.push({ kind: 'rename', list: 'gemNames', old: g.old, new: g.new, gameId: g.gameId, usedIn: where('gemNames', g.old) });
  for (const g of r.reworked) judgment.push({ kind: 'renameReworked', list: 'gemNames', old: g.old, new: g.new, gameId: g.gameId, oldKey: g.oldKey, newKey: g.newKey, usedIn: where('gemNames', g.old) });
  for (const b of r.bases) if (where('baseNames', b.old).length > 0) judgment.push({ kind: 'rename', list: 'baseNames', old: b.old, new: b.new, usedIn: where('baseNames', b.old) });
  const jewelSockets = { removed: diff.jewelSockets?.removed ?? [], added: diff.jewelSockets?.added ?? [] };
  if (jewelSockets.removed.length > 0 || jewelSockets.added.length > 0) judgment.push({ kind: 'jewelSockets', ...jewelSockets });
  const oldTrees = trees.old ?? [];
  const newTrees = trees.new ?? [];
  const section = {
    trees: {
      old: oldTrees,
      new: newTrees,
      count: [oldTrees.length, newTrees.length],
      latest: [oldTrees[oldTrees.length - 1] ?? null, newTrees[newTrees.length - 1] ?? null],
      added: newTrees.filter((v) => !oldTrees.includes(v)),
      removed: oldTrees.filter((v) => !newTrees.includes(v)),
    },
    checks: { old: oldProblems.length, new: (problems.new ?? []).length, newOnly: newOnly.length },
    gameData: (diff.sections ?? []).map((s) => ({ ...s })),
    vocabulary,
    jewelSockets,
    differences: (diff.lines ?? []).length,
  };
  if (renames) section.renames = { gems: r.gems, reworked: r.reworked, bases: r.bases };
  return { section, judgment };
}

const byOld = (a, b) => (a.old < b.old ? -1 : a.old > b.old ? 1 : 0);

/**
 * U-20 (the v0.26.0 upgrade): the names PoB renamed between two exports' sections (readExport's `sections`).
 * - Gems by game id, as U-3 found PoB 1.0's 55: a gem of the new tree whose game id an old gem had, under another name,
 *   the old name no gem of the new tree. Under the same key it is a rename (`gems`); under a new key (`reworked`) the
 *   game kept the old gem's id for its successor (the v0.26.0 upgrade's D-9: Galvanic Shards and Shockburst Rounds).
 *   PoB keeps no gem rename map, so the name comparison alone read each as a gem gone (4 of the 55, the 4 we used).
 * - Bases by PoB's own map (Data/RenamedBases_*.lua, the export's bases.renamed since schema 6, U-4): each old name ->
 *   new name pair the new tree's map has and the old tree's hadn't.
 * Returns { gems: [{old, new, gameId}], reworked: [{old, new, gameId, oldKey, newKey}], bases: [{old, new}] }, each by
 * old name.
 */
export function renamesOf(oldSections, newSections) {
  const gemsOf = (s) => Object.entries(s?.gems?.gems ?? {}).filter(([, g]) => g && typeof g.name === 'string');
  const before = new Map();
  for (const [key, g] of gemsOf(oldSections)) if (typeof g.gameId === 'string') before.set(g.gameId, { key, name: g.name });
  const now = gemsOf(newSections);
  const names = new Set(now.map(([, g]) => g.name));
  const gems = [];
  const reworked = [];
  for (const [key, g] of now) {
    const o = typeof g.gameId === 'string' ? before.get(g.gameId) : undefined;
    if (!o || o.name === g.name || names.has(o.name)) continue;
    if (o.key === key) gems.push({ old: o.name, new: g.name, gameId: g.gameId });
    else reworked.push({ old: o.name, new: g.name, gameId: g.gameId, oldKey: o.key, newKey: key });
  }
  const had = oldSections?.bases?.renamed ?? {};
  const bases = Object.entries(newSections?.bases?.renamed ?? {})
    .filter(([o, n]) => typeof n === 'string' && had[o] !== n)
    .map(([o, n]) => ({ old: o, new: n }));
  return { gems: gems.sort(byOld), reworked: reworked.sort(byOld), bases: bases.sort(byOld) };
}

/** The renames as the export's diff text lists them (<stage>/export-diff.txt). */
export function renameLines(renames) {
  return [
    ...renames.gems.map((g) => `renamed gem name ${g.old} -> ${g.new} (game id ${g.gameId})`),
    ...renames.reworked.map((g) => `renamed gem name ${g.old} -> ${g.new} under a new key, ${g.oldKey} -> ${g.newKey} (game id ${g.gameId})`),
    ...renames.bases.map((b) => `renamed base name ${b.old} -> ${b.new}`),
  ];
}

// ------------------------------------------------------------------------------------------------------------
// U-20 (the v0.26.0 upgrade): the lines PoB prints to stderr, per action, on both trees

/** A jump: the new tree's count more than `factor` times the old tree's and at least `minExtra` lines more. */
export const STDERR_JUMP = { factor: 2, minExtra: 100 };

/** A stderr text's lines: { lines, top, topCount }, `top` its most repeated line with digits as # (the probe's form). */
export function stderrCounts(text) {
  const lines = String(text ?? '').split(/\r?\n/);
  if (lines[lines.length - 1] === '') lines.pop();
  const tally = new Map();
  for (const l of lines) {
    const key = l.replace(/\d+/g, '#');
    tally.set(key, (tally.get(key) ?? 0) + 1);
  }
  let top = null;
  let topCount = 0;
  for (const [k, n] of tally) if (n > topCount || (n === topCount && top !== null && k < top)) [top, topCount] = [k, n];
  return { lines: lines.length, top, topCount };
}

/**
 * The probe's stderr on both trees, per action: each phase the probe counted (its output's `stderr`: boot, load,
 * symbols, shapes, `probe <phase>`), or, when either output lacks them, the whole run's captured stderr (`probe`).
 * Returns { section: { <action>: { old, new } }, judgment: [{ kind: 'stderrJump', action, old, new, top, topCount }] }:
 * a jump (STDERR_JUMP) is judgment, with the new tree's most repeated line, which names the print. On the v0.26.0
 * upgrade the probe's load went from 136 lines to 1258, 1122 of them PoB 0.26's "minionTypes: #, undeadMinionTypes #"
 * (T-01, PG-123), which only the gate's 391 failures had shown.
 */
export function stderrFindings({ oldOut = null, newOut = null, oldText = '', newText = '' } = {}, jump = STDERR_JUMP) {
  const phased = (out) => out?.stderr && typeof out.stderr === 'object' && !Array.isArray(out.stderr);
  const actions = {};
  if (phased(oldOut) && phased(newOut)) {
    const order = ['boot', 'load', 'symbols', 'shapes'];
    const rank = (p) => (order.includes(p) ? order.indexOf(p) : order.length);
    const phases = [...new Set([...Object.keys(oldOut.stderr), ...Object.keys(newOut.stderr)])].sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0));
    for (const p of phases) {
      actions[`probe ${p}`] = { old: oldOut.stderr[p] ?? { lines: 0, top: null, topCount: 0 }, new: newOut.stderr[p] ?? { lines: 0, top: null, topCount: 0 } };
    }
  } else {
    actions.probe = { old: stderrCounts(oldText), new: stderrCounts(newText) };
  }
  const section = {};
  const judgment = [];
  for (const [action, c] of Object.entries(actions)) {
    const o = Number(c.old.lines ?? 0);
    const n = Number(c.new.lines ?? 0);
    section[action] = { old: o, new: n };
    if (n > o * jump.factor && n - o >= jump.minExtra) judgment.push({ kind: 'stderrJump', action, old: o, new: n, top: c.new.top ?? null, topCount: c.new.topCount ?? 0 });
  }
  return { section, judgment };
}

/** The compat step: `pin-compat.mjs check`'s report; each item, by fixture and loadout, is judgment (`compat`). */
export function compatFindings(report, { refusedOnPin = [] } = {}) {
  const items = report?.items ?? [];
  return {
    section: { fixtures: (report?.fixtures ?? []).length, items: items.length, old: report?.old ?? null, new: report?.new ?? null, refusedOnPin },
    judgment: items.map((item) => ({ kind: 'compat', line: itemLine(item), ...item })),
  };
}

/** The fixtures a re-save manifest records as refused by PoB's load, sorted. */
export function refusedOf(manifest) {
  return Object.entries(manifest?.fixtures ?? {})
    .filter(([, f]) => f.status !== 'ok')
    .map(([name]) => name)
    .sort();
}

/**
 * The dialect step: the new pin's re-saves against the old pin's (a fixture the new PoB refuses that the old took is
 * judgment, `resaveRefused`) and the ignored-attribute list against the committed one (each difference is judgment,
 * `ignoredAttribute`). Returns { section, judgment }.
 */
export function dialectFindings({ oldManifest = null, newManifest = null, oldList = { ignored: [] }, newList = { ignored: [] } }) {
  const before = new Set(refusedOf(oldManifest));
  const now = refusedOf(newManifest);
  const judgment = now
    .filter((n) => !before.has(n))
    .map((fixture) => ({ kind: 'resaveRefused', fixture, error: newManifest.fixtures[fixture].error ?? null }));
  const d = diffIgnored(oldList, newList);
  for (const attribute of d.removed) judgment.push({ kind: 'ignoredAttribute', change: 'removed', attribute });
  for (const attribute of d.added) judgment.push({ kind: 'ignoredAttribute', change: 'added', attribute });
  return {
    section: {
      resaves: { fixtures: Object.keys(newManifest?.fixtures ?? {}).length, refused: now, refusedOnOldPin: [...before].sort() },
      ignored: { old: (oldList.ignored ?? oldList).length, new: (newList.ignored ?? newList).length, removed: d.removed.length, added: d.added.length },
    },
    judgment,
  };
}

/** The anchors step: `render --write`'s changes and `check`'s result; each problem `check` names is judgment (`anchor`). */
export function anchorFindings({ rendered = [], checked = { problems: [], counts: {} } }) {
  return {
    section: {
      rendered: rendered.length,
      files: [...new Set(rendered.map((c) => c.file))].sort(),
      anchors: checked.counts?.anchors ?? null,
      maintained: checked.counts?.maintained ?? null,
      problems: (checked.problems ?? []).length,
    },
    judgment: (checked.problems ?? []).map((p) => ({ kind: 'anchor', file: p.file, line: p.line, ...(p.cite ? { cite: p.cite } : {}), problem: p.problem })),
  };
}

/** D-528: the Windows baseline's file when the gate runs on native Windows, else null (every failure is judgment). */
export function baselineFor(platform = process.platform) {
  return platform === 'win32' ? WINDOWS_BASELINE : null;
}

/**
 * D-528: the gate's suites (readJestResults' form) with each failure the Windows baseline lists marked `baselined`,
 * so sortFailures leaves it out: { suites, baselined: [{suite, test}] } (test null for a suite that failed to run). A
 * suite listed whole (test null) covers every failure in it, as scripts/gate-compare.mjs reads the baseline.
 */
export function applyBaseline(suites, baseline) {
  const entries = baseline?.entries ?? [];
  const whole = new Set(entries.filter((e) => e.test === null).map((e) => e.suite));
  const listed = new Set(entries.filter((e) => e.test !== null).map((e) => `${e.suite}\u0000${e.test}`));
  const baselined = [];
  const out = suites.map((s) => {
    const all = whole.has(s.file);
    let changed = false;
    const tests = s.tests.map((t) => {
      if (t.status !== 'failed' || !(all || listed.has(`${s.file}\u0000${t.fullName}`))) return t;
      changed = true;
      baselined.push({ suite: s.file, test: t.fullName });
      return { ...t, status: 'baselined' };
    });
    const stillFailing = tests.some((t) => t.status === 'failed');
    if (all && s.status === 'failed' && !stillFailing && !changed) {
      // The suite failed to run (or failed outside its tests): listed whole, it is the baseline's.
      baselined.push({ suite: s.file, test: null });
      return { ...s, status: 'baselined', tests };
    }
    if (!changed) return s;
    return { ...s, tests, status: stillFailing ? s.status : 'passed' };
  });
  return { suites: out, baselined };
}

/** The dialect test's cases (AC-W178, tests/integration/pinCompat.test.ts) in the gate's suites: their outcome. */
export const DIALECT_TEST = { file: 'tests/integration/pinCompat.test.ts', marker: 'AC-W178' };
export function dialectTestOf(suites) {
  const suite = suites.find((s) => s.file === DIALECT_TEST.file);
  if (!suite) return { test: DIALECT_TEST.file, ran: false };
  const cases = suite.tests.filter((t) => t.fullName.includes(DIALECT_TEST.marker));
  const count = (status) => cases.filter((t) => t.status === status).length;
  return { test: DIALECT_TEST.file, ran: true, cases: cases.length, passed: count('passed'), failed: count('failed'), baselined: count('baselined') };
}

/** The new steps' sections and the gate's baseline, as lines for the summary a reader gets (D-537). */
export function sectionLines(report) {
  const out = [];
  const s = report.steps ?? {};
  const list = (xs) => (xs && xs.length > 0 ? xs.join(', ') : 'none');
  if (s.export?.ok) {
    const e = s.export;
    const renamed = e.renames ? `; renamed: gems ${e.renames.gems.length} (and ${e.renames.reworked.length} under a new key), bases ${e.renames.bases.length}` : '';
    out.push(`  export: trees ${list(e.trees.old)} -> ${list(e.trees.new)} (${e.trees.count[0]} -> ${e.trees.count[1]}); shape-check problems ${e.checks.old} -> ${e.checks.new}, ${e.checks.newOnly} new; ${e.gameData.length} section(s) differ; vocabulary gone: ${Object.entries(e.vocabulary).map(([k, v]) => `${k} ${v.removed}`).join(', ') || 'none'}; jewel sockets -${e.jewelSockets.removed.length} +${e.jewelSockets.added.length}${renamed}`);
  }
  // U-20: the probe's stderr lines per action, old -> new.
  if (s.probe?.ok && s.probe.stderr) {
    out.push(`  probe stderr lines: ${Object.entries(s.probe.stderr).map(([a, c]) => `${a} ${c.old} -> ${c.new}`).join(', ') || 'none'}; ${s.probe.stderrJumps ?? 0} jump(s)`);
  }
  if (s.compat?.ok) out.push(`  compat: ${s.compat.items} difference(s) over ${s.compat.fixtures} fixtures; refused on the pin: ${list(s.compat.refusedOnPin)}`);
  if (s.dialect?.ok) {
    const d = s.dialect;
    const t = d.test ? (d.test.ran ? `the dialect test ${d.test.passed} passed, ${d.test.failed} failed` : 'the dialect test not in the gate\'s results') : 'the dialect test runs in the gate';
    out.push(`  dialect: re-saves ${d.resaves.fixtures}, refused ${list(d.resaves.refused)}; ignored attributes ${d.ignored.old} -> ${d.ignored.new} (-${d.ignored.removed} +${d.ignored.added}); ${t}`);
  }
  if (s.anchors?.ok) out.push(`  anchors: ${s.anchors.rendered} rendered line(s) rewritten in ${s.anchors.files.length} file(s); ${s.anchors.anchors} anchors in ${s.anchors.maintained} maintained files; ${s.anchors.problems} problem(s)`);
  if (s.gate?.ok && s.gate.baseline) {
    const b = s.gate.baseline;
    out.push(`  gate on Windows: ${b.line} ${b.baselined} failure(s) in the baseline; ${b.nowPassing.length} baseline entr${b.nowPassing.length === 1 ? 'y' : 'ies'} now pass${b.nowPassing.length === 0 ? '' : ` (remove from tests/fixtures/windows-baseline.json): ${b.nowPassing.join('; ')}`}`);
  }
  return out;
}

// ------------------------------------------------------------------------------------------------------------
// The steps

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/**
 * D-530: a PoB tree's data export (`scripts/pob-export.mjs`, a one-shot child that boots PoB from temporary folders): the
 * pin's, at vendor/.pob-export, or with `src` another tree's (its POB_FORK_PATH) into `out`. Returns the export's
 * folder of folders and its problems (a failed section or shape check, exit 2), which the caller reports; an export
 * that can't be written (exit 1) fails the step.
 */
function exportOf({ src = null, out = null } = {}) {
  const env = baseEnv(src ? { POB_FORK_PATH: src } : {});
  if (!src) delete env.POB_FORK_PATH;
  // The probe's LuaJIT (PATH, the built one, or mise's), unless POB_CMD names one.
  if (!env.POB_CMD) env.POB_CMD = luajit();
  const r = run(process.execPath, [path.join(REPO, 'scripts', 'pob-export.mjs'), '--json', ...(out ? ['--out', out] : [])], { env });
  if (r.status !== 0 && r.status !== 2) throw new Error(`node scripts/pob-export.mjs${src ? ` (POB_FORK_PATH ${src})` : ''} exited ${r.status}: ${tail(r.stderr || r.stdout)}`);
  let problems = [];
  try {
    problems = JSON.parse(r.stdout.trim().split('\n').pop()).problems ?? [];
  } catch {
    problems = r.status === 2 ? [tail(r.stdout)] : [];
  }
  return { root: out ?? path.join(REPO, 'vendor', '.pob-export'), problems };
}

/** An export's folder: <exportRoot>/<its current.json's key>, or null. */
export function exportDirOf(exportRoot) {
  try {
    return path.join(exportRoot, readJson(path.join(exportRoot, 'current.json')).key);
  } catch {
    return null;
  }
}

/** An export's tree versions, its meta's treeVersionList (D-530), or []. */
export function treeList(exportRoot) {
  try {
    const list = readJson(path.join(exportDirOf(exportRoot), 'meta.json')).treeVersionList;
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/** An export's newest passive tree, as the tree service takes it (D-530): the last of its meta's treeVersionList. */
function newestTree(exportRoot) {
  const list = treeList(exportRoot);
  return list.length > 0 ? list[list.length - 1] : null;
}

/** `node scripts/pin-compat.mjs <args> --json` on the pin, from the temporary folders `t`: its JSON. Throws unless it exits 0. */
function pinCompatJson(args, t) {
  const r = run(process.execPath, [path.join(REPO, 'scripts', 'pin-compat.mjs'), ...args, '--json'], { cwd: t.cwd, env: pobEnv(t.env) });
  if (r.status !== 0) throw new Error(`node scripts/pin-compat.mjs ${args.join(' ')} exited ${r.status}: ${tail(r.stderr || r.stdout)}`);
  return JSON.parse(r.stdout);
}

/** The tree version scripts/check-construct.lua names, its one code literal. */
function constructTreeLiteral() {
  const text = fs.readFileSync(path.join(REPO, 'scripts', 'check-construct.lua'), 'utf8');
  return /construct,\s*'PassiveSpec',\s*build,\s*'([^']+)'/.exec(text)?.[1] ?? null;
}

function fileBytes(p) {
  try {
    return fs.readFileSync(p);
  } catch {
    return null;
  }
}

/**
 * Step 3, the fingerprints (D-509, D-533, D-535), as a function of two PoB trees (each a checkout holding src/), shared
 * with the canary (scripts/pob-canary.mjs, D-544): every bridge patch's fingerprints, the mirrors' registry
 * (scripts/pob-mirrors.json) and pin-compat.lua's own reads on `newTree`, and the PoB files MIRRORS names that differ
 * between the trees. Returns { section, judgment }.
 */
export function fingerprintFindings({ oldTree, newTree }) {
  const judgment = [];
  const result = checkPatches({ repo: REPO, src: path.join(newTree, 'src') });
  let changed = 0;
  for (const entry of result.entries) {
    for (const fp of entry.fingerprints) {
      if (fp.ok) continue;
      changed += 1;
      const anchor = fp.func ? { func: fp.func } : fp.line ? { line: fp.line } : { from: fp.from, to: fp.to };
      judgment.push({ kind: 'fingerprint', pg: entry.pg, file: fp.file, ...anchor, problem: fp.problem });
    }
  }
  // D-533: the registry's mirrors, upvalue reads and override; each changed one is re-checked against PoB's diff.
  const registry = checkMirrors({ repo: REPO, src: path.join(newTree, 'src') });
  let mirrorChanged = 0;
  for (const entry of registry.entries) {
    for (const fp of entry.fingerprints) {
      if (fp.ok) continue;
      mirrorChanged += 1;
      const anchor = fp.func ? { func: fp.func } : fp.line ? { line: fp.line } : { from: fp.from, to: fp.to };
      judgment.push({ kind: 'mirrorFingerprint', id: entry.id, entry: entry.kind, ours: entry.ours.map((o) => o.file).join(', '), file: fp.file, ...anchor, problem: fp.problem });
    }
  }
  const mirrored = [];
  for (const m of MIRRORS) {
    const differ = m.mirrors.filter((f) => {
      const a = fileBytes(path.join(oldTree, 'src', f));
      const b = fileBytes(path.join(newTree, 'src', f));
      return a === null || b === null || !a.equals(b);
    });
    if (differ.length === 0) continue;
    mirrored.push(m.file);
    const item = { kind: 'reread', file: m.file };
    if (m.check) {
      item.check = m.check;
      item.run = 'cd vendor/PathOfBuilding-PoE2/src && luajit ../../../scripts/check-construct.lua';
    } else {
      const text = fs.readFileSync(path.join(REPO, m.file), 'utf8').split('\n');
      // A line citing a changed file, by its name and a line number or by an anchor on it (D-532).
      const cited = text.flatMap((l, i) => (differ.some((f) => l.includes(`${path.basename(f)}:`) || l.includes(`pob:${f}#`)) ? [i + 1] : []));
      item.lines = m.lines;
      item.cited = cited.join(', ');
    }
    item.mirrors = differ;
    judgment.push(item);
  }
  // D-535: scripts/pin-compat.lua's own PoB reads, in the same form; a changed one means re-check the state dump.
  const compatReads = checkCompatReads({ root: REPO, src: path.join(newTree, 'src') });
  let compatChanged = 0;
  for (const entry of compatReads.entries) {
    for (const fp of entry.fingerprints) {
      if (fp.ok) continue;
      compatChanged += 1;
      const anchor = fp.func ? { func: fp.func } : fp.line ? { line: fp.line } : { from: fp.from, to: fp.to };
      judgment.push({ kind: 'compatFingerprint', id: entry.pg, ours: 'scripts/pin-compat.lua', file: fp.file, ...anchor, problem: fp.problem });
    }
  }
  return { section: { patches: result.entries.length, fingerprints: result.entries.reduce((n, e) => n + e.fingerprints.length, 0), changed, registry: registry.entries.length, registryFingerprints: registry.entries.reduce((n, e) => n + e.fingerprints.length, 0), registryChanged: mirrorChanged, compatReads: compatReads.entries.reduce((n, e) => n + e.fingerprints.length, 0), compatChanged, reread: mirrored }, judgment };
}

/** One gate command (a GATE_TASK line) with Jest's JSON results written to `outputFile`. */
export function gateCommand(line, outputFile) {
  const words = line.split(' ');
  const jest = words[0] === 'pnpm' && (words[1] === 'test' || (words[1] === 'exec' && words[2] === 'jest'));
  if (!jest) return { args: words, outputFile: null };
  const args = words[1] === 'test' ? ['pnpm', 'exec', 'jest', ...words.slice(2)] : [...words];
  const sep = args.indexOf('--');
  const json = ['--json', `--outputFile=${outputFile}`];
  if (sep < 0) args.push(...json);
  else args.splice(sep, 0, ...json);
  return { args, outputFile };
}

function gitStatus(paths = []) {
  const r = spawnSync('git', ['status', '--porcelain', '--untracked-files=all', '--', ...paths], { cwd: REPO, env: baseEnv(), encoding: 'utf8' });
  return r.status === 0 ? r.stdout.split('\n').filter(Boolean) : null;
}

/** The files an upgrade writes, root-relative: they must be as HEAD has them before it starts. */
export function guardedPaths() {
  const tests = MODULES.flatMap((m) => {
    try {
      return readEntries(fs.readFileSync(path.join(REPO, m), 'utf8'), m).map((e) => e.test?.file).filter(Boolean);
    } catch {
      return [];
    }
  });
  return [...new Set(['pob-pin.json', ...PIN_LITERAL_FILES, ...MODULES, ...tests, 'data/league/', PROFILE.split(path.sep).join('/'), IGNORED_LIST])];
}

/** The guarded files that differ from HEAD (`git status --porcelain` lines), or null outside a git checkout. */
function changedGuarded(paths) {
  return gitStatus(paths);
}

/** How to put the guarded files and vendor/ back as HEAD has them. */
function restoreOf(lines) {
  const paths = lines.map((l) => l.slice(3));
  const tracked = lines.filter((l) => !l.startsWith('??')).map((l) => l.slice(3));
  const untracked = lines.filter((l) => l.startsWith('??')).map((l) => l.slice(3));
  const commands = [];
  if (tracked.length > 0) commands.push(`git checkout HEAD -- ${tracked.join(' ')}`);
  if (untracked.length > 0) commands.push(`rm -r -- ${untracked.join(' ')}`);
  commands.push(FETCH_PIN());
  return { paths, commands };
}

export async function pinUpgrade(tag) {
  const started = performance.now();
  const stage = path.join(REPO, 'vendor', '.pin-upgrade', tag);
  const guarded = guardedPaths();
  const pinFile = path.join(REPO, 'pob-pin.json');
  const pin = readJson(pinFile);
  const report = {
    startedAt: new Date().toISOString(),
    finishedAt: null,
    from: { tag: pin.tag, commit: pin.commit },
    to: { tag, commit: null, version: null },
    done: [],
    judgment: [],
    retired: [],
    failed: null,
    steps: {},
    elapsedMs: null,
    stage,
    treeBefore: gitStatus(),
    treeAfter: null,
  };
  const ctx = { tag, stage, pin, report, pob: path.join(stage, 'pob'), vendor: path.join(REPO, VENDOR) };

  const steps = {
    // 1. The new tree, staged; its version and wrapper sha1.
    async stage() {
      fetchPin();
      const build = tool(['pnpm', 'build']);
      runOk(build.cmd, build.args, { shell: build.shell });
      const { parseManifest, manifestSha1 } = await import(pathToFileURL(path.join(REPO, 'build', 'engine', 'pinCheck.js')).href);
      if (typeof parseManifest !== 'function' || typeof manifestSha1 !== 'function') throw new Error('build/engine/pinCheck.js exports no parseManifest or manifestSha1');
      const tags = parseLsRemote(runOk('git', ['ls-remote', '--tags', pin.repo], { env: baseEnv({ GIT_TERMINAL_PROMPT: '0' }) }).stdout);
      const commit = tags.get(tag);
      if (!commit) throw new Error(`${tag} isn't a tag of ${pin.repo} (a branch or another ref isn't taken: tagged releases only)`);
      fs.rmSync(stage, { recursive: true, force: true });
      fs.mkdirSync(stage, { recursive: true });
      runOk(process.execPath, [path.join(REPO, 'scripts', 'fetch-pob.mjs'), tag, commit, ctx.pob], { env: baseEnv({ GIT_TERMINAL_PROMPT: '0' }) });
      const manifest = parseManifest(fs.readFileSync(path.join(ctx.pob, 'manifest.xml'), 'utf8'));
      if (!manifest.version) throw new Error(`${tag}'s manifest.xml has no <Version number>`);
      const wrapperSha1 = manifestSha1(fs.readFileSync(path.join(ctx.pob, 'src', 'HeadlessWrapper.lua')));
      // K-27: the stubs HeadlessWrapper.lua loads first, outside manifest.xml as the wrapper is.
      const stubsFile = path.join(ctx.pob, 'src', '_SimpleGraphic.def.lua');
      if (!fs.existsSync(stubsFile)) throw new Error(`${tag} has no src/_SimpleGraphic.def.lua: re-check how HeadlessWrapper.lua loads its stubs, and pob-pin.json's fields`);
      const stubsSha1 = manifestSha1(fs.readFileSync(stubsFile));
      Object.assign(report.to, { commit, version: manifest.version });
      ctx.newPin = { ...pin, tag, commit, version: manifest.version, headlessWrapperSha1: wrapperSha1, simpleGraphicDefSha1: stubsSha1 };
      // D-530: each tree's newest passive tree from its data export, the current pin's and the new tree's.
      const oldExport = exportOf();
      const newExport = exportOf({ src: path.join(ctx.pob, 'src'), out: path.join(stage, 'export') });
      ctx.exports = { old: oldExport, new: newExport };
      const trees = { old: newestTree(oldExport.root), new: newestTree(newExport.root), literal: constructTreeLiteral() };
      if (trees.new !== trees.literal || trees.new !== trees.old) report.judgment.push({ kind: 'treeVersion', old: trees.old, new: trees.new, literal: 'scripts/check-construct.lua' });
      return { tree: rel(ctx.pob), commit, version: manifest.version, headlessWrapperSha1: wrapperSha1, simpleGraphicDefSha1: stubsSha1, treeVersion: trees, exportProblems: { old: oldExport.problems, new: newExport.problems } };
    },

    // D-537: the two exports' shape checks, their profiles' diff (the game-data part) and the vocabulary diff.
    async export() {
      const inv = collectInventory(REPO);
      const exportAt = (root) => {
        const dir = exportDirOf(root);
        if (!dir) throw new Error(`no export at ${rel(root)} (its current.json is missing)`);
        return readExport(dir);
      };
      const oldExport = exportAt(ctx.exports.old.root);
      const newExport = exportAt(ctx.exports.new.root);
      const oldProfile = buildProfile(oldExport, inv, REPO);
      // The new tree's profile names the new pin, as the committed one will once the pin moves.
      const newProfile = { ...buildProfile(newExport, inv, REPO), pin: { tag: ctx.newPin.tag, commit: ctx.newPin.commit } };
      ctx.newProfile = newProfile;
      const diff = diffProfiles(oldProfile, newProfile, inv);
      // U-20: the gems renamed by game id and the bases PoB's rename map renames, from the two exports whole.
      const renames = renamesOf(oldExport.sections, newExport.sections);
      const { section, judgment } = exportFindings({
        diff,
        problems: { old: ctx.exports.old.problems, new: ctx.exports.new.problems },
        trees: { old: treeList(ctx.exports.old.root), new: treeList(ctx.exports.new.root) },
        renames,
      });
      report.judgment.push(...judgment);
      const lines = [...diff.lines, ...renameLines(renames)];
      fs.writeFileSync(path.join(stage, 'export-profile.json'), profileText(newProfile));
      fs.writeFileSync(path.join(stage, 'export-diff.json'), `${JSON.stringify({ ...diff, renames }, null, 1)}\n`);
      fs.writeFileSync(path.join(stage, 'export-diff.txt'), lines.length > 0 ? `${lines.join('\n')}\n` : 'no differences\n');
      return { ...section, profile: rel(path.join(stage, 'export-profile.json')), diff: rel(path.join(stage, 'export-diff.txt')) };
    },

    // 2. The internals probe on both trees; the current pin's candidates, before the fetch replaces its tree.
    async probe() {
      const list = readJson(path.join(REPO, 'scripts', 'pob-internals.symbols.json'));
      const symbols = symbolList(list);
      const build = path.join(REPO, list.build);
      const probeTree = (tree, out) => {
        const t = tempFolders('probe');
        try {
          const r = runOk(luajit(), [path.join(REPO, 'scripts', 'pob-internals.lua'), path.join(REPO, 'scripts', 'pob-internals.symbols.json'), out, build], {
            cwd: path.join(tree, 'src'),
            env: baseEnv({ ...t.env, ...luaEnv(tree) }),
            timeout: 600000,
          });
          return { out: readJson(out), stderr: r.stderr };
        } finally {
          t.remove();
        }
      };
      const oldRun = probeTree(ctx.vendor, path.join(stage, 'probe-old.json'));
      const newRun = probeTree(ctx.pob, path.join(stage, 'probe-new.json'));
      const oldOut = oldRun.out;
      const newOut = newRun.out;
      const changes = diffProbe(oldOut, newOut, symbols);
      for (const c of changes) report.judgment.push({ kind: 'symbol', ...c });
      // D-533: the shape probes, each a judgment item when it fails on the new tree.
      const shapes = shapeIds(list);
      const failed = failedShapes(oldOut, newOut, shapes);
      for (const s of failed) report.judgment.push({ kind: 'shape', ...s });
      // U-20: the lines PoB printed in each phase, both trees; a jump is judgment.
      const printed = stderrFindings({ oldOut, newOut, oldText: oldRun.stderr, newText: newRun.stderr });
      report.judgment.push(...printed.judgment);
      ctx.oldCandidates = candidates(path.join(stage, 'candidates-old.json'));
      return { symbols: symbols.length, changed: changes.length, shapes: shapes.length, shapesFailed: failed.length, stderr: printed.section, stderrJumps: printed.judgment.length, old: rel(path.join(stage, 'probe-old.json')), new: rel(path.join(stage, 'probe-new.json')), oldCandidates: rel(path.join(stage, 'candidates-old.json')) };
    },

    // 3. Every bridge patch's fingerprints on the new tree; the mirrored PoB files.
    async fingerprints() {
      const { section, judgment } = fingerprintFindings({ oldTree: ctx.vendor, newTree: ctx.pob });
      report.judgment.push(...judgment);
      return section;
    },

    // D-535, D-537: the compatibility check, the pin against the new tree, by fixture and loadout; the pin's re-saves.
    async compat() {
      const t = tempFolders('compat');
      try {
        const out = path.join(stage, 'compat.json');
        fs.rmSync(out, { force: true });
        const r = run(process.execPath, [path.join(REPO, 'scripts', 'pin-compat.mjs'), 'check', '--old', ctx.vendor, '--new', ctx.pob, '--json', '--out', out], { cwd: t.cwd, env: pobEnv(t.env) });
        if ((r.status !== 0 && r.status !== 1) || !fs.existsSync(out)) throw new Error(`node scripts/pin-compat.mjs check exited ${r.status}: ${tail(r.stderr || r.stdout)}`);
        // The pin's re-saves (D-535), before the fetch replaces its tree: which fixtures the old PoB refuses.
        ctx.oldResaves = pinCompatJson(['resave'], t);
        const { section, judgment } = compatFindings(readJson(out), { refusedOnPin: refusedOf(ctx.oldResaves.manifest) });
        report.judgment.push(...judgment);
        return { ...section, report: rel(out), text: rel(out.replace(/\.json$/, '.txt')) };
      } finally {
        t.remove();
      }
    },

    // 4. pob-pin.json and the tests' literal values.
    async pin() {
      const next = ctx.newPin;
      const text = `${JSON.stringify(next, null, 2)}\n`;
      const wrote = [];
      if (fs.readFileSync(pinFile, 'utf8') !== text) {
        fs.writeFileSync(pinFile, text);
        wrote.push('pob-pin.json');
      }
      const literals = {};
      for (const f of PIN_LITERAL_FILES) {
        const p = path.join(REPO, f);
        if (!fs.existsSync(p)) continue;
        const before = fs.readFileSync(p, 'utf8');
        const { text: after, count } = rewriteLiterals(before, pin, next);
        literals[f] = count;
        if (after !== before) {
          fs.writeFileSync(p, after);
          wrote.push(f);
        }
      }
      // D-537: the new pin's export profile, when the pin moves (the profile's diff is what gets committed).
      if (next.commit !== pin.commit && ctx.newProfile) {
        const file = path.join(REPO, PROFILE);
        const text = profileText(ctx.newProfile);
        const before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') : null;
        if (before !== text) {
          fs.mkdirSync(path.dirname(file), { recursive: true });
          fs.writeFileSync(file, text);
          wrote.push(PROFILE.split(path.sep).join('/'));
        }
      }
      return { wrote, literals };
    },

    // 5. vendor/ becomes the new tree.
    async fetch() {
      fetchPin();
      const head = runOk('git', ['-C', ctx.vendor, 'rev-parse', 'HEAD']).stdout.trim();
      if (head !== ctx.newPin.commit) throw new Error(`vendor/ is at ${head} after the fetch, not ${ctx.newPin.commit}`);
      return { head };
    },

    // D-535, D-537: the new pin's re-saves and its ignored-attribute list against the committed one (the old pin's).
    async dialect() {
      const t = tempFolders('dialect');
      try {
        const resaves = pinCompatJson(['resave'], t);
        const list = pinCompatJson(['ignored'], t);
        const file = path.join(REPO, IGNORED_LIST);
        const committed = fs.existsSync(file) ? readJson(file) : { ignored: [] };
        const { section, judgment } = dialectFindings({ oldManifest: ctx.oldResaves?.manifest ?? null, newManifest: resaves.manifest, oldList: committed, newList: list });
        report.judgment.push(...judgment);
        const wrote = [];
        if (ctx.newPin.commit !== pin.commit) {
          const text = `${JSON.stringify(list, null, 2)}\n`;
          if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') !== text) {
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, text);
            wrote.push(IGNORED_LIST);
          }
        }
        fs.writeFileSync(path.join(stage, 'ignored-attributes.json'), `${JSON.stringify(list, null, 2)}\n`);
        return { ...section, wrote, test: null };
      } finally {
        t.remove();
      }
    },

    // D-532, D-537: the PoB citations re-rendered on the new tree, then checked.
    async anchors() {
      const t = tempFolders('anchors');
      try {
        const script = path.join(REPO, 'scripts', 'pob-anchors.mjs');
        const r = run(process.execPath, [script, 'render', '--write', '--json'], { cwd: t.cwd, env: baseEnv() });
        if (r.status !== 0) throw new Error(`node scripts/pob-anchors.mjs render --write exited ${r.status}: ${tail(r.stderr || r.stdout)}`);
        const rendered = JSON.parse(r.stdout);
        ctx.rendered = [...new Set(rendered.map((c) => c.file))];
        const c = run(process.execPath, [script, 'check', '--json'], { cwd: t.cwd, env: baseEnv() });
        if (c.status !== 0 && c.status !== 1) throw new Error(`node scripts/pob-anchors.mjs check exited ${c.status}: ${tail(c.stderr || c.stdout)}`);
        const { section, judgment } = anchorFindings({ rendered, checked: JSON.parse(c.stdout) });
        report.judgment.push(...judgment);
        fs.writeFileSync(path.join(stage, 'anchors-rendered.json'), `${JSON.stringify(rendered, null, 1)}\n`);
        return section;
      } finally {
        t.remove();
      }
    },

    // 6. The skill-slot refresh's method and PoB's warning text.
    async skillSlotMethod() {
      const read = (f) => fileBytes(path.join(ctx.vendor, 'src', f))?.toString('utf8') ?? '';
      const method = read(SKILL_SLOT_METHOD.file).split(/\r?\n/).some((l) => l.startsWith(SKILL_SLOT_METHOD.line));
      const warning = read(SKILL_SLOT_WARNING.file).includes(SKILL_SLOT_WARNING.text);
      if (!method) report.judgment.push({ kind: 'skillSlotMethod', file: SKILL_SLOT_METHOD.file, method: 'SkillsTabClass:UpdateGlobalGemCountAssignments', used: 'pob-api/API/BuildOps.lua get_main_output (D-428)' });
      if (!warning) report.judgment.push({ kind: 'skillSlotWarning', file: SKILL_SLOT_WARNING.file, text: SKILL_SLOT_WARNING.text, used: 'tests/integration/skillSlots.test.ts, tests/unit/v1SkillSlots.test.ts' });
      return { method, warning };
    },

    // 7. The gate, its failures sorted; retirement; the failed suites re-run once.
    async gate() {
      const entries = MODULES.flatMap((m) => readEntries(fs.readFileSync(path.join(REPO, m), 'utf8'), m));
      const baselineFile = baselineFor();
      const baseline = baselineFile ? readJson(baselineFile) : null;
      const raw = [];
      const baselined = [];
      const gateRun = (lines, label) => {
        const suites = [];
        let n = 0;
        for (const line of lines) {
          n += 1;
          const out = path.join(stage, `gate-${label}-${n}.json`);
          fs.rmSync(out, { force: true });
          const cmd = gateCommand(line, out);
          const t = tool(cmd.args, { nice: true });
          const r = cmd.outputFile
            ? runToLog(t.cmd, t.args, path.join(stage, `gate-${label}-${n}.log`), { shell: t.shell })
            : run(t.cmd, t.args, { shell: t.shell });
          if (!cmd.outputFile) {
            if (r.status !== 0) return { suites, build: brief(`${r.stdout}\n${r.stderr}`, 1200) };
            continue;
          }
          if (!fs.existsSync(out)) throw new Error(`${line} wrote no results (exit ${r.status}): ${tail(r.stderr)}`);
          const json = readJson(out);
          raw.push(json);
          suites.push(...readJestResults(json));
        }
        if (!baseline) return { suites, build: null };
        // D-528: on Windows, a failure the baseline lists is the platform's, counted, not judgment.
        const b = applyBaseline(suites, baseline);
        baselined.push(...b.baselined);
        return { suites: b.suites, build: null };
      };
      const first = gateRun(GATE_TASK, 'run');
      // The first run's results: gate-compare reads them, and its baselined failures are the section's count.
      const firstRaw = raw.length;
      const firstBaselined = baselined.length;
      const counts = (suites) => ({
        suites: suites.length,
        tests: suites.reduce((k, s) => k + s.tests.length, 0),
        failed: suites.reduce((k, s) => k + failuresOf(s).length, 0),
      });
      if (first.build) {
        report.judgment.push({ kind: 'build', message: first.build });
        return { first: counts(first.suites), build: 'failed' };
      }
      let { retire, judgment } = sortFailures(first.suites, entries);
      const result = { first: counts(first.suites), retired: [], rerun: null };
      // Each retirement is all or nothing: both texts are made before either file is written, and one the script can't
      // cut is left to judgment, its files untouched.
      const byHand = [];
      for (const e of retire) {
        const modulePath = path.join(REPO, e.module);
        const testPath = path.join(REPO, e.test.file);
        let moduleText;
        let testText;
        try {
          moduleText = removeLuaEntry(fs.readFileSync(modulePath, 'utf8'), e.pg);
          testText = removeTestCase(fs.readFileSync(testPath, 'utf8'), e.test.case);
        } catch (err) {
          byHand.push(e);
          report.judgment.push({ kind: 'retireByHand', pg: e.pg, test: e.test.file, error: err instanceof Error ? err.message : String(err) });
          continue;
        }
        fs.writeFileSync(modulePath, moduleText);
        fs.writeFileSync(testPath, testText);
        const removed = [`${e.module} entry`, `${e.test.file}: its retirement test`];
        report.retired.push({ pg: e.pg, removed });
        report.judgment.push({ kind: 'retired', pg: e.pg, removed, left: 'its pob-gaps.md entry, the test file\'s other cases and the helpers the entry used' });
        result.retired.push(e.pg);
      }
      retire = retire.filter((e) => !byHand.includes(e));
      if (retire.length > 0) {
        const failedFiles = first.suites.filter((s) => failuresOf(s).length > 0).map((s) => s.file);
        const again = gateRun([`pnpm exec jest --testPathIgnorePatterns /node_modules/ -- ${failedFiles.join(' ')}`], 'rerun');
        const rerunFiles = new Set(again.suites.map((s) => s.file));
        // The re-run's results replace the first run's for the suites it ran; a suite it didn't run keeps its own.
        const merged = [...first.suites.filter((s) => !rerunFiles.has(s.file)), ...again.suites];
        ({ judgment } = sortFailures(merged, entries.filter((e) => !retire.includes(e)).concat(retire.map((e) => ({ ...e, test: { file: e.test.file, case: null } })))));
        result.rerun = { files: failedFiles, ...counts(again.suites) };
      }
      report.judgment.push(...judgment);
      result.judgment = judgment.length;
      if (baseline) {
        // gate-compare's own reading of the first run (the re-run, if any, only narrows it).
        const c = compareWithBaseline(raw.slice(0, firstRaw), baseline, REPO);
        const lines = gateCompareReport(c).split('\n');
        const name = (e) => (e.test === null ? `${e.suite} (the suite)` : `${e.suite} › ${e.test}`);
        result.baseline = { file: rel(baselineFile), line: lines[lines.length - 1], ok: c.ok, failures: c.failures, newFailures: c.newFailures.length, baselined: firstBaselined, nowPassing: c.nowPassing.map(name), notRun: c.notRun.length };
      }
      // D-537: the dialect test's cases, which the gate ran, in the dialect step's section.
      if (report.steps.dialect?.ok) report.steps.dialect.test = dialectTestOf(first.suites);
      return result;
    },

    // 8. The rule-changer index: the new pin's candidates, what differs from the old pin's, the check on them.
    async rulesIndex() {
      const file = path.join(stage, 'candidates.json');
      const now = candidates(file);
      const changed = diffCandidates(ctx.oldCandidates, now);
      const changedFile = path.join(stage, 'candidates-changed.json');
      fs.writeFileSync(changedFile, `${JSON.stringify(changed, null, 1)}\n`);
      const t = tempFolders('check');
      let problems;
      try {
        const r = run(process.execPath, [path.join(REPO, 'skills', 'game-knowledge', 'scripts', 'rules-index.mjs'), 'check', '--text', file], { cwd: t.cwd, env: baseEnv(t.env) });
        if (r.status !== 0 && r.status !== 1) throw new Error(`rules-index check exited ${r.status}: ${tail(r.stderr)}`);
        problems = r.stdout.split('\n').filter((l) => l.trim() !== '' && !l.startsWith('rules-index check:'));
      } finally {
        t.remove();
      }
      if (changed.length > 0 || problems.length > 0) {
        report.judgment.push({ kind: 'rulesIndex', candidates: rel(file), changed: changed.length, changedList: rel(changedFile), checkProblems: problems.length, firstProblems: problems.slice(0, 5) });
      }
      return { candidates: rel(file), changed: changed.length, checkProblems: problems.length };
    },

    // 9. The digests' in-pin flags, offline.
    async reflag() {
      // D-530: league-digest.mjs reads the pin's data export; the new pin's is written first (the gate, after this step, finds it fresh).
      const exported = exportOf();
      const dir = path.join(REPO, 'data', 'league');
      const digests = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort() : [];
      const t = tempFolders('reflag');
      const out = {};
      try {
        for (const d of digests) {
          const file = path.join(dir, d);
          const before = fs.readFileSync(file, 'utf8');
          const r = runOk(process.execPath, [path.join(REPO, 'skills', 'game-knowledge', 'scripts', 'league-digest.mjs'), '--reflag', d.replace(/\.md$/, '')], { cwd: t.cwd, env: baseEnv(t.env) });
          const after = fs.readFileSync(file, 'utf8');
          const flags = (text) => text.split('\n').filter((l) => l.startsWith('- In pin: '));
          const a = flags(before);
          const b = flags(after);
          const changed = b.filter((l, i) => l !== a[i]).length;
          out[d] = { written: after !== before, changed };
          if (changed > 0) report.judgment.push({ kind: 'digestFlags', digest: d, changed });
          // D-523: the sidecar's entries the new pin defines retire (the server skips them); --reflag lists them.
          const retired = overlayRetiredOf(r.stdout);
          if (retired.length > 0) {
            out[d].overlayRetired = retired;
            report.judgment.push({ kind: 'overlayRetired', digest: d, entries: retired });
          }
          // U-15: a release renumbers PoB's statOrders; --reflag gives the sidecar's lines the new pin's.
          const restat = /^Overlay lines whose statOrder follows the pin's: (\d+)\.$/m.exec(r.stdout);
          if (restat) out[d].overlayRestat = Number(restat[1]);
        }
      } finally {
        t.remove();
      }
      return { digests: out, exportProblems: exported.problems };
    },
  };

  /** The current pin's (or, after the fetch, the new pin's) rule-index candidates, written to `file`. */
  function candidates(file) {
    const t = tempFolders('candidates');
    try {
      const lj = luajit();
      const env = baseEnv({ ...t.env, PATH: `${path.dirname(lj)}${path.delimiter}${process.env.PATH ?? ''}` });
      const r = runOk(process.execPath, [path.join(REPO, 'skills', 'game-knowledge', 'scripts', 'rules-index.mjs'), 'candidates', '--json'], { cwd: t.cwd, env, timeout: 600000 });
      fs.writeFileSync(file, r.stdout);
      return JSON.parse(r.stdout);
    } finally {
      t.remove();
    }
  }

  for (const name of STEPS) {
    const t0 = performance.now();
    log(`step ${name}`);
    try {
      const result = await steps[name]();
      report.steps[name] = { ok: true, elapsedMs: Math.round(performance.now() - t0), ...result };
      report.done.push(name);
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      report.steps[name] = { ok: false, elapsedMs: Math.round(performance.now() - t0), error };
      report.failed = { step: name, error };
      break;
    }
  }
  report.elapsedMs = Math.round(performance.now() - started);
  report.finishedAt = new Date().toISOString();
  report.treeAfter = gitStatus();
  // A failed run leaves what it wrote: name it and how to restore it, so a re-run never starts from it.
  if (report.failed) {
    report.restore = restoreOf(changedGuarded([...guarded, ...(ctx.rendered ?? [])]) ?? []);
    // vendor/ changes only from the fetch step on; before it, with no file changed, there is nothing to restore.
    if (report.restore.paths.length === 0 && STEPS.indexOf(report.failed.step) < STEPS.indexOf('fetch')) report.restore.commands = [];
  }
  fs.mkdirSync(stage, { recursive: true });
  const reportFile = path.join(stage, 'pin-upgrade-report.json');
  fs.writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`);
  return { report, reportFile };
}

/** A test file's text with the old pin's literal values replaced by the new pin's: {text, count}. */
export function rewriteLiterals(text, from, to) {
  let count = 0;
  let out = text;
  for (const key of ['tag', 'commit', 'headlessWrapperSha1', 'simpleGraphicDefSha1', 'version']) {
    const a = from[key];
    const b = to[key];
    if (!a || !b || a === b) continue;
    out = out.replace(new RegExp(`(['"\`])${escapeRe(a)}\\1`, 'g'), (_, q) => {
      count += 1;
      return `${q}${b}${q}`;
    });
  }
  const a7 = from.headlessWrapperSha1?.slice(0, 7);
  const b7 = to.headlessWrapperSha1?.slice(0, 7);
  if (a7 && b7 && a7 !== b7) {
    out = out.replace(new RegExp(`${escapeRe(a7)}…`, 'g'), () => {
      count += 1;
      return `${b7}…`;
    });
  }
  return { text: out, count };
}

function describe(item) {
  const { kind, ...rest } = item;
  return `${kind}: ${Object.entries(rest).map(([k, v]) => `${k} ${typeof v === 'string' ? v.split('\n')[0] : JSON.stringify(v)}`).join('; ')}`;
}

function summary(report, reportFile) {
  const out = [];
  const short = (c) => (c ? c.slice(0, 7) : '?');
  out.push(`pin-upgrade: ${report.from.tag} (${short(report.from.commit)}) to ${report.to.tag} (${short(report.to.commit)}), version ${report.to.version ?? '?'}`);
  for (const name of STEPS) {
    const s = report.steps[name];
    if (!s) {
      out.push(`  ${name.padEnd(16)} not run`);
      continue;
    }
    const { ok, elapsedMs, error, ...rest } = s;
    const detail = ok ? JSON.stringify(rest) : `FAILED: ${error}`;
    out.push(`  ${name.padEnd(16)} ${ok ? 'ok    ' : 'failed'} ${(elapsedMs / 1000).toFixed(1).padStart(7)} s  ${detail.length > 300 ? `${detail.slice(0, 299)}…` : detail}`);
  }
  const sections = sectionLines(report);
  if (sections.length > 0) out.push('Sections (D-537):', ...sections);
  out.push(report.judgment.length === 0 ? 'Judgment: none.' : `Judgment (${report.judgment.length}):`);
  for (const j of report.judgment) out.push(`  - ${describe(j)}`);
  if (report.retired.length > 0) out.push(`Retired: ${report.retired.map((r) => r.pg).join(', ')}.`);
  out.push(`Elapsed: ${(report.elapsedMs / 1000).toFixed(1)} s${report.steps.gate ? ` (the gate ${(report.steps.gate.elapsedMs / 1000).toFixed(1)} s)` : ''}.`);
  out.push(`Report: ${reportFile}`);
  if (report.failed) {
    out.push(`Stopped at ${report.failed.step}: ${report.failed.error}`);
    const r = report.restore;
    out.push(r.paths.length > 0 ? `Changed since HEAD: ${r.paths.join(', ')}.` : 'No upgrade file changed.');
    out.push(r.commands.length > 0 ? `To restore: ${r.commands.join(', then ')}.` : 'Nothing to restore.');
  }
  return `${out.join('\n')}\n`;
}

function parseArgs(argv) {
  let tag = null;
  for (const a of argv) {
    if (a.startsWith('-')) throw new Usage(`unknown option ${a}`);
    else if (tag === null) tag = a;
    else throw new Usage(`one tag only, not "${a}"`);
  }
  if (!tag) throw new Usage('a tag is required');
  if (!RELEASE_TAG.test(tag)) throw new Usage(`"${tag}" isn't a release tag (v<n>.<n>.<n>): the upgrade takes tagged releases only, never a branch or a commit (D-508)`);
  // A half-written upgrade (a run that failed after the pin step) would be read as the current pin: start only from
  // the files HEAD has.
  const changed = changedGuarded(guardedPaths());
  if (changed === null) throw new Usage(`${REPO} isn't a git checkout: the upgrade starts only from files HEAD has`);
  if (changed.length > 0) {
    const r = restoreOf(changed);
    throw new Usage(`the upgrade files differ from HEAD (${r.paths.join(', ')}): commit or restore them first (${r.commands.join(', then ')})`);
  }
  return { tag };
}

export async function main(argv) {
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (e) {
    if (!(e instanceof Usage)) throw e;
    process.stderr.write(`pin-upgrade: refused: ${e.message}\nusage: node scripts/pin-upgrade.mjs <v<n>.<n>.<n>>\n`);
    return 2;
  }
  // The gate lock (D-528): one upgrade or gate per machine. Its children (the gate step) inherit it.
  const lock = acquire(defaultLockPath());
  if (lock.status === 'held') {
    process.stderr.write(`pin-upgrade: refused: ${lock.message}\n`);
    return 2;
  }
  process.env[LOCK_ENV] = String(lock.status === 'reentrant' ? lock.holder.pid : process.pid);
  try {
    const { report, reportFile } = await pinUpgrade(opts.tag);
    process.stdout.write(summary(report, reportFile));
    return report.failed ? 1 : 0;
  } finally {
    lock.release();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
