/**
 * AC-W138's probe (WU-155, amendment 16 §4 step 2, D-508), engine-required: S-2's internals probe, committed as
 * `scripts/pob-internals.lua` with its list `scripts/pob-internals.symbols.json`, run on the pinned tree as the upgrade
 * script runs it (cwd the tree's src/, temporary POB_DIRECTORY, XDG_STATE_HOME and TMPDIR, the golden build loaded).
 *
 * Every listed symbol resolves on the pin, each function to the PoB file that defines it with a body hash; a method the
 * bridge patches reads as PoB's own (the probe boots vanilla PoB, none of the bridge's patches); and two runs give the
 * same result, which the upgrade script's dry run (the pin to itself, no judgment item) relies on.
 *
 * AC-W174's probes (WU-175, amendment 17 §10, D-533): each shape probe passes on the pin, and fails when the PoB it
 * probes is changed as a release could change it, by a Lua file the probe runs after the build loads (`--inject`):
 * data.itemBases keyed by id, a config option renamed, the rune entries' rank renamed, each control's shown wrapped one
 * closure deeper, GetValidRunesForItem reaching its list through a helper, and FinishQuery passing a table.
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterAll, expect, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';

const REPO = path.resolve(__dirname, '..', '..');
const TREE = path.join(REPO, 'vendor', 'PathOfBuilding-PoE2');
const LIST = path.join(REPO, 'scripts', 'pob-internals.symbols.json');
const PIN = JSON.parse(fs.readFileSync(path.join(REPO, 'pob-pin.json'), 'utf8')) as { version: string };
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pob-internals-'));

afterAll(() => fs.rmSync(TMP, { recursive: true, force: true }));

interface Probe {
  version: string;
  build: string;
  symbols: Record<string, { type: string; file?: string; line?: number; lastLine?: number; sha1?: string; at?: string }>;
  shapes?: Record<string, { ok: boolean; detail: string }>;
}

/** The shape probes the list asks for (D-533), in the probe's order. */
const SHAPE_IDS = ['itemBasesByName', 'configOptions', 'runeFields', 'upvalue.innerShown', 'upvalue.runeModLines', 'finishQuery'];

const failing = (p: Probe) => Object.entries(p.shapes ?? {}).filter(([, v]) => !v.ok).map(([k]) => k).sort();

/**
 * Each break, as a release could make it (the v0.25.0 breaks S-6 lists were of these kinds), and the probes it fails:
 * its own, and any other that reads what it broke.
 */
const BREAKS: { what: string; fails: string[]; says: string; lua: string }[] = [
  {
    what: 'data.itemBasesByName keyed by a base id, not its name',
    // PoB's item parse finds a base by its name there too, so the trade probe's item has none and its probe fails with it.
    fails: ['finishQuery', 'itemBasesByName'],
    says: 'Gold Amulet is not a name',
    lua: [
      'local byId = {}',
      'for _, list in pairs(data.itemBasesByName) do for _, base in ipairs(list) do byId[base.id] = { base } end end',
      'data.itemBasesByName = byId',
    ].join('\n'),
  },
  {
    what: 'a config option the bridge writes renamed',
    fails: ['configOptions'],
    says: 'enemyIsBoss (pob-api/API/Compile.lua) is not an option',
    lua: [
      'local load = LoadModule',
      'LoadModule = function(name, ...)',
      '  local result = load(name, ...)',
      "  if name == 'Modules/ConfigOptions' and type(result) == 'table' then",
      "    for _, varData in ipairs(result) do if varData.var == 'enemyIsBoss' then varData.var = 'enemyBossTier' end end",
      '  end',
      '  return result',
      'end',
    ].join('\n'),
  },
  {
    what: "the rune entries' level requirement under another name",
    fails: ['runeFields'],
    says: 'levelReq missing',
    lua: [
      'for _, slots in pairs(data.itemMods.Runes) do',
      '  for _, mod in pairs(slots) do mod.levelRequirement, mod.levelReq = mod.levelReq, nil end',
      'end',
    ].join('\n'),
  },
  {
    what: "each config control's shown wrapped one closure deeper",
    fails: ['upvalue.innerShown'],
    says: 'conditional options have no innerShown upvalue',
    lua: [
      'for _, control in pairs(build.configTab.varControls) do',
      '  local outer = control.shown',
      "  if type(outer) == 'function' then control.shown = function() return outer() end end",
      'end',
    ].join('\n'),
  },
  {
    what: 'GetValidRunesForItem reaching its rune list through a helper',
    fails: ['upvalue.runeModLines'],
    says: 'GetValidRunesForItem has no runeModLines upvalue',
    lua: [
      'local ItemsTab = common.classes.ItemsTab',
      'local pob = ItemsTab.GetValidRunesForItem',
      'ItemsTab.GetValidRunesForItem = function(self, item) return pob(self, item) end',
    ].join('\n'),
  },
  {
    what: "FinishQuery's callback given the query's JSON, not the table (PoB 0.23's form)",
    fails: ['finishQuery'],
    says: 'the callback received a string for the query, not a table',
    lua: [
      "local dkjson = require('dkjson')",
      "if not common.classes.TradeQueryGenerator then LoadModule('Classes/TradeQueryGenerator') end",
      'local Generator = common.classes.TradeQueryGenerator',
      'local pob = Generator.FinishQuery',
      'Generator.FinishQuery = function(self)',
      '  local callback = self.requesterCallback',
      '  self.requesterCallback = function(context, queryTable, errMsg) callback(context, dkjson.encode({ query = queryTable }), errMsg) end',
      '  pob(self)',
      '  self.requesterCallback = callback',
      'end',
    ].join('\n'),
  },
];

