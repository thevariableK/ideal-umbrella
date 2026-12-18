/**
 * The PoB data export's logic, without the engine (amendment 17 §6, D-529, C-67; AC-W167, AC-W168): the key and its
 * inputs, the export's state and pinCheck's report of a stale one, the determinism of the written JSON, the shape
 * checks on fixture exports that break each, the vocabulary diff of two fixture profiles, the failure route (the
 * exporter made to fail: the export-reading tools refused with a hint, the rest serving), and the handshake not
 * waiting on the export's check.
 */
import { describe, it, expect, afterAll } from '@jest/globals';
import { spawn, spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';
import {
  EXPORT_READERS,
  ExportUnavailableError,
  PobExport,
  exportKeyName,
  exportStaleNote,
  expectedExportKey,
  failedSectionsFor,
  readExportStatus,
  type ExportGate,
  type ExportOutcome,
  type ExportReport,
} from '../../src/engine/pobExport';
import { checkPin, manifestSha1, type PobPin } from '../../src/engine/pinCheck';
import { startTestServer } from '../helpers/server';
import { makeExportDescribe } from '../helpers/export';

const REPO = path.resolve(__dirname, '..', '..');
const EXPORT_MJS = path.join(REPO, 'scripts', 'pob-export.mjs');
const PROFILE_MJS = path.join(REPO, 'scripts', 'pob-export-profile.mjs');
const FIXTURES = path.join(REPO, 'tests', 'fixtures', 'pob-export');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pob-export-unit-'));
afterAll(() => fs.rmSync(TMP, { recursive: true, force: true }));

const imp = (file: string, names: string) => `import { ${names} } from ${JSON.stringify(pathToFileURL(file).href)};`;
/** Run ESM code that prints one JSON value; its value. */
function mjs<T = unknown>(code: string): T {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: TMP, env: process.env, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`node exited ${r.status}: ${r.stderr}`);
  return JSON.parse(r.stdout) as T;
}

/** A minimal package root: pob-pin.json and the exporter's key inputs, copied from the repository. */
function fakeRoot(commit = 'a'.repeat(40)): string {
  const root = fs.mkdtempSync(path.join(TMP, 'root-'));
  const sources = (JSON.parse(fs.readFileSync(path.join(REPO, 'scripts', 'pob-export.json'), 'utf8')) as { sources: string[] }).sources;
  for (const f of sources) {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.copyFileSync(path.join(REPO, f), path.join(root, f));
  }
  fs.writeFileSync(path.join(root, 'pob-pin.json'), JSON.stringify({ repo: 'x', tag: 'v0.0.1', commit, version: '0.0.1', headlessWrapperSha1: 'b'.repeat(40), simpleGraphicDefSha1: 'c'.repeat(40) }));
  return root;
}

/** Write an export folder for `root`'s expected key (or another key), as scripts/pob-export.mjs writes it. */
function writeExport(root: string, opts: { commit?: string; report?: Partial<ExportReport> } = {}): string {
  const commit = opts.commit ?? (JSON.parse(fs.readFileSync(path.join(root, 'pob-pin.json'), 'utf8')) as PobPin).commit;
  const { key, name } = expectedExportKey(root, commit);
  const dir = path.join(root, 'vendor', '.pob-export', name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'key.json'), JSON.stringify(key));
  const report: ExportReport = { key, order: ['meta', 'tree-0_5'], sections: { meta: { status: 'ok', count: 1 }, 'tree-0_5': { status: 'ok', count: 1 } }, failed: [], checks: [], ...opts.report };
  fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(report));
  fs.writeFileSync(path.join(root, 'vendor', '.pob-export', 'current.json'), JSON.stringify({ key: name }));
  return dir;
}

