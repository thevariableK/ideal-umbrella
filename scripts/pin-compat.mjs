#!/usr/bin/env node
// scripts/pin-compat.mjs: the file dialect and the compatibility check (amendment 17 §12, D-535, C-74).
//
//   node scripts/pin-compat.mjs [check] [--old <tree>] [--new <tree>] [--with-states] [--json] [--out <file>]
//   node scripts/pin-compat.mjs resave [--force] [--json]
//   node scripts/pin-compat.mjs ignored [--write [<file>]] [--against <file>] [--json]
//   node scripts/pin-compat.mjs idempotence [--json]
//   node scripts/pin-compat.mjs fingerprints [--src <PoB src>] [--json]
//
// The fixtures are every committed fixture build, `tests/fixtures/builds/*.xml`, by name.
//
// check: scripts/pin-compat.lua's `dump` on two PoB trees, the old and the new (each a checkout holding src/ and
//   runtime/, or its src/; both default to the pin's, vendor/PathOfBuilding-PoE2), and their difference by fixture and
//   loadout (Appendix A.8): the weapon set the calculation uses, each group's enabled and included-in-calc flags and
//   (U-11) its weapon set, the groups PoB sets aside (U-6: `<Skill removed="true">`, each with the source, slot and skill
//   it waits for), the config inputs present and consumed, the custom lines applied, each spec's tree version and node count, each slot's
//   item. Each difference is a judgment item. The report: { "old": {tree, pob}, "new": {tree, pob}, "fixtures": [...],
//   "items": [ { fixture, loadout?, field, old?, new?, removed?, added?, group?, spec?, slot? } ] }, and with --with-states
//   "states": { old, new }, both dumps whole (what was compared). --out <file.json> also writes <file>.txt, the lines a
//   reader gets. Exit 0 with no item, 1 with any.
//
// resave: PoB's own load and save of each fixture on the pin (the re-saves, §12), kept beside the export (Appendix A.2):
//   vendor/.pob-export/<export key>/resaves/<fixturesSha1>/, one `<fixture>.xml` per fixture PoB took and
//   `manifest.json`, { exportKey, fixturesSha1, fixtures: { <name>: { sha1, status: "ok" | "refused", error? } } }.
//   fixturesSha1 hashes each fixture's name and text (LF line endings) and the re-saver's own source, so the key moves
//   when a fixture, the export or the re-saver does. Fresh re-saves are left alone unless --force; the export is
//   regenerated first when stale (scripts/pob-export.mjs).
//
// ignored: the ignored-attribute list: every element and attribute PoB's Save functions wrote into the re-saves that our
//   readers' parser (`parsePobXml`, src/services/readBack.ts, which fileReader.ts's file parts read through) never reads.
//   An element never reached is listed alone (`PathOfBuilding2/Notes`); an attribute of a reached element as
//   `<element>@<attribute>` (`#text` the element's text). It reads the compiled reader (build/services/readBack.js: run
//   `pnpm build` first). --write writes it (default data/pob/ignored-attributes.json, the pin's committed list);
//   --against <file> prints its difference from another list (the old pin's): at an upgrade only that difference is
//   judgment. Exit 1 when --against finds a difference.
//
// idempotence: each fixture against its own re-save, both dumped on the pin. Revision 0's form, kept only as a test:
//   both sides load on one pin, so a form that pin reads differently compares equal by construction. Its known miss is
//   `slot`: a plain group's `slot` lost its weapon-set meaning on v0.25.0 while this comparison stayed empty (S-6 S1 §3,
//   S-8 K7). The check, old pin against new, is what sees such a change.
//
// fingerprints: pin-compat.lua's PoB reads (its READS entry, D-509's form) checked against a PoB tree with
//   scripts/patch-fingerprints.mjs's reader and cutter. Exit 1 when one differs.
//
// Runs as a one-shot child process (not the engine, D-59), from temporary POB_DIRECTORY, XDG_STATE_HOME and TMPDIR
// folders, cookies scrubbed. POB_CMD names the LuaJIT command (else tools/luajit/luajit.exe on Windows, else `luajit`).

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { REPO, resolveLuajit, defaultExportDir, generate as generateExport, stableStringify } from './pob-export.mjs';
import { readEntries, cutFingerprint } from './patch-fingerprints.mjs';

