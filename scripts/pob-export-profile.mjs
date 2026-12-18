#!/usr/bin/env node
// scripts/pob-export-profile.mjs: the export's shape checks, the vocabulary inventory, the committed profile and the
// vocabulary diff (amendment 17 §6, D-529, C-67, Appendix A.3).
//
//   node scripts/pob-export-profile.mjs [--write] [--out <exportDir>]   the profile of the current export, compared with
//                                                                       data/pob/export-profile.json (--write writes it)
//   node scripts/pob-export-profile.mjs diff <old.json> <new.json>      two profiles' differences, a removed name listed
//                                                                       with where the repository uses it
//   node scripts/pob-export-profile.mjs inventory                       the vocabulary inventory, as JSON
//
// The vocabulary inventory lists what the repository consumes of PoB's names, each with the files that use it:
// - output keys: the bridge's default stat fields (pob-api/API/BuildOps.lua), the offence fields (luaHandlers.ts) and
//   the judge's (src/advice/judge.ts);
// - config vars, in two groups: those the bridge writes (Compile.lua's and NodePower.lua's writes, and the options the
//   TypeScript hands it: set_enemy_stats', the reference hits', the boss scenario's), and those named in fixtures,
//   baselines and plans (every plan.json's config, data/config-baseline.json, data/monsters/monster-mods.md), but the
//   bridge's own names (`customMods`, BuildOps' CUSTOM_MODS: a config set's custom modifier blocks since PoB 0.24);
// - base names: every plan's item texts, the league overlays' uniques, the socket table's named bases (v1.ts);
// - gem names: every plan's gems.
// The profile's vocabulary is each list's names that the export has, so a name PoB drops leaves it, and the diff of two
// profiles lists it as removed, with where we use it.
//
// The shape checks, run on every export (scripts/pob-export.mjs), each failure naming its section:
// - "base names resolve" (bases): every base name the repository uses resolves through the name index, but the
//   fixtures' stand-ins (STAND_IN_BASES, each with its reason);
// - "bridge config vars exist" (config-options): every config var the bridge writes exists;
// - "fixture config vars exist" (config-options): every config var named in fixtures, baselines and plans exists;
// - "overlay socketable fields exist" (socketables): every field the league overlay writes into a rune entry
//   (pob-api/API/Overlay.lua) is a field PoB's own entries carry.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PROFILE = path.join('data', 'pob', 'export-profile.json');

const posix = (p) => p.split(path.sep).join('/');

// ------------------------------------------------------------------------------------------------------------
// The export

/** An export folder's sections, parsed: { report, sections: { <name>: <value> } } (a failed section is absent). */
export function readExport(dir) {
  const report = fs.existsSync(path.join(dir, 'report.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'report.json'), 'utf8')) : null;
  const sections = {};
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith('.json') || file === 'report.json' || file === 'key.json') continue;
    sections[file.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
  }
  return { report, sections };
}

// ------------------------------------------------------------------------------------------------------------
// The inventory

/** The text after `start` up to its matching close bracket (the bracket `start` ends with), quotes respected. */
function blockAfter(text, start) {
  const m = start.exec(text);
  if (!m) return null;
  const open = text[m.index + m[0].length - 1];
  const close = { '{': '}', '[': ']', '(': ')' }[open];
  let depth = 1;
  let i = m.index + m[0].length;
  const begin = i;
  while (i < text.length && depth > 0) {
    const c = text[i];
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < text.length && text[j] !== c && text[j] !== '\n') j += text[j] === '\\' ? 2 : 1;
      i = j + 1;
      continue;
    }
    if (c === open) depth++;
    else if (c === close) depth--;
    i++;
  }
  return text.slice(begin, i - 1);
}