describe('the key (AC-W167)', () => {
  it('is computed the same by the server and by scripts/pob-export.mjs', () => {
    const commit = (JSON.parse(fs.readFileSync(path.join(REPO, 'pob-pin.json'), 'utf8')) as PobPin).commit;
    const ts = expectedExportKey(REPO, commit);
    const viaMjs = mjs<{ key: unknown; name: string }>(`${imp(EXPORT_MJS, 'expectedKey')} process.stdout.write(JSON.stringify(expectedKey()));`);
    expect(viaMjs).toEqual(ts);
    expect(ts.name).toBe(exportKeyName(ts.key));
    expect(ts.name).toMatch(/^[0-9a-f]{12}-[0-9a-f]{12}-s\d+$/);
  });

  it('changes with the commit, the sources and the schema', () => {
    const root = fakeRoot();
    const base = expectedExportKey(root, 'a'.repeat(40));
    expect(expectedExportKey(root, 'c'.repeat(40)).name).not.toBe(base.name);

    fs.appendFileSync(path.join(root, 'scripts', 'pob-export.lua'), '\n-- a change\n');
    const sources = expectedExportKey(root, 'a'.repeat(40));
    expect(sources.key.sourcesSha1).not.toBe(base.key.sourcesSha1);
    expect(sources.name).not.toBe(base.name);

    const configFile = path.join(root, 'scripts', 'pob-export.json');
    const config = JSON.parse(fs.readFileSync(configFile, 'utf8')) as { schemaVersion: number };
    fs.writeFileSync(configFile, JSON.stringify({ ...config, schemaVersion: config.schemaVersion + 1 }));
    const schema = expectedExportKey(root, 'a'.repeat(40));
    expect(schema.key.schemaVersion).toBe(config.schemaVersion + 1);
    expect(schema.name).not.toBe(sources.name);
  });

  it("doesn't change with the sources' line endings", () => {
    const root = fakeRoot();
    const lf = expectedExportKey(root, 'a'.repeat(40)).name;
    const file = path.join(root, 'scripts', 'pob-export.lua');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/\r?\n/g, '\r\n'));
    expect(expectedExportKey(root, 'a'.repeat(40)).name).toBe(lf);
  });
});

describe("the export's state, and pinCheck's report of it (AC-W167)", () => {
  it('is missing, fresh, then stale when the key moves', () => {
    const root = fakeRoot();
    const commit = 'a'.repeat(40);
    expect(readExportStatus({ root, commit }).state).toBe('missing');
    expect(exportStaleNote({ root, commit })).toMatch(/the PoB data export is missing \(expected [0-9a-f-s]+; there is none\)/);
    writeExport(root);
    expect(readExportStatus({ root, commit }).state).toBe('fresh');
    expect(exportStaleNote({ root, commit })).toBeNull();
    fs.appendFileSync(path.join(root, 'scripts', 'pob-export.mjs'), '\n// a change\n');
    expect(readExportStatus({ root, commit }).state).toBe('stale');
    expect(exportStaleNote({ root, commit })).toMatch(/is stale .*regenerates it after the handshake, or run `node scripts\/pob-export\.mjs`/);
  });

  it('pinCheck reports a stale export in its notes, never refusing for it', async () => {
    const root = fakeRoot();
    const tree = path.join(root, 'pob');
    fs.mkdirSync(path.join(tree, 'src'), { recursive: true });
    fs.writeFileSync(path.join(tree, 'manifest.xml'), '<PoBVersion><Version number="0.0.1"/></PoBVersion>');
    const wrapper = Buffer.from('-- wrapper\n');
    fs.writeFileSync(path.join(tree, 'src', 'HeadlessWrapper.lua'), wrapper);
    const stubs = Buffer.from('-- stubs\n');
    fs.writeFileSync(path.join(tree, 'src', '_SimpleGraphic.def.lua'), stubs);
    const pin: PobPin = { repo: 'x', tag: 'v0.0.1', commit: 'a'.repeat(40), version: '0.0.1', headlessWrapperSha1: manifestSha1(wrapper), simpleGraphicDefSha1: manifestSha1(stubs) };
    const pobSrc = path.join(tree, 'src');

    const missing = await checkPin({ pobSrc, pin, allowUnpinned: false, exportRoot: root });
    expect(missing.ok).toBe(true);
    expect(missing.ok && missing.notes?.[0]).toMatch(/the PoB data export is missing/);

    writeExport(root, { commit: 'd'.repeat(40) });
    const stale = await checkPin({ pobSrc, pin, allowUnpinned: false, exportRoot: root });
    expect(stale.ok && stale.notes?.[0]).toMatch(/the PoB data export is stale/);

    writeExport(root);
    expect(await checkPin({ pobSrc, pin, allowUnpinned: false, exportRoot: root })).toEqual({ ok: true, warnings: [] });
    // Without exportRoot the export isn't checked (the earlier callers' results are unchanged).
    expect(await checkPin({ pobSrc, pin, allowUnpinned: false })).toEqual({ ok: true, warnings: [] });
  });
});

