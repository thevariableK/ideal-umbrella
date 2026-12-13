#!/usr/bin/env node
// scripts/pob-reads.mjs: the ratchet on the bridge's PoB reads (D-533, C-71, amendment 17 §10 and Appendix A.6).
//
// It runs the scanner, scripts/pob-reads.lua, on every module of pob-api/ (each .lua file under it) and compares its
// counts with the committed file, tests/fixtures/pob-reads.json:
//   { "pin": "<tag>", "modules": { "<file>": { "globals": n, "_G": n } },
//     "reasons": [ { "module", "count": "globals" | "_G", "from": n, "to": n, "why": "<one line>", "commit"?: "<sha>" } ] }
// sorted (modules by path; reasons by module, then count, globals first, then from), as `--write` writes it.
//
// The file's count of a module is its `modules` entry carried up by its reasons, in order: a count's first reason goes
// from the module's entry, each next one from the one before's `to`, and every reason rises (to > from). Each of
// `globals` and `_G` is compared on its own, and must equal the scanner's:
//   - a count below the file's is a fall: the file is lowered in the same commit (`--write` does it: the count's last
//     reasons are lowered or dropped, then the module's entry);
//   - a count above the file's is a rise: it passes only with a reason entry, written in the same commit, from the file's
//     count to the new one, saying why (a new module, a port's change); `--write` never writes one. An upgrade record
//     lists the rises of its port.
// Every module of pob-api/ has a `modules` entry, and every entry a module: a new module's entry starts at 0, 0, and its
// reads are its reasons' rise; a removed module's entry goes with it (a fall).
//
// Usage: node scripts/pob-reads.mjs [--json] [--write] [--names] [--repo <dir>] [--file <ratchet.json>]
//   --repo   the repository whose pob-api/ is counted (default: this one)
//   --file   the ratchet file (default: <repo>/tests/fixtures/pob-reads.json)
//   --write  lower the file to every fall, and write it in its sorted form; rises are left, each named
//   --names  with --json, the globals each module reads, by name
// LuaJIT: $LUAJIT, else <this repository>/tools/luajit/luajit.exe when it exists (native Windows), else `luajit`.
// Exit codes: 0 the counts equal the file's; 1 a count differs, each named with its module, count, the file's and the
// scanner's figures and what to do; 2 the file is malformed or the scan failed.
//
// Exports: MODULE_ROOT, RATCHET_FILE, COUNTS, listModules(repo), scan(repo, modules, opts), expectedCounts(file),
// compare(file, counts), lowered(file, counts), formatFile(file).

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCANNER = path.join(SCRIPT_REPO, 'scripts', 'pob-reads.lua');

/** The bridge's modules: every .lua file under this folder. */
export const MODULE_ROOT = 'pob-api';
/** The committed counts, root-relative. */
export const RATCHET_FILE = 'tests/fixtures/pob-reads.json';
/** The two counts, in the file's order. */
export const COUNTS = ['globals', '_G'];

/** Every module of `<repo>/pob-api`, root-relative with forward slashes, sorted. */
export function listModules(repo) {
  const out = [];
  const walk = (dir) => {
    for (const d of fs.readdirSync(path.join(repo, dir), { withFileTypes: true })) {
      const rel = `${dir}/${d.name}`;
      if (d.isDirectory()) walk(rel);
      else if (d.isFile() && d.name.endsWith('.lua')) out.push(rel);
    }
  };
  walk(MODULE_ROOT);
  return out.sort();
}

function luajit() {
  if (process.env.LUAJIT) return process.env.LUAJIT;
  const local = path.join(SCRIPT_REPO, 'tools', 'luajit', 'luajit.exe');
  return process.platform === 'win32' && fs.existsSync(local) ? local : 'luajit';
}

