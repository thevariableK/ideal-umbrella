#!/usr/bin/env node
// scripts/pob-export.mjs: the PoB2 data export's runner and its key (amendment 17 §6, D-529, C-67).
//
//   node scripts/pob-export.mjs [--force] [--check] [--json] [--out <exportDir>] [--fail-sections <a,b>]
//
// It runs scripts/pob-export.lua as a one-shot child process (not the engine, D-59: it boots PoB on its own path, from
// temporary POB_DIRECTORY, XDG_STATE_HOME, POB_GUIDES_DIRECTORY and TMPDIR folders, with the pin's checkout as its cwd),
// normalizes each section it wrote (keys sorted at every level, numbers in JavaScript's shortest round-trip form, one
// line), and writes the export to <exportDir>/<key>/ and <exportDir>/current.json, `{ "key": "<key>" }`. The default
// <exportDir> is <repo>/vendor/.pob-export, ignored by git with the rest of vendor/.
//
// The key is { commit, sourcesSha1, schemaVersion }: the pin's commit (pob-pin.json), the sha1 of the exporter's sources
// (scripts/pob-export.json's list, each file's path and text with LF line endings) and the export's schemaVersion
// (scripts/pob-export.json). Its folder name is `<commit:12>-<sourcesSha1:12>-s<schemaVersion>`. An export whose key
// differs, or which is missing, is stale and regenerated; a fresh one is left alone unless --force.
//
// <exportDir>/<key>/: one `<section>.json` per section written, `key.json` (the key), and `report.json`:
//   { "key": {…}, "order": [<section>…], "sections": { <name>: { "status": "ok", "count", "sha1" } |
//     { "status": "failed", "error" } }, "failed": [<name>…], "checks": [ { "check", "section", "ok", "failures": […] } ] }
// A section that fails is reported by name and the others are written (D-529). The shape checks
// (scripts/pob-export-profile.mjs) run on every export, each failure naming its section.
//
// Exit codes: 0 written (or fresh) with every section and check passing; 1 the export could not be generated (no
// LuaJIT, a failing boot), nothing written; 2 written, with a failed section or a failed check; 3 (--check) stale or
// missing. --json prints the result as one JSON object on stdout; otherwise a summary goes to stdout.
// POB_CMD names the LuaJIT command (else tools/luajit/luajit.exe on Windows, else `luajit`); POB_FORK_PATH the PoB
// checkout's src/ (else the pin's, vendor/PathOfBuilding-PoE2/src), as for the engine (src/engine/pobPath.ts).

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Each section file of an export, in the exporter's order, for a pin whose trees are `treeVersions`. */
export function sectionNames(treeVersions) {
  return ['meta', ...treeVersions.map((v) => `tree-${v}`), 'bases', 'gems', 'skills', 'uniques', 'socketables', 'config-options', 'misc', 'quests'];
}

// ------------------------------------------------------------------------------------------------------------
// The key

/** scripts/pob-export.json: the schemaVersion and the sources list. */
export function readExportConfig(root = REPO) {
  const config = JSON.parse(fs.readFileSync(path.join(root, 'scripts', 'pob-export.json'), 'utf8'));
  if (!Number.isInteger(config.schemaVersion) || !Array.isArray(config.sources)) {
    throw new Error(`${path.join(root, 'scripts', 'pob-export.json')}: needs an integer schemaVersion and a sources list`);
  }
  return config;
}

/** The sha1 of the exporter's sources: each file's repository path and its text with LF line endings, in list order. */
export function sourcesSha1(root, sources) {
  const hash = crypto.createHash('sha1');
  for (const rel of sources) {
    const text = fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n?/g, '\n');
    hash.update(`${rel}\n${text.length}\n${text}\n`);
  }
  return hash.digest('hex');
}

/** The key's folder name. */
export function keyName(key) {
  return `${key.commit.slice(0, 12)}-${key.sourcesSha1.slice(0, 12)}-s${key.schemaVersion}`;
}

/** The key this checkout's export should have: { commit, sourcesSha1, schemaVersion }, and its folder name. */
export function expectedKey(root = REPO) {
  const pin = JSON.parse(fs.readFileSync(path.join(root, 'pob-pin.json'), 'utf8'));
  const config = readExportConfig(root);
  const key = { commit: pin.commit, sourcesSha1: sourcesSha1(root, config.sources), schemaVersion: config.schemaVersion };
  return { key, name: keyName(key) };
}