describe('determinism (AC-W167)', () => {
  it('sorts keys at every level, keeps array order and writes numbers in one form', () => {
    const out = mjs<string[]>(`${imp(EXPORT_MJS, 'normalizeSection, stableStringify')}
      const a = normalizeSection('{"b":{"z":1,"a":[3,1,2]},"a":0.30000000000000004,"c":12.50,"d":-0,"e":1e21,"f":100000000000000000000}');
      const b = normalizeSection('{"a":0.30000000000000004,"f":1e20,"e":1000000000000000000000,"d":0,"c":12.5,"b":{"a":[3,1,2],"z":1.0}}');
      process.stdout.write(JSON.stringify([a, b, stableStringify({ y: [{ b: 1, a: 2 }], x: null })]));`);
    expect(out[0]).toBe(out[1]);
    expect(out[0]).toBe('{"a":0.30000000000000004,"b":{"a":[3,1,2],"z":1},"c":12.5,"d":0,"e":1e+21,"f":100000000000000000000}\n');
    expect(out[2]).toBe('{"x":null,"y":[{"a":2,"b":1}]}');
  });
});

describe('the sections a tool needs', () => {
  const report: ExportReport = {
    key: { commit: 'a', sourcesSha1: 'b', schemaVersion: 1 },
    order: ['meta', 'tree-0_4', 'tree-0_5', 'bases', 'gems'],
    sections: { meta: { status: 'ok' }, 'tree-0_4': { status: 'failed', error: 'x' }, 'tree-0_5': { status: 'ok' }, bases: { status: 'failed', error: 'y' }, gems: { status: 'ok' } },
    failed: ['tree-0_4', 'bases'],
    checks: [],
  };
  it('expand tree-* over the tree sections and name the failed ones', () => {
    expect(failedSectionsFor('compare_trees', report)).toEqual(['tree-0_4']);
    expect(failedSectionsFor('plan_from_build', report)).toEqual(['tree-0_4', 'bases', 'skills', 'uniques', 'config-options']);
    expect(failedSectionsFor('list_builds', report)).toEqual([]);
  });
  it("list D-530's readers: the tree tools, the file reader and compile_plan's read-back labels, each with its sections", () => {
    expect(EXPORT_READERS).toEqual({
      search_tree_nodes: ['meta', 'tree-*'],
      find_path_to_node: ['meta', 'tree-*'],
      get_nearby_nodes: ['meta', 'tree-*'],
      compare_trees: ['meta', 'tree-*'],
      analyze_build: ['meta', 'tree-*'],
      plan_from_build: ['meta', 'tree-*', 'bases', 'gems', 'skills', 'uniques', 'config-options'],
      compile_plan: ['meta', 'tree-*', 'config-options'],
    });
  });
});

describe('exportDescribe (AC-W167: the export tests skip under POB_SKIP_ENGINE=1)', () => {
  const calls: string[] = [];
  const api = {
    describe: (n: string) => calls.push(`describe ${n}`),
    describeSkip: (n: string) => calls.push(`skip ${n}`),
    it: (n: string) => calls.push(`it ${n}`),
  };
  it('skips under POB_SKIP_ENGINE=1, runs on "ok", fails naming the cause otherwise', () => {
    makeExportDescribe({ POB_SKIP_ENGINE: '1', POB_TEST_EXPORT: 'ok' }, api)('a', () => undefined);
    makeExportDescribe({ POB_TEST_EXPORT: 'ok' }, api)('b', () => undefined);
    let failing: (() => void) | undefined;
    makeExportDescribe({ POB_TEST_EXPORT: 'export failed: no luajit' }, {
      describe: (_n, f) => f(),
      describeSkip: () => undefined,
      it: (_n, f) => {
        failing = f as () => void;
      },
    })('c', () => undefined);
    expect(calls).toEqual(['skip a', 'describe b']);
    expect(() => failing?.()).toThrow('export-reading tests cannot run: export failed: no luajit');
  });

  it("CLAUDE.md's engine-tests caution says the export's tests need the engine and skip under POB_SKIP_ENGINE=1", () => {
    const text = fs.readFileSync(path.join(REPO, 'CLAUDE.md'), 'utf8');
    const caution = text.split('\n- **').find((c) => c.startsWith('Engine tests fail without the engine')) ?? '';
    expect(caution).toMatch(/export/);
    expect(caution).toMatch(/exportDescribe/);
    expect(caution).toMatch(/POB_SKIP_ENGINE=1/);
  });
});