function probe(n: number | string, inject?: string): Probe {
  const dir = path.join(TMP, String(n));
  const env: NodeJS.ProcessEnv = { PATH: process.env.PATH, HOME: process.env.HOME, LANG: 'C' };
  for (const k of ['POB_DIRECTORY', 'XDG_STATE_HOME', 'TMPDIR']) {
    env[k] = path.join(dir, k);
    fs.mkdirSync(env[k]!, { recursive: true });
  }
  const runtime = path.join(TREE, 'runtime');
  env.LUA_PATH = `${runtime}/lua/?.lua;${runtime}/lua/?/init.lua;;`;
  const ext = process.platform === 'win32' ? 'dll' : 'so';
  env.LUA_CPATH = `${runtime}/?.${ext};${path.join(os.homedir(), '.luarocks', 'lib', 'lua', '5.1')}/?.${ext};;`;
  const out = path.join(dir, 'out.json');
  const list = JSON.parse(fs.readFileSync(LIST, 'utf8')) as { build: string };
  const args = [path.join(REPO, 'scripts', 'pob-internals.lua'), LIST, out, path.join(REPO, list.build)];
  if (inject !== undefined) {
    const file = path.join(dir, 'inject.lua');
    fs.writeFileSync(file, inject);
    args.push('--inject', file);
  }
  const r = spawnSync('luajit', args, {
    cwd: path.join(TREE, 'src'),
    env,
    input: '',
    encoding: 'utf8',
    timeout: 120_000,
  });
  if (r.status !== 0) throw new Error(`the probe failed (exit ${r.status}): ${r.stdout}\n${r.stderr.slice(-2000)}`);
  return JSON.parse(fs.readFileSync(out, 'utf8')) as Probe;
}

engineDescribe('AC-W138 (WU-155): the internals probe on the pin (D-508)', () => {
  const list = JSON.parse(fs.readFileSync(LIST, 'utf8')) as { groups: Record<string, string[]> };
  const symbols = Object.values(list.groups).flat();
  let first: Probe;

  it('resolves every listed symbol inside the loaded golden build; each function to its PoB file, lines and body hash', () => {
    first = probe(1);
    expect(first.version).toBe(PIN.version);
    expect(first.build).toBe('grenadator.xml');
    expect(Object.keys(first.symbols).sort()).toEqual([...symbols].sort());
    const unresolved = symbols.filter((s) => ['nil', 'error'].includes(first.symbols[s].type));
    expect(unresolved).toEqual([]);
    for (const s of symbols.filter((x) => first.symbols[x].type === 'function')) {
      const r = first.symbols[s];
      expect({ s, file: typeof r.file, line: typeof r.line, sha1: r.sha1 }).toEqual({ s, file: 'string', line: 'number', sha1: expect.stringMatching(/^[0-9a-f]{40}$/) });
      expect(fs.existsSync(path.join(TREE, 'src', r.file!))).toBe(true);
    }
    // A method the bridge patches reads as PoB's own: the probe boots vanilla PoB.
    expect(first.symbols['build.skillsTab:ProcessSocketGroup']).toEqual(expect.objectContaining({ type: 'function', file: 'Classes/SkillsTab.lua' }));
    expect(first.symbols['build.itemsTab:Save'].file).toBe('Classes/ItemsTab.lua');
  }, 180_000);

  it('gives the same result on a second run, so the pin probed against itself lists no symbol', () => {
    expect(probe(2)).toEqual(first);
  }, 180_000);
});

engineDescribe('AC-W174 (WU-175): the shape probes on the pin, and on a PoB changed under each (D-533)', () => {
  it('runs every shape probe the list asks for, and each passes on the pin', () => {
    const list = JSON.parse(fs.readFileSync(LIST, 'utf8')) as { shapes: Record<string, unknown> };
    expect(Object.keys(list.shapes).filter((k) => k !== 'note').sort()).toEqual(['configOptions', 'finishQuery', 'itemBasesByName', 'runeFields', 'upvalues']);
    const out = probe('shapes');
    expect(Object.keys(out.shapes ?? {}).sort()).toEqual([...SHAPE_IDS].sort());
    expect({ failing: failing(out), shapes: out.shapes }).toEqual({ failing: [], shapes: expect.any(Object) });
    // What each found, so a probe that checks nothing can't pass.
    expect(out.shapes!.itemBasesByName.detail).toBe('4 bases found by name');
    expect(out.shapes!.configOptions.detail).toMatch(/^\d+ options found$/);
    expect(out.shapes!.runeFields.detail).toMatch(/^[1-9]\d* Runes entries and [1-9]\d* rune list entries carry the overlay's fields$/);
    expect(out.shapes!['upvalue.innerShown'].detail).toMatch(/^[1-9]\d* conditional options read innerShown$/);
    expect(out.shapes!['upvalue.runeModLines'].detail).toMatch(/^runeModLines is a table of [1-9]\d* entries$/);
    expect(out.shapes!.finishQuery.detail).toMatch(/^a query table with a weighted stats group/);
  }, 180_000);

  it.each(BREAKS.map((b, i) => ({ ...b, i })))('fails $fails with $what', ({ i, fails, says, lua }) => {
    const out = probe(`break-${i}`, lua);
    expect(failing(out)).toEqual(fails);
    expect(out.shapes![fails.includes('itemBasesByName') ? 'itemBasesByName' : fails[0]].detail).toContain(says);
    // The symbols are probed as before.
    expect(out.symbols['build.skillsTab:ProcessSocketGroup'].type).toBe('function');
  }, 180_000);
});