const literalsIn = (text) => [...(text ?? '').matchAll(/(["'])((?:(?!\1)[^\\\n]|\\.)*)\1/g)].map((m) => m[2]);

function walk(dir, name, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== 'node_modules') walk(p, name, out);
    } else if (e.name === name) out.push(p);
  }
  return out;
}

/** Where plans live in the repository: every plan.json under these folders. */
const PLAN_ROOTS = ['tests/fixtures', 'data', 'skills'];

/** The base line of an item's text as PoB's ParseRaw reads it (src/services/fileReader.ts, readItem and matchBase). */
export function itemBaseOf(text) {
  const lines = String(text).split('\n').map((l) => l.trim()).filter((l) => l !== '');
  const rarityLine = /^Rarity: (.+)$/i.exec(lines[0] ?? '');
  const rarity = (rarityLine?.[1] ?? '').trim().toUpperCase();
  const body = rarityLine ? lines.slice(1) : lines;
  const twoLine = rarity === 'RARE' || rarity === 'UNIQUE' || rarity === 'RELIC';
  if (twoLine) return { name: body[1] ?? '', match: 'exact' };
  return { name: body[0] ?? '', match: 'within' };
}

/**
 * The vocabulary inventory: { outputKeys, configVars: { bridge, fixtures }, baseNames, gemNames }, each a map
 * name -> { files: [<repository path>…] } (base names also carry `match`: "exact", or "within" for a normal or magic
 * item's name, which holds its base).
 */
export function collectInventory(root = REPO) {
  const inv = { outputKeys: new Map(), configVars: { bridge: new Map(), fixtures: new Map() }, baseNames: new Map(), gemNames: new Map() };
  const add = (map, name, file, extra = {}) => {
    if (typeof name !== 'string' || name === '') return;
    const e = map.get(name) ?? { files: new Set(), ...extra };
    e.files.add(posix(file));
    map.set(name, e);
  };
  const read = (rel) => {
    const p = path.join(root, rel);
    return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
  };

  // Output keys.
  {
    const rel = 'pob-api/API/BuildOps.lua';
    for (const k of literalsIn(blockAfter(read(rel), /M\.DEFAULT_STAT_FIELDS\s*=\s*\{/))) add(inv.outputKeys, k, rel);
    const lua = 'src/handlers/luaHandlers.ts';
    for (const k of literalsIn(blockAfter(read(lua), /OFFENSE_STAT_FIELDS\s*:[^=]*=\s*\[/))) add(inv.outputKeys, k, lua);
    const judge = 'src/advice/judge.ts';
    for (const k of literalsIn(blockAfter(read(judge), /JUDGE_STAT_FIELDS\s*:[^=]*=\s*\[/))) add(inv.outputKeys, k, judge);
  }

  // The bridge's own config names, which are no PoB config var (U-3 of the PoB2 pin v0.24.0): `customMods`, a config set's
  // custom modifiers, PoB's text option until 0.24 and since then its custom modifier blocks, which BuildOps reads and
  // writes under that name (its CUSTOM_MODS). A plan's `config.file.customMods`, or a version-1 plan's entry for it,
  // names those blocks, so neither list takes it.
  const own = new Set([...read('pob-api/API/BuildOps.lua').matchAll(/^local CUSTOM_MODS = '(\w+)'/gm)].map((m) => m[1]));
  const addVar = (map, name, file) => {
    if (!own.has(name)) add(map, name, file);
  };

  // Config vars the bridge writes.
  {
    const bridge = inv.configVars.bridge;
    const compile = 'pob-api/API/Compile.lua';
    const c = read(compile);
    for (const k of literalsIn(blockAfter(c, /^local RESIST_OPTIONS = \{/m))) add(bridge, k, compile);
    for (const m of (blockAfter(c, /^local CONDITIONED = \{/m) ?? '').matchAll(/(\w+)\s*=/g)) add(bridge, m[1], compile);
    for (const m of c.matchAll(/with_config\('[^']*', \{([^}]*)\}/g)) for (const k of m[1].matchAll(/(\w+)\s*=/g)) add(bridge, k[1], compile);
    const nodePower = 'pob-api/API/NodePower.lua';
    for (const m of read(nodePower).matchAll(/(?<![.\w])input\.(\w+)\s*=(?!=)/g)) add(bridge, m[1], nodePower);
    const enemy = 'src/handlers/configHandlers.ts';
    for (const m of (blockAfter(read(enemy), /const ENEMY_FIELDS = \[/) ?? '').matchAll(/key: '(\w+)'/g)) add(bridge, m[1], enemy);
    const compiler = 'src/plan/compiler.ts';
    for (const m of (blockAfter(read(compiler), /REFERENCE_HITS\s*:[^=]*=\s*\[/) ?? '').matchAll(/option: '(\w+)'/g)) add(bridge, m[1], compiler);
    const v2 = 'src/plan/checks/v2.ts';
    const v2t = read(v2);
    for (const k of literalsIn(blockAfter(v2t, /BOSS_SCENARIO_OPTIONS\s*:[^=]*=\s*\[/))) add(bridge, k, v2);
    for (const m of v2t.matchAll(/^const (?:ENEMY_LEVEL|ENEMY_IS_BOSS) = '(\w+)'/gm)) add(bridge, m[1], v2);
  }

  // Config vars in baselines and data.
  {
    const fixtures = inv.configVars.fixtures;
    const baseline = 'data/config-baseline.json';
    const b = read(baseline);
    if (b) for (const k of Object.keys(JSON.parse(b).options ?? {})) add(fixtures, k, baseline);
    const monsters = 'data/monsters/monster-mods.md';
    for (const m of read(monsters).matchAll(/^- Config: (\w+) \(/gm)) add(fixtures, m[1], monsters);
  }

  // Plans: config vars, base names, gem names.
  {
    const plans = PLAN_ROOTS.flatMap((r) => walk(path.join(root, r), 'plan.json')).sort();
    for (const file of plans) {
      const rel = path.relative(root, file);
      let plan;
      try {
        plan = JSON.parse(fs.readFileSync(file, 'utf8'));
      } catch {
        continue;
      }
      for (const st of Array.isArray(plan?.stages) ? plan.stages : []) {
        const cfg = st?.config ?? {};
        if (cfg.file && typeof cfg.file === 'object') for (const k of Object.keys(cfg.file)) addVar(inv.configVars.fixtures, k, rel);
        for (const e of [...(Array.isArray(cfg.earned) ? cfg.earned : []), ...(Array.isArray(cfg.scenario) ? cfg.scenario : [])]) addVar(inv.configVars.fixtures, e?.option, rel);
        const items = st?.items ?? {};
        for (const it of [...(Array.isArray(items.slots) ? items.slots : []), ...(Array.isArray(items.treeJewels) ? items.treeJewels : [])]) {
          if (typeof it?.text !== 'string') continue;
          const b = itemBaseOf(it.text);
          add(inv.baseNames, b.name, rel, { match: b.match });
        }
        for (const g of Array.isArray(st?.skills?.groups) ? st.skills.groups : []) {
          for (const gem of Array.isArray(g?.gems) ? g.gems : []) add(inv.gemNames, gem?.name, rel);
        }
      }
    }
  }

  // Base names: the league overlays' uniques and the socket table's named bases.
  {
    const leagueDir = path.join(root, 'data', 'league');
    for (const f of fs.existsSync(leagueDir) ? fs.readdirSync(leagueDir).filter((n) => n.endsWith('.overlay.json')).sort() : []) {
      const rel = `data/league/${f}`;
      const o = JSON.parse(read(rel));
      for (const u of Array.isArray(o.uniques) ? o.uniques : []) add(inv.baseNames, u?.base, rel, { match: 'exact' });
    }
    const v1 = 'src/plan/checks/v1.ts';
    for (const m of (blockAfter(read(v1), /SOCKET_BASE_FACTS\s*:[^=]*=\s*\{/) ?? '').matchAll(/'([^']+)':/g)) add(inv.baseNames, m[1], v1, { match: 'exact' });
  }
  return inv;
}

/** The inventory as plain JSON: { <category>: { <name>: [<file>…] } }, sorted. */
export function inventoryJson(inv) {
  const plain = (map) => Object.fromEntries([...map.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => [k, [...v.files].sort()]));
  return {
    outputKeys: plain(inv.outputKeys),
    configVars: { bridge: plain(inv.configVars.bridge), fixtures: plain(inv.configVars.fixtures) },
    baseNames: plain(inv.baseNames),
    gemNames: plain(inv.gemNames),
  };
}

/** Where the repository uses each name, by vocabulary list: { outputKeys: Map, configVars: Map, baseNames: Map, gemNames: Map }. */
function usage(inv) {
  const merge = (...maps) => {
    const out = new Map();
    for (const m of maps) for (const [k, v] of m) out.set(k, new Set([...(out.get(k) ?? []), ...v.files]));
    return out;
  };
  return {
    outputKeys: merge(inv.outputKeys),
    configVars: merge(inv.configVars.bridge, inv.configVars.fixtures),
    baseNames: merge(inv.baseNames),
    gemNames: merge(inv.gemNames),
  };
}

// ------------------------------------------------------------------------------------------------------------
// The shape checks

/**
 * The base name PoB would look up for a name as written (ParseRaw's "Superior ", and a " (…)" suffix an older PoB saved).
 * U-4 (the v0.26.0 upgrade): an old name of a base PoB renamed (the export's `renamed`) resolves to its new name, as
 * PoB's index lists it.
 */
function resolveBase(name, match, byName, renamed = {}) {
  const has = (b) => Boolean(byName[b]) || Object.prototype.hasOwnProperty.call(renamed, b);
  const named = (b) => (byName[b] ? b : renamed[b]);
  if (has(name)) return named(name);
  if (match === 'within') {
    let best = null;
    for (const base of [...Object.keys(byName), ...Object.keys(renamed)]) if (name.includes(base) && (best === null || base.length > best.length)) best = base;
    if (best !== null) return named(best);
  }
  const stripped = name.replace(/^Superior /, '');
  if (has(stripped)) return named(stripped);
  const unsuffixed = stripped.replace(/ \(.+\)$/, '');
  return has(unsuffixed) ? named(unsuffixed) : null;
}

/**
 * Base names test fixtures use as stand-ins, which never reach PoB (unit fixtures: run folders the scripts and the
 * plan checks read, never compiled), so the base check doesn't require them. Each with its reason; keep it short.
 */
export const STAND_IN_BASES = {
  'Iron Cap': "the pipeline and pieces fixtures' stand-in helmet (planNeeds, the amendment 11-14 run-folder tests); not a PoE2 base",
  'Heavy Hammer': "run-composite's stand-in weapon (the amendment 11-14 run-folder tests); not a PoE2 base",
};

const where = (files) => {
  const list = [...files].sort();
  return list.length > 3 ? `${list.slice(0, 3).join(', ')} and ${list.length - 3} more` : list.join(', ');
};

/** The fields the league overlay writes into a rune entry (pob-api/API/Overlay.lua's `mod = { … }`), and `lines`. */
export function overlaySocketableFields(root = REPO) {
  const text = fs.readFileSync(path.join(root, 'pob-api', 'API', 'Overlay.lua'), 'utf8');
  const m = /\bmod = \{ ([^\n]*) \}\n/.exec(text);
  const fields = new Set(['lines']);
  if (m) for (const k of m[1].matchAll(/(?:^|[{,]\s*)(\w+)\s*=(?!=)/g)) fields.add(k[1]);
  return [...fields].sort();
}

/**
 * The four shape checks on an export (`readExport`) and an inventory (`collectInventory`):
 * [{ check, section, ok, failures: [<line>…] }]. A check whose section is missing from the export fails naming it.
 */
export function shapeChecks(exp, inv, root = REPO) {
  const out = [];
  const s = exp.sections;
  {
    const failures = [];
    const byName = s.bases?.byName;
    if (!byName) failures.push('the bases section is missing');
    else {
      for (const [name, e] of [...inv.baseNames].sort(([a], [b]) => (a < b ? -1 : 1))) {
        if (Object.prototype.hasOwnProperty.call(STAND_IN_BASES, name)) continue;
        if (resolveBase(name, e.match, byName, s.bases.renamed) === null) failures.push(`"${name}" (in ${where(e.files)}) resolves to no base`);
      }
    }
    out.push({ check: 'base names resolve', section: 'bases', ok: failures.length === 0, failures });
  }
  const vars = new Set((s['config-options']?.options ?? []).map((o) => o.var));
  for (const [check, map] of [['bridge config vars exist', inv.configVars.bridge], ['fixture config vars exist', inv.configVars.fixtures]]) {
    const failures = [];
    if (!s['config-options']) failures.push('the config-options section is missing');
    else for (const [name, e] of [...map].sort(([a], [b]) => (a < b ? -1 : 1))) if (!vars.has(name)) failures.push(`"${name}" (in ${where(e.files)}) is no config option`);
    out.push({ check, section: 'config-options', ok: failures.length === 0, failures });
  }
  {
    const failures = [];
    const runes = s.socketables?.socketables;
    if (!runes) failures.push('the socketables section is missing');
    else {
      const carried = new Set();
      for (const slots of Object.values(runes)) for (const entry of Object.values(slots)) for (const k of Object.keys(entry)) carried.add(k);
      for (const f of overlaySocketableFields(root)) if (!carried.has(f)) failures.push(`"${f}" (written by pob-api/API/Overlay.lua) is a field no PoB rune entry carries`);
    }
    out.push({ check: 'overlay socketable fields exist', section: 'socketables', ok: failures.length === 0, failures });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------------------
// The profile

/** Where each section's entries are: a path of keys, `*` for every value of an object, `[]` for every item of a list. */
const ENTRY_PATHS = {
  meta: [],
  bases: ['byKey', '*'],
  gems: ['gems', '*'],
  skills: ['skills', '*'],
  uniques: ['byType', '*', '[]'],
  socketables: ['socketables', '*', '*'],
  'config-options': ['options', '[]'],
  misc: ['tables', '*'],
  quests: ['rewards', '[]'],
};
const entryPath = (section) => (section.startsWith('tree-') ? ['nodes', '*'] : ENTRY_PATHS[section] ?? []);

function entriesOf(value, p) {
  let cur = [value];
  for (const step of p) {
    const next = [];
    for (const v of cur) {
      if (step === '*' && v && typeof v === 'object' && !Array.isArray(v)) next.push(...Object.values(v));
      else if (step === '[]' && Array.isArray(v)) next.push(...v);
      else if (v && typeof v === 'object' && step in v) next.push(v[step]);
    }
    cur = next;
  }
  return cur;
}

/** An object with more distinct keys than this, across the values merged, is a map in a shape. */
const MAP_KEYS = 32;

/** The merged type shape of some values: scalars by type, arrays by their items', objects by key or as a map. */
export function shapeOf(values) {
  const kinds = new Set();
  const items = [];
  const objects = [];
  for (const v of values) {
    if (v === null) kinds.add('null');
    else if (Array.isArray(v)) {
      kinds.add('array');
      items.push(...v);
    } else if (typeof v === 'object') {
      kinds.add('object');
      objects.push(v);
    } else kinds.add(typeof v);
  }
  const shape = { types: [...kinds].sort() };
  if (kinds.has('array')) shape.items = shapeOf(items);
  if (kinds.has('object')) {
    const keys = new Set();
    for (const o of objects) for (const k of Object.keys(o)) keys.add(k);
    if (keys.size > MAP_KEYS) shape.map = shapeOf(objects.flatMap((o) => Object.values(o)));
    else shape.keys = Object.fromEntries([...keys].sort().map((k) => [k, shapeOf(objects.filter((o) => k in o).map((o) => o[k]))]));
  }
  return shape;
}

const sha1 = (text) => crypto.createHash('sha1').update(text).digest('hex');
const sortStrings = (list) => [...new Set(list)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

/** One section's profile entry: its count, its entries' field names and the sha1 of its schema. */
function sectionProfile(name, value, count) {
  const p = entryPath(name);
  const entries = p.length === 0 ? [value] : entriesOf(value, p);
  const keys = new Set();
  for (const e of entries) if (e && typeof e === 'object' && !Array.isArray(e)) for (const k of Object.keys(e)) keys.add(k);
  // The section's own top level, with its entries' merged shape at the entry path.
  const top = p.length === 0 ? shapeOf([value]) : { top: Object.keys(value ?? {}).sort(), entry: shapeOf(entries) };
  return { count, keys: sortStrings([...keys]), schemaSha1: sha1(JSON.stringify(top)) };
}

/**
 * The profile (Appendix A.3) of an export and an inventory: the pin, the schemaVersion, each written section's count,
 * field names and schema hash, the vocabulary (the inventory's names the export has) and the latest tree's jewel sockets.
 */
export function buildProfile(exp, inv, root = REPO) {
  const pin = JSON.parse(fs.readFileSync(path.join(root, 'pob-pin.json'), 'utf8'));
  const config = JSON.parse(fs.readFileSync(path.join(root, 'scripts', 'pob-export.json'), 'utf8'));
  const s = exp.sections;
  const sections = {};
  for (const name of Object.keys(s).sort()) {
    const count = exp.report?.sections?.[name]?.count ?? null;
    sections[name] = sectionProfile(name, s[name], count);
  }
  const outputKeys = new Set(s.meta?.outputKeys ?? []);
  const vars = new Set((s['config-options']?.options ?? []).map((o) => o.var));
  const byName = s.bases?.byName ?? {};
  const gemNames = new Map();
  for (const g of Object.values(s.gems?.gems ?? {})) if (typeof g.name === 'string') gemNames.set(g.name.toLowerCase(), g.name);
  const baseNames = [];
  for (const [name, e] of inv.baseNames) {
    const r = resolveBase(name, e.match, byName, s.bases?.renamed);
    if (r !== null) baseNames.push(r);
  }
  const latest = s.meta?.latestTreeVersion;
  return {
    pin: { tag: pin.tag, commit: pin.commit },
    schemaVersion: config.schemaVersion,
    sections,
    vocabulary: {
      outputKeys: sortStrings([...inv.outputKeys.keys()].filter((k) => outputKeys.has(k))),
      configVars: sortStrings([...inv.configVars.bridge.keys(), ...inv.configVars.fixtures.keys()].filter((k) => vars.has(k))),
      baseNames: sortStrings(baseNames),
      gemNames: sortStrings([...inv.gemNames.keys()].filter((k) => gemNames.has(k.toLowerCase())).map((k) => gemNames.get(k.toLowerCase()))),
    },
    jewelSockets: [...(latest && s[`tree-${latest}`]?.jewelSockets ? s[`tree-${latest}`].jewelSockets : [])].sort((a, b) => a - b),
  };
}

/** The profile as written: sorted keys, two-space indent, a final newline. */
export function profileText(profile) {
  const sortDeep = (v) => {
    if (Array.isArray(v)) return v.map(sortDeep);
    if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortDeep(v[k])]));
    return v;
  };
  return `${JSON.stringify(sortDeep(profile), null, 2)}\n`;
}

// ------------------------------------------------------------------------------------------------------------
// The diff

const VOCABULARY = { outputKeys: 'output key', configVars: 'config var', baseNames: 'base name', gemNames: 'gem name' };

/**
 * Two profiles' differences: { sections: [...], vocabulary: { <list>: { removed: [{name, usedIn}], added: [name] } },
 * jewelSockets: { removed, added }, lines: [<text>…] }. `inv` (the current inventory) says where a removed name is used.
 */
export function diffProfiles(oldP, newP, inv) {
  const use = usage(inv);
  const lines = [];
  const sections = [];
  const names = sortStrings([...Object.keys(oldP.sections ?? {}), ...Object.keys(newP.sections ?? {})]);
  for (const n of names) {
    const a = oldP.sections?.[n];
    const b = newP.sections?.[n];
    if (!a) {
      sections.push({ section: n, change: 'added' });
      lines.push(`section ${n}: added`);
      continue;
    }
    if (!b) {
      sections.push({ section: n, change: 'removed' });
      lines.push(`section ${n}: removed`);
      continue;
    }
    const removedKeys = a.keys.filter((k) => !b.keys.includes(k));
    const addedKeys = b.keys.filter((k) => !a.keys.includes(k));
    if (a.count !== b.count || removedKeys.length || addedKeys.length || a.schemaSha1 !== b.schemaSha1) {
      sections.push({ section: n, count: [a.count, b.count], removedKeys, addedKeys, schemaChanged: a.schemaSha1 !== b.schemaSha1 });
      const parts = [];
      if (a.count !== b.count) parts.push(`count ${a.count} -> ${b.count}`);
      if (removedKeys.length) parts.push(`fields removed: ${removedKeys.join(', ')}`);
      if (addedKeys.length) parts.push(`fields added: ${addedKeys.join(', ')}`);
      if (a.schemaSha1 !== b.schemaSha1) parts.push('schema changed');
      lines.push(`section ${n}: ${parts.join('; ')}`);
    }
  }
  const vocabulary = {};
  for (const [list, label] of Object.entries(VOCABULARY)) {
    const a = oldP.vocabulary?.[list] ?? [];
    const b = newP.vocabulary?.[list] ?? [];
    const removed = a.filter((x) => !b.includes(x)).map((name) => ({ name, usedIn: [...(use[list].get(name) ?? [])].sort() }));
    const added = b.filter((x) => !a.includes(x));
    vocabulary[list] = { removed, added };
    for (const r of removed) lines.push(`removed ${label} ${r.name}: used in ${r.usedIn.length ? r.usedIn.join(', ') : '(nowhere now)'}`);
    for (const x of added) lines.push(`added ${label} ${x}`);
  }
  const ja = oldP.jewelSockets ?? [];
  const jb = newP.jewelSockets ?? [];
  const jewelSockets = { removed: ja.filter((x) => !jb.includes(x)), added: jb.filter((x) => !ja.includes(x)) };
  if (jewelSockets.removed.length) lines.push(`jewel sockets removed: ${jewelSockets.removed.join(', ')}`);
  if (jewelSockets.added.length) lines.push(`jewel sockets added: ${jewelSockets.added.join(', ')}`);
  return { sections, vocabulary, jewelSockets, lines };
}

// ------------------------------------------------------------------------------------------------------------
// CLI

async function main(argv) {
  if (argv[0] === 'diff') {
    if (argv.length !== 3) {
      process.stderr.write('usage: node scripts/pob-export-profile.mjs diff <old.json> <new.json>\n');
      return 64;
    }
    const d = diffProfiles(JSON.parse(fs.readFileSync(argv[1], 'utf8')), JSON.parse(fs.readFileSync(argv[2], 'utf8')), collectInventory(REPO));
    process.stdout.write(d.lines.length ? `${d.lines.join('\n')}\n` : 'no differences\n');
    return 0;
  }
  if (argv[0] === 'inventory') {
    process.stdout.write(`${JSON.stringify(inventoryJson(collectInventory(REPO)), null, 2)}\n`);
    return 0;
  }
  let write = false;
  let out = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--write') write = true;
    else if (argv[i] === '--out') out = argv[++i];
    else {
      process.stderr.write(`unknown argument ${argv[i]}\nusage: node scripts/pob-export-profile.mjs [--write] [--out <exportDir>] | diff <old> <new> | inventory\n`);
      return 64;
    }
  }
  const { exportStatus, defaultExportDir } = await import('./pob-export.mjs');
  const status = exportStatus({ root: REPO, exportDir: out ? path.resolve(out) : defaultExportDir(REPO) });
  if (status.state !== 'fresh') {
    process.stderr.write(`the export is ${status.state}: run \`node scripts/pob-export.mjs\` first\n`);
    return 1;
  }
  const text = profileText(buildProfile(readExport(status.dir), collectInventory(REPO), REPO));
  const file = path.join(REPO, PROFILE);
  if (write) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
    process.stdout.write(`wrote ${PROFILE}\n`);
    return 0;
  }
  const committed = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') : null;
  if (committed === text) {
    process.stdout.write(`${PROFILE} matches the export\n`);
    return 0;
  }
  const d = committed ? diffProfiles(JSON.parse(committed), JSON.parse(text), collectInventory(REPO)) : { lines: ['(no committed profile)'] };
  process.stdout.write(`${PROFILE} differs from the export:\n${d.lines.map((l) => `  ${l}`).join('\n') || '  (formatting only)'}\n`);
  return 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (error) => {
      process.stderr.write(`pob-export-profile: ${error.stack ?? error}\n`);
      process.exit(1);
    },
  );
}