// ------------------------------------------------------------------------------------------------------------
// The shape checks and the profile, on fixture exports (AC-W168)

/** A small export that passes the checks for `inv`, as readExport gives it. */
function fixtureExport(): { report: null; sections: Record<string, unknown> } {
  return {
    report: null,
    sections: {
      meta: { latestTreeVersion: '0_5', treeVersionList: ['0_5'], outputKeys: ['Life', 'TotalDPS'], pobVersion: '0.0.1' },
      'tree-0_5': { version: '0_5', nodes: { 1: { id: 1, name: 'a', out: [], linked: [], stats: [] } }, jewelSockets: [7, 3], classes: [], jewelSlots: [] },
      bases: { byKey: { 'Iron Ring': { name: 'Iron Ring', type: 'Ring', file: 'ring', kept: true } }, byName: { 'Iron Ring': ['Iron Ring'] } },
      gems: { gems: { 'Metadata/Items/Gems/Arc': { name: 'Arc' } } },
      'config-options': { options: [{ var: 'enemyIsBoss', type: 'list' }, { var: 'conditionX', type: 'check' }] },
      socketables: { socketables: { 'Adept Rune': { armour: { type: 'Rune', lines: ['+9 to Dexterity'], statOrder: [1], tradeHashes: {}, bonded: { lines: ['+5 to maximum Life'], statOrder: [2] }, levelReq: 15, localMod: false, canSocketInUniqueItems: true, canSocketInJewellery: true, canSocketInChakraSlots: true, canSocketInCorruptedSanctified: true }, body: { type: 'Rune', lines: ['+1 to Strength'], statOrder: [3], tradeHashes: {}, levelReq: 0, localMod: false, isSocketBound: true, limit: 1, limitId: 'AldursLegacyLimit1' } } } },
    },
  };
}

/** A fixture inventory as collectInventory gives it (names -> { files, match }). */
function fixtureInventoryCode(extraPlanVar = ''): string {
  const m = (pairs: string[][]) => `new Map([${pairs.map(([n, f, x]) => `[${JSON.stringify(n)}, { files: new Set([${JSON.stringify(f)}])${x ? `, match: ${JSON.stringify(x)}` : ''} }]`).join(',')}])`;
  return `({
    outputKeys: ${m([['Life', 'pob-api/API/BuildOps.lua'], ['TotalDPS', 'src/handlers/luaHandlers.ts']])},
    configVars: { bridge: ${m([['enemyIsBoss', 'pob-api/API/Compile.lua']])}, fixtures: ${m([['conditionX', 'tests/fixtures/plans/a/plan.json'], ...(extraPlanVar ? [[extraPlanVar, 'tests/fixtures/plans/b/plan.json']] : [])])} },
    baseNames: ${m([['Iron Ring', 'tests/fixtures/plans/a/plan.json', 'exact'], ['Superior Iron Ring', 'data/league/x.overlay.json', 'exact'], ['Iron Cap', 'tests/fixtures/pieces/x/plan.json', 'exact']])},
    gemNames: ${m([['arc', 'tests/fixtures/plans/a/plan.json']])},
  })`;
}

type Check = { check: string; section: string; ok: boolean; failures: string[] };
function runChecks(mutate: string, extraPlanVar = ''): Check[] {
  return mjs<Check[]>(`${imp(PROFILE_MJS, 'shapeChecks')}
    const exp = ${JSON.stringify(fixtureExport())};
    const s = exp.sections;
    ${mutate}
    process.stdout.write(JSON.stringify(shapeChecks(exp, ${fixtureInventoryCode(extraPlanVar)}, ${JSON.stringify(REPO)})));`);
}
const failing = (checks: Check[]) => checks.filter((c) => !c.ok).map((c) => ({ check: c.check, section: c.section, failures: c.failures }));