export { REPO };
export const LUA = path.join(REPO, 'scripts', 'pin-compat.lua');
export const DEFAULT_IGNORED = path.join(REPO, 'data', 'pob', 'ignored-attributes.json');

const sha1 = (text) => crypto.createHash('sha1').update(text).digest('hex');
const lf = (text) => text.replace(/\r\n?/g, '\n');

// ------------------------------------------------------------------------------------------------------------
// The fixtures and the re-saves' key

/** The fixture builds: every `.xml` in tests/fixtures/builds/, sorted by name, as { name, file }. */
export function fixtures(root = REPO) {
  const dir = path.join(root, 'tests', 'fixtures', 'builds');
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.xml'))
    .sort()
    .map((name) => ({ name, file: path.join(dir, name) }));
}

/** The re-saves' fixtures hash: each fixture's name and text (LF line endings), then the re-saver's source. */
export function fixturesSha1(root = REPO, list = fixtures(root)) {
  const hash = crypto.createHash('sha1');
  for (const { name, file } of list) {
    const text = lf(fs.readFileSync(file, 'utf8'));
    hash.update(`${name}\n${text.length}\n${text}\n`);
  }
  const lua = lf(fs.readFileSync(path.join(root, 'scripts', 'pin-compat.lua'), 'utf8'));
  hash.update(`scripts/pin-compat.lua\n${lua.length}\n${lua}\n`);
  return hash.digest('hex');
}

// ------------------------------------------------------------------------------------------------------------
// The child

/** A PoB tree's root (holding src/ and runtime/), from a root or its src/. */
export function treeRoot(dir) {
  const abs = path.resolve(dir);
  if (fs.existsSync(path.join(abs, 'src', 'HeadlessWrapper.lua'))) return abs;
  if (fs.existsSync(path.join(abs, 'HeadlessWrapper.lua'))) return path.dirname(abs);
  throw new Error(`${abs} is not a PoB checkout (no src/HeadlessWrapper.lua)`);
}

export const PIN_TREE = path.join(REPO, 'vendor', 'PathOfBuilding-PoE2');