export function defaultExportDir(root = REPO) {
  return path.join(root, 'vendor', '.pob-export');
}

function readJsonIf(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/**
 * The export's state: `fresh` (current.json names the expected key and its folder holds key.json and report.json),
 * `stale` (it names another key), or `missing`; with the expected key, the current one and the report.
 */
export function exportStatus({ root = REPO, exportDir = defaultExportDir(root) } = {}) {
  const expected = expectedKey(root);
  const current = readJsonIf(path.join(exportDir, 'current.json'));
  if (!current || typeof current.key !== 'string') return { state: 'missing', expected, current: null, dir: null, report: null };
  const dir = path.join(exportDir, current.key);
  const key = readJsonIf(path.join(dir, 'key.json'));
  const report = readJsonIf(path.join(dir, 'report.json'));
  if (!key || !report) return { state: 'missing', expected, current: current.key, dir, report: null };
  const same = key.commit === expected.key.commit && key.sourcesSha1 === expected.key.sourcesSha1 && key.schemaVersion === expected.key.schemaVersion;
  return { state: same && current.key === expected.name ? 'fresh' : 'stale', expected, current: current.key, dir, report };
}

// ------------------------------------------------------------------------------------------------------------
// Determinism

/** JSON with every object's keys sorted, numbers in JavaScript's shortest round-trip form, on one line. */
export function stableStringify(value) {
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'number' && !Number.isFinite(value)) return 'null';
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map((v) => (v === undefined ? 'null' : stableStringify(v))).join(',')}]`;
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
}

/** A section's text as written: the exporter's JSON re-serialized by `stableStringify`, with a final newline. */
export function normalizeSection(text) {
  return `${stableStringify(JSON.parse(text))}\n`;
}

const sha1 = (text) => crypto.createHash('sha1').update(text).digest('hex');

// ------------------------------------------------------------------------------------------------------------
// The child

/** The PoB checkout's src/: POB_FORK_PATH, else the pin's. */
export function resolvePobSrc(env, root = REPO) {
  return env.POB_FORK_PATH && env.POB_FORK_PATH.trim() ? env.POB_FORK_PATH : path.join(root, 'vendor', 'PathOfBuilding-PoE2', 'src');
}

/** The LuaJIT command, as src/engine/pobPath.ts resolves it. */
export function resolveLuajit(env, root = REPO) {
  if (env.POB_CMD) return env.POB_CMD;
  if (process.platform === 'win32') {
    const built = path.join(root, 'tools', 'luajit', 'luajit.exe');
    if (fs.existsSync(built)) return built;
  }
  return 'luajit';
}

/** LUA_PATH and LUA_CPATH for a PoB checkout's runtime, the bridge's list (src/pobLuaBridge.ts, childEnv). */
function luaEnv(pobRoot, root) {
  const api = path.join(root, 'pob-api');
  const runtime = path.join(pobRoot, 'runtime');
  const runtimeLua = path.join(runtime, 'lua');
  const rocks = path.join(os.homedir(), '.luarocks', 'lib', 'lua', '5.1');
  const ext = process.platform === 'win32' ? 'dll' : 'so';
  return {
    LUA_PATH: [path.join(api, '?.lua'), path.join(api, '?', 'init.lua'), path.join(runtimeLua, '?.lua'), path.join(runtimeLua, '?', 'init.lua'), ''].join(';') + ';',
    LUA_CPATH: [path.join(runtime, `?.${ext}`), path.join(rocks, `?.${ext}`), ''].join(';') + ';',
  };
}

const SCRUBBED = ['POESESSID', 'POE_SESSION_ID'];
const LAST_LINES = 15;

/** Run the Lua exporter into `rawDir`. Returns null when it wrote its sections, else why it couldn't. */
function runExporter({ root, env, pobSrc, luajit, rawDir, failSections }) {
  if (!fs.existsSync(path.join(pobSrc, 'HeadlessWrapper.lua'))) {
    return `the PoB checkout is missing (${path.join(pobSrc, 'HeadlessWrapper.lua')}): run \`pnpm run pob:fetch\``;
  }
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'pob-export-'));
  try {
    const sub = (n) => {
      const p = path.join(temp, n);
      fs.mkdirSync(p);
      return p;
    };
    const tmp = sub('tmp');
    const childEnv = { ...env };
    for (const k of SCRUBBED) delete childEnv[k];
    delete childEnv.POB_EXPORT_FAIL_SECTIONS;
    Object.assign(childEnv, {
      POB_DIRECTORY: sub('builds'),
      XDG_STATE_HOME: sub('state'),
      POB_GUIDES_DIRECTORY: sub('guides'),
      TMPDIR: tmp,
      TEMP: tmp,
      TMP: tmp,
      ...luaEnv(path.dirname(pobSrc), root),
      ...(failSections ? { POB_EXPORT_FAIL_SECTIONS: failSections } : {}),
    });
    const r = spawnSync(luajit, [path.join(root, 'scripts', 'pob-export.lua'), rawDir], {
      cwd: pobSrc,
      env: childEnv,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 600000,
      maxBuffer: 64 * 1024 * 1024,
      windowsHide: true,
    });
    if (r.error) {
      if (r.error.code === 'ENOENT') return `LuaJIT not found (${luajit}): build it with \`pnpm run setup:windows\`, or run under mise`;
      return `the exporter could not run (${luajit}): ${r.error.message}`;
    }
    const failLine = (r.stdout ?? '').split('\n').find((l) => l.startsWith('FAIL: '));
    if (failLine) return `the exporter's PoB boot failed: ${failLine.slice(6).trim()}`;
    if (r.status !== 0 || !fs.existsSync(path.join(rawDir, 'sections.json'))) {
      const tail = (r.stderr ?? '').trim().split('\n').slice(-LAST_LINES).join('\n');
      return `the exporter exited ${r.status ?? r.signal} without writing its sections${tail ? `: ${tail}` : ''}`;
    }
    return null;
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

/** The shape checks, from scripts/pob-export-profile.mjs (loaded only when an export is written). */
async function runChecks(dir, root) {
  const mod = await import(pathToFileURL(path.join(root, 'scripts', 'pob-export-profile.mjs')).href);
  return mod.shapeChecks(mod.readExport(dir), mod.collectInventory(root), root);
}

function renameWithRetry(from, to) {
  for (let i = 0; ; i++) {
    try {
      fs.renameSync(from, to);
      return;
    } catch (error) {
      if (i >= 5 || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100 * (i + 1));
    }
  }
}

/** Old exports' folders and abandoned temporary folders (over an hour old) go; the current one stays. */
function prune(exportDir, keep) {
  for (const entry of fs.readdirSync(exportDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === keep) continue;
    const p = path.join(exportDir, entry.name);
    try {
      if (entry.name.startsWith('.tmp-') && Date.now() - fs.statSync(p).mtimeMs < 3600_000) continue;
      fs.rmSync(p, { recursive: true, force: true });
    } catch {
      // another process may hold it; it goes next time
    }
  }
}

/**
 * Generate the export when it is stale or missing (or always, with `force`). Resolves with
 * `{ state: 'fresh' | 'written' | 'failed', key, dir, report, reason }`: `failed` when nothing could be written.
 */
export async function generate({ root = REPO, exportDir = defaultExportDir(root), env = process.env, force = false, failSections = '' } = {}) {
  const before = exportStatus({ root, exportDir });
  if (before.state === 'fresh' && !force && !failSections) {
    return { state: 'fresh', key: before.expected.name, dir: before.dir, report: before.report, reason: null };
  }
  const { key, name } = before.expected;
  fs.mkdirSync(exportDir, { recursive: true });
  const work = path.join(exportDir, `.tmp-${process.pid}-${crypto.randomBytes(4).toString('hex')}`);
  const rawDir = path.join(work, 'raw');
  const outDir = path.join(work, 'out');
  fs.mkdirSync(rawDir, { recursive: true });
  fs.mkdirSync(outDir);
  try {
    const reason = runExporter({ root, env, pobSrc: resolvePobSrc(env, root), luajit: resolveLuajit(env, root), rawDir, failSections });
    if (reason) return { state: 'failed', key: name, dir: null, report: null, reason };

    const raw = JSON.parse(fs.readFileSync(path.join(rawDir, 'sections.json'), 'utf8'));
    const order = Array.isArray(raw.order) ? raw.order : Object.keys(raw.sections ?? {}).sort();
    const sections = {};
    for (const section of order) {
      const s = raw.sections?.[section] ?? { status: 'failed', error: 'the exporter reported nothing for it' };
      if (s.status !== 'ok') {
        sections[section] = { status: 'failed', error: String(s.error ?? 'failed') };
        continue;
      }
      try {
        const text = normalizeSection(fs.readFileSync(path.join(rawDir, `${section}.json`), 'utf8'));
        fs.writeFileSync(path.join(outDir, `${section}.json`), text);
        sections[section] = { status: 'ok', count: s.count, sha1: sha1(text) };
      } catch (error) {
        sections[section] = { status: 'failed', error: `its JSON could not be read: ${error.message}` };
      }
    }
    fs.writeFileSync(path.join(outDir, 'key.json'), `${stableStringify(key)}\n`);
    const failed = order.filter((s) => sections[s].status !== 'ok');
    let checks;
    try {
      checks = await runChecks(outDir, root);
    } catch (error) {
      checks = [{ check: 'the shape checks ran', section: 'report', ok: false, failures: [String(error.message ?? error)] }];
    }
    const report = { key, order, sections, failed, checks };
    fs.writeFileSync(path.join(outDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);

    const finalDir = path.join(exportDir, name);
    if (fs.existsSync(finalDir)) fs.rmSync(finalDir, { recursive: true, force: true });
    try {
      renameWithRetry(outDir, finalDir);
    } catch (error) {
      // Another process wrote the same key meanwhile: the bytes are the same (the export is deterministic).
      if (!fs.existsSync(path.join(finalDir, 'report.json'))) throw error;
    }
    const currentTmp = path.join(work, 'current.json');
    fs.writeFileSync(currentTmp, `${JSON.stringify({ key: name })}\n`);
    renameWithRetry(currentTmp, path.join(exportDir, 'current.json'));
    fs.rmSync(work, { recursive: true, force: true });
    prune(exportDir, name);
    return { state: 'written', key: name, dir: finalDir, report, reason: null };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/** Whether a report has a failed section or a failed check. */
export function reportProblems(report) {
  if (!report) return [];
  const out = (report.failed ?? []).map((s) => `section ${s} failed: ${report.sections?.[s]?.error ?? 'failed'}`);
  for (const c of report.checks ?? []) if (!c.ok) out.push(`check "${c.check}" failed in section ${c.section}: ${c.failures.slice(0, 10).join('; ')}${c.failures.length > 10 ? ` and ${c.failures.length - 10} more` : ''}`);
  return out;
}

// ------------------------------------------------------------------------------------------------------------
// CLI

async function main(argv) {
  const args = { force: false, check: false, json: false, out: null, failSections: '' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--force') args.force = true;
    else if (a === '--check') args.check = true;
    else if (a === '--json') args.json = true;
    else if (a === '--out') args.out = argv[++i];
    else if (a === '--fail-sections') args.failSections = argv[++i] ?? '';
    else {
      process.stderr.write(`pob-export: unknown argument ${a}\nusage: node scripts/pob-export.mjs [--force] [--check] [--json] [--out <exportDir>] [--fail-sections <a,b>]\n`);
      return 64;
    }
  }
  const exportDir = args.out ? path.resolve(args.out) : defaultExportDir(REPO);
  const print = (result, text) => {
    if (args.json) process.stdout.write(`${JSON.stringify(result)}\n`);
    else process.stdout.write(`${text}\n`);
  };
  if (args.check) {
    const s = exportStatus({ root: REPO, exportDir });
    print({ state: s.state, key: s.expected.name, current: s.current }, `export ${s.state}: expected ${s.expected.name}, current ${s.current ?? '(none)'}`);
    return s.state === 'fresh' ? 0 : 3;
  }
  const t0 = Date.now();
  const result = await generate({ root: REPO, exportDir, env: process.env, force: args.force, failSections: args.failSections });
  const problems = reportProblems(result.report);
  const ms = Date.now() - t0;
  if (result.state === 'failed') {
    print({ ...result, problems, ms }, `export failed: ${result.reason}`);
    return 1;
  }
  const lines = [`export ${result.state}: ${result.dir} (${ms} ms)`, ...problems.map((p) => `  ${p}`)];
  print({ state: result.state, key: result.key, dir: result.dir, failed: result.report?.failed ?? [], problems, ms }, lines.join('\n'));
  return problems.length > 0 ? 2 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (error) => {
      process.stderr.write(`pob-export: ${error.stack ?? error}\n`);
      process.exit(1);
    },
  );
}