describe('the shape checks (AC-W168)', () => {
  it('pass on a fixture export that has every name (the stand-in "Iron Cap" not required)', () => {
    const checks = runChecks('');
    expect(checks.map((c) => [c.check, c.section, c.ok])).toEqual([
      ['base names resolve', 'bases', true],
      ['bridge config vars exist', 'config-options', true],
      ['fixture config vars exist', 'config-options', true],
      ['overlay socketable fields exist', 'socketables', true],
    ]);
  });

  it('an unknown base name fails naming the bases section and where it is used', () => {
    expect(failing(runChecks(`delete s.bases.byName['Iron Ring']; s.bases.byName['Gold Ring'] = ['Gold Ring'];`))).toEqual([
      {
        check: 'base names resolve',
        section: 'bases',
        failures: [
          '"Iron Ring" (in tests/fixtures/plans/a/plan.json) resolves to no base',
          '"Superior Iron Ring" (in data/league/x.overlay.json) resolves to no base',
        ],
      },
    ]);
  });

  it('an option the bridge writes, removed, fails naming the config-options section', () => {
    expect(failing(runChecks(`s['config-options'].options = s['config-options'].options.filter((o) => o.var !== 'enemyIsBoss');`))).toEqual([
      { check: 'bridge config vars exist', section: 'config-options', failures: ['"enemyIsBoss" (in pob-api/API/Compile.lua) is no config option'] },
    ]);
  });

  it("a config var in a plan that doesn't exist fails naming the config-options section", () => {
    expect(failing(runChecks('', 'conditionNoSuchThing'))).toEqual([
      { check: 'fixture config vars exist', section: 'config-options', failures: ['"conditionNoSuchThing" (in tests/fixtures/plans/b/plan.json) is no config option'] },
    ]);
  });

  it('a socketable field gone fails naming the socketables section', () => {
    expect(failing(runChecks(`delete s.socketables.socketables['Adept Rune'].armour.levelReq; delete s.socketables.socketables['Adept Rune'].body.levelReq;`))).toEqual([
      { check: 'overlay socketable fields exist', section: 'socketables', failures: ['"levelReq" (written by pob-api/API/Overlay.lua) is a field no PoB rune entry carries'] },
    ]);
  });

  it('a missing section fails its checks naming it', () => {
    const f = failing(runChecks(`delete s.bases; delete s['config-options'];`));
    expect(f.map((c) => [c.section, c.failures])).toEqual([
      ['bases', ['the bases section is missing']],
      ['config-options', ['the config-options section is missing']],
      ['config-options', ['the config-options section is missing']],
    ]);
  });

  it("the overlay's fields are read from pob-api/API/Overlay.lua", () => {
    expect(mjs<string[]>(`${imp(PROFILE_MJS, 'overlaySocketableFields')} process.stdout.write(JSON.stringify(overlaySocketableFields()));`)).toEqual(
      ['bonded', 'canSocketInChakraSlots', 'canSocketInCorruptedSanctified', 'canSocketInJewellery', 'canSocketInUniqueItems', 'isSocketBound', 'levelReq', 'limit', 'limitId', 'lines', 'localMod', 'statOrder', 'tradeHashes', 'type'],
    );
  });

  it('the inventory finds a plan config var, a plan base and a plan gem in a fixture repository', () => {
    const root = fs.mkdtempSync(path.join(TMP, 'inv-'));
    const plan = path.join(root, 'tests', 'fixtures', 'plans', 'x', 'plan.json');
    fs.mkdirSync(path.dirname(plan), { recursive: true });
    fs.writeFileSync(plan, JSON.stringify({
      stages: [{
        config: { file: { enemyIsBoss: 'Pinnacle' }, earned: [{ option: 'conditionNoSuchThing' }], scenario: [] },
        items: { slots: [{ text: 'Rarity: Rare\nGrim Crown\nIron Hat\n+1 to Life' }, { text: 'Rarity: Magic\nSturdy Iron Ring of the Fox' }], treeJewels: [] },
        skills: { groups: [{ gems: [{ name: 'Arc' }] }] },
      }],
    }));
    const inv = mjs<{ configVars: { fixtures: Record<string, string[]> }; baseNames: Record<string, string[]>; gemNames: Record<string, string[]> }>(
      `${imp(PROFILE_MJS, 'collectInventory, inventoryJson')} process.stdout.write(JSON.stringify(inventoryJson(collectInventory(${JSON.stringify(root)}))));`,
    );
    expect(inv.configVars.fixtures).toEqual({ conditionNoSuchThing: ['tests/fixtures/plans/x/plan.json'], enemyIsBoss: ['tests/fixtures/plans/x/plan.json'] });
    expect(Object.keys(inv.baseNames)).toEqual(['Iron Hat', 'Sturdy Iron Ring of the Fox']);
    expect(inv.gemNames).toEqual({ Arc: ['tests/fixtures/plans/x/plan.json'] });
  });

  it("the repository's inventory holds the bridge's writes and the plans' and baselines' vars", () => {
    const inv = mjs<{ outputKeys: Record<string, string[]>; configVars: { bridge: Record<string, string[]>; fixtures: Record<string, string[]> } }>(
      `${imp(PROFILE_MJS, 'collectInventory, inventoryJson')} process.stdout.write(JSON.stringify(inventoryJson(collectInventory())));`,
    );
    for (const v of ['enemyIsBoss', 'enemyFireResist', 'conditionBeenHitRecently', 'EHPUnluckyWorstOf', 'enemyPhysicalDamage', 'enemyLevel']) {
      expect(Object.keys(inv.configVars.bridge)).toContain(v);
    }
    // U-3 (PoB 0.24): `customMods` is the bridge's own name for a config set's custom modifier blocks, no PoB config
    // var, so neither list takes it, though the bridge writes it and read plans' `config.file` names it.
    expect(Object.keys(inv.configVars.bridge)).not.toContain('customMods');
    expect(Object.keys(inv.configVars.fixtures)).not.toContain('customMods');
    expect(inv.configVars.bridge.enemyIsBoss).toEqual(expect.arrayContaining(['pob-api/API/Compile.lua', 'pob-api/API/NodePower.lua']));
    expect(inv.configVars.fixtures['questAct 1ClearfellBeira']).toEqual(expect.arrayContaining(['data/config-baseline.json']));
    expect(inv.outputKeys.Life).toEqual(['pob-api/API/BuildOps.lua']);
  });
});