/** LUA_PATH and LUA_CPATH for a PoB checkout's runtime, the bridge's list (src/pobLuaBridge.ts, childEnv). */
function luaEnv(pobRoot) {
  const api = path.join(REPO, 'pob-api');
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

/** Run pin-compat.lua `mode` over `list` ([{name, file}]) on the tree `pobRoot`, writing to `out`. Throws on failure. */
export function runLua(mode, list, out, { pobRoot = PIN_TREE, env = process.env } = {}) {
  const root = treeRoot(pobRoot);
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'pin-compat-'));
  try {
    const sub = (n) => {
      const p = path.join(temp, n);
      fs.mkdirSync(p);
      return p;
    };
    const tmp = sub('tmp');
    const listFile = path.join(temp, 'list.txt');
    fs.writeFileSync(listFile, list.map((f) => `${f.name}\t${f.file}`).join('\n') + '\n');
    const childEnv = { ...env };
    for (const k of SCRUBBED) delete childEnv[k];
    Object.assign(childEnv, {
      POB_DIRECTORY: sub('builds'),
      XDG_STATE_HOME: sub('state'),
      POB_GUIDES_DIRECTORY: sub('guides'),
      TMPDIR: tmp,
      TEMP: tmp,
      TMP: tmp,
      ...luaEnv(root),
    });
    const luajit = resolveLuajit(env, REPO);
    const r = spawnSync(luajit, [LUA, mode, listFile, out], {
      cwd: path.join(root, 'src'),
      env: childEnv,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 900000,
      maxBuffer: 64 * 1024 * 1024,
      windowsHide: true,
    });
    if (r.error) {
      if (r.error.code === 'ENOENT') throw new Error(`LuaJIT not found (${luajit}): build it with \`pnpm run setup:windows\`, or run under mise`);
      throw new Error(`pin-compat.lua could not run (${luajit}): ${r.error.message}`);
    }
    const failLine = (r.stdout ?? '').split('\n').find((l) => l.startsWith('FAIL: '));
    if (failLine) throw new Error(`pin-compat.lua failed on ${root}: ${failLine.slice(6).trim()}`);
    if (r.status !== 0) {
      const tail = (r.stderr ?? '').trim().split('\n').slice(-15).join('\n');
      throw new Error(`pin-compat.lua exited ${r.status ?? r.signal} on ${root}${tail ? `: ${tail}` : ''}`);
    }
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

/** The state dump of `list` on the tree `pobRoot`: { pob, fixtures: { <name>: { load, loadouts?, error? } } }. */
export function dump(list, { pobRoot = PIN_TREE, env = process.env } = {}) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'pin-compat-dump-'));
  try {
    const out = path.join(temp, 'dump.json');
    runLua('dump', list, out, { pobRoot, env });
    return JSON.parse(fs.readFileSync(out, 'utf8'));
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

// ------------------------------------------------------------------------------------------------------------
// The difference

const show = (v) => (typeof v === 'string' ? v : JSON.stringify(v));

/** Multiset difference of two string lists: what `a` has that `b` lacks, in `a`'s order. */
function minus(a, b) {
  const left = new Map();
  for (const x of b) left.set(x, (left.get(x) ?? 0) + 1);
  const out = [];
  for (const x of a) {
    const n = left.get(x) ?? 0;
    if (n > 0) left.set(x, n - 1);
    else out.push(x);
  }
  return out;
}

const groupKey = (g) => `${g.label}\u0000${g.source ?? ''}`;
const groupName = (g) => (g.source ? `${g.label} [${g.source}]` : g.label);

/** The items of one loadout's two states. */
function diffState(fixture, loadout, a, b) {
  const items = [];
  const at = { fixture, loadout };
  if (a.error !== undefined || b.error !== undefined) {
    if (a.error !== b.error) items.push({ ...at, field: 'error', old: a.error ?? null, new: b.error ?? null });
    return items;
  }
  if (a.weaponSet !== b.weaponSet) items.push({ ...at, field: 'weaponSet', old: a.weaponSet ?? null, new: b.weaponSet ?? null });

  // Groups: matched in order by label and source; a matched group's flags compared; the rest removed or added.
  const bLeft = [...(b.groups ?? [])];
  const removed = [];
  for (const g of a.groups ?? []) {
    const i = bLeft.findIndex((h) => groupKey(h) === groupKey(g));
    if (i < 0) {
      removed.push(g);
      continue;
    }
    const [h] = bLeft.splice(i, 1);
    // U-11: a group's weapon set, compared when both dumps give it (a dump from before it was read has none).
    const sets = g.weaponSet !== undefined && h.weaponSet !== undefined;
    if (g.enabled !== h.enabled || g.includedInCalc !== h.includedInCalc || (sets && g.weaponSet !== h.weaponSet)) {
      items.push({
        ...at,
        field: 'groups',
        group: groupName(g),
        old: { enabled: g.enabled, includedInCalc: g.includedInCalc, ...(sets ? { weaponSet: g.weaponSet } : {}) },
        new: { enabled: h.enabled, includedInCalc: h.includedInCalc, ...(sets ? { weaponSet: h.weaponSet } : {}) },
      });
    }
  }
  if (removed.length > 0 || bLeft.length > 0) {
    const flags = (g) => `${groupName(g)} (${g.enabled ? 'enabled' : 'disabled'}, ${g.includedInCalc ? 'included' : 'not included'})`;
    items.push({ ...at, field: 'groups', removed: removed.map(flags), added: bLeft.map(flags) });
  }

  // U-6: a dump from before removedGroups was read has none, which compares as none set aside.
  for (const field of ['removedGroups', 'configPresent', 'configConsumed', 'customLines']) {
    const x = a[field] ?? [];
    const y = b[field] ?? [];
    const removedL = minus(x, y);
    const addedL = minus(y, x);
    if (removedL.length > 0 || addedL.length > 0) items.push({ ...at, field, removed: removedL, added: addedL });
  }

  const specsA = a.specs ?? [];
  const specsB = b.specs ?? [];
  for (let i = 0; i < Math.max(specsA.length, specsB.length); i++) {
    const s = specsA[i] ?? null;
    const t = specsB[i] ?? null;
    if (stableStringify(s) !== stableStringify(t)) items.push({ ...at, field: 'specs', spec: i + 1, old: s, new: t });
  }

  const slotsA = a.slots ?? {};
  const slotsB = b.slots ?? {};
  for (const slot of [...new Set([...Object.keys(slotsA), ...Object.keys(slotsB)])].sort()) {
    const x = slot in slotsA ? slotsA[slot] : undefined;
    const y = slot in slotsB ? slotsB[slot] : undefined;
    if (x !== y) items.push({ ...at, field: 'slots', slot, old: x === undefined ? '(empty)' : x, new: y === undefined ? '(empty)' : y });
  }
  return items;
}

/** The judgment items between two dumps, by fixture and loadout. `rename(name)` maps `b`'s fixture names to `a`'s. */
export function diffDumps(a, b, names = [...new Set([...Object.keys(a.fixtures), ...Object.keys(b.fixtures)])].sort(), counterpart = (n) => n) {
  const items = [];
  for (const fixture of names) {
    const x = a.fixtures[fixture];
    const y = b.fixtures[counterpart(fixture)];
    if (!x || !y) {
      items.push({ fixture, field: 'fixture', old: x ? 'present' : 'absent', new: y ? 'present' : 'absent' });
      continue;
    }
    if (x.load !== y.load) items.push({ fixture, field: 'load', old: x.load, new: y.load });
    if ((x.error ?? null) !== (y.error ?? null)) items.push({ fixture, field: 'error', old: x.error ?? null, new: y.error ?? null });
    const la = x.loadouts ?? {};
    const lb = y.loadouts ?? {};
    for (const loadout of [...new Set([...Object.keys(la), ...Object.keys(lb)])]) {
      if (!(loadout in la) || !(loadout in lb)) {
        items.push({ fixture, loadout, field: 'loadout', old: loadout in la ? 'present' : 'absent', new: loadout in lb ? 'present' : 'absent' });
        continue;
      }
      items.push(...diffState(fixture, loadout, la[loadout], lb[loadout]));
    }
  }
  return items;
}

/** One line per item, for a reader. */
export function itemLine(item) {
  const where = [item.fixture, item.loadout].filter((x) => x !== undefined).join(' | ');
  const what = item.group ? `${item.field} "${item.group}"` : item.spec ? `${item.field} #${item.spec}` : item.slot ? `${item.field} ${item.slot}` : item.field;
  if (item.removed || item.added) {
    const parts = [];
    if (item.removed?.length) parts.push(`removed ${item.removed.map(show).join('; ')}`);
    if (item.added?.length) parts.push(`added ${item.added.map(show).join('; ')}`);
    return `${where} | ${what}: ${parts.join(' / ')}`;
  }
  return `${where} | ${what}: ${show(item.old)} -> ${show(item.new)}`;
}

/** The compatibility check: the fixtures dumped on the old and new trees, and their difference. */
export function check({ oldTree = PIN_TREE, newTree = PIN_TREE, root = REPO, env = process.env, withStates = false } = {}) {
  const list = fixtures(root);
  // A tree other than the pin is named by its folder only: a report is kept, and a staging path is machine-specific.
  const label = (t) => (path.resolve(t) === path.resolve(PIN_TREE) ? 'vendor/PathOfBuilding-PoE2 (the pin)' : `a staged tree, .../${path.basename(treeRoot(t))}`);
  const a = dump(list, { pobRoot: oldTree, env });
  const b = dump(list, { pobRoot: newTree, env });
  const items = diffDumps(a, b, list.map((f) => f.name));
  const report = { old: { tree: label(oldTree), pob: a.pob }, new: { tree: label(newTree), pob: b.pob }, fixtures: list.map((f) => f.name), items };
  return withStates ? { ...report, states: { old: a, new: b } } : report;
}

// ------------------------------------------------------------------------------------------------------------
// The re-saves

/** The current export's folder (generated when stale or missing). Throws when it can't be. */
async function exportFolder(root, env) {
  const r = await generateExport({ root, exportDir: defaultExportDir(root), env });
  if (r.state === 'failed') throw new Error(`the PoB data export could not be generated: ${r.reason}`);
  return { dir: r.dir, key: r.key };
}

/** Where the pin's re-saves live: { dir, exportKey, fixturesSha1 }. */
export async function resaveLocation({ root = REPO, env = process.env } = {}) {
  const { dir, key } = await exportFolder(root, env);
  const hash = fixturesSha1(root);
  return { dir: path.join(dir, 'resaves', hash), exportKey: key, fixturesSha1: hash };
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

/**
 * The pin's re-saves, written when missing (or always, with `force`): { state: 'fresh' | 'written', dir, manifest }.
 * Other keys' folders under resaves/ are removed.
 */
export async function resave({ root = REPO, env = process.env, force = false } = {}) {
  const loc = await resaveLocation({ root, env });
  const manifestFile = path.join(loc.dir, 'manifest.json');
  if (!force && fs.existsSync(manifestFile)) {
    return { state: 'fresh', dir: loc.dir, manifest: JSON.parse(fs.readFileSync(manifestFile, 'utf8')) };
  }
  const parent = path.dirname(loc.dir);
  fs.mkdirSync(parent, { recursive: true });
  const work = path.join(parent, `.tmp-${process.pid}-${crypto.randomBytes(4).toString('hex')}`);
  fs.mkdirSync(work);
  try {
    const list = fixtures(root);
    runLua('resave', list, work, { env });
    const status = JSON.parse(fs.readFileSync(path.join(work, 'status.json'), 'utf8'));
    fs.rmSync(path.join(work, 'status.json'));
    const entries = {};
    for (const { name, file } of list) {
      const s = status[name] ?? { status: 'refused', error: 'pin-compat.lua reported nothing for it' };
      entries[name] = { sha1: sha1(lf(fs.readFileSync(file, 'utf8'))), status: s.status, ...(s.error ? { error: s.error } : {}) };
    }
    const manifest = { exportKey: loc.exportKey, fixturesSha1: loc.fixturesSha1, fixtures: entries };
    fs.writeFileSync(path.join(work, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    // Another process may have written the same key meanwhile: without --force its re-saves stand (a reader may be on
    // them); the re-save is PoB's, the same either way.
    if (!force && fs.existsSync(manifestFile)) {
      return { state: 'fresh', dir: loc.dir, manifest: JSON.parse(fs.readFileSync(manifestFile, 'utf8')) };
    }
    if (fs.existsSync(loc.dir)) fs.rmSync(loc.dir, { recursive: true, force: true });
    try {
      renameWithRetry(work, loc.dir);
    } catch (error) {
      if (!fs.existsSync(manifestFile)) throw error;
    }
    for (const entry of fs.readdirSync(parent)) {
      if (entry === path.basename(loc.dir)) continue;
      const p = path.join(parent, entry);
      if (entry.startsWith('.tmp-') && Date.now() - fs.statSync(p).mtimeMs < 3600_000) continue;
      fs.rmSync(p, { recursive: true, force: true });
    }
    return { state: 'written', dir: loc.dir, manifest };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

// ------------------------------------------------------------------------------------------------------------
// The ignored-attribute list

/**
 * Every element path and `<path>@<attribute>` of a document parsed with attributes prefixed `@_` (so an attribute and a
 * child element holding only text are told apart); `#text` names an element's text.
 */
function written(node, at, out) {
  if (Array.isArray(node)) {
    for (const n of node) written(n, at, out);
    return;
  }
  out.elements.add(at);
  if (node === null || typeof node !== 'object') {
    if (String(node ?? '').trim() !== '') out.attributes.add(`${at}@#text`);
    return;
  }
  for (const [k, v] of Object.entries(node)) {
    if (k.startsWith('@_')) out.attributes.add(`${at}@${k.slice(2)}`);
    else if (k === '#text') {
      if (String(v).trim() !== '') out.attributes.add(`${at}@#text`);
    } else written(v, `${at}/${k}`, out);
  }
}

/** A parsed document wrapped so every element reached and every attribute read is recorded in `seen`. */
function tracked(node, at, seen) {
  if (node === null || typeof node !== 'object') return node;
  return new Proxy(node, {
    get(target, key, receiver) {
      const v = Reflect.get(target, key, receiver);
      if (typeof key !== 'string' || !Object.prototype.hasOwnProperty.call(target, key)) return v;
      if (Array.isArray(target)) return tracked(v, at, seen);
      if (v !== null && typeof v === 'object') {
        seen.elements.add(`${at}/${key}`);
        return tracked(v, `${at}/${key}`, seen);
      }
      seen.attributes.add(`${at}@${key}`);
      return v;
    },
  });
}

/** The ignored-attribute list of `xmls` (texts PoB saved) against the compiled reader in build/. */
export async function ignoredAttributes(xmls, { root = REPO } = {}) {
  const readBackJs = path.join(root, 'build', 'services', 'readBack.js');
  if (!fs.existsSync(readBackJs)) throw new Error(`${readBackJs} is missing: run \`pnpm build\` first`);
  const { XMLParser } = await import('fast-xml-parser');
  const { parsePobXml, loadoutsOf } = await import(pathToFileURL(readBackJs).href);
  const all = { elements: new Set(), attributes: new Set() };
  const seen = { elements: new Set(), attributes: new Set() };
  const parse = XMLParser.prototype.parse;
  try {
    for (const xml of xmls) {
      const plain = new XMLParser({ ignoreAttributes: false, ignoreDeclaration: true, attributeNamePrefix: '@_', parseAttributeValue: false, parseTagValue: false, trimValues: false }).parse(xml);
      for (const [k, v] of Object.entries(plain)) if (!k.startsWith('?') && !k.startsWith('@_') && k !== '#text') written(v, k, all);
      XMLParser.prototype.parse = function trackedParse(...args) {
        const doc = parse.apply(this, args);
        return new Proxy(doc, {
          get(target, key, receiver) {
            const v = Reflect.get(target, key, receiver);
            if (typeof key !== 'string' || !Object.prototype.hasOwnProperty.call(target, key)) return v;
            if (v !== null && typeof v === 'object') {
              seen.elements.add(key);
              return tracked(v, key, seen);
            }
            return v;
          },
        });
      };
      loadoutsOf(parsePobXml(xml));
      XMLParser.prototype.parse = parse;
    }
  } finally {
    XMLParser.prototype.parse = parse;
  }
  // The reader's parse doesn't prefix attributes, so reading a child element that holds only text looks like reading an
  // attribute of its parent: it reached that element and its text.
  for (const a of [...seen.attributes]) {
    const at = a.slice(0, a.indexOf('@'));
    const key = a.slice(a.indexOf('@') + 1);
    if (key !== '#text' && !all.attributes.has(a) && all.elements.has(`${at}/${key}`)) {
      seen.elements.add(`${at}/${key}`);
      seen.attributes.add(`${at}/${key}@#text`);
    }
  }
  // An element never reached is listed alone; its attributes and children are not.
  const unreached = [...all.elements].filter((e) => !seen.elements.has(e)).sort();
  const top = unreached.filter((e) => !unreached.some((u) => u !== e && e.startsWith(`${u}/`)));
  const under = (p) => top.some((u) => p === u || p.startsWith(`${u}/`) || p.startsWith(`${u}@`));
  const attrs = [...all.attributes].filter((a) => !seen.attributes.has(a) && !under(a.slice(0, a.indexOf('@')))).sort();
  return [...top, ...attrs].sort();
}

/** The ignored-attribute list of the pin's re-saves, as written to data/pob/ignored-attributes.json. */
export async function ignoredList({ root = REPO, env = process.env } = {}) {
  const r = await resave({ root, env });
  const xmls = Object.entries(r.manifest.fixtures)
    .filter(([, f]) => f.status === 'ok')
    .map(([name]) => fs.readFileSync(path.join(r.dir, name), 'utf8'));
  const pin = JSON.parse(fs.readFileSync(path.join(root, 'pob-pin.json'), 'utf8'));
  return {
    about: 'Every element and attribute PoB\'s Save functions wrote into the re-saves of tests/fixtures/builds/ that our readers (parsePobXml, src/services/readBack.ts) never read (amendment 17 §12, D-535). Written by `node scripts/pin-compat.mjs ignored --write`; at an upgrade only its difference from the old pin\'s list is judgment.',
    pin: { tag: pin.tag, commit: pin.commit },
    ignored: await ignoredAttributes(xmls, { root }),
  };
}

/** The difference of two lists: { removed: [in a only], added: [in b only] }. */
export function diffIgnored(a, b) {
  const x = new Set(a.ignored ?? a);
  const y = new Set(b.ignored ?? b);
  return { removed: [...x].filter((e) => !y.has(e)).sort(), added: [...y].filter((e) => !x.has(e)).sort() };
}

// ------------------------------------------------------------------------------------------------------------
// The idempotence test's comparison

/** Each fixture against its re-save, both dumped on the pin: { items, refused: [names PoB didn't take] }. */
export async function idempotence({ root = REPO, env = process.env } = {}) {
  const r = await resave({ root, env });
  const ok = Object.entries(r.manifest.fixtures).filter(([, f]) => f.status === 'ok').map(([name]) => name);
  const list = fixtures(root).filter((f) => ok.includes(f.name));
  const SUFFIX = ' (re-save)';
  const both = [...list, ...list.map((f) => ({ name: f.name + SUFFIX, file: path.join(r.dir, f.name) }))];
  const d = dump(both, { env });
  const items = diffDumps(d, d, list.map((f) => f.name), (n) => n + SUFFIX);
  const refused = Object.entries(r.manifest.fixtures).filter(([, f]) => f.status !== 'ok').map(([name, f]) => ({ name, error: f.error }));
  return { dir: r.dir, fixtures: list.map((f) => f.name), refused, items };
}

// ------------------------------------------------------------------------------------------------------------
// The fingerprints

/** pin-compat.lua's READS fingerprints against `src`: { entries, failures }. */
export function checkFingerprints({ root = REPO, src = path.join(PIN_TREE, 'src') } = {}) {
  const module = 'scripts/pin-compat.lua';
  const entries = readEntries(fs.readFileSync(path.join(root, module), 'utf8'), module);
  const failures = [];
  const out = entries.map((entry) => ({
    ...entry,
    fingerprints: (entry.fingerprints ?? []).map((fp) => {
      const cut = cutFingerprint(src, fp);
      const anchor = fp.func ?? fp.line ?? `${fp.from} .. ${fp.to}`;
      const problem = cut.problem ?? (cut.sha1 === fp.sha1 ? null : `the code changed (sha1 ${fp.sha1 || '(none)'} recorded, ${cut.sha1} here, lines ${cut.at[0]}-${cut.at[1]})`);
      if (problem) failures.push(`${entry.pg} (${module}): ${fp.file}, ${anchor}: ${problem}`);
      return { ...fp, form: cut.form, at: cut.at ?? null, actual: cut.sha1 ?? null, ok: !problem, problem };
    }),
  }));
  return { src, entries: out, failures };
}

// ------------------------------------------------------------------------------------------------------------
// CLI

function usage(msg) {
  process.stderr.write(`pin-compat: ${msg}\nusage: node scripts/pin-compat.mjs [check] [--old <tree>] [--new <tree>] [--with-states] [--json] [--out <file>]\n` +
    '       node scripts/pin-compat.mjs resave [--force] [--json]\n' +
    '       node scripts/pin-compat.mjs ignored [--write [<file>]] [--against <file>] [--json]\n' +
    '       node scripts/pin-compat.mjs idempotence [--json]\n' +
    '       node scripts/pin-compat.mjs fingerprints [--src <PoB src>] [--json]\n');
  return 64;
}

async function main(argv) {
  const command = argv[0] && !argv[0].startsWith('--') ? argv.shift() : 'check';
  const args = { json: false, force: false, withStates: false, out: null, old: null, new: null, write: null, against: null, src: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') args.json = true;
    else if (a === '--force') args.force = true;
    else if (a === '--with-states') args.withStates = true;
    else if (['--out', '--old', '--new', '--against', '--src'].includes(a)) {
      if (!argv[i + 1]) return usage(`${a} needs a value`);
      args[a.slice(2)] = path.resolve(argv[++i]);
    } else if (a === '--write') args.write = argv[i + 1] && !argv[i + 1].startsWith('--') ? path.resolve(argv[++i]) : DEFAULT_IGNORED;
    else return usage(`unknown argument ${a}`);
  }
  const print = (json, text) => process.stdout.write(args.json ? `${JSON.stringify(json, null, 2)}\n` : `${text}\n`);

  if (command === 'check') {
    const report = check({ oldTree: args.old ?? PIN_TREE, newTree: args.new ?? PIN_TREE, withStates: args.withStates });
    const text = [
      `old: ${report.old.tree} (PoB ${report.old.pob})`,
      `new: ${report.new.tree} (PoB ${report.new.pob})`,
      `fixtures: ${report.fixtures.length}; judgment items: ${report.items.length}`,
      ...report.items.map(itemLine),
    ].join('\n');
    if (args.out) {
      fs.writeFileSync(args.out, `${JSON.stringify(report, null, 2)}\n`);
      fs.writeFileSync(args.out.replace(/\.json$/i, '') + '.txt', `${text}\n`);
    }
    print(report, text);
    return report.items.length === 0 ? 0 : 1;
  }
  if (command === 'resave') {
    const r = await resave({ force: args.force });
    const refused = Object.entries(r.manifest.fixtures).filter(([, f]) => f.status !== 'ok');
    print(r, [`re-saves ${r.state}: ${r.dir}`, ...refused.map(([n, f]) => `  refused ${n}: ${f.error}`)].join('\n'));
    return 0;
  }
  if (command === 'ignored') {
    const list = await ignoredList();
    if (args.write) fs.writeFileSync(args.write, `${JSON.stringify(list, null, 2)}\n`);
    if (args.against) {
      const other = JSON.parse(fs.readFileSync(args.against, 'utf8'));
      const d = diffIgnored(other, list);
      print({ against: args.against, ...d }, [
        `ignored-attribute list against ${args.against}: ${d.removed.length} no longer written or now read, ${d.added.length} new`,
        ...d.removed.map((e) => `  - ${e}`),
        ...d.added.map((e) => `  + ${e}`),
      ].join('\n'));
      return d.removed.length + d.added.length === 0 ? 0 : 1;
    }
    print(list, [`ignored-attribute list (${list.ignored.length})${args.write ? `, written to ${args.write}` : ''}:`, ...list.ignored.map((e) => `  ${e}`)].join('\n'));
    return 0;
  }
  if (command === 'idempotence') {
    const r = await idempotence();
    print(r, [`each fixture against its re-save on the pin: ${r.items.length} difference(s) over ${r.fixtures.length} fixtures`, ...r.items.map(itemLine),
      ...r.refused.map((f) => `refused by PoB's load: ${f.name}: ${f.error}`)].join('\n'));
    return r.items.length === 0 ? 0 : 1;
  }
  if (command === 'fingerprints') {
    const r = checkFingerprints(args.src ? { src: args.src } : {});
    print(r, [...r.entries.flatMap((e) => e.fingerprints.map((fp) => `${fp.ok ? 'ok     ' : 'CHANGED'} ${fp.file}: ${fp.func ?? fp.line ?? fp.from}${fp.actual ? ` (${fp.actual})` : ''}`)), ...r.failures].join('\n'));
    return r.failures.length === 0 ? 0 : 1;
  }
  return usage(`unknown command ${command}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (error) => {
      process.stderr.write(`pin-compat: ${error.stack ?? error}\n`);
      process.exit(2);
    },
  );
}