/** The scanner's counts: { <module>: { globals, _G[, names] } }. Throws when it fails. */
export function scan(repo, modules, { names = false } = {}) {
  const args = [SCANNER, ...(names ? ['--names'] : []), repo.split(path.sep).join('/'), ...modules];
  const r = spawnSync(luajit(), args, { cwd: repo, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw new Error(`the scanner could not run (${luajit()}): ${r.error.message}`);
  if (r.status !== 0) throw new Error(`the scanner failed (exit ${r.status}): ${r.stderr.trim()}`);
  return JSON.parse(r.stdout).modules;
}

const isCount = (n) => Number.isInteger(n) && n >= 0;

/** The file's problems of form: [message]. */
function formProblems(file) {
  const problems = [];
  if (!file || typeof file !== 'object') return ['the file is not a JSON object'];
  if (typeof file.pin !== 'string' || !/^v\d+\.\d+\.\d+$/.test(file.pin)) problems.push('"pin" is not a release tag');
  if (!file.modules || typeof file.modules !== 'object') problems.push('"modules" is not an object');
  for (const [m, c] of Object.entries(file.modules ?? {})) {
    if (!c || !COUNTS.every((k) => isCount(c[k])) || Object.keys(c).length !== COUNTS.length) problems.push(`${m}: its entry needs exactly a count each of ${COUNTS.join(' and ')}`);
  }
  if (!Array.isArray(file.reasons)) problems.push('"reasons" is not a list');
  for (const [i, r] of (file.reasons ?? []).entries()) {
    const keys = Object.keys(r ?? {}).filter((k) => !['module', 'count', 'from', 'to', 'why', 'commit'].includes(k));
    if (typeof r?.module !== 'string' || !COUNTS.includes(r.count) || !isCount(r.from) || !isCount(r.to) || typeof r.why !== 'string' || r.why.trim() === '' || /\n/.test(r.why)) {
      problems.push(`reasons[${i}] needs a module, a count (${COUNTS.join(' or ')}), from and to, and a one-line why`);
    } else if (r.to <= r.from) {
      problems.push(`reasons[${i}] (${r.module} ${r.count}) doesn't rise: from ${r.from} to ${r.to}`);
    }
    if (r?.commit !== undefined && (typeof r.commit !== 'string' || !/^[0-9a-f]{7,40}$/.test(r.commit))) problems.push(`reasons[${i}]'s commit is not a sha`);
    if (keys.length > 0) problems.push(`reasons[${i}] has fields A.6 doesn't name: ${keys.join(', ')}`);
  }
  return problems;
}

/** The file's count of each module: its entry carried up by its reasons. {counts, problems}. */
export function expectedCounts(file) {
  const problems = formProblems(file);
  const counts = {};
  for (const [m, c] of Object.entries(file?.modules ?? {})) counts[m] = { globals: c?.globals ?? 0, _G: c?._G ?? 0 };
  for (const r of Array.isArray(file?.reasons) ? file.reasons : []) {
    if (typeof r?.module !== 'string' || !COUNTS.includes(r.count)) continue;
    if (!file.modules?.[r.module]) {
      problems.push(`a reason names ${r.module}, which has no "modules" entry (a new module's starts at 0, 0)`);
      continue;
    }
    const at = counts[r.module][r.count];
    if (r.from !== at) problems.push(`${r.module} ${r.count}: a reason rises from ${r.from}, but the file's count there is ${at}`);
    counts[r.module][r.count] = r.to;
  }
  return { counts, problems };
}

/**
 * The scanner's counts against the file's: {ok, differences: [{module, count, file, actual, change: 'rise'|'fall'}],
 * problems (the file's form), missing (modules with no entry), messages}.
 */
export function compare(file, actual) {
  const { counts, problems } = expectedCounts(file);
  const differences = [];
  const missing = [];
  const modules = [...new Set([...Object.keys(counts), ...Object.keys(actual)])].sort();
  for (const m of modules) {
    if (!counts[m]) missing.push(`${m} has no "modules" entry: a new module's is { "globals": 0, "_G": 0 } (--write adds it), and a reason for each count it reads`);
    for (const k of COUNTS) {
      const want = counts[m]?.[k] ?? 0;
      const got = actual[m]?.[k] ?? 0;
      if (got !== want) differences.push({ module: m, count: k, file: want, actual: got, change: got > want ? 'rise' : 'fall' });
    }
  }
  const messages = [
    ...problems.map((p) => `${RATCHET_FILE}: ${p}`),
    ...missing.map((p) => `${RATCHET_FILE}: ${p}`),
    ...differences.map((d) => (d.change === 'rise'
      ? `${d.module}: its ${d.count} reads rose from ${d.file} to ${d.actual}: a rise passes only with a reason in ${RATCHET_FILE}, in the same commit: ${JSON.stringify({ module: d.module, count: d.count, from: d.file, to: d.actual, why: '<one line>' })}`
      : `${d.module}: its ${d.count} reads fell from ${d.file} to ${d.actual}${actual[d.module] ? '' : ' (the module is gone)'}: lower ${RATCHET_FILE} in the same commit (node scripts/pob-reads.mjs --write)`)),
  ];
  return { ok: problems.length === 0 && missing.length === 0 && differences.length === 0, differences, problems, missing, messages };
}

/**
 * The file lowered to every fall of `actual`, a removed module's entry and reasons dropped and a new module's entry
 * added at 0, 0 (rises left as they are): a new file object.
 */
export function lowered(file, actual) {
  const next = { pin: file.pin, modules: {}, reasons: (file.reasons ?? []).map((r) => ({ ...r })) };
  for (const [m, c] of Object.entries(file.modules ?? {})) {
    if (actual[m]) next.modules[m] = { globals: c.globals, _G: c._G };
  }
  for (const m of Object.keys(actual)) next.modules[m] ??= { globals: 0, _G: 0 };
  next.reasons = next.reasons.filter((r) => actual[r.module]);
  for (const m of Object.keys(next.modules)) {
    for (const k of COUNTS) {
      const got = actual[m][k];
      const chain = next.reasons.filter((r) => r.module === m && r.count === k);
      let top = chain.length > 0 ? chain[chain.length - 1].to : next.modules[m][k];
      if (got >= top) continue;
      // Lower the last reasons first, dropping one that no longer rises, then the module's entry.
      while (chain.length > 0 && got < top) {
        const last = chain[chain.length - 1];
        if (got > last.from) {
          last.to = got;
          top = got;
        } else {
          next.reasons.splice(next.reasons.indexOf(last), 1);
          chain.pop();
          top = last.from;
        }
      }
      if (got < top) next.modules[m][k] = got;
    }
  }
  return next;
}

/** The file's sorted text: modules by path, each `globals` then `_G`; reasons by module, count, from. */
export function formatFile(file) {
  const modules = {};
  for (const m of Object.keys(file.modules ?? {}).sort()) modules[m] = { globals: file.modules[m].globals, _G: file.modules[m]._G };
  const fields = ['module', 'count', 'from', 'to', 'why', 'commit'];
  const reasons = [...(file.reasons ?? [])]
    .map((r) => Object.fromEntries(fields.filter((f) => r[f] !== undefined).map((f) => [f, r[f]])))
    .sort((a, b) => (a.module < b.module ? -1 : a.module > b.module ? 1 : 0) || COUNTS.indexOf(a.count) - COUNTS.indexOf(b.count) || a.from - b.from);
  return `${JSON.stringify({ pin: file.pin, modules, reasons }, null, 2)}\n`;
}

function main(argv) {
  let repo = SCRIPT_REPO;
  let filePath = null;
  let json = false;
  let write = false;
  let names = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') json = true;
    else if (a === '--write') write = true;
    else if (a === '--names') names = true;
    else if (a === '--repo' && argv[i + 1]) repo = path.resolve(argv[++i]);
    else if (a === '--file' && argv[i + 1]) filePath = path.resolve(argv[++i]);
    else {
      process.stderr.write(`[pob-reads] unknown argument: ${a}\nusage: node scripts/pob-reads.mjs [--json] [--write] [--names] [--repo <dir>] [--file <ratchet.json>]\n`);
      return 2;
    }
  }
  filePath ??= path.join(repo, ...RATCHET_FILE.split('/'));
  let file;
  let actual;
  try {
    file = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    actual = scan(repo, listModules(repo), { names });
  } catch (err) {
    process.stderr.write(`[pob-reads] ${err instanceof Error ? err.message : String(err)}\n`);
    return 2;
  }
  const counts = Object.fromEntries(Object.entries(actual).map(([m, c]) => [m, { globals: c.globals, _G: c._G }]));
  if (write) {
    if (formProblems(file).length === 0) {
      file = lowered(file, counts);
      fs.writeFileSync(filePath, formatFile(file));
    }
  }
  const result = compare(file, counts);
  const totals = Object.values(counts).reduce((t, c) => ({ globals: t.globals + c.globals, _G: t._G + c._G }), { globals: 0, _G: 0 });
  if (json) {
    process.stdout.write(`${JSON.stringify({ pin: file.pin, modules: actual, totals, ...result }, null, 2)}\n`);
  } else {
    for (const m of Object.keys(counts)) process.stdout.write(`${m}: globals ${counts[m].globals}, _G ${counts[m]._G}\n`);
    process.stdout.write(`total: globals ${totals.globals}, _G ${totals._G}\n`);
    for (const msg of result.messages) process.stdout.write(`${msg}\n`);
  }
  if (result.problems.length > 0) return 2;
  return result.ok ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