describe('the profile and the vocabulary diff (AC-W168)', () => {
  it('a profile holds the counts, field names, schema hashes, the vocabulary the export has and the jewel sockets, sorted', () => {
    const p = mjs<Record<string, any>>(`${imp(PROFILE_MJS, 'buildProfile')}
      const exp = ${JSON.stringify(fixtureExport())};
      process.stdout.write(JSON.stringify(buildProfile(exp, ${fixtureInventoryCode()}, ${JSON.stringify(REPO)})));`);
    expect(p.jewelSockets).toEqual([3, 7]);
    expect(p.vocabulary).toEqual({ outputKeys: ['Life', 'TotalDPS'], configVars: ['conditionX', 'enemyIsBoss'], baseNames: ['Iron Ring'], gemNames: ['Arc'] });
    expect(p.sections['tree-0_5'].keys).toEqual(['id', 'linked', 'name', 'out', 'stats']);
    expect(p.sections.bases.keys).toEqual(['file', 'kept', 'name', 'type']);
    expect(p.sections.bases.schemaSha1).toMatch(/^[0-9a-f]{40}$/);
    expect(Object.keys(p).sort()).toEqual(['jewelSockets', 'pin', 'schemaVersion', 'sections', 'vocabulary']);
  });

  it('the diff of two fixture profiles lists a removed output key with where the repository uses it', () => {
    const r = spawnSync(process.execPath, [PROFILE_MJS, 'diff', path.join(FIXTURES, 'profile-old.json'), path.join(FIXTURES, 'profile-new.json')], { cwd: TMP, env: process.env, encoding: 'utf8' });
    expect(r.status).toBe(0);
    const lines = r.stdout.trim().split('\n');
    expect(lines).toContain('removed output key Life: used in pob-api/API/BuildOps.lua');
    expect(lines.find((l) => l.startsWith('removed output key TotalDPS: used in '))).toMatch(/pob-api\/API\/BuildOps\.lua.*src\/handlers\/luaHandlers\.ts/);
    expect(lines.find((l) => l.startsWith('removed config var enemyIsBoss: used in '))).toMatch(/pob-api\/API\/Compile\.lua/);
    expect(lines).toContain('added output key NewThing');
    expect(lines).toContain('section bases: count 1820 -> 1819; fields removed: socketLimit; schema changed');
    expect(lines).toContain('jewel sockets removed: 17788');
  });

  it('two equal profiles show no differences', () => {
    const r = spawnSync(process.execPath, [PROFILE_MJS, 'diff', path.join(FIXTURES, 'profile-old.json'), path.join(FIXTURES, 'profile-old.json')], { cwd: TMP, env: process.env, encoding: 'utf8' });
    expect(r.stdout).toBe('no differences\n');
  });
});

// ------------------------------------------------------------------------------------------------------------
// The failure route and the handshake (AC-W167)

describe('the failure route: the exporter made to fail (AC-W167)', () => {
  it('the export-reading tools are refused with a hint, the rest serve, and the server says why', async () => {
    const root = REPO;
    const exportDir = fs.mkdtempSync(path.join(TMP, 'export-'));
    const pin = JSON.parse(fs.readFileSync(path.join(REPO, 'pob-pin.json'), 'utf8')) as PobPin;
    // The real scripts/pob-export.mjs, with LuaJIT named where there is none: the exporter can't run.
    const gate = new PobExport({
      root,
      commit: pin.commit,
      exportDir,
      env: { ...process.env, POB_CMD: path.join(TMP, 'no-such-luajit.exe') },
      spawn,
      nodePath: process.execPath,
    });
    const logged: string[] = [];
    const original = console.error;
    console.error = (...a: unknown[]) => logged.push(a.map(String).join(' '));
    const srv = await startTestServer({ pobExport: gate });
    try {
      const outcome = await gate.start();
      expect(outcome.state).toBe('failed');
      for (const tool of Object.keys(EXPORT_READERS)) {
        const args = tool === 'search_tree_nodes' ? { query: 'life' } : tool === 'compare_trees' ? { build1: 'grenadator.xml', build2: 'grenadator.xml' } : { build_name: 'grenadator.xml', node_id: '1', target_node_id: '2' };
        const r = (await srv.client.callTool({ name: tool, arguments: args })) as { isError?: boolean; content: Array<{ text: string }> };
        expect(r.isError).toBe(true);
        expect(r.content[0].text).toMatch(new RegExp(`^Error: ${tool} is disabled: the PoB data export could not be generated \\(LuaJIT not found`));
        expect(r.content[0].text).toContain('To fix, run `node scripts/pob-export.mjs` in the repository to see why');
      }
      const listed = (await srv.client.callTool({ name: 'list_builds', arguments: {} })) as { isError?: boolean; content: Array<{ text: string }> };
      expect(listed.isError).toBeUndefined();
      expect(listed.content[0].text).toContain('grenadator.xml');
      const notes = (await srv.client.callTool({ name: 'get_build_notes', arguments: { build_name: 'grenadator.xml' } })) as { isError?: boolean };
      expect(notes.isError).toBeUndefined();
      expect(logged.some((l) => /^\[PoB Export\] the export could not be generated: LuaJIT not found.*Disabled until it is: search_tree_nodes/.test(l))).toBe(true);
      // Nothing was written: the export stays missing.
      expect(readExportStatus({ root, commit: pin.commit, exportDir }).state).toBe('missing');
    } finally {
      console.error = original;
      await srv.close();
    }
  });

  it('a tool whose section failed is refused naming the section; one whose sections are written serves', async () => {
    const report: ExportReport = {
      key: { commit: 'a', sourcesSha1: 'b', schemaVersion: 1 },
      order: ['meta', 'tree-0_5', 'bases', 'gems', 'skills', 'uniques', 'config-options'],
      sections: {
        meta: { status: 'ok' },
        'tree-0_5': { status: 'ok' },
        bases: { status: 'failed', error: 'x' },
        gems: { status: 'ok' },
        skills: { status: 'ok' },
        uniques: { status: 'ok' },
        'config-options': { status: 'ok' },
      },
      failed: ['bases'],
      checks: [],
    };
    const gate: ExportGate = {
      start: async () => ({ state: 'ready', dir: TMP, report }),
      ready: async (tool) => {
        const failed = failedSectionsFor(tool, report);
        if (failed.length) throw new ExportUnavailableError(tool, `its section ${failed.join(', ')} failed`);
      },
      stop: () => undefined,
    };
    const srv = await startTestServer({ pobExport: gate });
    try {
      const r = (await srv.client.callTool({ name: 'plan_from_build', arguments: { file: 'grenadator.xml' } })) as { isError?: boolean; content: Array<{ text: string }> };
      expect(r.isError).toBe(true);
      expect(r.content[0].text).toMatch(/^Error: plan_from_build is disabled: the PoB data export could not be generated \(its section bases failed\)/);
      const t = (await srv.client.callTool({ name: 'compare_trees', arguments: { build1: 'grenadator.xml', build2: 'grenadator.xml' } })) as { isError?: boolean; content: Array<{ text: string }> };
      expect(t.content[0].text).not.toMatch(/is disabled/);
    } finally {
      await srv.close();
    }
  });
});

describe('the check after the handshake (AC-W167)', () => {
  it("starts after the handshake, which doesn't wait for it; a reader called meanwhile waits for it, the rest don't", async () => {
    let release: (o: ExportOutcome) => void = () => undefined;
    const pending = new Promise<ExportOutcome>((resolve) => {
      release = resolve;
    });
    const events: string[] = [];
    let started = false;
    const gate: ExportGate = {
      start: () => {
        if (!started) events.push('start');
        started = true;
        return pending;
      },
      ready: async (tool) => {
        events.push(`ready ${tool}`);
        await gate.start();
        events.push(`ready ${tool} resolved`);
      },
      stop: () => undefined,
    };
    const srv = await startTestServer({ pobExport: gate });
    try {
      // connect() returned with the check still pending; the initialized notification starts it.
      for (let i = 0; i < 50 && !started; i++) await new Promise((r) => setTimeout(r, 10));
      expect(events).toEqual(['start']);
      const reader = srv.client.callTool({ name: 'compare_trees', arguments: { build1: 'grenadator.xml', build2: 'grenadator.xml' } });
      const other = (await srv.client.callTool({ name: 'list_builds', arguments: {} })) as { isError?: boolean };
      expect(other.isError).toBeUndefined();
      expect(events).toEqual(['start', 'ready compare_trees']);
      release({ state: 'ready', dir: TMP, report: { key: { commit: 'a', sourcesSha1: 'b', schemaVersion: 1 }, order: [], sections: {}, failed: [], checks: [] } });
      const r = (await reader) as { isError?: boolean; content: Array<{ text: string }> };
      expect(events).toEqual(['start', 'ready compare_trees', 'ready compare_trees resolved']);
      expect(r.content[0].text).not.toMatch(/is disabled/);
    } finally {
      await srv.close();
    }
  });

  it('a server without the export (POB_EXPORT_CHECK=off) runs the readers without waiting', async () => {
    const { entryPobExport } = await import('../../src/index');
    expect(entryPobExport({ POB_EXPORT_CHECK: 'off' })).toBeUndefined();
    expect(entryPobExport({})).toBeInstanceOf(PobExport);
  });

  it('POB_EXPORT_DIR (D-544, the canary) points the server\'s export and its reader at another folder; unset or relative, the package\'s', async () => {
    const { entryExportDir, entryPobData, entryPobExport } = await import('../../src/index');
    expect(entryExportDir({})).toBeUndefined();
    expect(entryExportDir({ POB_EXPORT_DIR: 'relative/export' })).toBeUndefined();
    expect(entryPobData({})).toBeUndefined();
    const root = fs.mkdtempSync(path.join(TMP, 'export-dir-'));
    fs.mkdirSync(path.join(root, 'k1'));
    fs.writeFileSync(path.join(root, 'current.json'), JSON.stringify({ key: 'k1' }));
    fs.writeFileSync(path.join(root, 'k1', 'meta.json'), JSON.stringify({ treeVersionList: ['0_1'] }));
    expect(entryExportDir({ POB_EXPORT_DIR: root })).toBe(root);
    expect(entryPobData({ POB_EXPORT_DIR: root })?.dir()).toBe(path.join(root, 'k1'));
    const gate = entryPobExport({ POB_EXPORT_DIR: root }) as unknown as { opts: { exportDir?: string } };
    expect(gate.opts.exportDir).toBe(root);
    expect((entryPobExport({}) as unknown as { opts: { exportDir?: string } }).opts.exportDir).toBeUndefined();
  });
});
